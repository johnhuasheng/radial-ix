import * as THREE from 'three';
import { CutawayType } from '../types';
import { CuttableCategory, RadialEngine3D } from './RadialEngine3D';

/**
 * Dynamic Cutaway & Solid Stencil Cross-Section Capping System (Chapter 9 Mode 2)
 * -------------------------------------------------------------------------------
 * Supports 6 precision cutaway modes:
 *   1. frontBack  — Front-to-Rear axial Z slice
 *   2. leftRight  — Right-to-Left X slice
 *   3. topBottom  — Top-to-Bottom Y slice
 *   4. sector     — 120° Angular Wedge Sector Cutaway (dual intersecting planes)
 *   5. singleCyl  — Dedicated Single-Cylinder Cutaway (any Cylinder #1..#9)
 *   6. crankcase  — Crankcase-Only Cutaway (exposes crank, master/articulating rods & cam ring)
 *
 * Uses a 3-pass WebGL2 Stencil Buffer Solid Section Cap (`BackSide` increment, `FrontSide` decrement,
 * coplanar CNC 45°-cross-hatched cap quad where `stencil != 0`) so sliced thick-walled castings,
 * cooling fins, cylinder barrels, and heads appear as solid machined metal rather than hollow shells.
 */

interface StencilProxyEntry {
  src: THREE.Mesh;
  proxy: THREE.Mesh;
}

export class CutawayManager {
  public enabled = false;
  public type: CutawayType = 'frontBack';
  public amount = 0.52; // 0 (no cut) .. 1 (deep cut)
  public keepInternals = true;
  public targetCylIndex = 0; // 0..8 -> Allows cutting open ANY of the 9 cylinders (#1..#9)!

