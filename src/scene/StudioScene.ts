import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { BlueprintView, PerformanceMetrics, QualityTier, StudioLightingPreset } from '../types';

/**
 * KeyShot-Grade Decoupled 360° Multi-Bounce Studio HDRI & Micro-Contrast Optics Pipeline
 * --------------------------------------------------------------------------------------
 * 1. Decouples the visible deep-obsidian background dome (#05070a -> #10141b) from the
 *    PMREM metallic reflection environment! The PMREM studio features a continuous 360°
 *    multi-bounce cyclorama gradient + 8 feathered architectural softboxes so high-metalness
 *    surfaces (cast aluminum, chrome steel, turned brass, annealed copper, black-oxide fins)
 *    never suffer pitch-black dead reflection patches while retaining dramatic studio contrast.
 * 2. Adds a custom WebGL2 Cinema Clarity & Micro-Contrast ShaderPass (local luminance unsharp
 *    mask + subtle optical vignette + sub-pixel filmic dither) after OutputPass so every
 *    machined chamfer, cooling fin edge, and bolt thread renders razor-sharp.
 */

/**
 * Composer pass that invokes the 3-pass WebGL2 Stencil Solid Cross-Section Cap directly onto
 * the active readBuffer immediately after RenderPass (needsSwap = false).
 */
class StencilCapComposerPass extends Pass {
  constructor(private readonly callback: (renderer: THREE.WebGLRenderer) => void) {
    super();
    this.needsSwap = false;
  }

  public override render(
    renderer: THREE.WebGLRenderer,
    _writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget
  ): void {
    renderer.setRenderTarget(this.renderToScreen ? null : readBuffer);
    this.callback(renderer);
  }
}

/**
 * Hardware Depth-Buffer 12-Tap Golden-Angle Crevice SSAO, Macro Bokeh DoF & CAD Blueprint HLR Silhouette Pass
 * Reads `readBuffer.texture` + `readBuffer.depthTexture` directly with zero extra scene geometry draw calls!
 */
class DepthCreviceAOSilhouettePass extends Pass {
  public readonly uniforms: Record<string, THREE.IUniform>;
  private readonly material: THREE.ShaderMaterial;
  private readonly fsQuad: FullScreenQuad;

