import * as THREE from 'three';
import { CylinderKinematicState, EngineKinematicSnapshot } from '../types';
import { ENGINE_SPECS } from './constants';

/**
 * Four-Stroke In-Cylinder Gas & Streamline Visualization (Chapter 6)
 * ------------------------------------------------------------------
 * Strictly confined inside each cylinder's inner bore (R = 0.625 < 0.660 liner)
 * and intake/exhaust port runners so flames NEVER penetrate exterior metal walls.
 */

const GAS_VERTEX_SHADER = /* glsl */ `
  varying vec3 vLocalPos;
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    vLocalPos = position;
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const GAS_FRAGMENT_SHADER = /* glsl */ `
  uniform float uCycleDeg;
  uniform float uSpark;
  uniform float uTime;
  uniform float uOpacityScale;

  varying vec3 vLocalPos;
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  // Compact 3D procedural hash noise for turbulent combustion & intake swirl
  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  float noise3D(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash31(i + vec3(0,0,0)), hash31(i + vec3(1,0,0)), f.x),
          mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x),
          mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y),
      f.z
    );
  }

  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.55;
    for (int i = 0; i < 3; i++) {
      v += a * noise3D(p);
      p = p * 2.05 + vec3(1.7, 9.2, 3.4);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    // Soft Fresnel volume edge fade (clamp > 0.0005 to prevent HalfFloat pow(0, x) NaN in HDR bloom!)
    float ndv = abs(dot(normalize(vNormalView), normalize(vViewDir)));
    float volumeMask = pow(clamp(ndv, 0.0005, 1.0), 0.72);
    float topBottomSoft = smoothstep(0.0, 0.10, vUv.y) * (1.0 - 0.15 * smoothstep(0.92, 1.0, vUv.y));

    vec3 swirlCoord = vec3(vLocalPos.x * 4.2, vUv.y * 4.5 - uTime * 2.4, vLocalPos.z * 4.2);
    float turb = fbm(swirlCoord);

    vec3 color = vec3(0.0);
    float alpha = 0.0;

    if (uCycleDeg >= 360.0 && uCycleDeg < 540.0) {
      // INTAKE STROKE: Cool translucent azure-blue air-fuel streamlines flowing down from +X intake side
      float p = (uCycleDeg - 360.0) / 180.0;
      float stream = fbm(vec3(vLocalPos.x * 5.0 - p * 3.0, vUv.y * 6.5 + p * 7.0, vLocalPos.z * 5.0));
      float intakeBias = smoothstep(-0.6, 0.55, vLocalPos.x) * 0.45 + 0.55;
      color = mix(vec3(0.09, 0.46, 0.92), vec3(0.40, 0.82, 1.0), stream);
      alpha = (0.16 + 0.28 * stream) * sin(p * 3.14159) * intakeBias + 0.10 * p;
    } else if (uCycleDeg >= 540.0) {
      // COMPRESSION STROKE: Volume shrinks; gas densifies and warms from cyan-blue to amber-cyan pre-charge
      float p = (uCycleDeg - 540.0) / 180.0;
      vec3 coolCharge = vec3(0.14, 0.58, 0.96);
      vec3 denseWarm = vec3(0.55, 0.68, 0.88);
      vec3 preIgnite = vec3(0.88, 0.62, 0.28);
      color = mix(coolCharge, denseWarm, smoothstep(0.0, 0.75, p));
      color = mix(color, preIgnite, smoothstep(0.78, 1.0, p) * 0.65);
      alpha = 0.18 + 0.34 * p + 0.12 * turb;
    } else if (uCycleDeg < 180.0) {
      // POWER STROKE: Spark flash near top front/rear plugs -> expanding golden-orange to crimson flame front
      float p = uCycleDeg / 180.0;
      // Flame front expands radially & downward from top combustion dome (vUv.y = 1.0) during first 45°
      float expandRadius = smoothstep(0.0, 0.26, p);
      float distFromSpark = (1.0 - vUv.y) * 0.85 + length(vLocalPos.xz) * 0.35;
      float flameFront = 1.0 - smoothstep(expandRadius * 0.75, expandRadius + 0.22, distFromSpark - turb * 0.18);

      vec3 coreGold = vec3(1.45, 0.96, 0.38);
      vec3 midOrange = vec3(1.18, 0.44, 0.08);
      vec3 lateEmber = vec3(0.72, 0.20, 0.07);

      vec3 burnCol = mix(coreGold, midOrange, smoothstep(0.04, 0.42, p) + (1.0 - turb) * 0.25);
      burnCol = mix(burnCol, lateEmber, smoothstep(0.45, 0.96, p));

      // Dual spark plug white-cyan ignition flash near front/rear upper dome
      float plugProx = smoothstep(0.55, 1.0, vUv.y) * smoothstep(0.18, 0.58, abs(vLocalPos.z));
      burnCol += vec3(1.1, 1.25, 1.6) * uSpark * (0.45 + 0.85 * plugProx);

      color = burnCol;
      alpha = (0.58 * (1.0 - 0.56 * p) * flameFront + 0.22 * uSpark) * (0.72 + 0.38 * turb);
    } else {
      // EXHAUST STROKE (180..360): Residual orange-red cools into grey-white exhaust sweeping out toward -X valve
      float p = (uCycleDeg - 180.0) / 180.0;
      float sweep = fbm(vec3(vLocalPos.x * 4.5 + p * 3.5, vUv.y * 5.5 - p * 6.5, vLocalPos.z * 4.5));
      vec3 hotResidual = vec3(0.66, 0.24, 0.10);
      vec3 ashSmoke = vec3(0.58, 0.60, 0.64);
      color = mix(hotResidual, ashSmoke, smoothstep(0.0, 0.62, p));
      float exhaustFlowBias = smoothstep(0.55, -0.55, vLocalPos.x) * 0.35 + 0.65;
      alpha = (0.34 * (1.0 - 0.72 * p) * (0.65 + 0.45 * sweep)) * exhaustFlowBias;
    }

    alpha *= volumeMask * topBottomSoft * uOpacityScale;
    if (alpha < 0.008) discard;
    gl_FragColor = vec4(color, clamp(alpha, 0.0, 0.86));
  }
