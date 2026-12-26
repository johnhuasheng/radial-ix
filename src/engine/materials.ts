import * as THREE from 'three';

/**
 * Museum-Grade Aerospace Metallurgical PBR Material Library (v2 Overhaul)
 * -----------------------------------------------------------------------
 * Features:
 * - Frostbite Physically-Based Specular & Diffuse Cavity Occlusion (`aCavity` attribute)
 *   so cooling-fin valleys, bolt recesses, gear roots, and I-beam web pockets have
 *   deep studio crevice shadows rather than washed-out HDRI reflections!
 * - Machined fin-edge metallic rim glint (`aRim` attribute) on black-oxide barrel fins.
 * - Distinct multi-alloy crankcase contrast (Satin Bead-Blasted Cast Aluminum,
 *   Anodized Dark Gunmetal Magnesium Case, Bright CNC-Faced Flange Aluminum,
 *   Y-Alloy Finned Head Aluminum, Deep Parkerized Black-Oxide Fins, Clearcoat Enamel,
 *   Turned C360 Brass, Annealed Copper, Restrained Inconel Heat-Tinted Patina).
 */

export interface MaterialUniformController {
  thermalMix: { value: number };
  cutRimEnabled: { value: number };
  cutPlaneNormal: { value: THREE.Vector3 };
  cutPlaneConstant: { value: number };
}

export class EngineMaterialLibrary {
  public readonly textures: THREE.Texture[] = [];
  public readonly materials: Record<string, THREE.Material> = {};

  public readonly sharedUniforms: MaterialUniformController = {
    thermalMix: { value: 0 },
    cutRimEnabled: { value: 0 },
    cutPlaneNormal: { value: new THREE.Vector3(0, 0, -1) },
    cutPlaneConstant: { value: 0 }
  };

  // Aerospace Metallurgical Palette
  public readonly castAluminum!: THREE.MeshPhysicalMaterial;
  public readonly battleshipEnamel!: THREE.MeshPhysicalMaterial;
  public readonly crankcaseGunmetal!: THREE.MeshPhysicalMaterial;
  public readonly machinedAluminum!: THREE.MeshPhysicalMaterial;
  public readonly darkCastAluminum!: THREE.MeshPhysicalMaterial;
  public readonly machinedSteel!: THREE.MeshPhysicalMaterial;
  public readonly chromeSteel!: THREE.MeshPhysicalMaterial;
  public readonly forgedAlloySteel!: THREE.MeshPhysicalMaterial;
  public readonly pistonAlloy!: THREE.MeshPhysicalMaterial;
  public readonly compressionRingIron!: THREE.MeshStandardMaterial;
  public readonly oilRingBronze!: THREE.MeshStandardMaterial;
  public readonly brushedStainless!: THREE.MeshPhysicalMaterial;
  public readonly blackOxideFin!: THREE.MeshPhysicalMaterial;
  public readonly baffleAnodized!: THREE.MeshPhysicalMaterial;
  public readonly glossBlackEnamel!: THREE.MeshPhysicalMaterial;
  public readonly warmBrass!: THREE.MeshPhysicalMaterial;
  public readonly agedCopper!: THREE.MeshPhysicalMaterial;
  public readonly heatTintedExhaust!: THREE.MeshPhysicalMaterial;
  public readonly heatTintedBranchPipe!: THREE.MeshPhysicalMaterial;
  public readonly braidedCable!: THREE.MeshStandardMaterial;
  public readonly sealRubber!: THREE.MeshStandardMaterial;
  public readonly sparkCeramic!: THREE.MeshPhysicalMaterial;
  public readonly mountFramePaint!: THREE.MeshStandardMaterial;
  public readonly nameplateMat!: THREE.MeshPhysicalMaterial;
  public readonly cutawayCapMetal!: THREE.MeshStandardMaterial;
  public readonly blueprintLineMat!: THREE.LineBasicMaterial;
  public readonly blueprintMeshMat!: THREE.MeshBasicMaterial;