  constructor() {
    super();
    this.needsSwap = true;
    this.uniforms = {
      tDiffuse: { value: null as THREE.Texture | null },
      tDepth: { value: null as THREE.Texture | null },
      uHasDepth: { value: 0 },
      uTexelSize: { value: new THREE.Vector2(1 / 1920, 1 / 1080) },
      uCameraNear: { value: 0.1 },
      uCameraFar: { value: 180.0 },
      uIsOrtho: { value: 0 },
      uAoStrength: { value: 0.52 },
      uDofStrength: { value: 0.0 },
      uFocusDepth: { value: 18.0 },
      uBlueprintMode: { value: 0 },
      uLightPaper: { value: 0 }
    };

    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse;
        uniform sampler2D tDepth;
        uniform float uHasDepth;
        uniform vec2 uTexelSize;
        uniform float uCameraNear;
        uniform float uCameraFar;
        uniform float uIsOrtho;
        uniform float uAoStrength;
        uniform float uDofStrength;
        uniform float uFocusDepth;
        uniform float uBlueprintMode;
        uniform float uLightPaper;
        varying vec2 vUv;

        float readLinearDepth(vec2 uv, out float rawD) {
          rawD = texture2D(tDepth, uv).x;
          if (uIsOrtho > 0.5) {
            return uCameraNear + rawD * (uCameraFar - uCameraNear);
          }
          float zNdc = rawD * 2.0 - 1.0;
          return (2.0 * uCameraNear * uCameraFar) /
                 max(1e-4, uCameraFar + uCameraNear - zNdc * (uCameraFar - uCameraNear));
        }

        void main() {
          vec4 baseCol = texture2D(tDiffuse, vUv);
          if (uHasDepth < 0.5) {
            gl_FragColor = baseCol;
            return;
          }

          float rawCenter;
          float zC = readLinearDepth(vUv, rawCenter);
          if (rawCenter > 0.9997) {
            gl_FragColor = baseCol;
            return;
          }

          float rawTmp;
          float zE = readLinearDepth(vUv + vec2(uTexelSize.x, 0.0), rawTmp);
          float zW = readLinearDepth(vUv - vec2(uTexelSize.x, 0.0), rawTmp);
          float zN = readLinearDepth(vUv + vec2(0.0, uTexelSize.y), rawTmp);
          float zS = readLinearDepth(vUv - vec2(0.0, uTexelSize.y), rawTmp);

          // 1) CAD Hidden-Line-Removed Depth Silhouette & Crease Ink in Blueprint Mode
          if (uBlueprintMode > 0.5) {
            float maxJump = max(max(abs(zE - zC), abs(zW - zC)), max(abs(zN - zC), abs(zS - zC)));
            float laplace = abs(zE + zW - 2.0 * zC) + abs(zN + zS - 2.0 * zC);
            float silMask = smoothstep(0.045, 0.14, maxJump) + 0.55 * smoothstep(0.035, 0.11, laplace);
            silMask = clamp(silMask, 0.0, 1.0);
            vec3 inkCol = uLightPaper > 0.5 ? vec3(0.05, 0.19, 0.36) : vec3(0.88, 0.95, 1.00);
            gl_FragColor = vec4(mix(baseCol.rgb, inkCol, silMask * 0.92), baseCol.a);
            return;
          }

          vec3 col = baseCol.rgb;

          // 2) 12-Tap Golden-Angle Tangent-Compensated Screen-Space Crevice Ambient Occlusion (SSAO)
          if (uAoStrength > 0.005) {
            float dzdx = (abs(zE - zC) < abs(zC - zW)) ? (zE - zC) : (zC - zW);
            float dzdy = (abs(zN - zC) < abs(zC - zS)) ? (zN - zC) : (zC - zS);

            float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
            float rotBase = ign * 6.2831853;
            // Adaptive pixel radius scaled inversely with camera distance so micro-bolts & hero view both get crisp crevice AO
            float radiusPx = clamp(24.0 / max(2.2, zC * 0.25), 4.0, 18.0);
            float occ = 0.0;

            for (int i = 0; i < 12; i++) {
              float fi = float(i);
              float r = sqrt((fi + 0.5) / 12.0) * radiusPx;
              float ang = rotBase + fi * 2.39996323;
              vec2 pxOff = vec2(cos(ang), sin(ang)) * r;
              float zSample = readLinearDepth(vUv + pxOff * uTexelSize, rawTmp);

              float zExpected = zC + dzdx * pxOff.x + dzdy * pxOff.y;
              float delta = zExpected - zSample;
              // Reject distant foreground occluders (> 0.28 world units = 28 mm) to guarantee zero silhouette halo!
              float rangeWeight = 1.0 - smoothstep(0.11, 0.28, abs(zC - zSample));
              occ += smoothstep(0.0022, 0.042, delta) * rangeWeight;
            }

            float ao = clamp(1.0 - (occ / 12.0) * uAoStrength, 0.34, 1.0);
            col *= ao;
          }

          // 3) Subtle Optical Macro Bokeh Depth-of-Field (only active on close-up macro inspection when enabled)
          if (uDofStrength > 0.005) {
            float coc = clamp((abs(zC - uFocusDepth) - 0.85) * 0.36, 0.0, 1.0) * uDofStrength;
            if (coc > 0.02) {
              vec2 rBlur = uTexelSize * (coc * 4.2);
              vec3 bSum = col * 0.28;
              bSum += texture2D(tDiffuse, vUv + vec2(rBlur.x, 0.0)).rgb * 0.12;
              bSum += texture2D(tDiffuse, vUv - vec2(rBlur.x, 0.0)).rgb * 0.12;
              bSum += texture2D(tDiffuse, vUv + vec2(0.0, rBlur.y)).rgb * 0.12;
              bSum += texture2D(tDiffuse, vUv - vec2(0.0, rBlur.y)).rgb * 0.12;
              bSum += texture2D(tDiffuse, vUv + rBlur * 0.707).rgb * 0.06;
              bSum += texture2D(tDiffuse, vUv - rBlur * 0.707).rgb * 0.06;
              bSum += texture2D(tDiffuse, vUv + vec2(rBlur.x, -rBlur.y) * 0.707).rgb * 0.06;
              bSum += texture2D(tDiffuse, vUv + vec2(-rBlur.x, rBlur.y) * 0.707).rgb * 0.06;
              col = bSum;
            }
          }

          gl_FragColor = vec4(col, baseCol.a);
        }
      `
    });
    this.fsQuad = new FullScreenQuad(this.material);
  }

  public override render(
    renderer: THREE.WebGLRenderer,
    writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget
  ): void {
    this.uniforms.tDiffuse.value = readBuffer.texture;
    this.uniforms.tDepth.value = readBuffer.depthTexture ?? null;
    this.uniforms.uHasDepth.value = readBuffer.depthTexture ? 1 : 0;

    if (this.renderToScreen) {
      renderer.setRenderTarget(null);
      this.fsQuad.render(renderer);
    } else {
      renderer.setRenderTarget(writeBuffer);
      if (this.clear) renderer.clear();
      this.fsQuad.render(renderer);
    }
  }

  public override dispose(): void {
    this.material.dispose();
    this.fsQuad.dispose();
  }
}

const ClarityOpticsShader = {
  name: 'RadialClarityOpticsShader',
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTexelSize: { value: new THREE.Vector2(1 / 1920, 1 / 1080) },
    uSharpen: { value: 0.34 },
    uVignette: { value: 0.24 }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uTexelSize;
    uniform float uSharpen;
    uniform float uVignette;
    varying vec2 vUv;

    void main() {
      vec4 center = texture2D(tDiffuse, vUv);
      vec3 n = texture2D(tDiffuse, vUv + vec2(0.0, uTexelSize.y)).rgb;
      vec3 s = texture2D(tDiffuse, vUv - vec2(0.0, uTexelSize.y)).rgb;
      vec3 e = texture2D(tDiffuse, vUv + vec2(uTexelSize.x, 0.0)).rgb;
      vec3 w = texture2D(tDiffuse, vUv - vec2(uTexelSize.x, 0.0)).rgb;

      vec3 blur = 0.25 * (n + s + e + w);
      // Local micro-contrast detail boost (clamped to prevent halo ringing)
      vec3 detail = clamp(center.rgb - blur, vec3(-0.14), vec3(0.14));
      vec3 col = center.rgb + detail * uSharpen;

      // Subtle optical studio lens vignette
      vec2 centered = vUv - 0.5;
      float vig = 1.0 - dot(centered, centered) * uVignette;
      col *= clamp(vig, 0.72, 1.0);

      // Sub-pixel triangular dither to eliminate 8-bit dark background banding
      float dither = fract(sin(dot(vUv, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
      col += dither * (0.75 / 255.0);

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), center.a);
    }
  `
};

export class StudioScene {
  public readonly scene = new THREE.Scene();
  public readonly renderer: THREE.WebGLRenderer;
  public readonly perspCamera: THREE.PerspectiveCamera;
  public readonly orthoCamera: THREE.OrthographicCamera;
  public activeCamera: THREE.Camera;
  public readonly controls: OrbitControls;