  private readonly planePrimary = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.15);
  private readonly planeSecondary = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0);

  // Subtle laser/CAD section datum ring visual indicator
  public readonly helperGroup = new THREE.Group();
  private readonly ringMesh: THREE.LineLoop;

  // WebGL2 3-Pass Stencil Solid Capping Resources (shares VBOs with zero geometry duplication!)
  private readonly stencilScene = new THREE.Scene();
  private readonly capPlaneScene = new THREE.Scene();
  private readonly stencilBackMat: THREE.MeshBasicMaterial;
  private readonly stencilFrontMat: THREE.MeshBasicMaterial;
  private readonly capPlaneMat: THREE.ShaderMaterial;
  private readonly capQuadMesh: THREE.Mesh;
  private readonly proxyPool = new Map<THREE.Mesh, THREE.Mesh>();
  private activeStencilEntries: StencilProxyEntry[] = [];

  private readonly tmpCoplanar = new THREE.Vector3();
  private readonly tmpOutwardNormal = new THREE.Vector3();
  private readonly tmpCamPos = new THREE.Vector3();
  private readonly tmpTangentU = new THREE.Vector3();
  private readonly tmpTangentV = new THREE.Vector3();
  private readonly tmpWorldSphere = new THREE.Sphere();
  private readonly unitZ = new THREE.Vector3(0, 0, 1);

  constructor(private readonly engine: RadialEngine3D) {
    const circlePts: THREE.Vector3[] = [];
    const r = 5.95;
    for (let i = 0; i < 96; i++) {
      const a = (i / 96) * Math.PI * 2;
      circlePts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0));
    }
    const g = new THREE.BufferGeometry().setFromPoints(circlePts);
    const m = new THREE.LineBasicMaterial({
      color: 0xbd8053,
      transparent: true,
      opacity: 0.24,
      depthWrite: false
    });
    this.ringMesh = new THREE.LineLoop(g, m);
    this.ringMesh.visible = false;
    this.ringMesh.raycast = () => {};
    this.helperGroup.add(this.ringMesh);
    this.engine.root.add(this.helperGroup);

    // Pass 1: Increment stencil on clipped back faces
    this.stencilBackMat = new THREE.MeshBasicMaterial({
      side: THREE.BackSide,
      clippingPlanes: [this.planePrimary],
      colorWrite: false,
      depthTest: false,
      depthWrite: false,
      stencilWrite: true,
      stencilFunc: THREE.AlwaysStencilFunc,
      stencilFail: THREE.KeepStencilOp,
      stencilZFail: THREE.KeepStencilOp,
      stencilZPass: THREE.IncrementWrapStencilOp
    });

    // Pass 2: Decrement stencil on clipped front faces
    this.stencilFrontMat = new THREE.MeshBasicMaterial({
      side: THREE.FrontSide,
      clippingPlanes: [this.planePrimary],
      colorWrite: false,
      depthTest: false,
      depthWrite: false,
      stencilWrite: true,
      stencilFunc: THREE.AlwaysStencilFunc,
      stencilFail: THREE.KeepStencilOp,
      stencilZFail: THREE.KeepStencilOp,
      stencilZPass: THREE.DecrementWrapStencilOp
    });

    // Pass 3: CNC Surface-Ground & 45° Cross-Hatched Solid Metal Section Cap Plane
    this.capPlaneMat = new THREE.ShaderMaterial({
      side: THREE.FrontSide,
      depthTest: true,
      depthWrite: true,
      stencilWrite: true,
      stencilFunc: THREE.NotEqualStencilFunc,
      stencilRef: 0,
      stencilFail: THREE.ZeroStencilOp,
      stencilZFail: THREE.ZeroStencilOp,
      stencilZPass: THREE.ZeroStencilOp,
      uniforms: {
        uTangentU: { value: new THREE.Vector3(1, 0, 0) },
        uTangentV: { value: new THREE.Vector3(0, 1, 0) },
        uOutwardNormal: { value: new THREE.Vector3(0, 0, 1) },
        uCamPos: { value: new THREE.Vector3(0, 0, 18) },
        uBlueprintMode: { value: 0 },
        uLightPaper: { value: 0 }
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTangentU;
        uniform vec3 uTangentV;
        uniform vec3 uOutwardNormal;
        uniform vec3 uCamPos;
        uniform float uBlueprintMode;
        uniform float uLightPaper;
        varying vec3 vWorldPos;

        void main() {
          float u = dot(vWorldPos, uTangentU);
          float v = dot(vWorldPos, uTangentV);

          // 45° ISO Engineering Section Cross-Hatch Coordinates
          float diag = (u + v) * 0.70710678;
          float antiDiag = (u - v) * 0.70710678;

          if (uBlueprintMode > 0.5) {
            // Crisp CAD Technical Drafting 45° Section Hatching
            float hatchWave = abs(fract(diag * 14.0) - 0.5) * 2.0;
            float hatchLine = 1.0 - smoothstep(0.08, 0.22, hatchWave);
            vec3 bgCol = uLightPaper > 0.5 ? vec3(0.86, 0.90, 0.95) : vec3(0.06, 0.16, 0.28);
            vec3 inkCol = uLightPaper > 0.5 ? vec3(0.09, 0.26, 0.46) : vec3(0.76, 0.90, 1.00);
            gl_FragColor = vec4(mix(bgCol, inkCol, hatchLine * 0.85), 1.0);
            return;
          }

          // Precision CNC Fly-Cut Metallic Cross-Section + Subtle 45° Section Hatching
          float majorHatch = 1.0 - smoothstep(0.06, 0.18, abs(fract(diag * 16.0) - 0.5) * 2.0);
          float microFeed = sin(diag * 190.0) * 0.5 + 0.5;
          float crossLap = sin(antiDiag * 95.0) * 0.5 + 0.5;

          vec3 N = normalize(uOutwardNormal);
          vec3 V = normalize(uCamPos - vWorldPos);
          vec3 L1 = normalize(vec3(-0.48, 0.62, 0.62));
          vec3 L2 = normalize(vec3(0.65, 0.18, 0.52));
          vec3 H1 = normalize(L1 + V);

          float diff1 = max(dot(N, L1), 0.0);
          float diff2 = max(dot(N, L2), 0.0);
          float spec = pow(max(dot(N, H1), 0.0), 42.0);
          float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);

          // Warm machined copper-steel alloy base with restrained dark-copper hatch lines
          vec3 baseAlloy = vec3(0.66, 0.58, 0.52) * (0.94 + 0.09 * microFeed + 0.04 * crossLap);
          vec3 hatchTint = vec3(0.38, 0.22, 0.14);
          vec3 albedo = mix(baseAlloy, hatchTint, majorHatch * 0.42);

          vec3 lit = albedo * (0.36 + 0.58 * diff1 + 0.24 * diff2)
                   + vec3(0.96, 0.84, 0.72) * spec * (0.38 + 0.22 * microFeed)
                   + vec3(0.84, 0.40, 0.20) * fres * 0.24;

          gl_FragColor = vec4(lit, 1.0);
        }
      `
    });

    this.capQuadMesh = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), this.capPlaneMat);
    this.capQuadMesh.frustumCulled = false;
    this.capPlaneScene.add(this.capQuadMesh);
  }

  public isSinglePlaneCapActive(): boolean {
    return this.enabled && this.amount > 0.005 && this.type !== 'sector';
  }

  public setConfig(cfg: {
    enabled?: boolean;
    type?: CutawayType;
    amount?: number;
    keepInternals?: boolean;
    targetCylIndex?: number;
  }): void {
    if (cfg.enabled !== undefined) this.enabled = cfg.enabled;
    if (cfg.type !== undefined) this.type = cfg.type;
    if (cfg.amount !== undefined) this.amount = THREE.MathUtils.clamp(cfg.amount, 0, 1);
    if (cfg.keepInternals !== undefined) this.keepInternals = cfg.keepInternals;
    if (cfg.targetCylIndex !== undefined) {
      this.targetCylIndex = THREE.MathUtils.clamp(Math.round(cfg.targetCylIndex), 0, 8);
    }
    this.apply();
  }

  public apply(): void {
    const uniforms = this.engine.mats.sharedUniforms;
    this.clearStencilSceneProxies();

    if (!this.enabled || this.amount <= 0.005) {
      uniforms.cutRimEnabled.value = 0;
      this.ringMesh.visible = false;
      for (const mesh of this.engine.allMeshes) {
        this.engine.applyClippingToMesh(mesh, null, false, false);
      }
      return;
    }

    let planes: THREE.Plane[] = [this.planePrimary];
    let useIntersection = false;

    switch (this.type) {
      case 'frontBack': {
        const zCut = THREE.MathUtils.lerp(2.75, -2.05, this.amount);
        this.planePrimary.set(new THREE.Vector3(0, 0, -1), zCut);
        this.ringMesh.visible = true;
        this.ringMesh.position.set(0, 0, zCut);
        this.ringMesh.rotation.set(0, 0, 0);
        this.ringMesh.scale.setScalar(1);
        break;
      }
      case 'leftRight': {
        const xCut = THREE.MathUtils.lerp(5.85, -4.2, this.amount);
        this.planePrimary.set(new THREE.Vector3(-1, 0, 0), xCut);
        this.ringMesh.visible = true;
        this.ringMesh.position.set(xCut, 0, 0);
        this.ringMesh.rotation.set(0, Math.PI * 0.5, 0);
        this.ringMesh.scale.setScalar(0.65);
        break;
      }
      case 'topBottom': {
        const yCut = THREE.MathUtils.lerp(5.85, -4.2, this.amount);
        this.planePrimary.set(new THREE.Vector3(0, -1, 0), yCut);
        this.ringMesh.visible = true;
        this.ringMesh.position.set(0, yCut, 0);
        this.ringMesh.rotation.set(Math.PI * 0.5, 0, 0);
        this.ringMesh.scale.setScalar(0.65);
        break;
      }
      case 'sector': {
        useIntersection = true;
        const wedgeAngle = THREE.MathUtils.lerp(0.15, Math.PI * 0.78, this.amount);
        this.planePrimary.set(new THREE.Vector3(-1, 0, 0), 0.0);
        this.planeSecondary.set(
          new THREE.Vector3(Math.cos(wedgeAngle), Math.sin(wedgeAngle), 0),
          0.0
        );
        planes = [this.planePrimary, this.planeSecondary];
        this.ringMesh.visible = false;
        break;
      }
      case 'singleCyl': {
        const zCyl = THREE.MathUtils.lerp(1.38, -0.32, this.amount);
        this.planePrimary.set(new THREE.Vector3(0, 0, -1), zCyl);
        this.ringMesh.visible = false;
        break;
      }
      case 'crankcase': {
        const zCase = THREE.MathUtils.lerp(2.08, -0.48, this.amount);
        this.planePrimary.set(new THREE.Vector3(0, 0, -1), zCase);
        this.ringMesh.visible = false;
        break;
      }
    }

    uniforms.cutRimEnabled.value = useIntersection ? 0 : 1;
    uniforms.cutPlaneNormal.value.copy(this.planePrimary.normal);
    uniforms.cutPlaneConstant.value = this.planePrimary.constant;

    for (const mesh of this.engine.allMeshes) {
      const cat = mesh.userData.cuttableCat as CuttableCategory;
      let shouldClip = false;

      if (this.type === 'singleCyl') {
        const mCyl = mesh.userData.cylIndex as number | undefined;
        shouldClip =
          mCyl === this.targetCylIndex &&
          (cat === 'singleCyl0' || cat === 'cylinder' || cat === 'exterior');
      } else if (this.type === 'crankcase') {
        shouldClip = cat === 'crankcase';
      } else {
        if (cat === 'internal') {
          shouldClip = !this.keepInternals;
        } else {
          shouldClip = true;
        }
      }

      if (shouldClip) {
        this.engine.applyClippingToMesh(mesh, planes, useIntersection, true);
        if (!useIntersection && mesh.userData.stencilSolid === true) {
          let proxy = this.proxyPool.get(mesh);
          if (!proxy) {
            proxy = new THREE.Mesh(mesh.geometry, this.stencilBackMat);
            proxy.matrixAutoUpdate = false;
            proxy.frustumCulled = false;
            this.proxyPool.set(mesh, proxy);
          }
          this.stencilScene.add(proxy);
          this.activeStencilEntries.push({ src: mesh, proxy });
        }
      } else {
        this.engine.applyClippingToMesh(mesh, null, false, false);
      }
    }
  }

  /**
   * Executes the 3-pass WebGL2 Stencil Solid Cross-Hatched Section Cap directly onto the current render target.
   */
  public renderStencilCap(
    renderer: THREE.WebGLRenderer,
    camera: THREE.Camera,
    blueprintMode = false,
    lightPaper = false
  ): void {
    if (!this.isSinglePlaneCapActive() || this.activeStencilEntries.length === 0) return;

    camera.getWorldPosition(this.tmpCamPos);
    // Only cap when camera is on the cut/removed side of planePrimary (distanceToPoint < 0 for perspective)
    if (
      (camera as THREE.PerspectiveCamera).isPerspectiveCamera &&
      this.planePrimary.distanceToPoint(this.tmpCamPos) >= -0.02
    ) {
      return;
    }

    // Sync world transforms & visibility of active closed-solid clipped proxies
    // Also cull any mesh whose world bounding sphere doesn't even intersect planePrimary!
    let anyVisible = false;
    for (let i = 0; i < this.activeStencilEntries.length; i++) {
      const { src, proxy } = this.activeStencilEntries[i];
      const mat = src.material as THREE.Material;
      const isTranslucent = mat.transparent && mat.opacity < 0.85;
      let vis = this.isObjectChainVisible(src) && !isTranslucent;
      if (vis) {
        if (!src.geometry.boundingSphere) {
          src.geometry.computeBoundingSphere();
        }
        this.tmpWorldSphere.copy(src.geometry.boundingSphere!).applyMatrix4(src.matrixWorld);
        const planeDist = Math.abs(this.planePrimary.distanceToPoint(this.tmpWorldSphere.center));
        if (planeDist > this.tmpWorldSphere.radius + 0.01) {
          vis = false;
        }
      }
      proxy.visible = vis;
      if (vis) {
        anyVisible = true;
        proxy.matrix.copy(src.matrixWorld);
        proxy.matrixWorld.copy(src.matrixWorld);
      }
    }
    if (!anyVisible) return;

    // Position coplanar section cap quad facing toward `-planePrimary.normal` (the cut side)
    this.planePrimary.coplanarPoint(this.tmpCoplanar);
    this.tmpOutwardNormal.copy(this.planePrimary.normal).negate().normalize();
    this.capQuadMesh.position
      .copy(this.tmpCoplanar)
      .addScaledVector(this.tmpOutwardNormal, 0.0007);
    this.capQuadMesh.quaternion.setFromUnitVectors(this.unitZ, this.tmpOutwardNormal);
    this.capQuadMesh.updateMatrixWorld(true);

    // Orthonormal in-plane tangent axes for 45° ISO section hatching
    if (Math.abs(this.tmpOutwardNormal.y) < 0.9) {
      this.tmpTangentU.set(0, 1, 0).cross(this.tmpOutwardNormal).normalize();
    } else {
      this.tmpTangentU.set(0, 0, 1).cross(this.tmpOutwardNormal).normalize();
    }
    this.tmpTangentV.crossVectors(this.tmpOutwardNormal, this.tmpTangentU).normalize();

    this.capPlaneMat.uniforms.uTangentU.value.copy(this.tmpTangentU);
    this.capPlaneMat.uniforms.uTangentV.value.copy(this.tmpTangentV);
    this.capPlaneMat.uniforms.uOutwardNormal.value.copy(this.tmpOutwardNormal);
    this.capPlaneMat.uniforms.uCamPos.value.copy(this.tmpCamPos);
    this.capPlaneMat.uniforms.uBlueprintMode.value = blueprintMode ? 1 : 0;
    this.capPlaneMat.uniforms.uLightPaper.value = lightPaper ? 1 : 0;

    const prevAutoClear = renderer.autoClear;
    const prevShadowAuto = renderer.shadowMap.autoUpdate;
    renderer.autoClear = false;
    renderer.shadowMap.autoUpdate = false;

    renderer.clearStencil();

    // Pass 1: Back faces increment stencil
    for (let i = 0; i < this.activeStencilEntries.length; i++) {
      this.activeStencilEntries[i].proxy.material = this.stencilBackMat;
    }
    renderer.render(this.stencilScene, camera);

    // Pass 2: Front faces decrement stencil
    for (let i = 0; i < this.activeStencilEntries.length; i++) {
      this.activeStencilEntries[i].proxy.material = this.stencilFrontMat;
    }
    renderer.render(this.stencilScene, camera);

    // Pass 3: Coplanar solid cross-hatched section cap where stencil != 0 (also zeroes stencil!)
    renderer.render(this.capPlaneScene, camera);

    renderer.shadowMap.autoUpdate = prevShadowAuto;
    renderer.autoClear = prevAutoClear;
  }

  private isObjectChainVisible(obj: THREE.Object3D): boolean {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (!cur.visible) return false;
      cur = cur.parent;
    }
    return true;
  }

  private clearStencilSceneProxies(): void {
    for (const entry of this.activeStencilEntries) {
      this.stencilScene.remove(entry.proxy);
    }
    this.activeStencilEntries.length = 0;
  }

  public dispose(): void {
    this.clearStencilSceneProxies();
    this.ringMesh.geometry.dispose();
    (this.ringMesh.material as THREE.Material).dispose();
    this.capQuadMesh.geometry.dispose();
    this.capPlaneMat.dispose();
    this.stencilBackMat.dispose();
    this.stencilFrontMat.dispose();
  }
}