  constructor() {
    const castGrain = this.createCastGrainTextures(512);
    const turnedSteel = this.createLatheTurnedTextures(512);
    const brushedTex = this.createBrushedMetalTextures(512);
    const collectorTintMap = this.createCollectorPatinaTexture(512, 128);
    const branchTintMap = this.createBranchHeatTintTexture(512, 128);
    const braidNormal = this.createBraidedNormalTexture(128);
    const plateMaps = this.createNameplateTextures(1024, 512);

    // 1. Bead-Blasted Forged/Sand-Cast Aluminum (Main 9-sided crankcase drum, intake pipes — tactile satin alloy, never mirror chrome!)
    this.castAluminum = new THREE.MeshPhysicalMaterial({
      name: 'CastAluminum',
      color: new THREE.Color(0x9ca6b2),
      metalness: 0.68,
      roughness: 0.46,
      roughnessMap: castGrain.roughness,
      normalMap: castGrain.normal,
      normalScale: new THREE.Vector2(0.18, 0.18),
      envMapIntensity: 1.08
    });

    // 1a-bis. Classic Pratt & Whitney Wasp Jr. Satin Battleship Blue-Grey Crankcase Enamel over Sand-Cast Magnesium-Aluminum
    this.battleshipEnamel = new THREE.MeshPhysicalMaterial({
      name: 'BattleshipCrankcaseEnamel',
      color: new THREE.Color(0x475260),
      metalness: 0.22,
      roughness: 0.42,
      roughnessMap: castGrain.roughness,
      normalMap: castGrain.normal,
      normalScale: new THREE.Vector2(0.20, 0.20),
      clearcoat: 0.36,
      clearcoatRoughness: 0.30,
      envMapIntensity: 1.12
    });

    // 1b. Anodized Dark Gunmetal Magnesium Crankcase & Supercharger Blower Housing
    this.crankcaseGunmetal = new THREE.MeshPhysicalMaterial({
      name: 'CrankcaseGunmetal',
      color: new THREE.Color(0x3a414b),
      metalness: 0.62,
      roughness: 0.45,
      roughnessMap: castGrain.roughness,
      normalMap: castGrain.normal,
      normalScale: new THREE.Vector2(0.18, 0.18),
      clearcoat: 0.14,
      clearcoatRoughness: 0.36,
      envMapIntensity: 1.08
    });

    // 1c. Satin CNC / Fly-Cut Billet Aluminum (Flange faces, tappet guides, spot-faces — crisp machined satin without chrome saucer glare!)
    this.machinedAluminum = new THREE.MeshPhysicalMaterial({
      name: 'MachinedAluminum',
      color: new THREE.Color(0xc2cad4),
      metalness: 0.85,
      roughness: 0.28,
      roughnessMap: turnedSteel.roughness,
      normalMap: turnedSteel.normal,
      normalScale: new THREE.Vector2(0.12, 0.12),
      anisotropy: 0.42,
      envMapIntensity: 1.16
    });

    // 1d. Y-Alloy Sand-Cast Finned Cylinder Head Aluminum (velvety matte-satin silver alloy contrasting crisply against dark-oxide steel barrels!)
    this.darkCastAluminum = new THREE.MeshPhysicalMaterial({
      name: 'CylinderHeadCastAluminum',
      color: new THREE.Color(0xa4adb7),
      metalness: 0.62,
      roughness: 0.50,
      roughnessMap: castGrain.roughness,
      normalMap: castGrain.normal,
      normalScale: new THREE.Vector2(0.22, 0.22),
      envMapIntensity: 1.06
    });

    // 2. Precision Lathe-Turned Alloy Steel (Crankshaft journals, splines, gears, cam ring)
    this.machinedSteel = new THREE.MeshPhysicalMaterial({
      name: 'MachinedSteel',
      color: new THREE.Color(0xd2d9e2),
      metalness: 0.96,
      roughness: 0.18,
      roughnessMap: turnedSteel.roughness,
      normalMap: turnedSteel.normal,
      normalScale: new THREE.Vector2(0.13, 0.13),
      anisotropy: 0.62,
      clearcoat: 0.12,
      clearcoatRoughness: 0.18,
      envMapIntensity: 1.32
    });

    // 2b. Mirror-Ground Chrome Bearing Steel (Wrist pins, valves, cap nuts, bearing rollers)
    this.chromeSteel = new THREE.MeshPhysicalMaterial({
      name: 'HardenedChromeSteel',
      color: new THREE.Color(0xe6ecf3),
      metalness: 0.98,
      roughness: 0.09,
      envMapIntensity: 1.42
    });

    // 2c. Shot-Peened Forged Alloy Steel (Master Rod, 8 Articulating Rods, Crank Webs, Counterweights)
    this.forgedAlloySteel = new THREE.MeshPhysicalMaterial({
      name: 'ForgedAlloySteel',
      color: new THREE.Color(0xa6aeb8),
      metalness: 0.92,
      roughness: 0.28,
      roughnessMap: castGrain.roughness,
      normalMap: castGrain.normal,
      normalScale: new THREE.Vector2(0.12, 0.12),
      clearcoat: 0.10,
      clearcoatRoughness: 0.28,
      envMapIntensity: 1.25
    });

    // 2d. High-Silicon Forged Aluminum Piston
    this.pistonAlloy = new THREE.MeshPhysicalMaterial({
      name: 'PistonAluminumAlloy',
      color: new THREE.Color(0xc5ccd5),
      metalness: 0.91,
      roughness: 0.22,
      roughnessMap: turnedSteel.roughness,
      normalMap: turnedSteel.normal,
      normalScale: new THREE.Vector2(0.18, 0.18),
      anisotropy: 0.45,
      envMapIntensity: 1.24
    });

    // 2e. Piston Rings
    this.compressionRingIron = new THREE.MeshStandardMaterial({
      name: 'CompressionRingCastIron',
      color: new THREE.Color(0x2d3238),
      metalness: 0.92,
      roughness: 0.20,
      envMapIntensity: 1.25
    });

    this.oilRingBronze = new THREE.MeshStandardMaterial({
      name: 'OilControlRing',
      color: new THREE.Color(0xb88446),
      metalness: 0.92,
      roughness: 0.22,
      envMapIntensity: 1.25
    });

    // 3. Brushed 304 Stainless Steel (Pushrod housing tubes, collector clamps, fuel lines)
    this.brushedStainless = new THREE.MeshPhysicalMaterial({
      name: 'BrushedStainlessSteel',
      color: new THREE.Color(0xd4dbe3),
      metalness: 0.96,
      roughness: 0.20,
      roughnessMap: brushedTex.roughness,
      normalMap: brushedTex.normal,
      normalScale: new THREE.Vector2(0.16, 0.16),
      anisotropy: 0.78,
      anisotropyRotation: Math.PI * 0.5,
      envMapIntensity: 1.35
    });

    // 4. Parkerized Deep Charcoal Black-Oxide 4140 Forged Steel Cylinder Barrel Fins
    // Authentic dark charcoal-gunmetal oxide contrast against the silver Y-alloy head while keeping ALL 28 cooling fins countable across 360°!
    this.blackOxideFin = new THREE.MeshPhysicalMaterial({
      name: 'BlackOxideMetal',
      color: new THREE.Color(0x161a20),
      metalness: 0.72,
      roughness: 0.36,
      roughnessMap: turnedSteel.roughness,
      normalMap: turnedSteel.normal,
      normalScale: new THREE.Vector2(0.12, 0.12),
      clearcoat: 0.18,
      clearcoatRoughness: 0.28,
      envMapIntensity: 1.22
    });

    // 4b. Inter-Cylinder Anodized Air Baffle Sheet Metal
    this.baffleAnodized = new THREE.MeshPhysicalMaterial({
      name: 'AnodizedAirBaffle',
      color: new THREE.Color(0x1d2127),
      metalness: 0.78,
      roughness: 0.42,
      clearcoat: 0.12,
      envMapIntensity: 1.05
    });

    // 5. Gloss Black Baked Enamel (Rocker box covers, Bendix magneto housings)
    this.glossBlackEnamel = new THREE.MeshPhysicalMaterial({
      name: 'GlossBlackBakedEnamel',
      color: new THREE.Color(0x0b0d10),
      metalness: 0.16,
      roughness: 0.22,
      clearcoat: 0.94,
      clearcoatRoughness: 0.08,
      normalMap: castGrain.normal,
      normalScale: new THREE.Vector2(0.04, 0.04),
      envMapIntensity: 1.32
    });

    // 6. Precision Turned C36000 Brass (Pushrod gland nuts, bushings, carburetor float bowl, terminals)
    this.warmBrass = new THREE.MeshPhysicalMaterial({
      name: 'WarmBrass',
      color: new THREE.Color(0xcfa04c),
      metalness: 0.95,
      roughness: 0.21,
      roughnessMap: turnedSteel.roughness,
      normalMap: turnedSteel.normal,
      normalScale: new THREE.Vector2(0.10, 0.10),
      anisotropy: 0.4,
      clearcoat: 0.10,
      clearcoatRoughness: 0.22,
      envMapIntensity: 1.32
    });

    // 6b. Annealed Seamless Copper (Front ignition manifold ring, oil pressure/scavenge lines, crush washers)
    this.agedCopper = new THREE.MeshPhysicalMaterial({
      name: 'WarmCopper',
      color: new THREE.Color(0xbe6f42),
      metalness: 0.95,
      roughness: 0.23,
      roughnessMap: brushedTex.roughness,
      clearcoat: 0.15,
      clearcoatRoughness: 0.22,
      envMapIntensity: 1.35
    });

    // 7a. Heat-Tinted Inconel Toroidal Exhaust Collector Ring (continuous smooth bronze-champagne patina, zero zebra stripes!)
    this.heatTintedExhaust = new THREE.MeshPhysicalMaterial({
      name: 'HeatTintedExhaustCollector',
      map: collectorTintMap,
      color: new THREE.Color(0xffffff),
      metalness: 0.90,
      roughness: 0.29,
      roughnessMap: brushedTex.roughness,
      normalMap: brushedTex.normal,
      normalScale: new THREE.Vector2(0.14, 0.14),
      iridescence: 0.22,
      iridescenceIOR: 1.36,
      iridescenceThicknessRange: [210, 390],
      envMapIntensity: 1.25
    });

    // 7a-bis. Individual Cylinder Exhaust Stack Pipe (1x single thermal gradient from hot violet-straw port to bronze collector!)
    this.heatTintedBranchPipe = new THREE.MeshPhysicalMaterial({
      name: 'HeatTintedExhaustBranch',
      map: branchTintMap,
      color: new THREE.Color(0xffffff),
      metalness: 0.91,
      roughness: 0.27,
      roughnessMap: brushedTex.roughness,
      normalMap: brushedTex.normal,
      normalScale: new THREE.Vector2(0.14, 0.14),
      iridescence: 0.32,
      iridescenceIOR: 1.40,
      iridescenceThicknessRange: [180, 410],
      envMapIntensity: 1.28
    });

    // 7b. Braided Stainless/Bronze Radio-Shielded Ignition Conduit
    this.braidedCable = new THREE.MeshStandardMaterial({
      name: 'BraidedIgnitionLead',
      color: new THREE.Color(0xa69b8e),
      metalness: 0.86,
      roughness: 0.32,
      normalMap: braidNormal,
      normalScale: new THREE.Vector2(0.48, 0.48),
      envMapIntensity: 1.18
    });

    // 8. Viton Industrial Seal Rubber
    this.sealRubber = new THREE.MeshStandardMaterial({
      name: 'IndustrialRubber',
      color: new THREE.Color(0x131518),
      metalness: 0.04,
      roughness: 0.86,
      normalMap: castGrain.normal,
      normalScale: new THREE.Vector2(0.10, 0.10),
      envMapIntensity: 0.45
    });

    // 9. Glazed Alumina Spark Plug Ceramic
    this.sparkCeramic = new THREE.MeshPhysicalMaterial({
      name: 'SparkPlugCeramic',
      color: new THREE.Color(0xeeeae2),
      metalness: 0.02,
      roughness: 0.15,
      clearcoat: 0.88,
      clearcoatRoughness: 0.07,
      envMapIntensity: 1.0
    });

    // 9b. 4130 Chromoly Tubular Mount Semi-Matte Graphite Coating
    this.mountFramePaint = new THREE.MeshStandardMaterial({
      name: 'ChromolyMountPaint',
      color: new THREE.Color(0x23282f),
      metalness: 0.58,
      roughness: 0.44,
      envMapIntensity: 1.05
    });

    // 9c. High-Res Engraved Brass & Black Enamel Data Plate
    this.nameplateMat = new THREE.MeshPhysicalMaterial({
      name: 'EngineDataPlate',
      map: plateMaps.albedo,
      roughnessMap: plateMaps.roughness,
      metalness: 0.86,
      roughness: 0.25,
      clearcoat: 0.35,
      envMapIntensity: 1.25
    });

    // 10. Precision Cutaway Cross-Section Metal
    this.cutawayCapMetal = new THREE.MeshStandardMaterial({
      name: 'CutawaySectionMetal',
      color: new THREE.Color(0xd9c2ad),
      metalness: 0.88,
      roughness: 0.2,
      roughnessMap: brushedTex.roughness,
      emissive: new THREE.Color(0x3a180c),
      emissiveIntensity: 0.28,
      side: THREE.DoubleSide
    });

    this.blueprintMeshMat = new THREE.MeshBasicMaterial({
      name: 'BlueprintOccluder',
      color: new THREE.Color(0x091a2e),
      polygonOffset: true,
      polygonOffsetFactor: 1.5,
      polygonOffsetUnits: 1.5
    });

    this.blueprintLineMat = new THREE.LineBasicMaterial({
      name: 'BlueprintEdgeLine',
      color: new THREE.Color(0xd8ecff),
      transparent: true,
      opacity: 0.86
    });

    const allPbr: THREE.MeshStandardMaterial[] = [
      this.castAluminum,
      this.battleshipEnamel,
      this.crankcaseGunmetal,
      this.machinedAluminum,
      this.darkCastAluminum,
      this.machinedSteel,
      this.chromeSteel,
      this.forgedAlloySteel,
      this.pistonAlloy,
      this.compressionRingIron,
      this.oilRingBronze,
      this.brushedStainless,
      this.blackOxideFin,
      this.baffleAnodized,
      this.glossBlackEnamel,
      this.warmBrass,
      this.agedCopper,
      this.heatTintedExhaust,
      this.heatTintedBranchPipe,
      this.braidedCable,
      this.sealRubber,
      this.sparkCeramic,
      this.mountFramePaint,
      this.nameplateMat
    ];

    allPbr.forEach((mat, idx) => {
      this.enhanceShader(mat, idx);
      this.materials[mat.name || `mat_${idx}`] = mat;
    });
    this.materials.cutawayCapMetal = this.cutawayCapMetal;
  }