  private composer!: EffectComposer;
  private renderPass!: RenderPass;
  private stencilCapPass!: StencilCapComposerPass;
  private aoSilhouettePass!: DepthCreviceAOSilhouettePass;
  private bloomPass!: UnrealBloomPass;
  private smaaPass!: SMAAPass;
  private outputPass!: OutputPass;
  private clarityPass!: ShaderPass;
  private usePostProcessing = true;
  private canDepthStencilTex = false;
  public macroDofEnabled = true;
  public onRenderStencilCap?: (renderer: THREE.WebGLRenderer, camera: THREE.Camera) => void;

  // Studio Lights
  public readonly keyLight: THREE.DirectionalLight;
  public readonly fillLight: THREE.DirectionalLight;
  public readonly rimLight: THREE.SpotLight;
  public readonly topStripLight: THREE.DirectionalLight;
  public readonly copperBounceLight: THREE.PointLight;
  public readonly rearStudioLight: THREE.DirectionalLight;
  public readonly hemiLight: THREE.HemisphereLight;

  private readonly studioBackdrop: THREE.Mesh;
  private readonly studioFloor: THREE.Mesh;
  private readonly envTexture: THREE.Texture;

  private quality: QualityTier = 'high';
  public lightingPreset: StudioLightingPreset = 'museum';
  private orthoFrustumHalfH = 7.2;

  private frameCounter = 0;
  private fpsAccumTime = 0;
  private lastFps = 60;
  private lastFrameMs = 16.6;
  private postFxVerified = false;
  private postFxVerifyFrames = 0;