`;

interface CylinderCombustionNode {
  root: THREE.Group;
  chamberMesh: THREE.Mesh;
  chamberMat: THREE.ShaderMaterial;
  sparkCoreFront: THREE.Mesh;
  sparkCoreRear: THREE.Mesh;
  sparkMat: THREE.MeshBasicMaterial;
  intakeParticles: THREE.Points;
  intakePartMat: THREE.PointsMaterial;
  intakePositions: Float32Array;
  exhaustParticles: THREE.Points;
  exhaustPartMat: THREE.PointsMaterial;
  exhaustPositions: Float32Array;
}

export class CombustionFXSystem {
  public enabled = true;
  public suppressed = false;
  public frontSparkEnabled = true; // Controlled by Left Magneto (L)
  public rearSparkEnabled = true;  // Controlled by Right Magneto (R)
  public misfireCylinders = new Set<number>(); // 0..8 cylinder index fault simulation!
  private readonly nodes: CylinderCombustionNode[] = [];
  private readonly sharedChamberGeom: THREE.CylinderGeometry;
  private readonly sharedSparkGeom: THREE.SphereGeometry;
  private readonly particleTex: THREE.CanvasTexture;
  private elapsed = 0;

  constructor(cylinderGroups: THREE.Group[]) {
    // Unit cylinder from y = 0 to y = 1 strictly inside R = 0.585 (< 0.620 honed liner bore!)
    this.sharedChamberGeom = new THREE.CylinderGeometry(0.56, 0.585, 1.0, 28, 4, false);
    this.sharedChamberGeom.translate(0, 0.5, 0);

    this.sharedSparkGeom = new THREE.SphereGeometry(0.048, 10, 10);
    this.particleTex = this.createSoftParticleTexture();

    for (let i = 0; i < cylinderGroups.length; i++) {
      const node = this.createCylinderFXNode();
      cylinderGroups[i].add(node.root);
      this.nodes.push(node);
    }
  }

  private createSoftParticleTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }

  private createCylinderFXNode(): CylinderCombustionNode {
    const root = new THREE.Group();
    root.name = 'CombustionFX';

    const chamberMat = new THREE.ShaderMaterial({
      vertexShader: GAS_VERTEX_SHADER,
      fragmentShader: GAS_FRAGMENT_SHADER,
      uniforms: {
        uCycleDeg: { value: 0 },
        uSpark: { value: 0 },
        uTime: { value: 0 },
        uOpacityScale: { value: 1.0 }
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      side: THREE.FrontSide
    });

    const chamberMesh = new THREE.Mesh(this.sharedChamberGeom, chamberMat);
    chamberMesh.renderOrder = 14;
    chamberMesh.raycast = () => {}; // Never block mechanical part picking
    root.add(chamberMesh);

    // Front & rear spark plug electrode flash cores strictly inside dome (y = 3.90, z = ±0.48)
    const sparkMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xd8f0ff),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const sparkCoreFront = new THREE.Mesh(this.sharedSparkGeom, sparkMat);
    sparkCoreFront.position.set(0, 3.90, 0.46);
    sparkCoreFront.renderOrder = 16;
    sparkCoreFront.raycast = () => {};

    const sparkCoreRear = new THREE.Mesh(this.sharedSparkGeom, sparkMat);
    sparkCoreRear.position.set(0, 3.90, -0.46);
    sparkCoreRear.renderOrder = 16;
    sparkCoreRear.raycast = () => {};

    root.add(sparkCoreFront, sparkCoreRear);

    // Intake streamline particles (28 particles flowing along intake port elbow into +X valve)
    const pCount = 28;
    const intakePositions = new Float32Array(pCount * 3);
    const intakeGeom = new THREE.BufferGeometry();
    intakeGeom.setAttribute('position', new THREE.BufferAttribute(intakePositions, 3));
    const intakePartMat = new THREE.PointsMaterial({
      size: 0.13,
      map: this.particleTex,
      color: new THREE.Color(0x4bc2ff),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const intakeParticles = new THREE.Points(intakeGeom, intakePartMat);
    intakeParticles.renderOrder = 15;
    intakeParticles.raycast = () => {};
    root.add(intakeParticles);

    // Exhaust streamline particles (28 particles venting out from -X exhaust valve into exhaust port)
    const exhaustPositions = new Float32Array(pCount * 3);
    const exhaustGeom = new THREE.BufferGeometry();
    exhaustGeom.setAttribute('position', new THREE.BufferAttribute(exhaustPositions, 3));
    const exhaustPartMat = new THREE.PointsMaterial({
      size: 0.15,
      map: this.particleTex,
      color: new THREE.Color(0xff944d),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.NormalBlending
    });
    const exhaustParticles = new THREE.Points(exhaustGeom, exhaustPartMat);
    exhaustParticles.renderOrder = 15;
    exhaustParticles.raycast = () => {};
    root.add(exhaustParticles);

    return {
      root,
      chamberMesh,
      chamberMat,
      sparkCoreFront,
      sparkCoreRear,
      sparkMat,
      intakeParticles,
      intakePartMat,
      intakePositions,
      exhaustParticles,
      exhaustPartMat,
      exhaustPositions
    };
  }

  public update(
    snapshot: EngineKinematicSnapshot,
    dt: number,
    explosionProgress: number
  ): void {
    this.elapsed += dt;
    // Fade out combustion FX gently when engine is deeply exploded (> 35%)
    const explodeFade = 1.0 - THREE.MathUtils.smoothstep(explosionProgress, 0.08, 0.38);
    const masterVisible = this.enabled && !this.suppressed && explodeFade > 0.01;

    for (let i = 0; i < this.nodes.length; i++) {
      const node = this.nodes[i];
      node.root.visible = masterVisible;
      if (!masterVisible) continue;

      const cyl: CylinderKinematicState = snapshot.cylinders[i];
      const hasSparkSource = this.frontSparkEnabled || this.rearSparkEnabled;
      const isMisfiring = this.misfireCylinders.has(i) || !hasSparkSource;
      const singleMagScale = this.frontSparkEnabled && this.rearSparkEnabled ? 1.0 : 0.86;

      const crownY = cyl.wristPinDist + ENGINE_SPECS.pistonCrownOffset + 0.01;
      const ceilingY = ENGINE_SPECS.combustionDomeTop - 0.02;
      const gasHeight = Math.max(0.14, ceilingY - crownY);

      node.chamberMesh.position.set(0, crownY, 0);
      node.chamberMesh.scale.set(1, gasHeight, 1);

      // If misfiring during Power/Exhaust (0..360), render unburned cool compressed charge instead of golden flame!
      const effectiveCycleDeg =
        isMisfiring && cyl.cycleDeg < 360.0 ? 540.0 + (180.0 - Math.min(180.0, cyl.cycleDeg)) : cyl.cycleDeg;
      const effectiveSpark = isMisfiring ? 0.0 : cyl.sparkIntensity * singleMagScale;

      node.chamberMat.uniforms.uCycleDeg.value = effectiveCycleDeg;
      node.chamberMat.uniforms.uSpark.value = effectiveSpark;
      node.chamberMat.uniforms.uTime.value = this.elapsed;
      node.chamberMat.uniforms.uOpacityScale.value =
        explodeFade * (isMisfiring && cyl.cycleDeg < 360 ? 0.45 : singleMagScale);

      // Dual-redundancy front (Left Mag) & rear (Right Mag) spark flash cores!
      if (effectiveSpark > 0.02) {
        node.sparkCoreFront.visible = this.frontSparkEnabled;
        node.sparkCoreRear.visible = this.rearSparkEnabled;
        const s = 0.65 + effectiveSpark * 1.45;
        node.sparkCoreFront.scale.setScalar(s);
        node.sparkCoreRear.scale.setScalar(s);
        node.sparkMat.opacity = effectiveSpark * 0.95 * explodeFade;
      } else {
        node.sparkCoreFront.visible = false;
        node.sparkCoreRear.visible = false;
      }

      // Intake streamline flow (360..540) strictly along rear intake runner -> +X valve -> cylinder bore
      if (cyl.intakeLift > 0.04) {
        node.intakeParticles.visible = true;
        node.intakePartMat.opacity = Math.min(0.75, cyl.intakeLift * 0.78) * explodeFade;
        const count = node.intakePositions.length / 3;
        const flowPhase = (cyl.cycleDeg - 350) / 215;
        for (let k = 0; k < count; k++) {
          const t = ((k / count) + flowPhase * 2.1 + this.elapsed * 0.6) % 1.0;
          // Path: rear intake port (x=0.42, y=4.18, z=-0.68) -> valve throat (x=0.33, y=3.92, z=-0.06) -> bore swirl (y -> crownY)
          let px: number, py: number, pz: number;
          if (t < 0.45) {
            const u = t / 0.45;
            px = THREE.MathUtils.lerp(0.46, 0.34, u);
            py = THREE.MathUtils.lerp(4.22, 3.92, u);
            pz = THREE.MathUtils.lerp(-0.72, -0.05, u);
          } else {
            const u = (t - 0.45) / 0.55;
            const swirlAng = u * 4.2 + k * 0.45;
            const rad = 0.34 + 0.14 * u;
            px = Math.cos(swirlAng) * rad;
            pz = Math.sin(swirlAng) * rad;
            py = THREE.MathUtils.lerp(3.88, crownY + 0.12, u);
          }
          node.intakePositions[k * 3] = px;
          node.intakePositions[k * 3 + 1] = py;
          node.intakePositions[k * 3 + 2] = pz;
        }
        (node.intakeParticles.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      } else {
        node.intakeParticles.visible = false;
      }

      // Exhaust streamline flow (160..370) strictly from bore -> -X exhaust valve -> rear exhaust port
      if (cyl.exhaustLift > 0.04) {
        node.exhaustParticles.visible = true;
        const coolFactor = isMisfiring ? 1.0 : THREE.MathUtils.clamp((cyl.cycleDeg - 170) / 185, 0, 1);
        node.exhaustPartMat.color.setRGB(
          THREE.MathUtils.lerp(1.0, 0.72, coolFactor),
          THREE.MathUtils.lerp(0.48, 0.72, coolFactor),
          THREE.MathUtils.lerp(0.18, 0.75, coolFactor)
        );
        node.exhaustPartMat.opacity = Math.min(0.68, cyl.exhaustLift * 0.72) * explodeFade;

        const count = node.exhaustPositions.length / 3;
        const flowPhase = Math.max(0, cyl.cycleDeg - 155) / 215;
        for (let k = 0; k < count; k++) {
          const t = ((k / count) + flowPhase * 2.2 + this.elapsed * 0.7) % 1.0;
          let px: number, py: number, pz: number;
          if (t < 0.48) {
            const u = t / 0.48;
            const ang = (1 - u) * 2.5 + k * 0.5;
            px = THREE.MathUtils.lerp(Math.cos(ang) * 0.36, -0.34, u);
            pz = THREE.MathUtils.lerp(Math.sin(ang) * 0.36, -0.06, u);
            py = THREE.MathUtils.lerp(crownY + 0.14, 3.92, u);
          } else {
            const u = (t - 0.48) / 0.52;
            px = THREE.MathUtils.lerp(-0.34, -0.48, u);
            py = THREE.MathUtils.lerp(3.92, 4.18, u);
            pz = THREE.MathUtils.lerp(-0.06, -0.76, u);
          }
          node.exhaustPositions[k * 3] = px;
          node.exhaustPositions[k * 3 + 1] = py;
          node.exhaustPositions[k * 3 + 2] = pz;
        }
        (node.exhaustParticles.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      } else {
        node.exhaustParticles.visible = false;
      }
    }
  }

  public dispose(): void {
    this.sharedChamberGeom.dispose();
    this.sharedSparkGeom.dispose();
    this.particleTex.dispose();
    for (const n of this.nodes) {
      n.chamberMat.dispose();
      n.sparkMat.dispose();
      n.intakePartMat.dispose();
      n.exhaustPartMat.dispose();
      n.intakeParticles.geometry.dispose();
      n.exhaustParticles.geometry.dispose();
    }
  }
}