  /**
   * Injects:
   * 1. Frostbite Physically-Based Cavity & Specular Occlusion (`aCavity` vertex attribute, default 1.0 when omitted!)
   *    Note: In WebGL2, any vertex attribute not bound on a VAO automatically reads (0,0,0,1) — so we pass `aCavity`
   *    encoded as `occlusionDeficit = 1.0 - cavityAO` (`0.0` = unoccluded default!, `0.85` = deep fin valley shadow!),
   *    meaning geometries WITHOUT the attribute automatically have `aCavityDeficit = 0.0 -> cavityAO = 1.0`!
   * 2. Machined fin-rim metallic highlight (`aRimHighlight` attribute, default `0.0` when omitted!).
   * 3. Cutaway machined copper-crimson bevel highlight & conceptual thermal colormap.
   */
  private enhanceShader(mat: THREE.MeshStandardMaterial, cacheKey: number): void {
    const uniforms = this.sharedUniforms;
    const matName = mat.name || '';
    const isSandCast =
      matName.includes('CastAluminum') ||
      matName.includes('Crankcase') ||
      matName === 'ForgedAlloySteel';
    const isRubberOrCeramic =
      matName === 'IndustrialRubber' ||
      matName === 'SparkPlugCeramic' ||
      matName === 'EngineDataPlate';

    const grainBumpVal = isSandCast ? 0.065 : isRubberOrCeramic ? 0.0 : 0.022;
    const grainRoughVal = isSandCast ? 0.085 : isRubberOrCeramic ? 0.0 : 0.035;
    const edgeBevelVal = isRubberOrCeramic ? 0.04 : 0.32;

    mat.customProgramCacheKey = () => `radial_ix_pbr_v6_${cacheKey}`;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uThermalMix = uniforms.thermalMix;
      shader.uniforms.uCutRimEnabled = uniforms.cutRimEnabled;
      shader.uniforms.uCutPlaneNormal = uniforms.cutPlaneNormal;
      shader.uniforms.uCutPlaneConstant = uniforms.cutPlaneConstant;
      shader.uniforms.uGrainBump = { value: grainBumpVal };
      shader.uniforms.uGrainRough = { value: grainRoughVal };
      shader.uniforms.uEdgeBevel = { value: edgeBevelVal };

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           attribute float aCavityDeficit;
           attribute float aRimHighlight;
           varying vec3 vRadialWorldPos;
           varying vec3 vRadialObjPos;
           varying float vCavityAO;
           varying float vRimGleam;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
           vec4 radialWp = vec4( transformed, 1.0 );
           vRadialObjPos = transformed;
           #ifdef USE_INSTANCING
             radialWp = instanceMatrix * radialWp;
             vRadialObjPos = (instanceMatrix * vec4(transformed, 1.0)).xyz;
           #endif
           radialWp = modelMatrix * radialWp;
           vRadialWorldPos = radialWp.xyz;
           vCavityAO = clamp(1.0 - aCavityDeficit, 0.14, 1.0);
           vRimGleam = clamp(aRimHighlight, 0.0, 1.0);`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           varying vec3 vRadialWorldPos;
           varying vec3 vRadialObjPos;
           varying float vCavityAO;
           varying float vRimGleam;
           uniform float uThermalMix;
           uniform float uCutRimEnabled;
           uniform vec3 uCutPlaneNormal;
           uniform float uCutPlaneConstant;
           uniform float uGrainBump;
           uniform float uGrainRough;
           uniform float uEdgeBevel;

           float radialHash31(vec3 p) {
             p = fract(p * vec3(0.1031, 0.1030, 0.0973));
             p += dot(p, p.yxz + 33.33);
             return fract((p.x + p.y) * p.z);
           }

           float radialNoise3D(vec3 x) {
             vec3 i = floor(x);
             vec3 f = fract(x);
             f = f * f * (3.0 - 2.0 * f);
             float n000 = radialHash31(i + vec3(0.0, 0.0, 0.0));
             float n100 = radialHash31(i + vec3(1.0, 0.0, 0.0));
             float n010 = radialHash31(i + vec3(0.0, 1.0, 0.0));
             float n110 = radialHash31(i + vec3(1.0, 1.0, 0.0));
             float n001 = radialHash31(i + vec3(0.0, 0.0, 1.0));
             float n101 = radialHash31(i + vec3(1.0, 0.0, 1.0));
             float n011 = radialHash31(i + vec3(0.0, 1.0, 1.0));
             float n111 = radialHash31(i + vec3(1.0, 1.0, 1.0));
             float nx00 = mix(n000, n100, f.x);
             float nx10 = mix(n010, n110, f.x);
             float nx01 = mix(n001, n101, f.x);
             float nx11 = mix(n011, n111, f.x);
             return mix(mix(nx00, nx10, f.y), mix(nx01, nx11, f.y), f.z);
           }

           float radialMicroGrain(vec3 pos) {
             return radialNoise3D(pos * 64.0) * 0.65 + radialNoise3D(pos * 156.0) * 0.35;
           }

           vec3 radialThermalRamp(float t) {
             vec3 c1 = vec3(0.08, 0.24, 0.62);
             vec3 c2 = vec3(0.12, 0.64, 0.58);
             vec3 c3 = vec3(0.90, 0.58, 0.14);
             vec3 c4 = vec3(0.94, 0.18, 0.09);
             if (t < 0.33) return mix(c1, c2, t / 0.33);
             if (t < 0.68) return mix(c2, c3, (t - 0.33) / 0.35);
             return mix(c3, c4, clamp((t - 0.68) / 0.32, 0.0, 1.0));
           }`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
           // Crisp CNC-turned steel edge gleam on outer rims of cooling fins
           if (vRimGleam > 0.01) {
             diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.27, 0.31, 0.37), vRimGleam * 0.50);
           }`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
           if (uGrainRough > 0.001) {
             float gVal = radialMicroGrain(vRadialObjPos);
             roughnessFactor = clamp(roughnessFactor + (gVal - 0.5) * uGrainRough, 0.06, 0.96);
           }`
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
           if (uGrainBump > 0.001) {
             float hGrain = radialMicroGrain(vRadialObjPos);
             vec2 dHdxy = vec2(dFdx(hGrain), dFdy(hGrain));
             vec3 vSigmaX = dFdx(vViewPosition.xyz);
             vec3 vSigmaY = dFdy(vViewPosition.xyz);
             vec3 vN = normal;
             vec3 r1 = cross(vSigmaY, vN);
             vec3 r2 = cross(vN, vSigmaX);
             float fDet = dot(vSigmaX, r1);
             float fSign = fDet < 0.0 ? -1.0 : 1.0;
             vec3 vGrad = fSign * (dHdxy.x * r1 + dHdxy.y * r2);
             normal = normalize(max(abs(fDet), 1e-6) * vN - (uGrainBump * 0.014) * vGrad);
           }`
        )
        .replace(
          '#include <aomap_fragment>',
          `#include <aomap_fragment>
           // Frostbite Physically-Based Diffuse & Specular Cavity Occlusion
           reflectedLight.indirectDiffuse *= vCavityAO;
           reflectedLight.directDiffuse *= mix(0.42, 1.0, vCavityAO);
           float radialDotNV = saturate( dot( geometryNormal, geometryViewDir ) );
           float radialSpecOcc = saturate( pow( max(0.001, radialDotNV + vCavityAO), exp2( -12.0 * material.roughness - 1.0 ) ) - 1.0 + vCavityAO );
           reflectedLight.indirectSpecular *= radialSpecOcc;
           reflectedLight.directSpecular *= mix(0.38, 1.0, vCavityAO);

           // Physical Screen-Space Curvature Micro-Chamfer Edge Catchlight (eliminates flat CG polygon edges!)
           if (uEdgeBevel > 0.001) {
             float edgeCurv = clamp(length(fwidth(geometryNormal)) * 1.45, 0.0, 1.0);
             float bevelCatch = smoothstep(0.20, 0.78, edgeCurv) * uEdgeBevel * mix(0.35, 1.0, vCavityAO);
             reflectedLight.indirectSpecular += (diffuseColor.rgb * 0.24 + vec3(0.08)) * bevelCatch;
           }`
        )
        .replace(
          '#include <dithering_fragment>',
          `#include <dithering_fragment>
           if (uCutRimEnabled > 0.5) {
             float planeDist = abs(dot(vRadialWorldPos, uCutPlaneNormal) + uCutPlaneConstant);
             float rimMask = 1.0 - smoothstep(0.002, 0.028, planeDist);
             vec3 machinedRim = vec3(0.84, 0.36, 0.18);
             gl_FragColor.rgb = mix(gl_FragColor.rgb, machinedRim, rimMask * 0.76);
             if (!gl_FrontFacing) {
               gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.76, 0.68, 0.62), 0.38);
             }
           }

           if (uThermalMix > 0.001) {
             float rDist = length(vRadialWorldPos.xy);
             float zPos = vRadialWorldPos.z;
             float headHeat = smoothstep(1.9, 4.3, rDist) * (1.0 - 0.25 * smoothstep(4.6, 5.6, rDist));
             float exhaustHeat = smoothstep(-0.3, -1.5, zPos) * smoothstep(1.4, 3.3, rDist) * 0.45;
             float frontCool = smoothstep(0.5, 2.2, zPos) * 0.35;
             float tempNorm = clamp(headHeat * 0.82 + exhaustHeat - frontCool + 0.12, 0.0, 1.0);
             vec3 thColor = radialThermalRamp(tempNorm);
             float lum = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));
             vec3 shadedThermal = thColor * (0.45 + 0.85 * lum);
             gl_FragColor.rgb = mix(gl_FragColor.rgb, shadedThermal, uThermalMix);
           }`
        );
    };
  }

  private registerTexture(tex: THREE.Texture): THREE.Texture {
    this.textures.push(tex);
    return tex;
  }

  private createCastGrainTextures(size: number): {
    normal: THREE.CanvasTexture;
    roughness: THREE.CanvasTexture;
  } {
    const hCanvas = document.createElement('canvas');
    hCanvas.width = size;
    hCanvas.height = size;
    const hCtx = hCanvas.getContext('2d')!;
    const img = hCtx.createImageData(size, size);
    const heights = new Float32Array(size * size);

    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    // Ultra-fine bead-blasted die-cast micro-grain (high frequency, zero blobby noise!)
    const coarse = 96;
    const grid = new Float32Array(coarse * coarse);
    for (let i = 0; i < grid.length; i++) grid[i] = rand();

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const gx = (x / size) * coarse;
        const gy = (y / size) * coarse;
        const x0 = Math.floor(gx) % coarse;
        const y0 = Math.floor(gy) % coarse;
        const x1 = (x0 + 1) % coarse;
        const y1 = (y0 + 1) % coarse;
        const fx = gx - Math.floor(gx);
        const fy = gy - Math.floor(gy);
        const top = grid[y0 * coarse + x0] * (1 - fx) + grid[y0 * coarse + x1] * fx;
        const bot = grid[y1 * coarse + x0] * (1 - fx) + grid[y1 * coarse + x1] * fx;
        const macro = top * (1 - fy) + bot * fy;
        const fine = rand() * 0.62 + macro * 0.38;
        heights[y * size + x] = fine;

        const rVal = Math.floor(118 + fine * 76);
        const idx = (y * size + x) * 4;
        img.data[idx] = rVal;
        img.data[idx + 1] = rVal;
        img.data[idx + 2] = rVal;
        img.data[idx + 3] = 255;
      }
    }
    hCtx.putImageData(img, 0, 0);

    const nCanvas = this.heightToNormalCanvas(heights, size, 1.15);

    const roughness = new THREE.CanvasTexture(hCanvas);
    roughness.wrapS = roughness.wrapT = THREE.RepeatWrapping;
    roughness.repeat.set(7, 7);

    const normal = new THREE.CanvasTexture(nCanvas);
    normal.wrapS = normal.wrapT = THREE.RepeatWrapping;
    normal.repeat.set(7, 7);

    this.registerTexture(roughness);
    this.registerTexture(normal);
    return { normal, roughness };
  }

  private createLatheTurnedTextures(size: number): {
    normal: THREE.CanvasTexture;
    roughness: THREE.CanvasTexture;
  } {
    const rCanvas = document.createElement('canvas');
    rCanvas.width = size;
    rCanvas.height = size;
    const rCtx = rCanvas.getContext('2d')!;
    const img = rCtx.createImageData(size, size);
    const heights = new Float32Array(size * size);

    let seed = 4201;
    const rand = () => {
      seed = (seed * 48271) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const rowVal = new Float32Array(size);
    for (let y = 0; y < size; y++) {
      rowVal[y] =
        0.5 +
        0.26 * Math.sin(y * 1.35) +
        0.14 * Math.sin(y * 3.7) +
        (rand() - 0.5) * 0.22;
    }

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const h = Math.min(1, Math.max(0, rowVal[y] + (rand() - 0.5) * 0.06));
        heights[y * size + x] = h;
        const v = Math.floor(72 + h * 68);
        const idx = (y * size + x) * 4;
        img.data[idx] = v;
        img.data[idx + 1] = v;
        img.data[idx + 2] = v;
        img.data[idx + 3] = 255;
      }
    }
    rCtx.putImageData(img, 0, 0);

    const nCanvas = this.heightToNormalCanvas(heights, size, 1.1);
    const roughness = new THREE.CanvasTexture(rCanvas);
    roughness.wrapS = roughness.wrapT = THREE.RepeatWrapping;
    roughness.repeat.set(4, 12);

    const normal = new THREE.CanvasTexture(nCanvas);
    normal.wrapS = normal.wrapT = THREE.RepeatWrapping;
    normal.repeat.set(4, 12);

    this.registerTexture(roughness);
    this.registerTexture(normal);
    return { normal, roughness };
  }

  private createBrushedMetalTextures(size: number): {
    normal: THREE.CanvasTexture;
    roughness: THREE.CanvasTexture;
  } {
    const rCanvas = document.createElement('canvas');
    rCanvas.width = size;
    rCanvas.height = size;
    const rCtx = rCanvas.getContext('2d')!;
    rCtx.fillStyle = '#5c5c5c';
    rCtx.fillRect(0, 0, size, size);

    let seed = 9091;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 1600; i++) {
      const y = rand() * size;
      const len = 45 + rand() * 180;
      const x = rand() * size;
      const shade = Math.floor(62 + rand() * 100);
      rCtx.strokeStyle = `rgba(${shade},${shade},${shade},0.42)`;
      rCtx.lineWidth = 0.55 + rand() * 0.9;
      rCtx.beginPath();
      rCtx.moveTo(x - len, y);
      rCtx.lineTo(x + len, y);
      rCtx.stroke();
    }

    const img = rCtx.getImageData(0, 0, size, size);
    const heights = new Float32Array(size * size);
    for (let i = 0; i < heights.length; i++) {
      heights[i] = img.data[i * 4] / 255;
    }
    const nCanvas = this.heightToNormalCanvas(heights, size, 1.05);

    const roughness = new THREE.CanvasTexture(rCanvas);
    roughness.wrapS = roughness.wrapT = THREE.RepeatWrapping;
    roughness.repeat.set(3, 8);

    const normal = new THREE.CanvasTexture(nCanvas);
    normal.wrapS = normal.wrapT = THREE.RepeatWrapping;
    normal.repeat.set(3, 8);

    this.registerTexture(roughness);
    this.registerTexture(normal);
    return { normal, roughness };
  }

  private createCollectorPatinaTexture(w: number, h: number): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;

    // Smooth continuous Inconel/321 collector thermal patina (NO harsh dark bands / zebra stripes!)
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0.0, '#b5916b');
    grad.addColorStop(0.25, '#a8815c');
    grad.addColorStop(0.50, '#9c7554');
    grad.addColorStop(0.75, '#ad8660');
    grad.addColorStop(1.0, '#b5916b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    for (let x = 0; x < w; x += 4) {
      const alpha = 0.025 + 0.02 * Math.sin(x * 0.13);
      ctx.fillStyle = `rgba(255,232,204,${alpha})`;
      ctx.fillRect(x, 0, 2, h);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 1);
    return this.registerTexture(tex) as THREE.CanvasTexture;
  }

  private createBranchHeatTintTexture(w: number, h: number): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;

    // Single-pass 1:1 physical thermal oxidation gradient along each exhaust branch pipe:
    // Hottest exhaust port exit (straw-silver -> tempered violet-slate blue -> golden amber -> collector bronze)
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0.0, '#c8b69e');
    grad.addColorStop(0.10, '#86788e');
    grad.addColorStop(0.22, '#6d708c');
    grad.addColorStop(0.38, '#9e7254');
    grad.addColorStop(0.68, '#b5885e');
    grad.addColorStop(1.0, '#a67d56');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    return this.registerTexture(tex) as THREE.CanvasTexture;
  }

  private createBraidedNormalTexture(size: number): THREE.CanvasTexture {
    const heights = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = (x / size) * Math.PI * 8;
        const v = (y / size) * Math.PI * 8;
        heights[y * size + x] = 0.5 + 0.25 * Math.sin(u + v) + 0.25 * Math.sin(u - v);
      }
    }
    const nCanvas = this.heightToNormalCanvas(heights, size, 2.0);
    const normal = new THREE.CanvasTexture(nCanvas);
    normal.wrapS = normal.wrapT = THREE.RepeatWrapping;
    normal.repeat.set(3, 20);
    return this.registerTexture(normal) as THREE.CanvasTexture;
  }

  private createNameplateTextures(w: number, h: number): {
    albedo: THREE.CanvasTexture;
    roughness: THREE.CanvasTexture;
  } {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;

    ctx.fillStyle = '#0e1013';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#cfa04c';
    ctx.lineWidth = 16;
    ctx.strokeRect(20, 20, w - 40, h - 40);
    ctx.lineWidth = 3;
    ctx.strokeRect(42, 42, w - 84, h - 84);

    // Spec table grid hairlines
    ctx.strokeStyle = 'rgba(207,160,76,0.42)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(60, 240);
    ctx.lineTo(w - 60, 240);
    ctx.moveTo(60, 340);
    ctx.lineTo(w - 60, 340);
    ctx.moveTo(w * 0.5, 240);
    ctx.lineTo(w * 0.5, h - 60);
    ctx.stroke();

    ctx.fillStyle = '#dfb260';
    ctx.textAlign = 'center';
    ctx.font = 'bold 84px "Rajdhani", sans-serif';
    ctx.fillText('RADIAL IX', w / 2, 145);

    ctx.fillStyle = '#cfd6df';
    ctx.font = '600 32px "JetBrains Mono", monospace';
    ctx.fillText('TYPE R-985 · NINE-CYLINDER AIRCRAFT RADIAL', w / 2, 202);

    ctx.fillStyle = '#cfa04c';
    ctx.font = '500 28px "JetBrains Mono", monospace';
    ctx.fillText('BORE: 132.0 MM', w * 0.27, 300);
    ctx.fillText('STROKE: 132.0 MM', w * 0.73, 300);
    ctx.fillText('ORDER: 1-3-5-7-9-2-4-6-8', w * 0.27, 405);
    ctx.fillText('SERIAL NO. RIX-001', w * 0.73, 405);

    const r = document.createElement('canvas');
    r.width = w;
    r.height = h;
    const rCtx = r.getContext('2d')!;
    rCtx.fillStyle = '#444444';
    rCtx.fillRect(0, 0, w, h);

    const albedo = new THREE.CanvasTexture(c);
    albedo.colorSpace = THREE.SRGBColorSpace;
    const roughness = new THREE.CanvasTexture(r);
    this.registerTexture(albedo);
    this.registerTexture(roughness);
    return { albedo, roughness };
  }

  private heightToNormalCanvas(
    heights: Float32Array,
    size: number,
    strength: number
  ): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const out = ctx.createImageData(size, size);

    const sample = (x: number, y: number) => {
      const sx = ((x % size) + size) % size;
      const sy = ((y % size) + size) % size;
      return heights[sy * size + sx];
    };

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
        const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
        let nx = -dx;
        let ny = -dy;
        let nz = 1.0;
        const inv = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
        nx *= inv;
        ny *= inv;
        nz *= inv;

        const idx = (y * size + x) * 4;
        out.data[idx] = Math.floor((nx * 0.5 + 0.5) * 255);
        out.data[idx + 1] = Math.floor((ny * 0.5 + 0.5) * 255);
        out.data[idx + 2] = Math.floor((nz * 0.5 + 0.5) * 255);
        out.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(out, 0, 0);
    return canvas;
  }

  public dispose(): void {
    for (const tex of this.textures) tex.dispose();
    for (const mat of Object.values(this.materials)) mat.dispose();
  }
}