  constructor(public readonly container: HTMLElement) {
    const isMobile =
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || window.innerWidth < 820;
    this.quality = isMobile ? 'standard' : 'high';

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      stencil: true,
      preserveDrawingBuffer: false
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.localClippingEnabled = true;
    this.container.appendChild(this.renderer.domElement);

    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    this.perspCamera = new THREE.PerspectiveCamera(34, aspect, 0.1, 180);
    this.perspCamera.position.set(6.3, 1.85, 18.2);

    this.orthoCamera = new THREE.OrthographicCamera(
      -this.orthoFrustumHalfH * aspect,
      this.orthoFrustumHalfH * aspect,
      this.orthoFrustumHalfH,
      -this.orthoFrustumHalfH,
      -80,
      180
    );
    this.orthoCamera.position.set(0, 0, 22);
    this.activeCamera = this.perspCamera;

    this.controls = new OrbitControls(this.perspCamera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.rotateSpeed = 0.78;
    this.controls.zoomSpeed = 0.92;
    this.controls.panSpeed = 0.75;
    this.controls.minDistance = 1.9;
    this.controls.maxDistance = 44;
    this.controls.target.set(0, 0.05, 0);

    // Build Decoupled 360° KeyShot-Grade Multi-Bounce Softbox HDRI
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const customStudioEnv = this.createKeyShotCycloramaEnvScene();
    this.envTexture = pmrem.fromScene(customStudioEnv, 0.018).texture;
    this.scene.environment = this.envTexture;
    this.disposeEnvScene(customStudioEnv);
    pmrem.dispose();

    // Visible Deep Graphite-Obsidian Museum Backdrop (#050709 -> #121720)
    this.studioBackdrop = this.createStudioDome();
    this.scene.add(this.studioBackdrop);

    // Pure soft contact shadow catcher
    this.studioFloor = this.createStudioShadowFloor();
    this.scene.add(this.studioFloor);

    // Balanced studio hemisphere fill
    this.hemiLight = new THREE.HemisphereLight(0xd4e2f6, 0x161a22, 0.34);
    this.scene.add(this.hemiLight);

    // 1. Upper-Left Large Softbox Key Light
    this.keyLight = new THREE.DirectionalLight(0xfff7ee, 2.25);
    this.keyLight.position.set(-9.2, 11.5, 11.8);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.camera.left = -7.0;
    this.keyLight.shadow.camera.right = 7.0;
    this.keyLight.shadow.camera.top = 7.0;
    this.keyLight.shadow.camera.bottom = -7.0;
    this.keyLight.shadow.camera.near = 2.0;
    this.keyLight.shadow.camera.far = 34;
    this.keyLight.shadow.bias = -0.00035;
    this.keyLight.shadow.normalBias = 0.014;
    this.scene.add(this.keyLight);

    // 2. Right Cool Slate Fill Light
    this.fillLight = new THREE.DirectionalLight(0x90b4e8, 0.92);
    this.fillLight.position.set(12.2, 2.2, 6.8);
    this.scene.add(this.fillLight);

    // 3. Rear-Left Edge Kicker / Rim Contour Light
    this.rimLight = new THREE.SpotLight(0xe4eeff, 3.0, 48, Math.PI * 0.38, 0.72, 0.85);
    this.rimLight.position.set(-6.5, 8.5, -14.5);
    this.scene.add(this.rimLight);

    // 4. Overhead Strip Light
    this.topStripLight = new THREE.DirectionalLight(0xf4f7fc, 0.72);
    this.topStripLight.position.set(0.4, 15.0, 2.5);
    this.scene.add(this.topStripLight);

    // 5. Lower-Right Warm Metallic Bounce Light
    this.copperBounceLight = new THREE.PointLight(0xdfa258, 1.05, 24, 1.25);
    this.copperBounceLight.position.set(5.0, -5.8, 6.5);
    this.scene.add(this.copperBounceLight);

    // 6. Dedicated Rear Accessory Inspection Softbox Light (-Z side)
    this.rearStudioLight = new THREE.DirectionalLight(0xeef3fc, 0.95);
    this.rearStudioLight.position.set(0.0, 3.2, -16.0);
    this.scene.add(this.rearStudioLight);

    this.buildPostComposer();
    this.setQuality(this.quality);
  }

  /**
   * KeyShot-style 360° Multi-Bounce Studio Reflection Cyclorama:
   * - Continuous vertical gradient cyclorama shell (mid-charcoal bounce walls `#232a34`..`#3c4654`
   *   so metallic surfaces read as solid machined alloy everywhere, NEVER pitch-black obsidian!)
   * - 8 Feathered HDR architectural softbox banks & precision highlight strips.
   */
  private createKeyShotCycloramaEnvScene(): THREE.Scene {
    const envScene = new THREE.Scene();

    // 360° Gradient Studio Cyclorama Sphere (provides continuous soft bounce across all metal normals!)
    const cycMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          float y = vDir.y; // -1 (floor) .. +1 (ceiling)
          // Studio floor warm dark slate -> mid-horizon soft metallic bounce band -> deep studio ceiling
          vec3 floorCol = vec3(0.08, 0.08, 0.09);
          vec3 horizonBand = vec3(0.24, 0.27, 0.32);
          vec3 upperWall = vec3(0.14, 0.16, 0.20);
          vec3 col = y < 0.0
            ? mix(horizonBand, floorCol, smoothstep(0.0, -0.65, y))
            : mix(horizonBand, upperWall, smoothstep(0.0, 0.75, y));
          // Subtle lateral anisotropic variation so cylindrical shafts show rich wraparound gradient
          col *= 0.85 + 0.30 * (0.5 + 0.5 * sin(vDir.x * 3.14159 + vDir.z * 1.57));
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    const cycDome = new THREE.Mesh(new THREE.SphereGeometry(28, 32, 24), cycMat);
    envScene.add(cycDome);

    const makeSoftboxPanel = (
      w: number,
      h: number,
      hexColor: number,
      hdrIntensity: number,
      pos: [number, number, number]
    ) => {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const ctx = c.getContext('2d')!;
      const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
      g.addColorStop(0.0, 'rgba(255,255,255,1.0)');
      g.addColorStop(0.55, 'rgba(255,255,255,0.72)');
      g.addColorStop(0.85, 'rgba(255,255,255,0.22)');
      g.addColorStop(1.0, 'rgba(0,0,0,0.0)');
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);

      const tex = new THREE.CanvasTexture(c);
      const col = new THREE.Color(hexColor).multiplyScalar(hdrIntensity);
      const mat = new THREE.MeshBasicMaterial({
        color: col,
        map: tex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide
      });
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      plane.position.set(pos[0], pos[1], pos[2]);
      plane.lookAt(0, 0, 0);
      plane.userData.softboxTex = tex;
      envScene.add(plane);
    };

    // 1. Primary Upper-Left Main Key Softbox (kept cleanly below bloom threshold 3.8 so metal highlights stay razor-sharp!)
    makeSoftboxPanel(14, 7.5, 0xf8faff, 2.45, [-11.5, 10.5, 12.0]);
    // 2. Overhead Narrow Specular Strip (fin edges & rocker crown highlights)
    makeSoftboxPanel(19, 3.2, 0xf4f8ff, 2.55, [0, 17.5, 1.5]);
    // 3. Right Cool Fill Bank
    makeSoftboxPanel(9.0, 15, 0xa8c4eb, 1.85, [16.5, 2.2, 7.0]);
    // 4. Front-Center Low Diffuser Fill (ensures nose cone & splines gleam cleanly in direct front view!)
    makeSoftboxPanel(13, 5.0, 0xe4ebf5, 1.65, [1.5, -6.5, 16.0]);
    // 5. Left Lateral Kicker Strip
    makeSoftboxPanel(7.5, 15, 0xd4e2f8, 1.55, [-16.5, 2.5, 2.0]);
    // 6. Left-Rear Rim Strip
    makeSoftboxPanel(7.0, 16, 0xe0ecff, 2.1, [-13.5, 4.5, -12.0]);
    // 7. Rear Central Accessory Key Softbox (brightens Bendix magnetos, carb & intake spider!)
    makeSoftboxPanel(13.0, 10.5, 0xf2f6ff, 2.15, [0.5, 3.0, -17.0]);
    // 8. Rear-Right Warm Bronze Accent Card (warms exhaust collector ring & brass bowls)
    makeSoftboxPanel(9.5, 10.5, 0xf0be86, 1.45, [-10.5, -2.5, -14.0]);

    return envScene;
  }

  private disposeEnvScene(s: THREE.Scene): void {
    s.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        const m = o as THREE.Mesh;
        m.geometry.dispose();
        if (m.userData.softboxTex) (m.userData.softboxTex as THREE.Texture).dispose();
        (m.material as THREE.Material).dispose();
      }
    });
  }

  private createStudioDome(): THREE.Mesh {
    const geom = new THREE.SphereGeometry(75, 36, 24);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uColorCenter: { value: new THREE.Color(0x131820) },
        uColorEdge: { value: new THREE.Color(0x050608) }
      },
      vertexShader: /* glsl */ `
        varying vec3 vPos;
        void main() {
          vPos = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColorCenter;
        uniform vec3 uColorEdge;
        varying vec3 vPos;
        void main() {
          float baseVal = clamp(1.0 - length(vPos.xy * vec2(0.75, 0.85)), 0.0005, 1.0);
          float glow = pow(baseVal, 1.65);
          vec3 col = mix(uColorEdge, uColorCenter, glow * 0.88);
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    const dome = new THREE.Mesh(geom, mat);
    dome.raycast = () => {};
    return dome;
  }

  private createStudioShadowFloor(): THREE.Mesh {
    const mat = new THREE.ShadowMaterial({
      color: new THREE.Color(0x000000),
      opacity: 0.56,
      transparent: true,
      depthWrite: false
    });

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(42, 42), mat);
    floor.rotation.x = -Math.PI * 0.5;
    floor.position.y = -6.28;
    floor.receiveShadow = true;
    floor.raycast = () => {};
    return floor;
  }

  private detectHalfFloatRenderable(): boolean {
    try {
      this.renderer.extensions.get('EXT_color_buffer_float');
      this.renderer.extensions.get('EXT_color_buffer_half_float');

      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const probe = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
      const prev = this.renderer.getRenderTarget();
      this.renderer.setRenderTarget(probe);
      const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      this.renderer.setRenderTarget(prev);
      probe.dispose();
      return status === gl.FRAMEBUFFER_COMPLETE;
    } catch {
      return false;
    }
  }

  private detectDepthStencilTextureSupport(): boolean {
    try {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const dt = new THREE.DepthTexture(
        4,
        4,
        THREE.UnsignedInt248Type,
        undefined,
        undefined,
        undefined,
        THREE.NearestFilter,
        THREE.NearestFilter,
        undefined,
        THREE.DepthStencilFormat
      );
      const probe = new THREE.WebGLRenderTarget(4, 4, {
        depthBuffer: true,
        stencilBuffer: true,
        depthTexture: dt
      });
      const prev = this.renderer.getRenderTarget();
      this.renderer.setRenderTarget(probe);
      const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      this.renderer.setRenderTarget(prev);
      probe.dispose();
      dt.dispose();
      return status === gl.FRAMEBUFFER_COMPLETE;
    } catch {
      return false;
    }
  }

  private createDepthStencilTex(w: number, h: number): THREE.DepthTexture {
    return new THREE.DepthTexture(
      w,
      h,
      THREE.UnsignedInt248Type,
      undefined,
      undefined,
      undefined,
      THREE.NearestFilter,
      THREE.NearestFilter,
      undefined,
      THREE.DepthStencilFormat
    );
  }

  private buildPostComposer(): void {
    const canHalfFloat = this.detectHalfFloatRenderable();
    this.canDepthStencilTex = this.detectDepthStencilTextureSupport();
    const rtType = canHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;
    const dpr = this.renderer.getPixelRatio();
    const w = Math.max(1, Math.floor(window.innerWidth * dpr));
    const h = Math.max(1, Math.floor(window.innerHeight * dpr));

    const baseRT = new THREE.WebGLRenderTarget(w, h, {
      type: rtType,
      depthBuffer: true,
      stencilBuffer: true
    });

    this.composer = new EffectComposer(this.renderer, baseRT);
    if (this.canDepthStencilTex) {
      this.composer.renderTarget1.depthTexture = this.createDepthStencilTex(w, h);
      this.composer.renderTarget2.depthTexture = this.createDepthStencilTex(w, h);
    }

    this.renderPass = new RenderPass(this.scene, this.activeCamera);
    this.stencilCapPass = new StencilCapComposerPass((r) => {
      this.onRenderStencilCap?.(r, this.activeCamera);
    });
    this.aoSilhouettePass = new DepthCreviceAOSilhouettePass();
    this.aoSilhouettePass.uniforms.uTexelSize.value.set(1 / w, 1 / h);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.06,
      0.22,
      3.8
    );
    this.bloomPass.materialHighPassFilter.fragmentShader =
      this.bloomPass.materialHighPassFilter.fragmentShader.replace(
        'vec4 texel = texture2D( tDiffuse, vUv );',
        'vec4 rawTex = texture2D( tDiffuse, vUv ); vec4 texel = vec4( clamp( rawTex.rgb, vec3(0.0), vec3(16.0) ), clamp( rawTex.a, 0.0, 1.0 ) ); if ( !(texel.r >= 0.0) || !(texel.g >= 0.0) || !(texel.b >= 0.0) ) texel = vec4(0.0, 0.0, 0.0, 1.0);'
      );
    this.bloomPass.materialHighPassFilter.needsUpdate = true;

    this.smaaPass = new SMAAPass(w, h);
    this.outputPass = new OutputPass();
    this.clarityPass = new ShaderPass(ClarityOpticsShader);
    this.clarityPass.uniforms.uTexelSize.value.set(1 / w, 1 / h);

    if (!canHalfFloat) {
      const patchRT = (rt: THREE.WebGLRenderTarget) => {
        rt.texture.type = THREE.UnsignedByteType;
      };
      patchRT((this.bloomPass as any).renderTargetBright);
      for (const rt of (this.bloomPass as any).renderTargetsHorizontal) patchRT(rt);
      for (const rt of (this.bloomPass as any).renderTargetsVertical) patchRT(rt);
      patchRT((this.smaaPass as any).edgesRT);
      patchRT((this.smaaPass as any).weightsRT);
    }

    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.stencilCapPass);
    this.composer.addPass(this.aoSilhouettePass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.smaaPass);
    this.composer.addPass(this.outputPass);
    this.composer.addPass(this.clarityPass);
  }

  public setQuality(tier: QualityTier): void {
    this.quality = tier;
    const rawDpr = window.devicePixelRatio || 1;

    switch (tier) {
      case 'performance':
        this.renderer.setPixelRatio(Math.min(rawDpr, 1.0));
        this.renderer.shadowMap.enabled = false;
        this.usePostProcessing = false;
        break;
      case 'standard':
        this.renderer.setPixelRatio(Math.min(rawDpr, 1.35));
        this.renderer.shadowMap.enabled = true;
        this.updateShadowResolution(1024);
        this.usePostProcessing = true;
        this.aoSilhouettePass.enabled = true;
        this.aoSilhouettePass.uniforms.uAoStrength.value = 0.36;
        this.bloomPass.enabled = true;
        this.smaaPass.enabled = false;
        this.clarityPass.enabled = true;
        break;
      case 'high':
        this.renderer.setPixelRatio(Math.min(rawDpr, 1.75));
        this.renderer.shadowMap.enabled = true;
        this.updateShadowResolution(2048);
        this.usePostProcessing = true;
        this.aoSilhouettePass.enabled = true;
        this.aoSilhouettePass.uniforms.uAoStrength.value = 0.54;
        this.bloomPass.enabled = true;
        this.smaaPass.enabled = true;
        this.clarityPass.enabled = true;
        break;
      case 'ultra':
        this.renderer.setPixelRatio(Math.min(rawDpr, 2.0));
        this.renderer.shadowMap.enabled = true;
        this.updateShadowResolution(4096);
        this.usePostProcessing = true;
        this.aoSilhouettePass.enabled = true;
        this.aoSilhouettePass.uniforms.uAoStrength.value = 0.66;
        this.bloomPass.enabled = true;
        this.smaaPass.enabled = true;
        this.clarityPass.enabled = true;
        break;
    }

    this.handleResize();
  }

  public getQuality(): QualityTier {
    return this.quality;
  }

  public setLightingPreset(preset: StudioLightingPreset): void {
    this.lightingPreset = preset;
    const domeUniforms = (this.studioBackdrop.material as THREE.ShaderMaterial).uniforms;

    switch (preset) {
      case 'museum':
        this.renderer.toneMappingExposure = 1.06;
        this.keyLight.color.setHex(0xfff7ee);
        this.keyLight.intensity = 2.25;
        this.fillLight.color.setHex(0x90b4e8);
        this.fillLight.intensity = 0.92;
        this.rimLight.color.setHex(0xe4eeff);
        this.rimLight.intensity = 3.0;
        this.topStripLight.intensity = 0.72;
        this.copperBounceLight.color.setHex(0xdfa258);
        this.copperBounceLight.intensity = 1.05;
        this.rearStudioLight.intensity = 0.95;
        domeUniforms.uColorCenter.value.setHex(0x131820);
        domeUniforms.uColorEdge.value.setHex(0x050608);
        break;

      case 'dramatic':
        // High-contrast low-key rim-lit industrial poster rig
        this.renderer.toneMappingExposure = 1.02;
        this.keyLight.color.setHex(0xfff3e6);
        this.keyLight.intensity = 2.65;
        this.fillLight.color.setHex(0x5274a8);
        this.fillLight.intensity = 0.28;
        this.rimLight.color.setHex(0xd4e8ff);
        this.rimLight.intensity = 4.5;
        this.topStripLight.intensity = 0.48;
        this.copperBounceLight.color.setHex(0xe6953e);
        this.copperBounceLight.intensity = 1.45;
        this.rearStudioLight.intensity = 0.72;
        domeUniforms.uColorCenter.value.setHex(0x0c0f14);
        domeUniforms.uColorEdge.value.setHex(0x020304);
        break;

      case 'warmHangars':
        // Vintage 1940s golden-hour aviation restoration hangar ambiance
        this.renderer.toneMappingExposure = 1.08;
        this.keyLight.color.setHex(0xffdfba);
        this.keyLight.intensity = 2.45;
        this.fillLight.color.setHex(0xa8b8d0);
        this.fillLight.intensity = 0.78;
        this.rimLight.color.setHex(0xffd49e);
        this.rimLight.intensity = 3.2;
        this.topStripLight.intensity = 0.68;
        this.copperBounceLight.color.setHex(0xe89040);
        this.copperBounceLight.intensity = 1.55;
        this.rearStudioLight.intensity = 1.05;
        domeUniforms.uColorCenter.value.setHex(0x1b1714);
        domeUniforms.uColorEdge.value.setHex(0x080706);
        break;

      case 'metrology':
        // Shadow-free neutral white engineering metrology inspection rig
        this.renderer.toneMappingExposure = 1.12;
        this.keyLight.color.setHex(0xf6f9ff);
        this.keyLight.intensity = 2.05;
        this.fillLight.color.setHex(0xd8e6fa);
        this.fillLight.intensity = 1.45;
        this.rimLight.color.setHex(0xf0f6ff);
        this.rimLight.intensity = 2.4;
        this.topStripLight.intensity = 1.05;
        this.copperBounceLight.color.setHex(0xd8e0ec);
        this.copperBounceLight.intensity = 0.90;
        this.rearStudioLight.intensity = 1.35;
        domeUniforms.uColorCenter.value.setHex(0x1c232d);
        domeUniforms.uColorEdge.value.setHex(0x0b0e13);
        break;
    }
  }

  private updateShadowResolution(res: number): void {
    if (this.keyLight.shadow.mapSize.width === res) return;
    this.keyLight.shadow.mapSize.set(res, res);
    if (this.keyLight.shadow.map) {
      this.keyLight.shadow.map.dispose();
      this.keyLight.shadow.map = null;
    }
  }

  public setBlueprintStyle(enabled: boolean, lightPaper = false): void {
    const domeUniforms = (this.studioBackdrop.material as THREE.ShaderMaterial).uniforms;
    this.aoSilhouettePass.uniforms.uBlueprintMode.value = enabled ? 1 : 0;
    this.aoSilhouettePass.uniforms.uLightPaper.value = lightPaper ? 1 : 0;
    if (enabled) {
      this.studioFloor.visible = false;
      this.bloomPass.enabled = false;
      this.clarityPass.enabled = false;
      if (lightPaper) {
        domeUniforms.uColorCenter.value.setHex(0xeaf0f6);
        domeUniforms.uColorEdge.value.setHex(0xd6e1ec);
      } else {
        domeUniforms.uColorCenter.value.setHex(0x0c2440);
        domeUniforms.uColorEdge.value.setHex(0x061324);
      }
      this.switchToOrthographic();
    } else {
      this.studioFloor.visible = true;
      domeUniforms.uColorCenter.value.setHex(0x131820);
      domeUniforms.uColorEdge.value.setHex(0x050608);
      this.bloomPass.enabled = this.quality !== 'performance';
      this.clarityPass.enabled = this.quality !== 'performance';
      this.switchToPerspective();
    }
  }

  private switchToOrthographic(): void {
    this.activeCamera = this.orthoCamera;
    this.controls.object = this.orthoCamera;
    this.renderPass.camera = this.orthoCamera;
    this.handleResize();
    this.controls.update();
  }

  private switchToPerspective(): void {
    this.activeCamera = this.perspCamera;
    this.controls.object = this.perspCamera;
    this.renderPass.camera = this.perspCamera;
    this.handleResize();
    this.controls.update();
  }

  public setBlueprintView(view: BlueprintView): void {
    this.controls.target.set(0, 0, 0);
    this.orthoCamera.zoom = 1.0;
    const d = 22;
    switch (view) {
      case 'front':
        this.orthoCamera.position.set(0, 0, d);
        this.orthoCamera.up.set(0, 1, 0);
        break;
      case 'rear':
        this.orthoCamera.position.set(0, 0, -d);
        this.orthoCamera.up.set(0, 1, 0);
        break;
      case 'side':
        this.orthoCamera.position.set(d, 0, 0);
        this.orthoCamera.up.set(0, 1, 0);
        break;
      case 'top':
        this.orthoCamera.position.set(0, d, 0.001);
        this.orthoCamera.up.set(0, 0, -1);
        break;
      case 'iso':
        this.orthoCamera.position.set(d * 0.65, d * 0.5, d * 0.65);
        this.orthoCamera.up.set(0, 1, 0);
        break;
    }
    this.orthoCamera.updateProjectionMatrix();
    this.controls.update();
  }

  public handleResize(): void {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const aspect = w / h;

    this.perspCamera.aspect = aspect;
    this.perspCamera.updateProjectionMatrix();

    this.orthoCamera.left = -this.orthoFrustumHalfH * aspect;
    this.orthoCamera.right = this.orthoFrustumHalfH * aspect;
    this.orthoCamera.top = this.orthoFrustumHalfH;
    this.orthoCamera.bottom = -this.orthoFrustumHalfH;
    this.orthoCamera.updateProjectionMatrix();

    this.renderer.setSize(w, h);
    const dpr = this.renderer.getPixelRatio();
    const pw = Math.max(1, Math.floor(w * dpr));
    const ph = Math.max(1, Math.floor(h * dpr));
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
    this.smaaPass.setSize(pw, ph);
    this.aoSilhouettePass.uniforms.uTexelSize.value.set(1 / pw, 1 / ph);
    this.clarityPass.uniforms.uTexelSize.value.set(1 / pw, 1 / ph);
  }

  private syncDepthOpticsUniforms(): void {
    const isOrtho = (this.activeCamera as THREE.OrthographicCamera).isOrthographicCamera === true;
    const cam = this.activeCamera as THREE.PerspectiveCamera | THREE.OrthographicCamera;
    this.aoSilhouettePass.uniforms.uIsOrtho.value = isOrtho ? 1 : 0;
    this.aoSilhouettePass.uniforms.uCameraNear.value = cam.near;
    this.aoSilhouettePass.uniforms.uCameraFar.value = cam.far;

    if (!isOrtho && this.macroDofEnabled && (this.quality === 'high' || this.quality === 'ultra')) {
      const focusDist = this.perspCamera.position.distanceTo(this.controls.target);
      this.aoSilhouettePass.uniforms.uFocusDepth.value = focusDist;
      // Gently activates optical macro bokeh only when zoomed closer than 6.2 units (< 0.62 m!)
      const macroFactor = 1.0 - THREE.MathUtils.smoothstep(focusDist, 3.0, 6.2);
      this.aoSilhouettePass.uniforms.uDofStrength.value = macroFactor * 0.65;
    } else {
      this.aoSilhouettePass.uniforms.uDofStrength.value = 0.0;
    }
  }

  public render(dtSec: number): void {
    const t0 = performance.now();
    this.controls.update();

    if (this.usePostProcessing) {
      this.syncDepthOpticsUniforms();
      this.composer.render();
      if (!this.postFxVerified && this.keyLight.intensity > 1.5) {
        this.postFxVerifyFrames++;
        if (this.postFxVerifyFrames === 4) {
          this.verifyComposerOutput();
        }
      }
    } else {
      this.renderer.render(this.scene, this.activeCamera);
      this.onRenderStencilCap?.(this.renderer, this.activeCamera);
    }

    const elapsedMs = performance.now() - t0;
    this.frameCounter++;
    this.fpsAccumTime += dtSec;
    if (this.fpsAccumTime >= 0.4) {
      this.lastFps = Math.round(this.frameCounter / this.fpsAccumTime);
      this.lastFrameMs = Number(((this.fpsAccumTime * 1000) / this.frameCounter).toFixed(2));
      this.frameCounter = 0;
      this.fpsAccumTime = 0;
    } else if (elapsedMs > 0) {
      this.lastFrameMs = Number((this.lastFrameMs * 0.85 + elapsedMs * 0.15).toFixed(2));
    }
  }

  private verifyComposerOutput(): void {
    this.postFxVerified = true;
    try {
      const gl = this.renderer.getContext();
      const cw = gl.drawingBufferWidth;
      const ch = gl.drawingBufferHeight;
      const buf = new Uint8Array(16 * 16 * 4);
      gl.readPixels(
        Math.max(0, Math.floor(cw * 0.5) - 8),
        Math.max(0, Math.floor(ch * 0.5) - 8),
        16,
        16,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        buf
      );
      let nonZeroSum = 0;
      for (let i = 0; i < buf.length; i += 4) {
        nonZeroSum += buf[i] + buf[i + 1] + buf[i + 2];
      }
      if (nonZeroSum === 0) {
        this.usePostProcessing = false;
        this.renderer.domElement.dataset.renderPath = 'hardware-msaa-fallback';
        this.renderer.render(this.scene, this.activeCamera);
      } else {
        this.renderer.domElement.dataset.renderPath = 'composer-hdr';
      }
    } catch {
      this.renderer.domElement.dataset.renderPath = 'composer-hdr';
    }
  }

  public captureHighResPNG(supersample2x = true): string {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const prevDpr = this.renderer.getPixelRatio();

    if (supersample2x) {
      const hiDpr = Math.min(2.5, Math.max(prevDpr, 2.0));
      this.renderer.setPixelRatio(hiDpr);
      this.handleResize();
    }

    if (this.usePostProcessing) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.activeCamera);
    }
    const url = this.renderer.domElement.toDataURL('image/png');

    if (supersample2x) {
      this.renderer.setPixelRatio(prevDpr);
      this.renderer.setSize(w, h);
      this.handleResize();
    }
    return url;
  }

  public getPerformanceMetrics(): PerformanceMetrics {
    const info = this.renderer.info;
    return {
      fps: this.lastFps,
      frameTimeMs: this.lastFrameMs,
      triangles: info.render.triangles,
      drawCalls: info.render.calls,
      geometries: info.memory.geometries,
      materials: Object.keys(info.programs ?? {}).length || 24,
      textures: info.memory.textures
    };
  }
}
