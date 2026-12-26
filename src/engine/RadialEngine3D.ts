import * as THREE from 'three';
import {
  EngineKinematicSnapshot,
  SystemLayerId,
  TransparencyConfig
} from '../types';
import { PARTS_MAP } from '../i18n/partsDatabase';
import { ENGINE_SPECS, TAU } from './constants';
import { CombustionFXSystem } from './CombustionFX';
import {
  buildDetailedCarburetorGroup,
  buildDetailedFuelPumpGroup,
  buildDetailedMagnetoGroup,
  buildNacaCowlingAndFlapsAssembly,
  buildThermocoupleHarnessGroup,
  buildVariablePitchPropellerAssembly,
  createAntiHydrolockDrainValveGeometry,
  createBifilarCounterweightGeometries,
  createContouredBaseGasketGeometry,
  createCurvedAirBaffleGeometry,
  createCylinderHeadDeflectorShroudGeometry,
  createDetailedCylinderBarrelGeometry,
  createDetailedPropellerHubFlangeParts,
  createDetailedPushrodGeometry,
  createDetailedRollerTappetGeometry,
  createDetailedValveRetainerParts,
  createDetailedWristPinParts,
  createExhaustBellowsJointGeometry,
  createFigure8WireClipGeometry,
  createFirewallClevisLugGeometry,
  createForgedHoistEyeGeometry,
  createForgedRockerArmGeometries,
  createForgedSlipperPistonGeometry,
  createGroovedMasterBearingShellGeometry,
  createMasterRodKnuckleLockPlates,
  createPerforatedTailpipeShroudGeometry,
  createPiercedHarnessStandoffGeometry,
  createPiercedMountGussetGeometry,
  createPlanetaryNoseReductionGeometries,
  createPortCopperGasketGeometry,
  createPrecisionBearingGeometries,
  createSlottedOilControlRingGeometry,
  createSnapRingCirclipGeometry,
  createSplitCrankWebGeometries,
  createSteppedCompressionRingGeometry,
  createSuperchargerDiffuserVanesGeometry,
  createTBoltBandClampGeometry,
  createTwinTappetGuideBlockGeometry,
  createTwistedSafetyLockwireGeometry,
  makeRoundedRectShape,
  populateDetailedRearAccessories
} from './cadComponents';
import {
  createCorrugatedBootGeometry,
  createCylinderHeadFinsGeometry,
  createDualTrackCamRingGeometry,
  createGraduatedBarrelFinsGeometry,
  createHelicalSpringGeometry,
  createHexBoltGeometry,
  createIBeamArticulatingRodGeometry,
  createMasterRodGeometry,
  createOvalPipeFlangeGeometry,
  createPushrodGlandNutGeometry,
  createSculptedRockerCoverGeometry,
  createSculptedRockerHousingGeometry,
  createSocketCapScrewGeometry,
  createSplinedShaftGeometry,
  createSpurGearGeometry,
  createStudNutWasherGeometry,
  createSuperchargerImpellerGeometry,
  createTaperedCollectorRingGeometry,
  normalizeForMerge,
  setGeometryCavity
} from './geometryHelpers';
import { RadialKinematics } from './kinematics';
import { EngineMaterialLibrary } from './materials';

const SOLID_STENCIL_CAPPABLE_PARTS = new Set<string>([
  'front_crankcase',
  'rear_crankcase',
  'cylinder_barrel',
  'cooling_fins',
  'cylinder_head',
  'rocker_cover',
  'master_rod',
  'articulating_rod',
  'piston_rings',
  'cam_ring',
  'gear_train',
  'planetary_reduction',
  'hoist_eye',
  'naca_cowling'
]);

export type TransparentCategory =
  | 'crankcase'
  | 'cylinder'
  | 'cylinderHead'
  | 'pipes'
  | 'accessories'
  | 'none';

export type CuttableCategory =
  | 'crankcase'
  | 'cylinder'
  | 'singleCyl0'
  | 'exterior'
  | 'internal';

interface ExplodableNode {
  obj: THREE.Object3D;
  basePos: THREE.Vector3;
  explodeOffset: THREE.Vector3;
  stage: 1 | 2 | 3 | 4 | 5 | 6;
  guideWorldAnchor?: () => [THREE.Vector3, THREE.Vector3];
}

interface InstancedFastenerItem {
  baseMatrix: THREE.Matrix4;
  basePos: THREE.Vector3;
  baseQuat: THREE.Quaternion;
  baseScale: THREE.Vector3;
  explodeDirWorld: THREE.Vector3;
  explodeDist: number;
  stage: 1 | 2;
}

interface CylinderKinematicRefs {
  cylinderRoot: THREE.Group;
  pistonGroup: THREE.Group;
  wristPinGroup: THREE.Group;
  intakeValveGroup: THREE.Group;
  exhaustValveGroup: THREE.Group;
  intakeSpringMesh: THREE.Mesh;
  exhaustSpringMesh: THREE.Mesh;
  intakeRetainerMesh: THREE.Object3D;
  exhaustRetainerMesh: THREE.Object3D;
  intakeRockerGroup: THREE.Group;
  exhaustRockerGroup: THREE.Group;
  intakePushrodGroup: THREE.Group;
  exhaustPushrodGroup: THREE.Group;
  intakeTappetGroup: THREE.Group;
  exhaustTappetGroup: THREE.Group;
}

const STAGE_WINDOWS: Record<1 | 2 | 3 | 4 | 5 | 6, [number, number]> = {
  1: [0.00, 0.24],
  2: [0.14, 0.40],
  3: [0.30, 0.56],
  4: [0.46, 0.72],
  5: [0.60, 0.86],
  6: [0.74, 1.00]
};

export const VIRTUAL_ASSEMBLY_STEPS: Array<{
  step: number;
  titleZh: string;
  titleEn: string;
  descZh: string;
  descEn: string;
  partIds: string[];
}> = [
  {
    step: 1,
    titleZh: '曲轴、双摆配重与主滚柱轴承就位',
    titleEn: 'Crankshaft, Bifilar Counterweights & Main Bearings',
    descZh: '安装双片式单拐曲轴、动态减振扇形配重块、前后主滚柱轴承及20齿渐开线花键输出轴。',
    descEn: 'Install two-piece single-throw crankshaft, bifilar counterweights, roller bearings, and 20-spline output shaft.',
    partIds: ['crankshaft', 'counterweight', 'bearings', 'prop_shaft']
  },
  {
    step: 2,
    titleZh: '主连杆与八根工字形副连杆铰接',
    titleEn: 'Master Rod & Eight I-Beam Articulating Rods',
    descZh: '将1号主连杆大端套装于曲柄销，并通过8支硬化铰接销连接其余八根工字形副连杆。',
    descEn: 'Journal Master Rod #1 onto crankpin and articulate 8 forged I-beam rods onto big-end knuckle pins.',
    partIds: ['master_rod', 'articulating_rod']
  },
  {
    step: 3,
    titleZh: '九组活塞、错口活塞环与全浮活塞销安装',
    titleEn: 'Nine Pistons, Ring Sets & Full-Floating Wrist Pins',
    descZh: '装配带气环与刮油环的九个锻铝活塞，穿入中空全浮式活塞销与黄铜卡簧锁定连杆小端。',
    descEn: 'Fit 9 ringed aluminum pistons onto rod small ends using full-floating hollow wrist pins and circlips.',
    partIds: ['piston', 'piston_rings', 'wrist_pin']
  },
  {
    step: 4,
    titleZh: '三段式机匣合箱、前鼻锥行星减速器与配气凸轮/增压叶轮',
    titleEn: 'Three-Tier Crankcase, Nose Planetary Gear, Cam Train & Impeller',
    descZh: '合拢主分体机匣、枪灰凸轮匣与灰蓝烤漆前鼻锥，装入6行星轮减速架、-1/8减速齿轮组、四凸轮双轨凸轮环与18叶离心增压叶轮。',
    descEn: 'Close split crankcase, gunmetal cam section, and battleship-enamel nose housing with 6-pinion planetary carrier, cam ring, and impeller.',
    partIds: ['rear_crankcase', 'front_crankcase', 'planetary_reduction', 'gear_train', 'cam_ring', 'tappet']
  },
  {
    step: 5,
    titleZh: '九组28层散热片气缸体与缸间增压导流板',
    titleEn: 'Nine 28-Fin Steel Cylinder Barrels & Pressure Baffles',
    descZh: '沿40°星形圆周将九个带28层深腔黑氧化渐变散热片的气缸体及缸间卡簧导流挡板装入机匣。',
    descEn: 'Seat 9 black-oxide 28-fin cylinder barrels and anodized inter-cylinder pressure baffles every 40°.',
    partIds: ['cylinder_barrel', 'cooling_fins']
  },
  {
    step: 6,
    titleZh: 'V形双耳鳍片缸盖、双圈气门弹簧与V形外展推杆',
    titleEn: 'V-Ear Finned Heads, Dual Valve Springs & V-Splayed Pushrods',
    descZh: '安装V形双耳精雕气缸盖、倾斜气门、内外双圈同心螺旋弹簧、摇臂、不锈钢V形推杆套管与水滴形摇臂罩。',
    descEn: 'Assemble V-ear finned heads, valves, dual-concentric springs, rockers, V-splayed pushrod tubes, and teardrop covers.',
    partIds: ['cylinder_head', 'intake_valve', 'exhaust_valve', 'valve_spring', 'rocker_arm', 'pushrod', 'pushrod_tube', 'rocker_cover']
  },
  {
    step: 7,
    titleZh: '进排气系统、外圈摇臂回油管、防液锁旋塞与缸温热电偶',
    titleEn: 'Manifolds, Rocker Scavenge Ring, Hydrolock Drains & CHT Sensors',
    descZh: '连接背面放射状进气歧管、渐变截面热氧化排气收集环、外圈18摇臂室回油管、下部气缸防液锁排油旋塞及9缸CHT热电偶线束。',
    descEn: 'Connect radial intake spider, exhaust collector ring, rocker scavenge ring, anti-hydrolock petcocks, and 9-cylinder CHT thermocouple harness.',
    partIds: ['intake_manifold', 'exhaust_manifold', 'exhaust_collector', 'pipe_flanges', 'oil_lines', 'hydrolock_drain', 'cht_thermocouple']
  },
  {
    step: 8,
    titleZh: '屏蔽点火线束、双磁电机、叶片燃油泵、吊装环耳与挂架紧固',
    titleEn: 'Shielded Ignition, Magnetos, Fuel Pump, Hoist Eye, Mount & Fasteners',
    descZh: '安装18支火花塞与屏蔽线束，加装双磁电机、旋转叶片燃油泵、Stromberg化油器、机匣顶部吊装环耳、挂架与全机螺栓。',
    descEn: 'Install 18 spark plugs, shielded harness, magnetos, rotary-vane fuel pump, Stromberg carb, top hoist lifting eye, mount, and bolts.',
    partIds: [
      'spark_plug',
      'ignition_harness',
      'accessory_case',
      'inertia_starter',
      'prop_governor',
      'dc_generator',
      'vacuum_pump',
      'oil_pump',
      'magnetos',
      'fuel_pump',
      'carburetor',
      'hoist_eye',
      'mount_frame',
      'prop_flange',
      'nameplate',
      'seals_gaskets',
      'hex_bolts',
      'nuts_washers'
    ]
  }
];

export class RadialEngine3D {
  public readonly root = new THREE.Group();
  public readonly engineAssembly = new THREE.Group();
  public readonly combustionFX: CombustionFXSystem;

  // Motion-driven core groups
  private readonly crankRotatingGroup = new THREE.Group();
  private readonly impellerGroup = new THREE.Group();
  private readonly camRingGroup = new THREE.Group();
  private readonly counterGearGroup = new THREE.Group();
  private readonly planetarySunGroup = new THREE.Group();
  private readonly planetaryCarrierGroup = new THREE.Group();
  private readonly planetPinionPivots: THREE.Group[] = [];
  private readonly bifilarRollerMeshes: THREE.Mesh[] = [];
  private readonly rearRotatingGears: Array<{ pivot: THREE.Group; ratio: number }> = [];
  private readonly bearingCageGroups: THREE.Group[] = [];
  private readonly masterRodGroup = new THREE.Group();
  private readonly articulatingRodGroups: THREE.Group[] = [];
  private readonly cylinderGroups: THREE.Group[] = [];
  private readonly cylRefs: CylinderKinematicRefs[] = [];
  private carbThrottleUpdater?: (frac01: number) => void;

  // Optional Mountable Aviation Airframe Assemblies (RIX-51 Variable-Pitch Propeller & RIX-52 NACA Ring Cowling)
  private readonly propellerHolderGroup = new THREE.Group();
  private readonly propellerSpinGroup = new THREE.Group();
  private propellerBladePivots: THREE.Group[] = [];
  private propellerInstalled = false;
  private propellerPitchDeg = 24;
  private propellerBlurDiscMesh?: THREE.Mesh;
  private propellerBlurAlphaUniform = { value: 0 };

  // Crank-Synchronized Rear Exhaust Collector Tailpipe Thermal Plume
  private tailpipePlumePoints?: THREE.Points;
  private tailpipePlumePositions?: Float32Array;
  private tailpipePlumeColors?: Float32Array;
  private tailpipeOrigin = new THREE.Vector3();
  private tailpipeExitDir = new THREE.Vector3(0.6, -0.68, -0.35).normalize();
  private tailpipePlumePhase = 0;

  private readonly cowlingHolderGroup = new THREE.Group();
  private cowlFlapPivots: THREE.Group[] = [];
  private cowlingInstalled = false;
  private cowlFlapAngleDeg = 14;

  // Explosion & Assembly management
  private readonly explodables: ExplodableNode[] = [];
  private explosionProgress = 0;
  private guideLines!: THREE.LineSegments;
  private guidePositions!: Float32Array;

  // Instanced fastener batches
  private hexBoltInstanced!: THREE.InstancedMesh;
  private hexBoltItems: InstancedFastenerItem[] = [];
  private socketScrewInstanced!: THREE.InstancedMesh;
  private socketScrewItems: InstancedFastenerItem[] = [];
  private studNutInstanced!: THREE.InstancedMesh;
  private studNutItems: InstancedFastenerItem[] = [];
  private brassGlandInstanced!: THREE.InstancedMesh;
  private brassGlandItems: InstancedFastenerItem[] = [];
  private safetyWireInstanced!: THREE.InstancedMesh;
  private safetyWireItems: InstancedFastenerItem[] = [];

  // Registry
  public readonly allMeshes: THREE.Mesh[] = [];
  public readonly partMeshesMap: Map<string, THREE.Object3D[]> = new Map();
  private readonly meshBaseMaterial = new Map<THREE.Mesh, THREE.Material>();
  private readonly cutBucketMatCache = new Map<string, THREE.Material>();
  private readonly transparentMatCache = new Map<string, THREE.Material>();
  private readonly dimmedMatCache = new Map<string, THREE.Material>();

  private currentTransparency: TransparencyConfig = {
    crankcase: 0,
    cylinder: 0,
    cylinderHead: 0,
    pipes: 0,
    accessories: 0
  };
  private selectedPartId: string | null = null;
  private hoveredPartId: string | null = null;
  private isolatedPartId: string | null = null;
  private hiddenLayers = new Set<SystemLayerId>();
  private blueprintActive = false;
  private readonly blueprintEdgeLines: THREE.LineSegments[] = [];

  // True V-ear valve angle (21°) & dual-concentric valve spring free length
  private readonly valveTiltRad = (21.0 * Math.PI) / 180;
  private readonly valveSpringFreeLen = 0.42;

  constructor(
    public readonly kinematics: RadialKinematics,
    public readonly mats: EngineMaterialLibrary
  ) {
    this.root.name = 'RADIAL_IX_ROOT';
    this.engineAssembly.name = 'RADIAL_IX_ASSEMBLY';
    this.root.add(this.engineAssembly);

    this.buildCrankshaftAndBearings();
    this.buildConnectingRods();
    this.buildCrankcaseAndCamTrain();
    this.buildNineCylindersAndValvetrain();
    this.combustionFX = new CombustionFXSystem(this.cylinderGroups);
    this.buildManifoldsIgnitionAndRearAccessories();
    this.buildOptionalAirframeAssemblies();
    this.buildInstancedFasteners();
    this.buildExplosionGuideLines();
    this.updateVisibility();

    const snap0 = this.kinematics.evaluate(0, 0, 1);
    this.updateKinematics(snap0, 0.016);
  }

  private registerMesh(
    mesh: THREE.Mesh,
    partId: string,
    options: {
      transparentCat?: TransparentCategory;
      cuttableCat?: CuttableCategory;
      cylIndex?: number;
      castShadow?: boolean;
      receiveShadow?: boolean;
      stencilSolid?: boolean;
    } = {}
  ): THREE.Mesh {
    const rec = PARTS_MAP.get(partId);
    const cutCat = options.cuttableCat ?? 'internal';
    mesh.userData.partId = partId;
    mesh.userData.system = rec ? rec.system : 'housingSys';
    mesh.userData.transparentCat = options.transparentCat ?? 'none';
    mesh.userData.cuttableCat = cutCat;
    mesh.userData.stencilSolid =
      options.stencilSolid !== undefined
        ? options.stencilSolid
        : SOLID_STENCIL_CAPPABLE_PARTS.has(partId) && !(mesh as THREE.InstancedMesh).isInstancedMesh;
    if (options.cylIndex !== undefined) {
      mesh.userData.cylIndex = options.cylIndex;
    }
    mesh.castShadow = options.castShadow ?? true;
    mesh.receiveShadow = options.receiveShadow ?? true;

    const rawMat = mesh.material as THREE.Material;
    const cylBucket = options.cylIndex !== undefined ? `_c${options.cylIndex}` : '';
    const bucketKey = `${rawMat.uuid}_${cutCat}${cylBucket}`;
    let isolatedBase = this.cutBucketMatCache.get(bucketKey);
    if (!isolatedBase) {
      if (cutCat === 'internal') {
        isolatedBase = rawMat;
      } else {
        isolatedBase = rawMat.clone();
        isolatedBase.onBeforeCompile = rawMat.onBeforeCompile;
        isolatedBase.customProgramCacheKey = rawMat.customProgramCacheKey;
      }
      this.cutBucketMatCache.set(bucketKey, isolatedBase);
    }
    mesh.material = isolatedBase;

    this.allMeshes.push(mesh);
    this.meshBaseMaterial.set(mesh, isolatedBase);

    const arr = this.partMeshesMap.get(partId) ?? [];
    arr.push(mesh);
    this.partMeshesMap.set(partId, arr);
    return mesh;
  }

  private registerExplodable(
    obj: THREE.Object3D,
    explodeOffset: THREE.Vector3,
    stage: 1 | 2 | 3 | 4 | 5 | 6,
    withGuideLine = true
  ): void {
    const basePos = obj.position.clone();
    let guideWorldAnchor: (() => [THREE.Vector3, THREE.Vector3]) | undefined;

    if (withGuideLine && explodeOffset.lengthSq() > 0.04) {
      guideWorldAnchor = () => {
        const curWorld = new THREE.Vector3();
        obj.getWorldPosition(curWorld);
        const homeWorld = basePos.clone();
        if (obj.parent) {
          obj.parent.localToWorld(homeWorld);
        }
        return [homeWorld, curWorld];
      };
    }

    this.explodables.push({
      obj,
      basePos,
      explodeOffset,
      stage,
      guideWorldAnchor
    });
  }

  private pushBoltInstance(
    list: InstancedFastenerItem[],
    pos: THREE.Vector3,
    outwardNormal: THREE.Vector3,
    scale = 1.0,
    explodeDist = 0.65,
    stage: 1 | 2 = 1
  ): void {
    const quat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      outwardNormal.clone().normalize()
    );
    const sc = new THREE.Vector3(scale, scale, scale);
    const mat = new THREE.Matrix4().compose(pos, quat, sc);
    list.push({
      baseMatrix: mat,
      basePos: pos.clone(),
      baseQuat: quat,
      baseScale: sc,
      explodeDirWorld: outwardNormal.clone().normalize(),
      explodeDist,
      stage
    });
  }

  // ============================================================================
  // 1. Crankshaft, SAE #20 Involute Splined Propeller Hub & Roller Bearings
  // ============================================================================

  private buildCrankshaftAndBearings(): void {
    this.crankRotatingGroup.name = 'CrankshaftRotatingAssembly';
    this.engineAssembly.add(this.crankRotatingGroup);

    const crankSub = new THREE.Group();
    this.crankRotatingGroup.add(crankSub);

    const r = ENGINE_SPECS.crankRadius; // 0.66

    const frontJournPts = [
      new THREE.Vector2(0.145, 0.31),
      new THREE.Vector2(0.375, 0.31),
      new THREE.Vector2(0.355, 0.34),
      new THREE.Vector2(0.355, 0.67),
      new THREE.Vector2(0.435, 0.69), // Machined Oil-Slinger Thrust Collar!
      new THREE.Vector2(0.435, 0.72),
      new THREE.Vector2(0.335, 0.75),
      new THREE.Vector2(0.335, 1.54),
      new THREE.Vector2(0.355, 1.56), // Front Thrust Bearing Retaining Nut Seat
      new THREE.Vector2(0.335, 1.62),
      new THREE.Vector2(0.335, 1.86),
      new THREE.Vector2(0.145, 1.86)
    ];
    const frontJournal = new THREE.Mesh(
      new THREE.LatheGeometry(frontJournPts, 44).rotateX(Math.PI * 0.5),
      this.mats.machinedSteel
    );
    this.registerMesh(frontJournal, 'crankshaft');
    crankSub.add(frontJournal);

    const rearJournPts = [
      new THREE.Vector2(0.135, -1.56),
      new THREE.Vector2(0.265, -1.56),
      new THREE.Vector2(0.285, -1.32),
      new THREE.Vector2(0.325, -0.85),
      new THREE.Vector2(0.375, -0.68), // Rear Bearing Oil-Slinger Collar!
      new THREE.Vector2(0.375, -0.65),
      new THREE.Vector2(0.325, -0.63),
      new THREE.Vector2(0.325, -0.31),
      new THREE.Vector2(0.135, -0.31)
    ];
    const rearJournal = new THREE.Mesh(
      new THREE.LatheGeometry(rearJournPts, 40).rotateX(Math.PI * 0.5),
      this.mats.machinedSteel
    );
    // Splined Accessory-Drive Tail Coupling on Rear Crankshaft End (Z = -1.72..-1.48)
    const rearTailSpline = new THREE.Mesh(
      createSplinedShaftGeometry(0.268, 0.236, 0.132, 16, 0.24),
      this.mats.chromeSteel
    );
    rearTailSpline.position.set(0, 0, -1.74);
    this.registerMesh(rearJournal, 'crankshaft');
    this.registerMesh(rearTailSpline, 'crankshaft');
    crankSub.add(rearJournal, rearTailSpline);

    const pinShape = new THREE.Shape();
    pinShape.absarc(0, 0, 0.282, 0, TAU, false);
    const pinBore = new THREE.Path();
    pinBore.absarc(0, 0, 0.138, 0, TAU, true);
    pinShape.holes.push(pinBore);
    const crankpinGeom = new THREE.ExtrudeGeometry(pinShape, {
      depth: 0.48,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.008,
      bevelSegments: 1,
      curveSegments: 36
    });
    crankpinGeom.translate(0, 0, -0.24);
    const crankpinMesh = new THREE.Mesh(crankpinGeom, this.mats.chromeSteel);
    crankpinMesh.position.set(0, r, 0);
    this.registerMesh(crankpinMesh, 'crankshaft');
    crankSub.add(crankpinMesh);

    const oilPort = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, 0.575, 14),
      this.mats.blackOxideFin
    );
    oilPort.position.set(0, r, 0);
    this.registerMesh(oilPort, 'crankshaft');
    crankSub.add(oilPort);

    const splitWebs = createSplitCrankWebGeometries(r);

    const frontCheek = new THREE.Mesh(splitWebs.frontWeb, this.mats.forgedAlloySteel);
    frontCheek.position.set(0, 0, 0.285);
    const rearSplitCheek = new THREE.Mesh(splitWebs.rearSplitWeb, this.mats.forgedAlloySteel);
    rearSplitCheek.position.set(0, 0, -0.285);
    this.registerMesh(frontCheek, 'crankshaft');
    this.registerMesh(rearSplitCheek, 'crankshaft');
    crankSub.add(frontCheek, rearSplitCheek);

    // Transverse Crankpin Split-Clamping Pinch Bolt + Castle Nut on Rear Crank Cheek!
    const clampBolt = new THREE.Mesh(
      createHexBoltGeometry(0.048, 0.038, 0.064, 0.34),
      this.mats.chromeSteel
    );
    clampBolt.position.set(0.42, r + 0.145, -0.285);
    const clampNut = new THREE.Mesh(
      createStudNutWasherGeometry(0.044, 0.036).rotateX(Math.PI),
      this.mats.chromeSteel
    );
    clampNut.position.set(0.42, r - 0.145, -0.285);
    // Brass Sludge-Trap Plug pressed into Hollow Crankpin End
    const sludgePlug = new THREE.Mesh(
      createHexBoltGeometry(0.088, 0.028, 0.125, 0.04).rotateX(Math.PI * 0.5),
      this.mats.warmBrass
    );
    sludgePlug.position.set(0, r, 0.355);
    for (const cm of [clampBolt, clampNut, sludgePlug]) {
      this.registerMesh(cm, 'crankshaft');
      crankSub.add(cm);
    }

    this.registerExplodable(crankSub, new THREE.Vector3(0, 0, -0.9), 6);

    // 06 Bifilar Dynamic Pendulum Counterweights (T-Root Forged Carrier + Dual-Flanged Dynamic Spool Rollers!)
    const cwGroup = new THREE.Group();
    this.crankRotatingGroup.add(cwGroup);

    const bifilarParts = createBifilarCounterweightGeometries();

    for (const zSign of [-1, 1]) {
      const cw = new THREE.Mesh(bifilarParts.blade, this.mats.forgedAlloySteel);
      cw.position.set(0, 0, zSign * 0.315);
      const rollers = new THREE.Mesh(bifilarParts.pendulumRollers, this.mats.chromeSteel);
      rollers.position.set(0, 0, zSign * 0.315);
      this.bifilarRollerMeshes.push(rollers);
      const bushes = new THREE.Mesh(bifilarParts.brassBushings, this.mats.warmBrass);
      bushes.position.set(0, 0, zSign * 0.315);

      for (const bm of [cw, rollers, bushes]) {
        this.registerMesh(bm, 'counterweight');
        cwGroup.add(bm);
      }
    }
    this.registerExplodable(cwGroup, new THREE.Vector3(0, -1.25, -0.9), 6);

    // 01 SAE #20 20-Tooth Involute Splined Propeller Output Shaft (Z = 1.84 .. 3.04)
    const propShaftGroup = new THREE.Group();
    this.crankRotatingGroup.add(propShaftGroup);

    const rearShoulder = new THREE.Mesh(
      new THREE.CylinderGeometry(0.30, 0.32, 0.34, 36).rotateX(Math.PI * 0.5),
      this.mats.machinedSteel
    );
    rearShoulder.position.set(0, 0, 2.00);
    this.registerMesh(rearShoulder, 'prop_shaft');
    propShaftGroup.add(rearShoulder);

    const rearCone = new THREE.Mesh(
      new THREE.CylinderGeometry(0.295, 0.345, 0.08, 36).rotateX(Math.PI * 0.5),
      this.mats.warmBrass
    );
    rearCone.position.set(0, 0, 2.20);
    this.registerMesh(rearCone, 'prop_shaft');
    propShaftGroup.add(rearCone);

    const splinedMesh = new THREE.Mesh(
      createSplinedShaftGeometry(0.295, 0.258, 0.142, 20, 0.58),
      this.mats.machinedSteel
    );
    splinedMesh.position.set(0, 0, 2.23);
    this.registerMesh(splinedMesh, 'prop_shaft');
    propShaftGroup.add(splinedMesh);

    const frontCone = new THREE.Mesh(
      new THREE.CylinderGeometry(0.278, 0.312, 0.06, 32).rotateX(Math.PI * 0.5),
      this.mats.warmBrass
    );
    frontCone.position.set(0, 0, 2.83);
    this.registerMesh(frontCone, 'prop_shaft');
    propShaftGroup.add(frontCone);

    // 12-Castellation Propeller Locking Thrust Nut + Safety Lock Ring + Knurled Thread Cap
    const castleNutShape = new THREE.Shape();
    castleNutShape.absarc(0, 0, 0.318, 0, TAU, false);
    const castleBore = new THREE.Path();
    castleBore.absarc(0, 0, 0.152, 0, TAU, true);
    castleNutShape.holes.push(castleBore);
    const castleNut = new THREE.Mesh(
      new THREE.ExtrudeGeometry(castleNutShape, {
        depth: 0.11,
        bevelEnabled: true,
        bevelThickness: 0.015,
        bevelSize: 0.012,
        bevelSegments: 2,
        curveSegments: 24
      }),
      this.mats.chromeSteel
    );
    castleNut.position.set(0, 0, 2.86);
    this.registerMesh(castleNut, 'prop_shaft');
    propShaftGroup.add(castleNut);

    const merlonGeom = new THREE.BoxGeometry(0.044, 0.065, 0.038);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU;
      const m = new THREE.Mesh(merlonGeom, this.mats.chromeSteel);
      m.position.set(Math.cos(a) * 0.232, Math.sin(a) * 0.232, 2.985);
      m.rotation.z = a;
      this.registerMesh(m, 'prop_shaft');
      propShaftGroup.add(m);
    }

    // Stainless safety-wire locking ring woven through castle nut
    const safetyWire = new THREE.Mesh(
      new THREE.TorusGeometry(0.242, 0.008, 8, 36),
      this.mats.brushedStainless
    );
    safetyWire.position.set(0, 0, 2.985);
    this.registerMesh(safetyWire, 'prop_shaft');
    propShaftGroup.add(safetyWire);

    // 3D Turned Propeller-Nut Nose Threads (Z = 2.81 .. 2.98) + Recessed Allen Hydraulic Shaft Plug!
    const noseThreadPts: THREE.Vector2[] = [new THREE.Vector2(0.142, 2.80)];
    for (let nt = 0; nt < 6; nt++) {
      const z0 = 2.81 + nt * 0.026;
      noseThreadPts.push(new THREE.Vector2(0.268, z0 + 0.012));
      noseThreadPts.push(new THREE.Vector2(0.248, z0 + 0.024));
    }
    noseThreadPts.push(new THREE.Vector2(0.256, 2.99), new THREE.Vector2(0.142, 2.99));
    const noseThreads = new THREE.Mesh(
      new THREE.LatheGeometry(noseThreadPts, 36).rotateX(Math.PI * 0.5),
      this.mats.machinedSteel
    );
    this.registerMesh(noseThreads, 'prop_shaft');
    propShaftGroup.add(noseThreads);

    const shaftOilPlug = new THREE.Mesh(
      createSocketCapScrewGeometry(0.132, 0.048).rotateX(Math.PI * 0.5),
      this.mats.agedCopper
    );
    shaftOilPlug.position.set(0, 0, 2.95);
    this.registerMesh(shaftOilPlug, 'prop_shaft');
    propShaftGroup.add(shaftOilPlug);

    // Authentic Split Stainless Cotter Pin locking the front 8-slot Castle Thrust Nut across the shaft nose!
    const cotterLoop = new THREE.Mesh(
      new THREE.TorusGeometry(0.024, 0.0075, 8, 16),
      this.mats.brushedStainless
    );
    cotterLoop.position.set(0, 0.342, 2.985);
    const cotterShank = new THREE.Mesh(
      new THREE.CylinderGeometry(0.009, 0.009, 0.66, 8),
      this.mats.brushedStainless
    );
    cotterShank.position.set(0, 0.0, 2.985);
    const cotterProngL = new THREE.Mesh(
      new THREE.CylinderGeometry(0.007, 0.007, 0.08, 6).rotateZ(0.65),
      this.mats.brushedStainless
    );
    cotterProngL.position.set(-0.022, -0.345, 2.985);
    const cotterProngR = new THREE.Mesh(
      new THREE.CylinderGeometry(0.007, 0.007, 0.08, 6).rotateZ(-0.65),
      this.mats.brushedStainless
    );
    cotterProngR.position.set(0.022, -0.345, 2.985);
    for (const cp of [cotterLoop, cotterShank, cotterProngL, cotterProngR]) {
      this.registerMesh(cp, 'prop_shaft');
      propShaftGroup.add(cp);
    }

    this.registerExplodable(propShaftGroup, new THREE.Vector3(0, 0, 1.85), 5);

    // 02 Forged Hamilton-Standard Style Propeller Hub Mounting Spider Flange + Split Centering Cone (Z = 2.11)
    const flangeGroup = new THREE.Group();
    this.crankRotatingGroup.add(flangeGroup);

    const hubParts = createDetailedPropellerHubFlangeParts();
    const flMesh = new THREE.Mesh(hubParts.forgedHub, this.mats.machinedSteel);
    flMesh.position.set(0, 0, 2.11);
    const flBoltsMesh = new THREE.Mesh(hubParts.chromeBoltsAndWire, this.mats.chromeSteel);
    flBoltsMesh.position.set(0, 0, 2.11);
    const flConesMesh = new THREE.Mesh(hubParts.brassCones, this.mats.warmBrass);
    flConesMesh.position.set(0, 0, 2.11);
    for (const fm of [flMesh, flBoltsMesh, flConesMesh]) {
      this.registerMesh(fm, 'prop_flange');
      flangeGroup.add(fm);
    }
    this.registerExplodable(flangeGroup, new THREE.Vector3(0, 0, 3.1), 1);

    // 30 Main Roller Bearings & Front Thrust Ball Bearing
    this.buildBearingAssembly(0.56, 0.355, 0.59, 14, false, new THREE.Vector3(0, 0, 0.95));
    this.buildBearingAssembly(-0.56, 0.325, 0.56, 14, false, new THREE.Vector3(0, 0, -1.15));
    this.buildBearingAssembly(1.72, 0.335, 0.54, 12, true, new THREE.Vector3(0, 0, 2.15));
  }

  private buildBearingAssembly(
    zPos: number,
    innerR: number,
    outerR: number,
    elementCount: number,
    isBall: boolean,
    explodeVec: THREE.Vector3
  ): void {
    const bGroup = new THREE.Group();
    bGroup.position.set(0, 0, zPos);
    this.engineAssembly.add(bGroup);

    const brgGeoms = createPrecisionBearingGeometries(innerR, outerR, elementCount, isBall, 0.165);

    const racesMesh = new THREE.Mesh(brgGeoms.races, this.mats.chromeSteel);
    this.registerMesh(racesMesh, 'bearings');
    bGroup.add(racesMesh);

    const cageGroup = new THREE.Group();
    bGroup.add(cageGroup);
    this.bearingCageGroups.push(cageGroup);

    const cageMesh = new THREE.Mesh(brgGeoms.brassCage, this.mats.warmBrass);
    const elemsMesh = new THREE.Mesh(brgGeoms.rollingElements, this.mats.chromeSteel);
    this.registerMesh(cageMesh, 'bearings');
    this.registerMesh(elemsMesh, 'bearings');
    cageGroup.add(cageMesh, elemsMesh);

    this.registerExplodable(bGroup, explodeVec, 5);
  }

  // ============================================================================
  // 2. Master Connecting Rod (#1) & Eight Articulating Connecting Rods (#2..#9)
  // ============================================================================

  private buildConnectingRods(): void {
    const knuckleCoords = this.kinematics.calibrations
      .slice(1)
      .map((c) => ({ x: c.localKnuckleX, y: c.localKnuckleY }));

    this.masterRodGroup.name = 'MasterConnectingRod';
    this.engineAssembly.add(this.masterRodGroup);

    const masterVisual = new THREE.Group();
    this.masterRodGroup.add(masterVisual);

    const masterGeom = createMasterRodGeometry(ENGINE_SPECS.masterRodLength, knuckleCoords);
    const masterMesh = new THREE.Mesh(masterGeom, this.mats.forgedAlloySteel);
    this.registerMesh(masterMesh, 'master_rod');
    masterVisual.add(masterMesh);

    const makeBushing = (rOut: number, rIn: number, len: number) => {
      const s = new THREE.Shape();
      s.absarc(0, 0, rOut, 0, TAU, false);
      const h = new THREE.Path();
      h.absarc(0, 0, rIn, 0, TAU, true);
      s.holes.push(h);
      const g = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false, curveSegments: 28 });
      g.translate(0, 0, -len * 0.5);
      return g;
    };

    // Steel-backed flanged master-rod crankpin sleeve bearing with internal oil groove & 8 radial knuckle-pin feed ports!
    const bigBush = new THREE.Mesh(
      createGroovedMasterBearingShellGeometry(0.298, 0.281, 0.43),
      this.mats.warmBrass
    );
    this.registerMesh(bigBush, 'master_rod');
    masterVisual.add(bigBush);

    const smallBush = new THREE.Mesh(makeBushing(0.088, 0.074, 0.29), this.mats.warmBrass);
    smallBush.position.set(0, ENGINE_SPECS.masterRodLength, 0);
    this.registerMesh(smallBush, 'master_rod');
    masterVisual.add(smallBush);

    const knPinGeom = new THREE.CylinderGeometry(0.058, 0.058, 0.40, 18).rotateX(Math.PI * 0.5);
    const knCoreOilGeom = new THREE.CylinderGeometry(0.024, 0.024, 0.415, 12).rotateX(Math.PI * 0.5);

    for (const kc of knuckleCoords) {
      const kp = new THREE.Mesh(knPinGeom, this.mats.chromeSteel);
      kp.position.set(kc.x, kc.y, 0);
      const kCore = new THREE.Mesh(knCoreOilGeom, this.mats.blackOxideFin);
      kCore.position.set(kc.x, kc.y, 0);
      this.registerMesh(kp, 'master_rod');
      this.registerMesh(kCore, 'master_rod');
      masterVisual.add(kp, kCore);
    }

    // 4 Figure-8 Paired Knuckle-Pin Locking Spider Retainer Plates + Allen Screws!
    const lockSpiderMesh = new THREE.Mesh(
      createMasterRodKnuckleLockPlates(knuckleCoords),
      this.mats.warmBrass
    );
    this.registerMesh(lockSpiderMesh, 'master_rod');
    masterVisual.add(lockSpiderMesh);

    this.registerExplodable(masterVisual, new THREE.Vector3(0, 0.65, 0.65), 6);

    const sharedArticGeom = createIBeamArticulatingRodGeometry(
      ENGINE_SPECS.articulatingRodLength
    );
    const sharedArticBushBig = makeBushing(0.084, 0.062, 0.17);
    const sharedArticBushSmall = makeBushing(0.082, 0.068, 0.18);

    for (let i = 1; i < ENGINE_SPECS.cylinderCount; i++) {
      const rodKinematicHolder = new THREE.Group();
      rodKinematicHolder.name = `ArticulatingRod_${i + 1}`;
      this.engineAssembly.add(rodKinematicHolder);
      this.articulatingRodGroups.push(rodKinematicHolder);

      const rodVisual = new THREE.Group();
      rodKinematicHolder.add(rodVisual);

      const rodMesh = new THREE.Mesh(sharedArticGeom, this.mats.forgedAlloySteel);
      this.registerMesh(rodMesh, 'articulating_rod', { cylIndex: i });
      rodVisual.add(rodMesh);

      const b1 = new THREE.Mesh(sharedArticBushBig, this.mats.warmBrass);
      const b2 = new THREE.Mesh(sharedArticBushSmall, this.mats.warmBrass);
      b2.position.set(0, ENGINE_SPECS.articulatingRodLength, 0);
      this.registerMesh(b1, 'articulating_rod', { cylIndex: i });
      this.registerMesh(b2, 'articulating_rod', { cylIndex: i });
      rodVisual.add(b1, b2);

      this.registerExplodable(
        rodVisual,
        new THREE.Vector3(0, 0.55, 0.45 + (i % 2) * 0.14),
        6
      );
    }
  }

  // ============================================================================
  // 3. Smithsonian P&W Three-Piece Bolted Crankcase, Spot-Faced Bosses & Governor
  // ============================================================================

  private buildCrankcaseAndCamTrain(): void {
    const frontCaseGroup = new THREE.Group();
    frontCaseGroup.name = 'FrontCrankcase';
    this.engineAssembly.add(frontCaseGroup);

    // ---- TIER 2: Intermediate Dark-Gunmetal Cam & Tappet Section (Z = 0.58 .. 1.24) ----
    const camDrumPts = [
      new THREE.Vector2(1.74, 0.62),
      new THREE.Vector2(1.56, 0.72),
      new THREE.Vector2(1.50, 0.96),
      new THREE.Vector2(1.45, 1.15),
      new THREE.Vector2(1.30, 1.23),
      new THREE.Vector2(1.15, 1.23),
      new THREE.Vector2(1.30, 1.10),
      new THREE.Vector2(1.36, 0.70),
      new THREE.Vector2(1.74, 0.62)
    ];
    const camDrumGeom = new THREE.LatheGeometry(camDrumPts, 81).rotateX(Math.PI * 0.5);
    setGeometryCavity(camDrumGeom, 0.24);
    const camDrumMesh = new THREE.Mesh(camDrumGeom, this.mats.crankcaseGunmetal);
    this.registerMesh(camDrumMesh, 'front_crankcase', {
      transparentCat: 'crankcase',
      cuttableCat: 'crankcase'
    });
    frontCaseGroup.add(camDrumMesh);

    // Scalloped 27-Lug Forged Front Cam-to-Main-Case Bolting Flange (Z = 0.58..0.66, Cast Aluminum — eliminates mirror-saucer glare!)
    const camFlangeShape = new THREE.Shape();
    const flangeSegs = 162;
    for (let s = 0; s <= flangeSegs; s++) {
      const a = (s / flangeSegs) * TAU;
      const nonagonWave = 0.026 * Math.cos((a - Math.PI * 0.5) * 9);
      const boltScallop = 0.014 * Math.cos((a - Math.PI * 0.5) * 27);
      const rad = 2.00 + nonagonWave + boltScallop;
      const x = Math.cos(a) * rad;
      const y = Math.sin(a) * rad;
      if (s === 0) camFlangeShape.moveTo(x, y);
      else camFlangeShape.lineTo(x, y);
    }
    camFlangeShape.closePath();
    const camFlangeHole = new THREE.Path();
    camFlangeHole.absarc(0, 0, 1.66, 0, TAU, true);
    camFlangeShape.holes.push(camFlangeHole);
    const rearCamFlangeGeom = new THREE.ExtrudeGeometry(camFlangeShape, {
      depth: 0.072,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 2
    });
    rearCamFlangeGeom.translate(0, 0, 0.584);
    setGeometryCavity(rearCamFlangeGeom, 0.22);
    const rearCamFlange = new THREE.Mesh(rearCamFlangeGeom, this.mats.castAluminum);
    this.registerMesh(rearCamFlange, 'front_crankcase', {
      transparentCat: 'crankcase',
      cuttableCat: 'crankcase'
    });
    frontCaseGroup.add(rearCamFlange);

    // CNC-Machined Nose-to-Cam Bolting Ring (Z = 1.19..1.26, R = 1.14..1.36)
    const midFlangePts = [
      new THREE.Vector2(1.14, 1.19),
      new THREE.Vector2(1.36, 1.19),
      new THREE.Vector2(1.36, 1.26),
      new THREE.Vector2(1.14, 1.26),
      new THREE.Vector2(1.14, 1.19)
    ];
    const midFlange = new THREE.Mesh(
      new THREE.LatheGeometry(midFlangePts, 72).rotateX(Math.PI * 0.5),
      this.mats.castAluminum
    );
    this.registerMesh(midFlange, 'front_crankcase', {
      transparentCat: 'crankcase',
      cuttableCat: 'crankcase'
    });
    frontCaseGroup.add(midFlange);

    // 18 Raised 3D Spot-Faced Bolt Boss Pockets (with satin CNC spot-faced seats!)
    const spotBossGeom = new THREE.CylinderGeometry(0.058, 0.072, 0.095, 16).rotateX(
      Math.PI * 0.5
    );
    const spotSeatGeom = new THREE.CylinderGeometry(0.050, 0.050, 0.012, 16).rotateX(
      Math.PI * 0.5
    );
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * TAU;
      const bx = Math.sin(a) * 1.28;
      const by = Math.cos(a) * 1.28;
      const boss = new THREE.Mesh(spotBossGeom, this.mats.battleshipEnamel);
      boss.position.set(bx, by, 1.258);
      const seat = new THREE.Mesh(spotSeatGeom, this.mats.machinedAluminum);
      seat.position.set(bx, by, 1.306);
      this.registerMesh(boss, 'front_crankcase', {
        transparentCat: 'crankcase',
        cuttableCat: 'crankcase'
      });
      this.registerMesh(seat, 'front_crankcase', {
        transparentCat: 'crankcase',
        cuttableCat: 'crankcase'
      });
      frontCaseGroup.add(boss, seat);
    }

    // ---- TIER 1: Bell-Contoured Pratt & Whitney Battleship Blue-Grey Nose Reduction Housing (Z = 1.24 .. 1.98) ----
    const noseConePts = [
      new THREE.Vector2(1.24, 1.24),
      new THREE.Vector2(1.20, 1.32),
      new THREE.Vector2(1.13, 1.42),
      new THREE.Vector2(1.03, 1.53),
      new THREE.Vector2(0.92, 1.64),
      new THREE.Vector2(0.81, 1.75),
      new THREE.Vector2(0.72, 1.85),
      new THREE.Vector2(0.67, 1.92),
      new THREE.Vector2(0.67, 1.97),
      new THREE.Vector2(0.38, 1.97),
      new THREE.Vector2(0.38, 1.82),
      new THREE.Vector2(0.54, 1.78),
      new THREE.Vector2(0.56, 1.58),
      new THREE.Vector2(0.84, 1.38),
      new THREE.Vector2(1.10, 1.24),
      new THREE.Vector2(1.24, 1.24)
    ];
    const noseConeMesh = new THREE.Mesh(
      new THREE.LatheGeometry(noseConePts, 80).rotateX(Math.PI * 0.5),
      this.mats.battleshipEnamel
    );
    this.registerMesh(noseConeMesh, 'front_crankcase', {
      transparentCat: 'crankcase',
      cuttableCat: 'crankcase'
    });
    frontCaseGroup.add(noseConeMesh);

    // 9 Low-Relief Curved Cast Nose Strengthening Webs + 9 Inter-Cylinder Cam-Housing Ribs (flush organic cast relief, zero flat blades!)
    const makeContouredCastRib = (pts2d: Array<[number, number]>, thick: number) => {
      const s = new THREE.Shape();
      pts2d.forEach(([rVal, zVal], idx) => {
        if (idx === 0) s.moveTo(rVal, zVal);
        else s.lineTo(rVal, zVal);
      });
      s.closePath();
      const g = new THREE.ExtrudeGeometry(s, {
        depth: thick,
        bevelEnabled: true,
        bevelThickness: 0.009,
        bevelSize: 0.007,
        bevelSegments: 2
      });
      const pa = g.attributes.position;
      for (let v = 0; v < pa.count; v++) {
        const rv = pa.getX(v);
        const zv = pa.getY(v);
        const tv = pa.getZ(v) - thick * 0.5;
        pa.setXYZ(v, tv, rv, zv);
      }
      g.computeVertexNormals();
      setGeometryCavity(g, 0.24);
      return g;
    };

    const noseWebGeom = makeContouredCastRib(
      [
        [0.66, 1.90],
        [0.83, 1.75],
        [1.05, 1.53],
        [1.21, 1.32],
        [1.13, 1.28],
        [0.62, 1.84]
      ],
      0.036
    );
    const camValleyWebGeom = makeContouredCastRib(
      [
        [1.46, 1.12],
        [1.54, 0.90],
        [1.72, 0.65],
        [1.58, 0.65],
        [1.38, 1.08]
      ],
      0.044
    );

    for (let i = 0; i < 9; i++) {
      const valleyAng = -(i * 40 + 20) * (Math.PI / 180);
      const r1 = new THREE.Mesh(noseWebGeom, this.mats.battleshipEnamel);
      r1.rotation.z = valleyAng;
      const r2 = new THREE.Mesh(camValleyWebGeom, this.mats.crankcaseGunmetal);
      r2.rotation.z = valleyAng;
      this.registerMesh(r1, 'front_crankcase', {
        transparentCat: 'crankcase',
        cuttableCat: 'crankcase'
      });
      this.registerMesh(r2, 'front_crankcase', {
        transparentCat: 'crankcase',
        cuttableCat: 'crankcase'
      });
      frontCaseGroup.add(r1, r2);
    }

    // Scalloped 12-Bolt CNC-Machined Front Thrust Bearing Retainer Plate + Safety-Wire Ring
    const thrustShape = new THREE.Shape();
    for (let s = 0; s <= 72; s++) {
      const a = (s / 72) * TAU;
      const rad = 0.65 + 0.024 * Math.cos(a * 12);
      const x = Math.cos(a) * rad;
      const y = Math.sin(a) * rad;
      if (s === 0) thrustShape.moveTo(x, y);
      else thrustShape.lineTo(x, y);
    }
    thrustShape.closePath();
    const thrustHole = new THREE.Path();
    thrustHole.absarc(0, 0, 0.375, 0, TAU, true);
    thrustShape.holes.push(thrustHole);
    const thrustPlate = new THREE.Mesh(
      new THREE.ExtrudeGeometry(thrustShape, {
        depth: 0.038,
        bevelEnabled: true,
        bevelThickness: 0.008,
        bevelSize: 0.008,
        bevelSegments: 1
      }),
      this.mats.machinedAluminum
    );
    thrustPlate.position.set(0, 0, 1.965);
    this.registerMesh(thrustPlate, 'front_crankcase', {
      transparentCat: 'crankcase',
      cuttableCat: 'crankcase'
    });
    frontCaseGroup.add(thrustPlate);

    const thrustSafetyWire = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.006, 6, 48),
      this.mats.brushedStainless
    );
    thrustSafetyWire.position.set(0, 0, 2.025);
    this.registerMesh(thrustSafetyWire, 'front_crankcase', {
      transparentCat: 'crankcase',
      cuttableCat: 'crankcase'
    });
    frontCaseGroup.add(thrustSafetyWire);

    // Brass Magneto Ignition Timing Degree Arc Plate & Steel TDC Pointer Pin at 12 o'clock on Front Thrust Plate!
    const timingArcShape = new THREE.Shape();
    timingArcShape.absarc(0, 0, 0.72, Math.PI * 0.34, Math.PI * 0.66, false);
    timingArcShape.absarc(0, 0, 0.63, Math.PI * 0.66, Math.PI * 0.34, true);
    timingArcShape.closePath();
    const timingScaleArc = new THREE.Mesh(
      new THREE.ExtrudeGeometry(timingArcShape, {
        depth: 0.016,
        bevelEnabled: true,
        bevelThickness: 0.003,
        bevelSize: 0.003,
        bevelSegments: 1,
        curveSegments: 24
      }),
      this.mats.warmBrass
    );
    timingScaleArc.position.set(0, 0, 2.006);
    const tdcPointerNeedle = new THREE.Mesh(
      new THREE.ConeGeometry(0.018, 0.12, 8).rotateZ(Math.PI),
      this.mats.chromeSteel
    );
    tdcPointerNeedle.position.set(0, 0.61, 2.032);
    this.registerMesh(timingScaleArc, 'front_crankcase', {
      transparentCat: 'crankcase',
      cuttableCat: 'crankcase'
    });
    this.registerMesh(tdcPointerNeedle, 'front_crankcase', {
      transparentCat: 'crankcase',
      cuttableCat: 'crankcase'
    });
    frontCaseGroup.add(timingScaleArc, tdcPointerNeedle);

    // 9 Raised 3D Degree Graduation Hash Ticks (-28° .. TDC .. +28°) across the Front Brass Ignition Timing Arc!
    const tickGeomMajor = new THREE.BoxGeometry(0.008, 0.042, 0.008);
    const tickGeomMinor = new THREE.BoxGeometry(0.006, 0.026, 0.007);
    for (let tk = -4; tk <= 4; tk++) {
      const aTick = Math.PI * 0.5 + tk * 0.11;
      const isMajor = tk % 2 === 0;
      const tick = new THREE.Mesh(
        isMajor ? tickGeomMajor : tickGeomMinor,
        this.mats.chromeSteel
      );
      tick.position.set(Math.cos(aTick) * 0.675, Math.sin(aTick) * 0.675, 2.025);
      tick.rotation.z = aTick - Math.PI * 0.5;
      this.registerMesh(tick, 'front_crankcase', {
        transparentCat: 'crankcase',
        cuttableCat: 'crankcase',
        stencilSolid: false
      });
      frontCaseGroup.add(tick);
    }

    // Constant-Speed Propeller Governor Unit + V-Groove Control Pulley + 4 Flange Bolts + Copper Hydraulic Oil Line!
    const govTower = new THREE.Group();
    govTower.position.set(0.38, 1.00, 1.50);
    govTower.rotation.z = -0.36;
    govTower.rotation.x = 0.34;
    const govBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.135, 0.168, 0.22, 24),
      this.mats.battleshipEnamel
    );
    const govFlangeShape = makeRoundedRectShape(0.32, 0.32, 0.065);
    const govFlange = new THREE.Mesh(
      new THREE.ExtrudeGeometry(govFlangeShape, {
        depth: 0.036,
        bevelEnabled: true,
        bevelThickness: 0.005,
        bevelSize: 0.005,
        bevelSegments: 1
      })
        .rotateX(Math.PI * 0.5)
        .translate(0, 0.12, 0),
      this.mats.machinedAluminum
    );
    const govCapPts = [
      new THREE.Vector2(0.001, 0.33),
      new THREE.Vector2(0.095, 0.32),
      new THREE.Vector2(0.118, 0.28),
      new THREE.Vector2(0.122, 0.12),
      new THREE.Vector2(0.001, 0.12)
    ];
    const govCap = new THREE.Mesh(new THREE.LatheGeometry(govCapPts, 24), this.mats.glossBlackEnamel);

    // V-Groove Spoked Brass Control-Cable Sheave Pulley
    const pulleyPts = [
      new THREE.Vector2(0.025, -0.018),
      new THREE.Vector2(0.116, -0.018),
      new THREE.Vector2(0.116, -0.009),
      new THREE.Vector2(0.094, 0.0),
      new THREE.Vector2(0.116, 0.009),
      new THREE.Vector2(0.116, 0.018),
      new THREE.Vector2(0.025, 0.018)
    ];
    const govPulley = new THREE.Mesh(
      new THREE.LatheGeometry(pulleyPts, 24).rotateX(Math.PI * 0.5),
      this.mats.warmBrass
    );
    govPulley.position.set(0.125, 0.22, 0.06);
    const govBrassNut = new THREE.Mesh(
      createStudNutWasherGeometry(0.036, 0.034),
      this.mats.warmBrass
    );
    govBrassNut.position.y = 0.33;
    for (const gm of [govBase, govFlange, govCap, govPulley, govBrassNut]) {
      this.registerMesh(gm, 'prop_governor', {
        transparentCat: 'accessories',
        cuttableCat: 'exterior'
      });
      govTower.add(gm);
    }
    for (const [gx, gz] of [
      [-0.105, -0.105],
      [0.105, -0.105],
      [-0.105, 0.105],
      [0.105, 0.105]
    ]) {
      const gb = new THREE.Mesh(createSocketCapScrewGeometry(0.018, 0.018), this.mats.chromeSteel);
      gb.position.set(gx, 0.122, gz);
      this.registerMesh(gb, 'prop_governor', {
        transparentCat: 'accessories',
        cuttableCat: 'exterior'
      });
      govTower.add(gb);
    }
    frontCaseGroup.add(govTower);
    this.registerExplodable(govTower, new THREE.Vector3(0.55, 1.05, 0.85), 1);

    // Copper hydraulic oil transfer tube + Twin Hex Brass Compression Union Nuts!
    const govOilGroup = new THREE.Group();
    frontCaseGroup.add(govOilGroup);
    const govOilCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.42, 0.96, 1.62),
      new THREE.Vector3(0.56, 0.72, 1.84),
      new THREE.Vector3(0.46, 0.34, 1.94)
    ]);
    const govOilTube = new THREE.Mesh(
      new THREE.TubeGeometry(govOilCurve, 18, 0.024, 10, false),
      this.mats.agedCopper
    );
    this.registerMesh(govOilTube, 'prop_governor', {
      transparentCat: 'pipes',
      cuttableCat: 'exterior'
    });
    govOilGroup.add(govOilTube);

    for (const uParam of [0.02, 0.98]) {
      const uPt = govOilCurve.getPoint(uParam);
      const uTan = govOilCurve.getTangent(uParam);
      const uNut = new THREE.Mesh(
        new THREE.CylinderGeometry(0.042, 0.042, 0.056, 6),
        this.mats.warmBrass
      );
      uNut.position.copy(uPt);
      uNut.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), uTan);
      this.registerMesh(uNut, 'prop_governor', {
        transparentCat: 'pipes',
        cuttableCat: 'exterior'
      });
      govOilGroup.add(uNut);
    }
    this.registerExplodable(govOilGroup, new THREE.Vector3(0.45, 0.75, 0.95), 1, false);

    // 9 Paired Cast Gunmetal Pedestals + CNC-Machined Figure-8 Twin-Bore Tappet Guide Flange Blocks + Bronze Guide Sleeves!
    const twinPedestalGeom = new THREE.ExtrudeGeometry(makeRoundedRectShape(0.62, 0.24, 0.09), {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 2
    })
      .rotateX(Math.PI * 0.5)
      .translate(0, 0.06, 0);
    setGeometryCavity(twinPedestalGeom, 0.30);
    const twinBlockGeom = createTwinTappetGuideBlockGeometry();
    const bronzeGuideGeom = new THREE.CylinderGeometry(0.068, 0.076, 0.20, 18);

    for (let i = 0; i < 9; i++) {
      const blockHolder = new THREE.Group();
      blockHolder.rotation.z = -i * ENGINE_SPECS.sectorAngleRad;

      const pedestal = new THREE.Mesh(twinPedestalGeom, this.mats.crankcaseGunmetal);
      pedestal.position.set(0, 1.38, 1.08);
      const block = new THREE.Mesh(twinBlockGeom, this.mats.machinedAluminum);
      block.position.set(0, 1.44, 1.08);
      this.registerMesh(pedestal, 'front_crankcase', {
        transparentCat: 'crankcase',
        cuttableCat: 'crankcase'
      });
      this.registerMesh(block, 'front_crankcase', {
        transparentCat: 'crankcase',
        cuttableCat: 'crankcase'
      });
      blockHolder.add(pedestal, block);

      for (const side of [-1, 1]) {
        const guide = new THREE.Mesh(bronzeGuideGeom, this.mats.warmBrass);
        guide.position.set(side * 0.19, 1.48, 1.08);
        guide.rotation.z = -side * 0.092;
        guide.rotation.x = -0.082;
        this.registerMesh(guide, 'front_crankcase', {
          transparentCat: 'crankcase',
          cuttableCat: 'crankcase'
        });
        blockHolder.add(guide);
      }
      frontCaseGroup.add(blockHolder);
    }

    const frontSeal = new THREE.Mesh(
      new THREE.TorusGeometry(0.37, 0.034, 12, 36),
      this.mats.sealRubber
    );
    frontSeal.position.set(0, 0, 2.005);
    this.registerMesh(frontSeal, 'seals_gaskets', { transparentCat: 'crankcase' });
    frontCaseGroup.add(frontSeal);

    this.registerExplodable(frontCaseGroup, new THREE.Vector3(0, 0, 1.75), 5);

    // 40 High-Res Engraved Brass & Black Enamel Curved Engine Data Nameplate
    const plateGroup = new THREE.Group();
    plateGroup.position.set(0, -0.94, 1.62);
    plateGroup.rotation.x = 0.68;
    this.engineAssembly.add(plateGroup);

    const plateBacking = new THREE.Mesh(
      new THREE.ExtrudeGeometry(makeRoundedRectShape(0.64, 0.32, 0.036), {
        depth: 0.022,
        bevelEnabled: true,
        bevelThickness: 0.004,
        bevelSize: 0.004,
        bevelSegments: 1
      }).translate(0, 0, -0.011),
      this.mats.warmBrass
    );
    const plateFace = new THREE.Mesh(
      new THREE.PlaneGeometry(0.59, 0.275),
      this.mats.nameplateMat
    );
    plateFace.position.z = 0.016;
    this.registerMesh(plateBacking, 'nameplate', {
      transparentCat: 'crankcase',
      cuttableCat: 'crankcase'
    });
    this.registerMesh(plateFace, 'nameplate', {
      transparentCat: 'crankcase',
      cuttableCat: 'crankcase'
    });
    plateGroup.add(plateBacking, plateFace);

    const rivetGeom = new THREE.SphereGeometry(0.015, 10, 8);
    for (const rx of [-0.275, 0.275]) {
      for (const ry of [-0.118, 0.118]) {
        const rv = new THREE.Mesh(rivetGeom, this.mats.warmBrass);
        rv.position.set(rx, ry, 0.015);
        this.registerMesh(rv, 'nameplate', {
          transparentCat: 'crankcase',
          cuttableCat: 'crankcase'
        });
        plateGroup.add(rv);
      }
    }
    this.registerExplodable(plateGroup, new THREE.Vector3(0, -0.55, 2.85), 1);

    // ---- TIER 3: Solid Forged 9-Faceted (Nonagonal) Split Main Crankcase & Ribbed Supercharger Volute (04) ----
    const rearCaseGroup = new THREE.Group();
    rearCaseGroup.name = 'MainAndRearCrankcase';
    this.engineAssembly.add(rearCaseGroup);

    // Nonagonal Forged Front & Rear Main Crankcase End Webs + Bearing Diaphragms (zero gaps at cylinder deck corners!)
    const makeNonagonalEndFrame = (zOuter: number, zInner: number) => {
      const outerS = new THREE.Shape();
      const nSegs = 144;
      for (let s = 0; s <= nSegs; s++) {
        const a = (s / nSegs) * TAU;
        // 9-faceted forged barrel contour: R=1.95 on cylinder flats (90° - i*40°), R=2.03 at inter-cylinder corners!
        const rad = 1.985 - 0.035 * Math.cos((a - Math.PI * 0.5) * 9);
        const x = Math.cos(a) * rad;
        const y = Math.sin(a) * rad;
        if (s === 0) outerS.moveTo(x, y);
        else outerS.lineTo(x, y);
      }
      outerS.closePath();
      const bearingBore = new THREE.Path();
      bearingBore.absarc(0, 0, 0.56, 0, TAU, true);
      outerS.holes.push(bearingBore);

      const depth = Math.abs(zOuter - zInner);
      const g = new THREE.ExtrudeGeometry(outerS, {
        depth,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.010,
        bevelSegments: 2
      });
      g.translate(0, 0, Math.min(zOuter, zInner));
      setGeometryCavity(g, 0.24);
      return g;
    };

    const frontBarrelRing = new THREE.Mesh(
      makeNonagonalEndFrame(0.585, 0.42),
      this.mats.castAluminum
    );
    const rearBarrelRing = new THREE.Mesh(
      makeNonagonalEndFrame(-0.585, -0.42),
      this.mats.castAluminum
    );
    this.registerMesh(frontBarrelRing, 'rear_crankcase', {
      transparentCat: 'crankcase',
      cuttableCat: 'crankcase'
    });
    this.registerMesh(rearBarrelRing, 'rear_crankcase', {
      transparentCat: 'crankcase',
      cuttableCat: 'crankcase'
    });
    rearCaseGroup.add(frontBarrelRing, rearBarrelRing);

    // 9 Flush CNC-Machined Octagonal Cylinder Mounting Deck Pads (wide corner seal + R = 0.695 spigot bore)
    const padShape = new THREE.Shape();
    const pw = 0.88;
    const pd = 0.59;
    padShape.moveTo(-pw + 0.10, -pd);
    padShape.lineTo(pw - 0.10, -pd);
    padShape.quadraticCurveTo(pw, -pd, pw, -pd + 0.10);
    padShape.lineTo(pw, pd - 0.10);
    padShape.quadraticCurveTo(pw, pd, pw - 0.10, pd);
    padShape.lineTo(-pw + 0.10, pd);
    padShape.quadraticCurveTo(-pw, pd, -pw, pd - 0.10);
    padShape.lineTo(-pw, -pd + 0.10);
    padShape.quadraticCurveTo(-pw, -pd, -pw + 0.10, -pd);
    padShape.closePath();

    const boreHole = new THREE.Path();
    boreHole.absarc(0, 0, 0.695, 0, TAU, true);
    padShape.holes.push(boreHole);

    const padGeom = new THREE.ExtrudeGeometry(padShape, {
      depth: 0.34,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.014,
      bevelSegments: 2,
      curveSegments: 28
    });
    padGeom.rotateX(Math.PI * 0.5);

    // Solid Forged Inter-Cylinder Valley Barrel Pillars (out to R=2.01, zero black triangle gaps while leaving cylinder bores 100% open!)
    const sectorArc = (13.5 * Math.PI) / 180;
    const wallShape = new THREE.Shape();
    wallShape.absarc(0, 0, 2.01, Math.PI * 0.5 - sectorArc, Math.PI * 0.5 + sectorArc, false);
    wallShape.absarc(0, 0, 1.56, Math.PI * 0.5 + sectorArc, Math.PI * 0.5 - sectorArc, true);
    wallShape.closePath();
    const bridgeGeom = new THREE.ExtrudeGeometry(wallShape, {
      depth: 1.16,
      bevelEnabled: true,
      bevelThickness: 0.010,
      bevelSize: 0.008,
      bevelSegments: 1,
      curveSegments: 16
    });
    bridgeGeom.translate(0, 0, -0.58);
    setGeometryCavity(bridgeGeom, 0.32);

    // Raised Forged Center Split-Line Flange Rib (Z = -0.04 .. +0.04) across every inter-cylinder valley!
    const seamShape = new THREE.Shape();
    seamShape.absarc(0, 0, 2.045, Math.PI * 0.5 - sectorArc, Math.PI * 0.5 + sectorArc, false);
    seamShape.absarc(0, 0, 1.90, Math.PI * 0.5 + sectorArc, Math.PI * 0.5 - sectorArc, true);
    seamShape.closePath();
    const seamRibGeom = new THREE.ExtrudeGeometry(seamShape, {
      depth: 0.076,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 1,
      curveSegments: 14
    });
    seamRibGeom.translate(0, 0, -0.038);

    // Forged Radiused Split-Line Clamping Bosses + Tie-Bolt + Rear Locknut between all 9 cylinders!
    const splitLugGeom = new THREE.ExtrudeGeometry(makeRoundedRectShape(0.20, 0.50, 0.055), {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.010,
      bevelSize: 0.008,
      bevelSegments: 1
    })
      .rotateX(Math.PI * 0.5)
      .translate(0, 0.12, 0);
    const tieBoltGeom = createHexBoltGeometry(0.044, 0.036, 0.056, 0.52).rotateX(Math.PI * 0.5);
    const tieNutGeom = createStudNutWasherGeometry(0.042, 0.034).rotateX(-Math.PI * 0.5);

    for (let i = 0; i < 9; i++) {
      const padHolder = new THREE.Group();
      padHolder.rotation.z = -i * ENGINE_SPECS.sectorAngleRad;
      const padMesh = new THREE.Mesh(padGeom, this.mats.machinedAluminum);
      padMesh.position.set(0, ENGINE_SPECS.crankcaseDeckRadius, 0);
      this.registerMesh(padMesh, 'rear_crankcase', {
        transparentCat: 'crankcase',
        cuttableCat: 'crankcase'
      });
      padHolder.add(padMesh);
      rearCaseGroup.add(padHolder);

      const bridgeHolder = new THREE.Group();
      bridgeHolder.rotation.z = -(i * 40 + 20) * (Math.PI / 180);
      const bridge = new THREE.Mesh(bridgeGeom, this.mats.castAluminum);
      const seamRib = new THREE.Mesh(seamRibGeom, this.mats.castAluminum);
      const splitLug = new THREE.Mesh(splitLugGeom, this.mats.castAluminum);
      splitLug.position.set(0, 1.91, 0);
      const tieBolt = new THREE.Mesh(tieBoltGeom, this.mats.chromeSteel);
      tieBolt.position.set(0, 2.04, 0.26);
      const tieNut = new THREE.Mesh(tieNutGeom, this.mats.chromeSteel);
      tieNut.position.set(0, 2.04, -0.26);

      for (const bm of [bridge, seamRib, splitLug]) {
        this.registerMesh(bm, 'rear_crankcase', {
          transparentCat: 'crankcase',
          cuttableCat: 'crankcase'
        });
      }
      for (const fm of [tieBolt, tieNut]) {
        this.registerMesh(fm, 'rear_crankcase', {
          transparentCat: 'crankcase',
          cuttableCat: 'crankcase',
          stencilSolid: false
        });
      }
      bridgeHolder.add(bridge, seamRib, splitLug, tieBolt, tieNut);
      rearCaseGroup.add(bridgeHolder);
    }

    // Rear Supercharger Scroll Volute Housing + 9 Tangential Cast Scroll Ribs!
    // Counter-clockwise (r, z) profile so LatheGeometry normals point strictly outward (+R on exterior, -R in bore)!
    const diffuserPts = [
      new THREE.Vector2(1.62, -0.58),
      new THREE.Vector2(1.48, -1.12),
      new THREE.Vector2(0.64, -1.16),
      new THREE.Vector2(0.64, -1.34),
      new THREE.Vector2(1.48, -1.34),
      new THREE.Vector2(1.90, -1.22),
      new THREE.Vector2(1.86, -0.82),
      new THREE.Vector2(2.02, -0.68),
      new THREE.Vector2(2.02, -0.58),
      new THREE.Vector2(1.62, -0.58)
    ];
    const diffuserGeom = new THREE.LatheGeometry(diffuserPts, 72).rotateX(Math.PI * 0.5);
    setGeometryCavity(diffuserGeom, 0.24);
    const diffuserMesh = new THREE.Mesh(diffuserGeom, this.mats.battleshipEnamel);
    this.registerMesh(diffuserMesh, 'rear_crankcase', {
      transparentCat: 'crankcase',
      cuttableCat: 'crankcase'
    });
    rearCaseGroup.add(diffuserMesh);

    // 9 Curved Tangential Supercharger Volute Scroll Ribs + Machined Tangential Intake Diffuser Bosses (closed ExtrudeGeometry!)
    const diffSocketGeom = new THREE.CylinderGeometry(0.21, 0.245, 0.30, 22);
    const scrollRibShape = new THREE.Shape();
    scrollRibShape.moveTo(-0.37, 1.33);
    scrollRibShape.quadraticCurveTo(-0.22, 1.58, 0.02, 1.84);
    scrollRibShape.lineTo(0.11, 1.77);
    scrollRibShape.quadraticCurveTo(-0.11, 1.54, -0.28, 1.30);
    scrollRibShape.closePath();
    const voluteRibGeom = new THREE.ExtrudeGeometry(scrollRibShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.016,
      bevelSegments: 2
    });
    voluteRibGeom.translate(0, 0, -1.32);
    setGeometryCavity(voluteRibGeom, 0.26);

    for (let i = 0; i < 9; i++) {
      const sh = new THREE.Group();
      sh.rotation.z = -i * ENGINE_SPECS.sectorAngleRad;
      const sock = new THREE.Mesh(diffSocketGeom, this.mats.castAluminum);
      sock.position.set(0.08, 1.82, -1.04);
      sock.rotation.z = -0.14;
      const scrollRib = new THREE.Mesh(voluteRibGeom, this.mats.battleshipEnamel);
      this.registerMesh(sock, 'rear_crankcase', {
        transparentCat: 'crankcase',
        cuttableCat: 'crankcase'
      });
      this.registerMesh(scrollRib, 'rear_crankcase', {
        transparentCat: 'crankcase',
        cuttableCat: 'crankcase'
      });
      sh.add(sock, scrollRib);
      rearCaseGroup.add(sh);
    }

    // 15-Vane Stationary Aerodynamic Supercharger Diffuser Stator Ring surrounding the 5-axis Impeller!
    const diffuserStatorVanes = new THREE.Mesh(
      createSuperchargerDiffuserVanesGeometry(),
      this.mats.machinedAluminum
    );
    diffuserStatorVanes.position.set(0, 0, -0.96);
    this.registerMesh(diffuserStatorVanes, 'rear_crankcase', {
      transparentCat: 'crankcase',
      cuttableCat: 'crankcase'
    });
    rearCaseGroup.add(diffuserStatorVanes);

    this.registerExplodable(rearCaseGroup, new THREE.Vector3(0, 0, -1.45), 5);

    // 42 Forged Alloy-Steel Crankcase Top Hoist Lifting Eye & Clevis Pad (Stage 1)
    const hoistGroup = new THREE.Group();
    const hoistAng = -(20 * Math.PI) / 180; // Mounted on top-right split-line crest between Cyl #1 and Cyl #2
    hoistGroup.position.set(-Math.sin(hoistAng) * 2.04, Math.cos(hoistAng) * 2.04, 0.0);
    hoistGroup.rotation.z = hoistAng;
    this.engineAssembly.add(hoistGroup);
    const hoistParts = createForgedHoistEyeGeometry();
    const hoistEyeMesh = new THREE.Mesh(hoistParts.forgedEye, this.mats.forgedAlloySteel);
    const hoistBoltsMesh = new THREE.Mesh(hoistParts.mountingBolts, this.mats.chromeSteel);
    this.registerMesh(hoistEyeMesh, 'hoist_eye');
    this.registerMesh(hoistBoltsMesh, 'hoist_eye');
    hoistGroup.add(hoistEyeMesh, hoistBoltsMesh);
    this.registerExplodable(hoistGroup, new THREE.Vector3(0.45, 1.35, 0.15), 1);

    // 45 Epicyclic / Planetary Nose Reduction Gear Ring, Central Sun Gear & 6 Counter-Spinning Planet Pinions (Z = 1.48)
    const planetaryHolder = new THREE.Group();
    planetaryHolder.position.set(0, 0, 1.48);
    this.engineAssembly.add(planetaryHolder);
    const planetGeoms = createPlanetaryNoseReductionGeometries();

    // Stationary 36-Tooth Outer Internal Ring Gear anchored to Nose Housing
    const stationaryRingMesh = new THREE.Mesh(
      planetGeoms.stationaryRingGear,
      this.mats.forgedAlloySteel
    );
    this.registerMesh(stationaryRingMesh, 'planetary_reduction');
    planetaryHolder.add(stationaryRingMesh);

    // Crankshaft-Driven Central 18-Tooth Sun Gear
    this.planetarySunGroup.name = 'PlanetarySunGear';
    planetaryHolder.add(this.planetarySunGroup);
    const sunGearMesh = new THREE.Mesh(planetGeoms.sunGear, this.mats.chromeSteel);
    this.registerMesh(sunGearMesh, 'planetary_reduction');
    this.planetarySunGroup.add(sunGearMesh);

    // Orbiting 6-Arm Carrier Spider + 6 Counter-Rotating 9-Tooth Planet Pinions!
    this.planetaryCarrierGroup.name = 'PlanetaryNoseReductionCarrier';
    planetaryHolder.add(this.planetaryCarrierGroup);
    const carrierCageMesh = new THREE.Mesh(planetGeoms.carrierCage, this.mats.machinedSteel);
    const planetBronzeMesh = new THREE.Mesh(planetGeoms.bronzeTrunnions, this.mats.warmBrass);
    this.registerMesh(carrierCageMesh, 'planetary_reduction');
    this.registerMesh(planetBronzeMesh, 'planetary_reduction');
    this.planetaryCarrierGroup.add(carrierCageMesh, planetBronzeMesh);

    this.planetPinionPivots.length = 0;
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU;
      const pinionPivot = new THREE.Group();
      pinionPivot.position.set(
        Math.cos(a) * planetGeoms.orbitRadius,
        Math.sin(a) * planetGeoms.orbitRadius,
        0
      );
      const pinionMesh = new THREE.Mesh(planetGeoms.planetPinionProto, this.mats.machinedSteel);
      // Slight phase alignment so teeth mesh cleanly with sun and ring gear
      pinionMesh.rotation.z = a;
      this.registerMesh(pinionMesh, 'planetary_reduction');
      pinionPivot.add(pinionMesh);
      this.planetaryCarrierGroup.add(pinionPivot);
      this.planetPinionPivots.push(pinionPivot);
    }
    this.registerExplodable(planetaryHolder, new THREE.Vector3(0, 0, 2.02), 5);

    // 18-Vane (9 Full Inducer + 9 Splitter) 5-Axis CNC Centrifugal Supercharger Impeller (31)
    this.impellerGroup.position.set(0, 0, -0.96);
    this.engineAssembly.add(this.impellerGroup);
    const impVisual = new THREE.Group();
    this.impellerGroup.add(impVisual);
    const impellerMesh = new THREE.Mesh(
      createSuperchargerImpellerGeometry(1.36, 0.36, 9),
      this.mats.machinedAluminum
    );
    this.registerMesh(impellerMesh, 'gear_train');
    impVisual.add(impellerMesh);
    this.registerExplodable(impVisual, new THREE.Vector3(0, 0, -1.68), 5);

    // 22 Four-Lobe Dual-Track Cam Ring (-1/8 crankshaft speed)
    this.camRingGroup.position.set(0, 0, 0.96);
    this.engineAssembly.add(this.camRingGroup);

    const camVisual = new THREE.Group();
    this.camRingGroup.add(camVisual);
    const camMesh = new THREE.Mesh(
      createDualTrackCamRingGeometry(1.06, 0.135, 0.80),
      this.mats.machinedSteel
    );
    this.registerMesh(camMesh, 'cam_ring');
    camVisual.add(camMesh);

    const camGearMesh = new THREE.Mesh(
      createSpurGearGeometry(0.78, 36, 0.10, 0.62, 8),
      this.mats.forgedAlloySteel
    );
    camGearMesh.position.z = -0.08;
    this.registerMesh(camGearMesh, 'cam_ring');
    camVisual.add(camGearMesh);
    this.registerExplodable(camVisual, new THREE.Vector3(0, 0, 1.32), 5);

    // 31 Cam Reduction & Supercharger Spur Gear Train
    const gearHolder = new THREE.Group();
    this.engineAssembly.add(gearHolder);

    const crankPinion = new THREE.Mesh(
      createSpurGearGeometry(0.46, 18, 0.10, 0.34, 0),
      this.mats.machinedSteel
    );
    crankPinion.position.set(0, 0, 0.78);
    this.registerMesh(crankPinion, 'gear_train');
    this.crankRotatingGroup.add(crankPinion);

    this.counterGearGroup.position.set(0.62, -0.62, 0.84);
    gearHolder.add(this.counterGearGroup);
    const counterBig = new THREE.Mesh(
      createSpurGearGeometry(0.42, 18, 0.09, 0.10, 5),
      this.mats.forgedAlloySteel
    );
    counterBig.position.z = -0.05;
    const counterSmall = new THREE.Mesh(
      createSpurGearGeometry(0.22, 10, 0.11, 0.08, 0),
      this.mats.chromeSteel
    );
    counterSmall.position.z = 0.05;
    const counterAxle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.078, 0.078, 0.28, 18).rotateX(Math.PI * 0.5),
      this.mats.warmBrass
    );
    this.registerMesh(counterBig, 'gear_train');
    this.registerMesh(counterSmall, 'gear_train');
    this.registerMesh(counterAxle, 'gear_train');
    this.counterGearGroup.add(counterBig, counterSmall, counterAxle);

    const rearDriveGear = new THREE.Mesh(
      createSpurGearGeometry(0.56, 24, 0.11, 0.32, 6),
      this.mats.machinedSteel
    );
    rearDriveGear.position.set(0, 0, -1.42);
    this.registerMesh(rearDriveGear, 'gear_train');
    this.crankRotatingGroup.add(rearDriveGear);

    this.registerExplodable(gearHolder, new THREE.Vector3(0, 0, 1.48), 5);

    // Complete Live-Rotating Multi-Shaft Rear Accessory Gearbox Drive Train!
    // Every single gear rotates around its exact own shaft axis at physically meshed tooth ratios!
    const rearGearHolder = new THREE.Group();
    rearGearHolder.name = 'RearAccessoryDriveGearTrain';
    this.engineAssembly.add(rearGearHolder);
    this.rearRotatingGears.length = 0;

    const addLiveRearGear = (
      x: number,
      y: number,
      z: number,
      pitchR: number,
      teeth: number,
      thick: number,
      boreR: number,
      holes: number,
      ratio: number,
      hasBronzeBush = true,
      phaseOffset = 0
    ) => {
      const shaftNode = new THREE.Group();
      shaftNode.position.set(x, y, z);
      rearGearHolder.add(shaftNode);

      if (hasBronzeBush) {
        const bush = new THREE.Mesh(
          new THREE.CylinderGeometry(boreR + 0.014, boreR + 0.014, thick * 1.9, 16).rotateX(
            Math.PI * 0.5
          ),
          this.mats.warmBrass
        );
        this.registerMesh(bush, 'gear_train');
        shaftNode.add(bush);
      }

      const pivot = new THREE.Group();
      pivot.rotation.z = phaseOffset;
      shaftNode.add(pivot);
      const gearMesh = new THREE.Mesh(
        createSpurGearGeometry(pitchR, teeth, thick, boreR, holes),
        this.mats.machinedSteel
      );
      this.registerMesh(gearMesh, 'gear_train');
      pivot.add(gearMesh);
      this.rearRotatingGears.push({ pivot, ratio });
      return pivot;
    };

    // 1) Central Accessory Spring-Cushioned Tail Gear (1:1 crank speed)
    addLiveRearGear(0, 0, -1.66, 0.36, 22, 0.09, 0.14, 5, -1.0, false);
    // 2) Supercharger Blower Step-Up Compound Layshaft (-3.2x counter-rotating)
    addLiveRearGear(-0.34, -0.34, -1.46, 0.31, 24, 0.085, 0.072, 6, 2.2, true);
    addLiveRearGear(-0.34, -0.34, -1.57, 0.16, 12, 0.095, 0.065, 0, 2.2, false);
    // 3) Top Eclipse Starter Gear + 6-Tooth Ratcheting Jaw-Clutch Dog (at 0, 0.66, -1.74)
    const stPivot = addLiveRearGear(0, 0.66, -1.74, 0.30, 20, 0.085, 0.085, 5, 1.1, true);
    for (let j = 0; j < 6; j++) {
      const a = (j / 6) * TAU;
      const jaw = new THREE.Mesh(
        new THREE.BoxGeometry(0.034, 0.050, 0.052),
        this.mats.chromeSteel
      );
      jaw.position.set(Math.cos(a) * 0.13, Math.sin(a) * 0.13, -0.065);
      jaw.rotation.z = a;
      this.registerMesh(jaw, 'gear_train');
      stPivot.add(jaw);
    }
    // 4) Left & Right Bendix Magneto Timing Idlers & 9/4-Speed Drive Gears
    for (const side of [-1, 1]) {
      addLiveRearGear(side * 0.51, 0.03, -1.68, 0.23, 18, 0.075, 0.062, 4, 1.22, true);
      addLiveRearGear(side * 0.78, 0.05, -1.80, 0.20, 16, 0.08, 0.058, 0, -2.25, true);
    }
    // 5) Generator (-0.58, 0.56), Vacuum Pump (+0.58, 0.56) & Fuel Pump (-0.62, -0.46) Drive Pinions
    addLiveRearGear(-0.58, 0.56, -1.80, 0.18, 14, 0.075, 0.052, 0, 1.57, true);
    addLiveRearGear(0.58, 0.56, -1.80, 0.18, 14, 0.075, 0.052, 0, 1.57, true);
    addLiveRearGear(-0.62, -0.46, -1.82, 0.17, 13, 0.075, 0.050, 0, -1.69, true);
    // 6) Twin Counter-Rotating Meshing Scavenge/Pressure Oil-Pump Gears inside Lower Figure-8 Oil Pump!
    addLiveRearGear(-0.14, -0.58, -2.10, 0.135, 11, 0.16, 0.042, 0, -1.8, true, 0);
    addLiveRearGear(0.14, -0.58, -2.10, 0.135, 11, 0.16, 0.042, 0, 1.8, true, Math.PI / 11);

    this.registerExplodable(rearGearHolder, new THREE.Vector3(0, 0, -2.05), 5);
  }

  // ============================================================================
  // 4. Nine Athletic Radial Cylinders, V-Ear Heads, Dual Springs & V-Pushrods
  // ============================================================================

  private buildNineCylindersAndValvetrain(): void {
    const sharedBarrelGeom = createDetailedCylinderBarrelGeometry();
    const sharedBarrelFinsGeom = createGraduatedBarrelFinsGeometry(2.13, 3.75, 28, 0.685);
    const sharedHeadBodyGeom = this.createCylinderHeadBodyGeometry();
    const sharedHeadFinsGeom = createCylinderHeadFinsGeometry(3.78, 5.02);
    const sharedRockerHousingGeom = createSculptedRockerHousingGeometry();
    const sharedRockerCoverParts = createSculptedRockerCoverGeometry();
    const sharedCoverScrewGeom = createSocketCapScrewGeometry(0.026, 0.024);
    const sharedAcornStudGeom = createStudNutWasherGeometry(0.036, 0.034);
    const sharedBaffleGeom = createCurvedAirBaffleGeometry();
    const sharedHeadDeflectorParts = createCylinderHeadDeflectorShroudGeometry();
    const sharedBaseGasketGeom = createContouredBaseGasketGeometry();

    const sharedPistonGeom = createForgedSlipperPistonGeometry(ENGINE_SPECS.pistonRadius);
    const sharedCompRingGeom = createSteppedCompressionRingGeometry(0.617, 0.579, 0.024, 0.055, false);
    const sharedNapierRingGeom = createSteppedCompressionRingGeometry(0.617, 0.579, 0.024, 0.055, true);
    const sharedOilRingGeom = createSlottedOilControlRingGeometry(0.617, 0.576, 0.038, 0.08);
    const sharedWristPinParts = createDetailedWristPinParts();
    const sharedCirclipGeom = createSnapRingCirclipGeometry(0.075);
    const sharedIntakeValveGeom = this.createPoppetValveGeometry(0.236, 0.86, false);
    const sharedExhaustValveGeom = this.createPoppetValveGeometry(0.216, 0.86, true);
    const sharedValveSeatGeom = new THREE.TorusGeometry(0.205, 0.024, 10, 24).rotateX(
      Math.PI * 0.5
    );
    // Finned Phosphor-Bronze Valve Guide + Positive Viton Stem Seal
    const guidePts = [
      new THREE.Vector2(0.038, 0.22),
      new THREE.Vector2(0.064, 0.22),
      new THREE.Vector2(0.064, 0.34),
      new THREE.Vector2(0.070, 0.35), // Retaining snap-ring flange
      new THREE.Vector2(0.070, 0.37),
      new THREE.Vector2(0.058, 0.38),
      new THREE.Vector2(0.065, 0.43),
      new THREE.Vector2(0.055, 0.45),
      new THREE.Vector2(0.064, 0.49),
      new THREE.Vector2(0.054, 0.51),
      new THREE.Vector2(0.056, 0.58),
      new THREE.Vector2(0.038, 0.58)
    ];
    const sharedFinnedValveGuideGeom = new THREE.LatheGeometry(guidePts, 20);
    const sharedStemSealGeom = new THREE.CylinderGeometry(0.048, 0.056, 0.042, 16);
    const sharedSpigotORingGeom = new THREE.TorusGeometry(0.674, 0.014, 10, 40).rotateX(Math.PI * 0.5);

    const sharedSpringGeom = createHelicalSpringGeometry(
      0.112,
      0.018,
      this.valveSpringFreeLen,
      6.5,
      80,
      8
    );
    const sharedRetainerParts = createDetailedValveRetainerParts();
    const sharedRockerParts = createForgedRockerArmGeometries();
    const sharedRockerGasketGeom = new THREE.CylinderGeometry(0.22, 0.22, 0.014, 18);
    sharedRockerGasketGeom.scale(1.0, 1.0, 2.1);
    const sharedSparkPlugGroupProto = this.createSparkPlugPrototype();
    const sharedTappetGeom = createDetailedRollerTappetGeometry();

    // Dramatic 2.55:1 V-Splayed Pushrod Vector tucked right against the cylinder's finned V-chest!
    // pStart = (side * 0.19, 1.48, 1.08) -> pEnd = (side * 0.484, 4.64, 0.82)
    const pStartPos = new THREE.Vector3(0.19, 1.48, 1.08);
    const pEndPos = new THREE.Vector3(0.484, 4.64, 0.82);
    const pushrodSpan = pStartPos.distanceTo(pEndPos);
    const halfTube = (pushrodSpan - 0.14) * 0.5;
    // Genuine Hollow Thin-Walled Stainless Pushrod Tube with Rolled End Seal Beads!
    const tubeWallPts = [
      new THREE.Vector2(0.033, -halfTube),
      new THREE.Vector2(0.044, -halfTube),
      new THREE.Vector2(0.044, -halfTube + 0.14),
      new THREE.Vector2(0.049, -halfTube + 0.16), // Rolled boot retention bead
      new THREE.Vector2(0.044, -halfTube + 0.18),
      new THREE.Vector2(0.044, halfTube - 0.18),
      new THREE.Vector2(0.049, halfTube - 0.16),
      new THREE.Vector2(0.044, halfTube - 0.14),
      new THREE.Vector2(0.044, halfTube),
      new THREE.Vector2(0.033, halfTube),
      new THREE.Vector2(0.033, -halfTube)
    ];
    const sharedPushrodTubeGeom = new THREE.LatheGeometry(tubeWallPts, 24);
    const sharedPushrodGeom = createDetailedPushrodGeometry(pushrodSpan + 0.06);
    const sharedCorrugatedBootGeom = createCorrugatedBootGeometry(0.052, 0.11, 4);

    for (let i = 0; i < ENGINE_SPECS.cylinderCount; i++) {
      const cylGroup = new THREE.Group();
      cylGroup.name = `CylinderAssembly_${i + 1}`;
      cylGroup.rotation.z = -i * ENGINE_SPECS.sectorAngleRad;
      this.engineAssembly.add(cylGroup);
      this.cylinderGroups.push(cylGroup);

      const cutTag: CuttableCategory = i === 0 ? 'singleCyl0' : 'cylinder';

      // ---- 09 Piston, 10 Piston Rings & 11 Wrist Pin ----
      const pistonKinematicGroup = new THREE.Group();
      cylGroup.add(pistonKinematicGroup);

      const pistonVisual = new THREE.Group();
      pistonKinematicGroup.add(pistonVisual);

      const pistonMesh = new THREE.Mesh(sharedPistonGeom, this.mats.pistonAlloy);
      this.registerMesh(pistonMesh, 'piston', { cylIndex: i });
      pistonVisual.add(pistonMesh);
      this.registerExplodable(pistonVisual, new THREE.Vector3(0, 1.45, 0.42), 6);

      const ringsGroup = new THREE.Group();
      pistonKinematicGroup.add(ringsGroup);
      const ringYs = [0.33, 0.26, 0.19, -0.23];
      ringYs.forEach((ry, rIdx) => {
        const isOil = rIdx === 3;
        const isNapier = rIdx === 2;
        const rm = new THREE.Mesh(
          isOil ? sharedOilRingGeom : isNapier ? sharedNapierRingGeom : sharedCompRingGeom,
          isOil ? this.mats.oilRingBronze : this.mats.compressionRingIron
        );
        rm.position.y = ry;
        rm.rotation.y = rIdx * 1.9;
        this.registerMesh(rm, 'piston_rings', { cylIndex: i });
        ringsGroup.add(rm);
      });
      this.registerExplodable(ringsGroup, new THREE.Vector3(0, 1.85, 0.65), 6, false);

      const wristPinKinematicGroup = new THREE.Group();
      cylGroup.add(wristPinKinematicGroup);
      const wristPinVisual = new THREE.Group();
      wristPinKinematicGroup.add(wristPinVisual);

      const wpMesh = new THREE.Mesh(sharedWristPinParts.steelPin, this.mats.chromeSteel);
      const wpButtons = new THREE.Mesh(sharedWristPinParts.endButtons, this.mats.warmBrass);
      this.registerMesh(wpMesh, 'wrist_pin', { cylIndex: i });
      this.registerMesh(wpButtons, 'wrist_pin', { cylIndex: i });
      wristPinVisual.add(wpMesh, wpButtons);

      for (const zSide of [-1, 1]) {
        const clip = new THREE.Mesh(sharedCirclipGeom, this.mats.chromeSteel);
        clip.position.z = zSide * 0.475;
        this.registerMesh(clip, 'wrist_pin', { cylIndex: i });
        wristPinVisual.add(clip);
      }
      this.registerExplodable(wristPinVisual, new THREE.Vector3(0, 1.45, 0.98), 6);

      // ---- 12 Cylinder Barrel, 28-Layer Fins (14) & Inter-Cylinder Pressure Baffle (Stage 3) ----
      const barrelStageGroup = new THREE.Group();
      cylGroup.add(barrelStageGroup);

      const barrelMesh = new THREE.Mesh(sharedBarrelGeom, this.mats.machinedSteel);
      this.registerMesh(barrelMesh, 'cylinder_barrel', {
        transparentCat: 'cylinder',
        cuttableCat: cutTag,
        cylIndex: i
      });
      barrelStageGroup.add(barrelMesh);

      const barrelFinsMesh = new THREE.Mesh(sharedBarrelFinsGeom, this.mats.blackOxideFin);
      this.registerMesh(barrelFinsMesh, 'cooling_fins', {
        transparentCat: 'cylinder',
        cuttableCat: cutTag,
        cylIndex: i
      });
      barrelStageGroup.add(barrelFinsMesh);

      // Wrap-around anodized inter-cylinder pressure baffle + brass retaining hook!
      const baffleHolder = new THREE.Group();
      baffleHolder.rotation.z = -(20 * Math.PI) / 180;
      const baffleMesh = new THREE.Mesh(sharedBaffleGeom, this.mats.baffleAnodized);
      const baffleClip = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.014, 0.56, 8).rotateZ(Math.PI * 0.5),
        this.mats.brushedStainless
      );
      baffleClip.position.set(0, 3.05, 0.22);
      this.registerMesh(baffleMesh, 'cooling_fins', {
        transparentCat: 'cylinder',
        cuttableCat: 'cylinder',
        cylIndex: i,
        stencilSolid: false
      });
      this.registerMesh(baffleClip, 'cooling_fins', {
        transparentCat: 'cylinder',
        cuttableCat: 'cylinder',
        cylIndex: i,
        stencilSolid: false
      });
      baffleHolder.add(baffleMesh, baffleClip);
      barrelStageGroup.add(baffleHolder);

      const baseGasket = new THREE.Mesh(sharedBaseGasketGeom, this.mats.agedCopper);
      baseGasket.position.y = 1.98;
      const spigotORing = new THREE.Mesh(sharedSpigotORingGeom, this.mats.sealRubber);
      spigotORing.position.y = 1.932;
      this.registerMesh(baseGasket, 'seals_gaskets', {
        transparentCat: 'cylinder',
        cuttableCat: cutTag,
        cylIndex: i
      });
      this.registerMesh(spigotORing, 'seals_gaskets', {
        transparentCat: 'cylinder',
        cuttableCat: cutTag,
        cylIndex: i
      });
      barrelStageGroup.add(baseGasket, spigotORing);

      this.registerExplodable(barrelStageGroup, new THREE.Vector3(0, 1.65, 0), 3);

      // ---- 13 V-Ear Pent-Roof Cylinder Head, 30 Head/Saddle Fins, Teardrop Rocker Housings & Dual-Spring Valves ----
      const headStageGroup = new THREE.Group();
      cylGroup.add(headStageGroup);

      const headMesh = new THREE.Mesh(sharedHeadBodyGeom, this.mats.darkCastAluminum);
      this.registerMesh(headMesh, 'cylinder_head', {
        transparentCat: 'cylinderHead',
        cuttableCat: cutTag,
        cylIndex: i
      });
      headStageGroup.add(headMesh);

      const headFinsMesh = new THREE.Mesh(sharedHeadFinsGeom, this.mats.darkCastAluminum);
      this.registerMesh(headFinsMesh, 'cooling_fins', {
        transparentCat: 'cylinderHead',
        cuttableCat: cutTag,
        cylIndex: i
      });
      headStageGroup.add(headFinsMesh);

      // Stamped Black-Anodized Cylinder-Head Top Air-Deflector Shroud & Stainless Retention Hooks!
      const headDeflectorMesh = new THREE.Mesh(
        sharedHeadDeflectorParts.anodizedShroud,
        this.mats.baffleAnodized
      );
      const headDeflectorClips = new THREE.Mesh(
        sharedHeadDeflectorParts.springWireClips,
        this.mats.brushedStainless
      );
      this.registerMesh(headDeflectorMesh, 'cooling_fins', {
        transparentCat: 'cylinderHead',
        cuttableCat: cutTag,
        cylIndex: i,
        stencilSolid: false
      });
      this.registerMesh(headDeflectorClips, 'cooling_fins', {
        transparentCat: 'cylinderHead',
        cuttableCat: cutTag,
        cylIndex: i,
        stencilSolid: false
      });
      headStageGroup.add(headDeflectorMesh, headDeflectorClips);

      // Left (-X) & Right (+X) V-Angled Teardrop Rocker Housings + External Rocker-Shaft End Caps & Brass Zerks!
      for (const side of [-1, 1]) {
        const rhHolder = new THREE.Group();
        rhHolder.position.set(side * 0.57, 4.86, 0.44);
        rhHolder.rotation.z = -side * this.valveTiltRad;
        headStageGroup.add(rhHolder);

        const rh = new THREE.Mesh(sharedRockerHousingGeom, this.mats.darkCastAluminum);
        this.registerMesh(rh, 'cylinder_head', {
          transparentCat: 'cylinderHead',
          cuttableCat: cutTag,
          cylIndex: i
        });
        rhHolder.add(rh);

        // Exposed machined steel rocker-shaft end-caps & brass grease zerk fittings on outer boss face!
        for (const endS of [-1, 1]) {
          const cap = new THREE.Mesh(
            new THREE.CylinderGeometry(0.068, 0.068, 0.025, 16).rotateZ(Math.PI * 0.5),
            this.mats.chromeSteel
          );
          cap.position.set(endS * 0.285, 0.02, 0.04);
          const zerk = new THREE.Mesh(
            new THREE.CylinderGeometry(0.022, 0.028, 0.036, 6).rotateZ(Math.PI * 0.5),
            this.mats.warmBrass
          );
          zerk.position.set(endS * 0.305, 0.02, 0.04);
          this.registerMesh(cap, 'rocker_arm', { cuttableCat: cutTag, cylIndex: i });
          this.registerMesh(zerk, 'rocker_arm', { cuttableCat: cutTag, cylIndex: i });
          rhHolder.add(cap, zerk);
        }
      }

      const buildValveUnit = (sideSign: 1 | -1) => {
        const isIntake = sideSign > 0;
        const partId = isIntake ? 'intake_valve' : 'exhaust_valve';
        const mount = new THREE.Group();
        mount.position.set(sideSign * 0.25, 3.94, 0.04);
        mount.rotation.z = -sideSign * this.valveTiltRad;
        headStageGroup.add(mount);

        const seat = new THREE.Mesh(sharedValveSeatGeom, this.mats.warmBrass);
        this.registerMesh(seat, partId, { cylIndex: i });
        mount.add(seat);

        // Finned Phosphor-Bronze Valve Stem Guide + Positive Viton Umbrella Stem Seal!
        const guideSleeve = new THREE.Mesh(sharedFinnedValveGuideGeom, this.mats.warmBrass);
        const stemSeal = new THREE.Mesh(sharedStemSealGeom, this.mats.sealRubber);
        stemSeal.position.y = 0.60;
        this.registerMesh(guideSleeve, partId, { cylIndex: i });
        this.registerMesh(stemSeal, 'seals_gaskets', { cylIndex: i });
        mount.add(guideSleeve, stemSeal);

        const valveKinematic = new THREE.Group();
        mount.add(valveKinematic);
        const valveVisual = new THREE.Group();
        valveKinematic.add(valveVisual);
        const vMesh = new THREE.Mesh(
          isIntake ? sharedIntakeValveGeom : sharedExhaustValveGeom,
          this.mats.chromeSteel
        );
        this.registerMesh(vMesh, partId, { cylIndex: i });
        valveVisual.add(vMesh);
        this.registerExplodable(valveVisual, new THREE.Vector3(0, -0.52, 0), 4, false);

        // Dual-Concentric Helical Valve Springs + Lower Seat Cup + Pierced 6-Hole Retainer Dish & Split Keepers!
        const springAnchor = new THREE.Group();
        springAnchor.position.set(0, 0.42, 0);
        mount.add(springAnchor);

        const lowerCupMesh = new THREE.Mesh(sharedRetainerParts.lowerSeatCup, this.mats.chromeSteel);
        this.registerMesh(lowerCupMesh, 'valve_spring', { cylIndex: i });
        springAnchor.add(lowerCupMesh);

        const springMesh = new THREE.Mesh(sharedSpringGeom, this.mats.machinedSteel);
        this.registerMesh(springMesh, 'valve_spring', { cylIndex: i });
        springAnchor.add(springMesh);

        const retainerGroup = new THREE.Group();
        retainerGroup.position.y = this.valveSpringFreeLen;
        const retDish = new THREE.Mesh(sharedRetainerParts.retainerDish, this.mats.warmBrass);
        const retKeepers = new THREE.Mesh(sharedRetainerParts.splitKeepers, this.mats.chromeSteel);
        this.registerMesh(retDish, 'valve_spring', { cylIndex: i });
        this.registerMesh(retKeepers, 'valve_spring', { cylIndex: i });
        retainerGroup.add(retDish, retKeepers);
        springAnchor.add(retainerGroup);
        this.registerExplodable(springAnchor, new THREE.Vector3(0, 0.62, 0), 4, false);

        // Overhead Forged I-Beam Roller Rocker Arm pivoting at Z = +0.44 bridging Z = +0.82 pushrod to Z = +0.04 valve stem!
        const rockerHolder = new THREE.Group();
        rockerHolder.position.set(sideSign * 0.56, 4.88, 0.44);
        rockerHolder.rotation.z = -sideSign * this.valveTiltRad;
        headStageGroup.add(rockerHolder);

        const rockerShaft = new THREE.Mesh(
          new THREE.CylinderGeometry(0.042, 0.042, 0.52, 16).rotateZ(Math.PI * 0.5),
          this.mats.chromeSteel
        );
        this.registerMesh(rockerShaft, 'rocker_arm', { cylIndex: i });
        rockerHolder.add(rockerShaft);

        const rockerKinematic = new THREE.Group();
        rockerHolder.add(rockerKinematic);
        const rockerBodyMesh = new THREE.Mesh(
          sharedRockerParts.forgedBody,
          this.mats.forgedAlloySteel
        );
        const rockerChromeMesh = new THREE.Mesh(
          sharedRockerParts.chromeHardware,
          this.mats.chromeSteel
        );
        const rockerBrassMesh = new THREE.Mesh(
          sharedRockerParts.brassHardware,
          this.mats.warmBrass
        );
        for (const rm of [rockerBodyMesh, rockerChromeMesh, rockerBrassMesh]) {
          this.registerMesh(rm, 'rocker_arm', { cylIndex: i });
          rockerKinematic.add(rm);
        }

        return { valveKinematic, springMesh, retainerMesh: retainerGroup, rockerKinematic };
      };

      const exhaustUnit = buildValveUnit(-1);
      const intakeUnit = buildValveUnit(1);

      // 44 Lower Inverted-Cylinder Anti-Hydrolock Oil Drain Petcock Valve on Cylinders #5 (i=4) & #6 (i=5)!
      if (i === 4 || i === 5) {
        const petcockParts = createAntiHydrolockDrainValveGeometry();
        const petcockGroup = new THREE.Group();
        petcockGroup.position.set(i === 4 ? 0.34 : -0.34, 4.42, 0.56);
        petcockGroup.rotation.x = 0.42;
        const pBrass = new THREE.Mesh(petcockParts.brassBody, this.mats.warmBrass);
        const pHandle = new THREE.Mesh(petcockParts.steelTHandle, this.mats.chromeSteel);
        this.registerMesh(pBrass, 'hydrolock_drain', { cuttableCat: cutTag, cylIndex: i });
        this.registerMesh(pHandle, 'hydrolock_drain', { cuttableCat: cutTag, cylIndex: i });
        petcockGroup.add(pBrass, pHandle);
        headStageGroup.add(petcockGroup);
      }

      this.registerExplodable(headStageGroup, new THREE.Vector3(0, 2.75, 0), 4);

      // ---- 19 Low-Profile Aerospace Finned Die-Cast Rocker Covers + Central Chrome Acorn Nut (Stage 2) ----
      for (const side of [-1, 1]) {
        const coverGroup = new THREE.Group();
        coverGroup.position.set(side * 0.692, 5.178, 0.44);
        coverGroup.rotation.z = -side * this.valveTiltRad;
        cylGroup.add(coverGroup);

        const coverCap = new THREE.Mesh(
          sharedRockerCoverParts.enamelCap,
          this.mats.glossBlackEnamel
        );
        const coverLip = new THREE.Mesh(
          sharedRockerCoverParts.machinedRim,
          this.mats.machinedAluminum
        );
        const gasket = new THREE.Mesh(sharedRockerGasketGeom, this.mats.sealRubber);
        gasket.position.y = -0.142;

        // Central chrome hold-down stud + acorn cap nut seated flush on low-profile finned cover boss!
        const centerAcorn = new THREE.Mesh(sharedAcornStudGeom, this.mats.chromeSteel);
        centerAcorn.position.set(0, 0.030, 0.04);

        for (const cm of [coverCap, coverLip, centerAcorn]) {
          this.registerMesh(cm, 'rocker_cover', {
            transparentCat: 'cylinderHead',
            cuttableCat: cutTag,
            cylIndex: i
          });
        }
        this.registerMesh(gasket, 'seals_gaskets', {
          transparentCat: 'cylinderHead',
          cuttableCat: cutTag,
          cylIndex: i
        });

        coverGroup.add(coverCap, coverLip, gasket, centerAcorn);

        // 4 Perimeter Socket Screws on teardrop flange corners (clip cleanly with coverGroup!)
        const screwCoords: Array<[number, number]> = [
          [-0.19, 0.36],
          [0.19, 0.36],
          [-0.15, -0.30],
          [0.15, -0.30]
        ];
        for (const [sx, sz] of screwCoords) {
          const sc = new THREE.Mesh(sharedCoverScrewGeom, this.mats.chromeSteel);
          sc.position.set(sx, -0.112, sz);
          this.registerMesh(sc, 'hex_bolts', {
            transparentCat: 'cylinderHead',
            cuttableCat: cutTag,
            cylIndex: i
          });
          coverGroup.add(sc);
        }

        this.registerExplodable(
          coverGroup,
          new THREE.Vector3(side * 0.72, 3.45, 0.25),
          2
        );
      }

      // ---- 24 Dual Aviation Spark Plugs inside Recessed Head Fin Pockets ----
      for (const zSign of [1, -1]) {
        const plugGroup = sharedSparkPlugGroupProto.clone(true);
        plugGroup.position.set(0, 4.13, zSign * 0.76);
        plugGroup.rotation.x = zSign * 1.26;
        plugGroup.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            this.registerMesh(child as THREE.Mesh, 'spark_plug', {
              cuttableCat: cutTag,
              cylIndex: i
            });
          }
        });
        cylGroup.add(plugGroup);
        this.registerExplodable(
          plugGroup,
          new THREE.Vector3(0, 2.85, zSign * 0.95),
          2
        );
      }

      // ---- 20 Pushrods, 21 V-Splayed Brushed Stainless Tubes + Corrugated Bellows Boots & 23 Tappets ----
      const buildPushrodLine = (side: -1 | 1) => {
        const start = new THREE.Vector3(side * 0.19, 1.48, 1.08);
        const end = new THREE.Vector3(side * 0.484, 4.64, 0.82);
        const mid = start.clone().add(end).multiplyScalar(0.5);
        const dir = end.clone().sub(start).normalize();
        const quat = new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          dir
        );

        const tubeGroup = new THREE.Group();
        tubeGroup.position.copy(mid);
        tubeGroup.quaternion.copy(quat);
        cylGroup.add(tubeGroup);

        const tubeMesh = new THREE.Mesh(sharedPushrodTubeGeom, this.mats.brushedStainless);
        this.registerMesh(tubeMesh, 'pushrod_tube', {
          transparentCat: 'pipes',
          cuttableCat: cutTag,
          cylIndex: i
        });
        tubeGroup.add(tubeMesh);

        // Corrugated 4-rib rubber bellows seal boots + stainless spring retaining clips at top & bottom!
        for (const endSign of [-1, 1]) {
          const boot = new THREE.Mesh(sharedCorrugatedBootGeom, this.mats.sealRubber);
          boot.position.y = endSign * (pushrodSpan * 0.5 - 0.19);
          const springClip = new THREE.Mesh(
            new THREE.TorusGeometry(0.056, 0.006, 6, 18).rotateX(Math.PI * 0.5),
            this.mats.brushedStainless
          );
          springClip.position.y = endSign * (pushrodSpan * 0.5 - 0.25);
          this.registerMesh(boot, 'seals_gaskets', {
            transparentCat: 'pipes',
            cuttableCat: cutTag,
            cylIndex: i
          });
          this.registerMesh(springClip, 'pipe_flanges', {
            transparentCat: 'pipes',
            cuttableCat: cutTag,
            cylIndex: i
          });
          tubeGroup.add(boot, springClip);
        }
        this.registerExplodable(
          tubeGroup,
          new THREE.Vector3(side * 0.42, 1.55, 1.15),
          2
        );

        const rodHolder = new THREE.Group();
        rodHolder.position.copy(mid);
        rodHolder.quaternion.copy(quat);
        cylGroup.add(rodHolder);

        const rodKinematic = new THREE.Group();
        rodHolder.add(rodKinematic);

        const rodMesh = new THREE.Mesh(sharedPushrodGeom, this.mats.chromeSteel);
        this.registerMesh(rodMesh, 'pushrod', { cylIndex: i });
        rodKinematic.add(rodMesh);
        this.registerExplodable(
          rodHolder,
          new THREE.Vector3(side * 0.58, 1.65, 1.55),
          2
        );

        const tappetHolder = new THREE.Group();
        tappetHolder.position.set(side * 0.17, 1.24, 0.98);
        tappetHolder.rotation.z = -side * 0.092;
        cylGroup.add(tappetHolder);

        const tappetKinematic = new THREE.Group();
        tappetHolder.add(tappetKinematic);
        const tappetMesh = new THREE.Mesh(sharedTappetGeom, this.mats.chromeSteel);
        this.registerMesh(tappetMesh, 'tappet', { cylIndex: i });
        tappetKinematic.add(tappetMesh);
        this.registerExplodable(tappetHolder, new THREE.Vector3(0, 0.45, 1.38), 5, false);

        return { rodKinematic, tappetKinematic };
      };

      const exhaustPush = buildPushrodLine(-1);
      const intakePush = buildPushrodLine(1);

      this.cylRefs.push({
        cylinderRoot: cylGroup,
        pistonGroup: pistonKinematicGroup,
        wristPinGroup: wristPinKinematicGroup,
        intakeValveGroup: intakeUnit.valveKinematic,
        exhaustValveGroup: exhaustUnit.valveKinematic,
        intakeSpringMesh: intakeUnit.springMesh,
        exhaustSpringMesh: exhaustUnit.springMesh,
        intakeRetainerMesh: intakeUnit.retainerMesh,
        exhaustRetainerMesh: exhaustUnit.retainerMesh,
        intakeRockerGroup: intakeUnit.rockerKinematic,
        exhaustRockerGroup: exhaustUnit.rockerKinematic,
        intakePushrodGroup: intakePush.rodKinematic,
        exhaustPushrodGroup: exhaustPush.rodKinematic,
        intakeTappetGroup: intakePush.tappetKinematic,
        exhaustTappetGroup: exhaustPush.tappetKinematic
      });
    }
  }

  private createCylinderHeadBodyGeometry(): THREE.BufferGeometry {
    // Monoblock V-Ear Hemispherical Combustion Dome + Broadened Twin Inclined Valve Towers + Finned Port Elbows!
    const domePts = [
      new THREE.Vector2(0.62, 3.76),
      new THREE.Vector2(0.84, 3.76),
      new THREE.Vector2(0.84, 4.34),
      new THREE.Vector2(0.70, 4.72),
      new THREE.Vector2(0.001, 4.82),
      new THREE.Vector2(0.001, 3.98),
      new THREE.Vector2(0.40, 3.95),
      new THREE.Vector2(0.58, 3.86),
      new THREE.Vector2(0.62, 3.76)
    ];
    const dome = new THREE.LatheGeometry(domePts, 72);
    dome.computeVertexNormals();
    setGeometryCavity(dome, 0.36);

    const parts: THREE.BufferGeometry[] = [dome];

    for (const side of [-1, 1]) {
      // Broadened Cast V-Ear Valve Tower Pillar backing the full height of the V-rocker fin stack
      const earPillar = new THREE.CylinderGeometry(0.30, 0.38, 0.84, 24);
      earPillar.rotateZ(-side * this.valveTiltRad);
      earPillar.translate(side * 0.44, 4.46, 0.20);
      setGeometryCavity(earPillar, 0.32);
      parts.push(earPillar);

      // Swept Cast Intake (+X) & Exhaust (-X) Rear Port Elbows built from closed watertight CylinderGeometry segments + 3 Port Fins!
      const portCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.25, 4.02, -0.14),
        new THREE.Vector3(side * 0.33, 4.14, -0.44),
        new THREE.Vector3(side * 0.36, 4.18, -0.72)
      ]);
      const portSamples = 6;
      for (let ps = 0; ps < portSamples; ps++) {
        const u0 = ps / portSamples;
        const u1 = (ps + 1) / portSamples;
        const pA = portCurve.getPoint(u0);
        const pB = portCurve.getPoint(u1);
        const segVec = pB.clone().sub(pA);
        const segLen = segVec.length() + 0.032; // Overlap slightly for smooth manifold union
        const segMid = pA.clone().add(pB).multiplyScalar(0.5);
        const segCyl = new THREE.CylinderGeometry(0.203, 0.205, segLen, 22);
        const qSeg = new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          segVec.normalize()
        );
        segCyl.applyQuaternion(qSeg);
        segCyl.translate(segMid.x, segMid.y, segMid.z);
        setGeometryCavity(segCyl, 0.24);
        parts.push(segCyl);
      }

      for (const uPort of [0.36, 0.58, 0.80]) {
        const pCenter = portCurve.getPoint(uPort);
        const pTan = portCurve.getTangent(uPort);
        const qPort = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), pTan);
        const portFin = new THREE.TorusGeometry(0.235, 0.016, 8, 22);
        portFin.applyQuaternion(qPort);
        portFin.translate(pCenter.x, pCenter.y, pCenter.z);
        setGeometryCavity(portFin, 0.26);
        parts.push(portFin);
      }
    }

    for (const zSign of [1, -1]) {
      const spBoss = new THREE.CylinderGeometry(0.115, 0.138, 0.22, 20);
      spBoss.rotateX(zSign * 1.26);
      spBoss.translate(0, 4.11, zSign * 0.70);
      setGeometryCavity(spBoss, 0.28);
      parts.push(spBoss);
    }

    return normalizeForMerge(parts);
  }

  private createPoppetValveGeometry(
    headR: number,
    stemLen: number,
    isSodiumExhaust = false
  ): THREE.BufferGeometry {
    // Differentiates lightweight dished Silchrome Intake Tulip Valve vs thick hollow-stem Sodium-Cooled Stellite Exhaust Valve!
    const stemR = isSodiumExhaust ? 0.043 : 0.036;
    const pts = isSodiumExhaust
      ? [
          new THREE.Vector2(0.001, -0.030),
          new THREE.Vector2(0.028, -0.026), // Lathe centering dimple on crowned sodium exhaust dome
          new THREE.Vector2(headR * 0.55, -0.032),
          new THREE.Vector2(headR * 0.90, -0.022),
          new THREE.Vector2(headR, -0.014),
          new THREE.Vector2(headR, 0.002),
          new THREE.Vector2(headR * 0.85, 0.032), // 45° Stellite hard-faced seat bevel
          new THREE.Vector2(0.098, 0.115),
          new THREE.Vector2(stemR, 0.24), // Swelled hollow sodium-filled stem waist!
          new THREE.Vector2(stemR, stemLen - 0.14),
          new THREE.Vector2(0.036, stemLen - 0.085),
          new THREE.Vector2(0.028, stemLen - 0.062), // Triple-bead keeper lock grooves
          new THREE.Vector2(0.034, stemLen - 0.048),
          new THREE.Vector2(0.028, stemLen - 0.034),
          new THREE.Vector2(0.036, stemLen - 0.020),
          new THREE.Vector2(0.034, stemLen),
          new THREE.Vector2(0.001, stemLen)
        ]
      : [
          new THREE.Vector2(0.001, -0.014),
          new THREE.Vector2(headR * 0.42, -0.016), // Deep dished lightweight intake tulip cup
          new THREE.Vector2(headR * 0.88, -0.026),
          new THREE.Vector2(headR, -0.016),
          new THREE.Vector2(headR, -0.004),
          new THREE.Vector2(headR * 0.86, 0.026),
          new THREE.Vector2(0.084, 0.092),
          new THREE.Vector2(stemR, 0.205),
          new THREE.Vector2(stemR, stemLen - 0.068),
          new THREE.Vector2(0.028, stemLen - 0.060),
          new THREE.Vector2(0.028, stemLen - 0.028),
          new THREE.Vector2(0.036, stemLen - 0.020),
          new THREE.Vector2(0.034, stemLen),
          new THREE.Vector2(0.001, stemLen)
        ];
    const g = new THREE.LatheGeometry(pts, 32);
    g.computeVertexNormals();
    return g;
  }

  private createSparkPlugPrototype(): THREE.Group {
    const g = new THREE.Group();

    const washer = new THREE.Mesh(
      new THREE.CylinderGeometry(0.084, 0.084, 0.014, 18),
      this.mats.agedCopper
    );
    // 18mm Threaded Reach Barrel + Dual Ground-Electrode J-Straps & Iridium Center Electrode!
    const threadPts: THREE.Vector2[] = [new THREE.Vector2(0.038, -0.115)];
    for (let t = 0; t < 5; t++) {
      const y0 = -0.11 + t * 0.021;
      threadPts.push(new THREE.Vector2(0.056, y0 + 0.010));
      threadPts.push(new THREE.Vector2(0.048, y0 + 0.020));
    }
    threadPts.push(new THREE.Vector2(0.056, 0.0));
    const threadBase = new THREE.Mesh(
      new THREE.LatheGeometry(threadPts, 18),
      this.mats.blackOxideFin
    );

    const centerElectrode = new THREE.Mesh(
      new THREE.CylinderGeometry(0.010, 0.010, 0.036, 10),
      this.mats.chromeSteel
    );
    centerElectrode.position.y = -0.125;

    for (const eSign of [-1, 1]) {
      const jCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(eSign * 0.042, -0.112, 0),
        new THREE.Vector3(eSign * 0.038, -0.146, 0),
        new THREE.Vector3(eSign * 0.014, -0.148, 0)
      ]);
      const jStrap = new THREE.Mesh(
        new THREE.TubeGeometry(jCurve, 8, 0.006, 6, false),
        this.mats.machinedSteel
      );
      g.add(jStrap);
    }

    const hexShell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.074, 0.074, 0.068, 6),
      this.mats.machinedSteel
    );
    hexShell.position.y = 0.042;

    // 3 Turned Steel Barrel Cooling Fins above Spark-Plug Hex Wrench Flats (classic Champion/BG aviation shielded plug!)
    const finCollarPts = [
      new THREE.Vector2(0.054, 0.076),
      new THREE.Vector2(0.072, 0.080),
      new THREE.Vector2(0.058, 0.088),
      new THREE.Vector2(0.072, 0.095),
      new THREE.Vector2(0.058, 0.103),
      new THREE.Vector2(0.070, 0.110),
      new THREE.Vector2(0.062, 0.125)
    ];
    const crimpCollar = new THREE.Mesh(
      new THREE.LatheGeometry(finCollarPts, 20),
      this.mats.chromeSteel
    );

    const cerPts = [
      new THREE.Vector2(0.052, 0.125),
      new THREE.Vector2(0.058, 0.150),
      new THREE.Vector2(0.046, 0.176),
      new THREE.Vector2(0.058, 0.202),
      new THREE.Vector2(0.045, 0.228),
      new THREE.Vector2(0.055, 0.256),
      new THREE.Vector2(0.042, 0.292),
      new THREE.Vector2(0.001, 0.292)
    ];
    const ceramic = new THREE.Mesh(
      new THREE.LatheGeometry(cerPts, 24),
      this.mats.sparkCeramic
    );

    // Knurled Brass Shielding Coupling Nut + Swept 90° Cast-Brass Radio-Shielded Ignition Elbow!
    const couplingNut = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.052, 0.052, 8),
      this.mats.warmBrass
    );
    couplingNut.position.y = 0.312;

    const elbowCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.335, 0),
      new THREE.Vector3(0, 0.382, -0.015),
      new THREE.Vector3(0, 0.398, -0.072)
    ]);
    const elbowPipe = new THREE.Mesh(
      new THREE.TubeGeometry(elbowCurve, 10, 0.033, 12, false),
      this.mats.warmBrass
    );
    const ferruleNut = new THREE.Mesh(
      new THREE.CylinderGeometry(0.040, 0.040, 0.032, 6).rotateX(Math.PI * 0.5),
      this.mats.chromeSteel
    );
    ferruleNut.position.set(0, 0.398, -0.078);

    g.add(
      washer,
      threadBase,
      centerElectrode,
      hexShell,
      crimpCollar,
      ceramic,
      couplingNut,
      elbowPipe,
      ferruleNut
    );
    return g;
  }

  // ============================================================================
  // 5. Tapered Collector, Rocker Scavenge Ring, Clamped Ignition & Full Rear Accessories
  // ============================================================================

  private buildManifoldsIgnitionAndRearAccessories(): void {
    const sharedPortFlangeGeom = createOvalPipeFlangeGeometry(0.17, 0.56, 0.35, 0.048);
    const sharedPortGasketGeom = createPortCopperGasketGeometry(0.17, 0.56, 0.35);
    const sharedExhaustTBoltClampGeom = createTBoltBandClampGeometry(0.188);
    const sharedIntakeTBoltClampGeom = createTBoltBandClampGeometry(0.170).rotateX(Math.PI * 0.5);

    const cylToWorld = (i: number, lx: number, ly: number, lz: number): THREE.Vector3 => {
      const ang = -i * ENGINE_SPECS.sectorAngleRad;
      const c = Math.cos(ang);
      const s = Math.sin(ang);
      return new THREE.Vector3(lx * c - ly * s, lx * s + ly * c, lz);
    };

    // ---- 26 Nine Radial Intake Pipes + Rubber Vibration Boots & Dual Stainless Clamps ----
    const intakeGroup = new THREE.Group();
    intakeGroup.name = 'IntakeSpiderManifold';
    this.engineAssembly.add(intakeGroup);

    for (let i = 0; i < 9; i++) {
      const p0 = cylToWorld(i, 0.08, 1.82, -1.04);
      const p1 = cylToWorld(i, 0.22, 2.58, -1.16);
      const p2 = cylToWorld(i, 0.34, 3.54, -1.10);
      const p3 = cylToWorld(i, 0.36, 4.18, -0.72);

      const curve = new THREE.CatmullRomCurve3([p0, p1, p2, p3]);
      const pipe = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 32, 0.148, 18, false),
        this.mats.castAluminum
      );
      this.registerMesh(pipe, 'intake_manifold', {
        transparentCat: 'pipes',
        cylIndex: i
      });
      intakeGroup.add(pipe);

      const rootNut = new THREE.Mesh(
        new THREE.CylinderGeometry(0.195, 0.195, 0.105, 6),
        this.mats.warmBrass
      );
      rootNut.position.copy(p0);
      rootNut.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        p1.clone().sub(p0).normalize()
      );
      this.registerMesh(rootNut, 'nuts_washers', { transparentCat: 'pipes', cylIndex: i });
      intakeGroup.add(rootNut);

      const midPt = curve.getPoint(0.32);
      const midTan = curve.getTangent(0.32);
      const hoseQuat = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        midTan
      );
      const hoseSleeve = new THREE.Mesh(
        new THREE.CylinderGeometry(0.168, 0.168, 0.22, 20),
        this.mats.sealRubber
      );
      hoseSleeve.position.copy(midPt);
      hoseSleeve.quaternion.copy(hoseQuat);
      this.registerMesh(hoseSleeve, 'seals_gaskets', { transparentCat: 'pipes', cylIndex: i });
      intakeGroup.add(hoseSleeve);

      for (const cOff of [-0.075, 0.075]) {
        const band = new THREE.Mesh(sharedIntakeTBoltClampGeom, this.mats.brushedStainless);
        band.position.copy(midPt).addScaledVector(midTan, cOff);
        band.quaternion.copy(hoseQuat);
        this.registerMesh(band, 'pipe_flanges', { transparentCat: 'pipes', cylIndex: i });
        intakeGroup.add(band);
      }

      const fl = new THREE.Mesh(sharedPortFlangeGeom, this.mats.machinedAluminum);
      fl.position.copy(p3);
      fl.rotation.z = -i * ENGINE_SPECS.sectorAngleRad;
      const inGasket = new THREE.Mesh(sharedPortGasketGeom, this.mats.agedCopper);
      inGasket.position.copy(cylToWorld(i, 0.36, 4.18, -0.692));
      inGasket.rotation.z = -i * ENGINE_SPECS.sectorAngleRad;
      this.registerMesh(fl, 'pipe_flanges', { transparentCat: 'pipes', cylIndex: i });
      this.registerMesh(inGasket, 'seals_gaskets', { transparentCat: 'pipes', cylIndex: i });
      intakeGroup.add(fl, inGasket);

      // Cold-Start Copper Fuel-Primer Capillary Line & Hex Brass Primer Jet on Upper 5 Cylinders (#8, #9, #1, #2, #3)!
      if (i <= 2 || i >= 7) {
        const prJetPos = cylToWorld(i, 0.48, 4.10, -0.84);
        const prRingPos = cylToWorld(i, 0.24, 1.98, -1.24);
        const prMidPos = cylToWorld(i, 0.42, 3.05, -1.22);
        const prLine = new THREE.Mesh(
          new THREE.TubeGeometry(
            new THREE.CatmullRomCurve3([prRingPos, prMidPos, prJetPos]),
            16,
            0.011,
            6,
            false
          ),
          this.mats.agedCopper
        );
        const prNozzle = new THREE.Mesh(
          new THREE.CylinderGeometry(0.022, 0.022, 0.052, 6).rotateZ(Math.PI * 0.5),
          this.mats.warmBrass
        );
        prNozzle.position.copy(prJetPos);
        prNozzle.rotation.z = -i * ENGINE_SPECS.sectorAngleRad;
        this.registerMesh(prLine, 'intake_manifold', { transparentCat: 'pipes', cylIndex: i });
        this.registerMesh(prNozzle, 'intake_manifold', { transparentCat: 'pipes', cylIndex: i });
        intakeGroup.add(prLine, prNozzle);
      }
    }
    this.registerExplodable(intakeGroup, new THREE.Vector3(0, 0, -1.85), 2);

    // ---- 27 Nine Heat-Tinted Exhaust Pipes + Welded Y-Socket Collars & 28 Progressive Tapered Collector Ring ----
    const exhaustPipesGroup = new THREE.Group();
    exhaustPipesGroup.name = 'ExhaustPortPipes';
    this.engineAssembly.add(exhaustPipesGroup);

    const collectorRadius = 3.04;
    const collectorZ = ENGINE_SPECS.exhaustRingZ; // -1.46
    const outAng = (138 * Math.PI) / 180;

    for (let i = 0; i < 9; i++) {
      const e0 = cylToWorld(i, -0.36, 4.18, -0.72);
      const e1 = cylToWorld(i, -0.48, 4.06, -1.20);
      const e2 = cylToWorld(i, -0.60, 3.52, -1.44);
      const joinAng = i * ENGINE_SPECS.sectorAngleRad - 0.20;
      const e3 = new THREE.Vector3(
        Math.sin(joinAng) * collectorRadius,
        Math.cos(joinAng) * collectorRadius,
        collectorZ
      );

      const eCurve = new THREE.CatmullRomCurve3([e0, e1, e2, e3]);
      const ePipe = new THREE.Mesh(
        new THREE.TubeGeometry(eCurve, 32, 0.162, 18, false),
        this.mats.heatTintedBranchPipe
      );
      this.registerMesh(ePipe, 'exhaust_manifold', {
        transparentCat: 'pipes',
        cylIndex: i
      });
      exhaustPipesGroup.add(ePipe);

      const eFlange = new THREE.Mesh(sharedPortFlangeGeom, this.mats.forgedAlloySteel);
      eFlange.position.copy(e0);
      eFlange.rotation.z = -i * ENGINE_SPECS.sectorAngleRad;
      const exGasket = new THREE.Mesh(sharedPortGasketGeom, this.mats.agedCopper);
      exGasket.position.copy(cylToWorld(i, -0.36, 4.18, -0.692));
      exGasket.rotation.z = -i * ENGINE_SPECS.sectorAngleRad;
      this.registerMesh(eFlange, 'pipe_flanges', { transparentCat: 'pipes', cylIndex: i });
      this.registerMesh(exGasket, 'seals_gaskets', { transparentCat: 'pipes', cylIndex: i });
      exhaustPipesGroup.add(eFlange, exGasket);

      // Welded Collector Slip-Joint Y-Socket Collar + Stainless T-Bolt Band Clamp
      const slipCollar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.184, 0.194, 0.18, 20),
        this.mats.heatTintedExhaust
      );
      const slipDir = e2.clone().sub(e3).normalize();
      slipCollar.position.copy(e3).addScaledVector(slipDir, 0.10);
      slipCollar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), slipDir);
      this.registerMesh(slipCollar, 'exhaust_collector', { transparentCat: 'pipes', cylIndex: i });
      exhaustPipesGroup.add(slipCollar);

      const clamp = new THREE.Mesh(sharedExhaustTBoltClampGeom, this.mats.brushedStainless);
      clamp.position.copy(e3).addScaledVector(slipDir, 0.17);
      clamp.lookAt(e2);
      this.registerMesh(clamp, 'pipe_flanges', { transparentCat: 'pipes', cylIndex: i });
      exhaustPipesGroup.add(clamp);
    }
    this.registerExplodable(exhaustPipesGroup, new THREE.Vector3(0, 0, -2.35), 2);

    // 28 Progressive Variable-Diameter Tapered Exhaust Collector Ring
    const collectorGroup = new THREE.Group();
    collectorGroup.name = 'ExhaustCollectorRing';
    this.engineAssembly.add(collectorGroup);

    const taperedRingMesh = new THREE.Mesh(
      createTaperedCollectorRingGeometry(collectorRadius, collectorZ, outAng),
      this.mats.heatTintedExhaust
    );
    this.registerMesh(taperedRingMesh, 'exhaust_collector', { transparentCat: 'pipes' });
    collectorGroup.add(taperedRingMesh);

    const splitAngle = outAng - Math.PI;
    for (let i = 0; i < 9; i++) {
      const a = (i * 40 + 18) * (Math.PI / 180);
      let diff = a - splitAngle;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      const localTubeR = 0.135 + 0.125 * Math.pow(Math.abs(diff) / Math.PI, 0.85);

      const jPos = new THREE.Vector3(
        Math.sin(a) * collectorRadius,
        Math.cos(a) * collectorRadius,
        collectorZ
      );
      const jTan = new THREE.Vector3(Math.cos(a), -Math.sin(a), 0);

      // Authentic Belled Inconel Slip-Joint Expansion Sleeve + Narrow Stainless V-Band Clamp (zero white marshmallow bands!)
      const bellows = new THREE.Mesh(
        createExhaustBellowsJointGeometry(localTubeR),
        this.mats.heatTintedExhaust
      );
      bellows.position.copy(jPos);
      bellows.rotation.z = -a + Math.PI * 0.5;
      this.registerMesh(bellows, 'exhaust_collector', { transparentCat: 'pipes' });
      collectorGroup.add(bellows);

      const vBand = new THREE.Mesh(
        createTBoltBandClampGeometry(localTubeR * 1.13),
        this.mats.brushedStainless
      );
      vBand.position.copy(jPos);
      vBand.lookAt(jPos.clone().add(jTan));
      this.registerMesh(vBand, 'pipe_flanges', { transparentCat: 'pipes' });
      collectorGroup.add(vBand);

      const pOuter = new THREE.Vector3(
        Math.sin(a) * (collectorRadius - localTubeR),
        Math.cos(a) * (collectorRadius - localTubeR),
        collectorZ
      );
      const pInner = new THREE.Vector3(
        Math.sin(a) * 2.28,
        Math.cos(a) * 2.28,
        ENGINE_SPECS.rearMountRingZ
      );
      const stay = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.LineCurve3(pInner, pOuter), 2, 0.022, 8, false),
        this.mats.brushedStainless
      );
      this.registerMesh(stay, 'exhaust_collector', { transparentCat: 'pipes' });
      collectorGroup.add(stay);
    }

    const t0 = new THREE.Vector3(
      Math.sin(outAng) * collectorRadius,
      Math.cos(outAng) * collectorRadius,
      collectorZ
    );
    const tailEnd = t0.clone().add(new THREE.Vector3(1.08, -1.18, -0.52));
    const tailCurve = new THREE.CatmullRomCurve3([
      t0,
      t0.clone().add(new THREE.Vector3(0.52, -0.55, -0.18)),
      tailEnd
    ]);
    const tailPipe = new THREE.Mesh(
      new THREE.TubeGeometry(tailCurve, 24, 0.265, 22, false),
      this.mats.heatTintedBranchPipe
    );
    const tailShroud = new THREE.Mesh(
      createPerforatedTailpipeShroudGeometry(0.298, 0.50),
      this.mats.brushedStainless
    );
    const tailMid = tailCurve.getPoint(0.55);
    const tailTan = tailCurve.getTangent(0.55);
    tailShroud.position.copy(tailMid);
    tailShroud.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tailTan);

    const tailLip = new THREE.Mesh(
      new THREE.TorusGeometry(0.268, 0.020, 10, 24),
      this.mats.brushedStainless
    );
    tailLip.position.copy(tailEnd);
    tailLip.lookAt(t0);
    this.registerMesh(tailPipe, 'exhaust_collector', { transparentCat: 'pipes' });
    this.registerMesh(tailShroud, 'exhaust_collector', { transparentCat: 'pipes' });
    this.registerMesh(tailLip, 'exhaust_collector', { transparentCat: 'pipes' });
    collectorGroup.add(tailPipe, tailShroud, tailLip);

    // Crank-Synchronized Exhaust Collector Tailpipe Thermal Gas Plume (28 soft warm-ash exhaust puffs)
    this.tailpipeOrigin.copy(tailEnd);
    this.tailpipeExitDir.copy(tailCurve.getTangent(1.0)).normalize();
    const plumeCount = 28;
    this.tailpipePlumePositions = new Float32Array(plumeCount * 3);
    this.tailpipePlumeColors = new Float32Array(plumeCount * 3);
    const plumeGeom = new THREE.BufferGeometry();
    plumeGeom.setAttribute('position', new THREE.BufferAttribute(this.tailpipePlumePositions, 3));
    plumeGeom.setAttribute('color', new THREE.BufferAttribute(this.tailpipePlumeColors, 3));

    const puffCanvas = document.createElement('canvas');
    puffCanvas.width = 64;
    puffCanvas.height = 64;
    const pCtx = puffCanvas.getContext('2d')!;
    const pGrad = pCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
    pGrad.addColorStop(0, 'rgba(255,255,255,0.85)');
    pGrad.addColorStop(0.45, 'rgba(255,255,255,0.38)');
    pGrad.addColorStop(1, 'rgba(255,255,255,0)');
    pCtx.fillStyle = pGrad;
    pCtx.fillRect(0, 0, 64, 64);
    const puffTex = new THREE.CanvasTexture(puffCanvas);

    this.tailpipePlumePoints = new THREE.Points(
      plumeGeom,
      new THREE.PointsMaterial({
        size: 0.48,
        map: puffTex,
        vertexColors: true,
        transparent: true,
        opacity: 0.52,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    this.tailpipePlumePoints.frustumCulled = false;
    this.tailpipePlumePoints.raycast = () => {};
    this.tailpipePlumePoints.visible = false;
    collectorGroup.add(this.tailpipePlumePoints);

    this.registerExplodable(collectorGroup, new THREE.Vector3(0, 0, -2.95), 2);

    // ---- 25 Radio-Shielded Front Copper Ignition Manifold Ring, Adel P-Clamps & S-Curved Braided Leads ----
    const harnessGroup = new THREE.Group();
    harnessGroup.name = 'IgnitionHarness';
    this.engineAssembly.add(harnessGroup);

    const ringR = 1.53;
    const ringZ = 1.25;
    const harnessRing = new THREE.Mesh(
      new THREE.TorusGeometry(ringR, 0.048, 18, 96),
      this.mats.agedCopper
    );
    harnessRing.position.z = ringZ;
    this.registerMesh(harnessRing, 'ignition_harness', {
      transparentCat: 'pipes',
      cuttableCat: 'crankcase'
    });
    harnessGroup.add(harnessRing);

    // 9 Rubber-Cushioned Stainless Adel P-Clamps + Pierced A-Frame Machined Aluminum Standoffs
    const adelRubberGeom = new THREE.TorusGeometry(0.055, 0.014, 8, 18);
    const adelBandGeom = new THREE.TorusGeometry(0.061, 0.008, 8, 18);
    const standoffGeom = createPiercedHarnessStandoffGeometry();
    const castTurretGeom = new THREE.CylinderGeometry(0.032, 0.044, 0.065, 12);
    const hexSpigotGeom = new THREE.CylinderGeometry(0.038, 0.038, 0.055, 6);

    for (let i = 0; i < 9; i++) {
      const a = -(i * 40 + 20) * (Math.PI / 180);
      const brkHolder = new THREE.Group();
      brkHolder.rotation.z = a;

      const brk = new THREE.Mesh(standoffGeom, this.mats.machinedAluminum);
      brk.position.set(0, 1.41, 1.25);
      const pRubber = new THREE.Mesh(adelRubberGeom, this.mats.sealRubber);
      pRubber.position.set(0, ringR, ringZ);
      pRubber.rotation.y = Math.PI * 0.5;
      const pBand = new THREE.Mesh(adelBandGeom, this.mats.brushedStainless);
      pBand.position.set(0, ringR, ringZ);
      pBand.rotation.y = Math.PI * 0.5;

      for (const hm of [brk, pRubber, pBand]) {
        this.registerMesh(hm, 'ignition_harness', {
          transparentCat: 'pipes',
          cuttableCat: 'crankcase'
        });
        brkHolder.add(hm);
      }
      harnessGroup.add(brkHolder);
    }

    // 18 Cast Outlet Turrets + Hex Brass Union Nuts + Disciplined S-Curved Braided Metallic Conduits!
    const leadClipGeom = createFigure8WireClipGeometry();
    for (let i = 0; i < 9; i++) {
      const baseAng = i * ENGINE_SPECS.sectorAngleRad;

      // Front spark plug lead: emerges from angled cast turret + brass hex nut, hugs pushrod clip into 90° brass elbow
      const fAng = baseAng - 0.075;
      const f0 = new THREE.Vector3(Math.sin(fAng) * ringR, Math.cos(fAng) * ringR, ringZ);
      const f1 = cylToWorld(i, -0.22, 2.28, 1.09);
      const f2 = cylToWorld(i, -0.18, 3.38, 1.04);
      const f3 = cylToWorld(i, 0, 4.30, 1.04);
      const fDir = f1.clone().sub(f0).normalize();

      const fTurret = new THREE.Mesh(castTurretGeom, this.mats.agedCopper);
      fTurret.position.copy(f0).addScaledVector(fDir, 0.025);
      fTurret.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), fDir);

      const fSpigot = new THREE.Mesh(hexSpigotGeom, this.mats.warmBrass);
      fSpigot.position.copy(f0).addScaledVector(fDir, 0.068);
      fSpigot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), fDir);

      const fLead = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3([f0, f1, f2, f3]), 28, 0.023, 10, false),
        this.mats.braidedCable
      );

      const guideClip = new THREE.Mesh(leadClipGeom, this.mats.brushedStainless);
      guideClip.position.copy(cylToWorld(i, -0.25, 2.55, 0.99));
      guideClip.rotation.z = -i * ENGINE_SPECS.sectorAngleRad;

      // Rear spark plug lead: S-curves cleanly through the inter-cylinder baffle valley to rear spark elbow
      const rAng = baseAng + 0.21;
      const r0 = new THREE.Vector3(Math.sin(rAng) * ringR, Math.cos(rAng) * ringR, ringZ);
      const r1 = cylToWorld(i, 0.84, 2.32, 0.50);
      const r2 = cylToWorld(i, 0.80, 3.62, -0.68);
      const r3 = cylToWorld(i, 0, 4.30, -1.04);
      const rDir = r1.clone().sub(r0).normalize();

      const rTurret = new THREE.Mesh(castTurretGeom, this.mats.agedCopper);
      rTurret.position.copy(r0).addScaledVector(rDir, 0.025);
      rTurret.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), rDir);

      const rSpigot = new THREE.Mesh(hexSpigotGeom, this.mats.warmBrass);
      rSpigot.position.copy(r0).addScaledVector(rDir, 0.068);
      rSpigot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), rDir);

      const rLead = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3([r0, r1, r2, r3]), 28, 0.023, 10, false),
        this.mats.braidedCable
      );

      for (const lm of [fTurret, fSpigot, fLead, guideClip, rTurret, rSpigot, rLead]) {
        this.registerMesh(lm, 'ignition_harness', {
          transparentCat: 'pipes',
          cuttableCat: i === 0 ? 'singleCyl0' : 'exterior',
          cylIndex: i
        });
        harnessGroup.add(lm);
      }
    }

    // Twin Thick Braided Main Magneto Feeder Trunks + Cast-Brass Splitter Junction Blocks on Front Harness Ring!
    for (const side of [-1, 1]) {
      const jEnd = new THREE.Vector3(side * ringR * 0.88, ringR * 0.475, ringZ);
      const mFeed = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.89, 0.50, -1.98),
        new THREE.Vector3(side * 1.84, 0.96, -1.25),
        new THREE.Vector3(side * 1.94, 0.98, 0.22),
        jEnd
      ]);
      const feedTube = new THREE.Mesh(
        new THREE.TubeGeometry(mFeed, 28, 0.036, 10, false),
        this.mats.braidedCable
      );
      const splitterBlock = new THREE.Mesh(
        new THREE.ExtrudeGeometry(makeRoundedRectShape(0.13, 0.11, 0.03), {
          depth: 0.11,
          bevelEnabled: true,
          bevelThickness: 0.006,
          bevelSize: 0.006,
          bevelSegments: 1
        }).translate(0, 0, -0.055),
        this.mats.warmBrass
      );
      splitterBlock.position.copy(jEnd);
      splitterBlock.rotation.z = -side * 1.08;
      const feedUnionNut = new THREE.Mesh(
        new THREE.CylinderGeometry(0.052, 0.052, 0.055, 6).rotateX(Math.PI * 0.5),
        this.mats.chromeSteel
      );
      feedUnionNut.position.copy(jEnd).add(new THREE.Vector3(0, 0, -0.075));

      for (const fm of [feedTube, splitterBlock, feedUnionNut]) {
        this.registerMesh(fm, 'ignition_harness', {
          transparentCat: 'pipes',
          cuttableCat: 'crankcase'
        });
        harnessGroup.add(fm);
      }
    }

    this.registerExplodable(harnessGroup, new THREE.Vector3(0, 0, 2.45), 2);

    // ---- 29 Outer Crown Rocker-Box Copper Oil Scavenge Ring + Finned Dry-Sump Oil System! ----
    const oilGroup = new THREE.Group();
    oilGroup.name = 'LubricationSystem';
    this.engineAssembly.add(oilGroup);

    // A) Circumferential Inter-Cylinder Rocker-Box Copper Oil Drain Manifold + 18 Brass Banjo Collars, Copper Washers & Bolts!
    const banjoRingGeom = new THREE.CylinderGeometry(0.044, 0.044, 0.036, 16);
    const banjoWasherGeom = new THREE.CylinderGeometry(0.050, 0.050, 0.008, 16);
    const banjoHexGeom = new THREE.CylinderGeometry(0.031, 0.031, 0.076, 6);

    const addBanjoFitting = (pos: THREE.Vector3, axisDir: THREE.Vector3, cylIdx: number) => {
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axisDir);
      const ring = new THREE.Mesh(banjoRingGeom, this.mats.warmBrass);
      ring.position.copy(pos);
      ring.quaternion.copy(q);
      const wBot = new THREE.Mesh(banjoWasherGeom, this.mats.agedCopper);
      wBot.position.copy(pos).addScaledVector(axisDir, -0.022);
      wBot.quaternion.copy(q);
      const wTop = new THREE.Mesh(banjoWasherGeom, this.mats.agedCopper);
      wTop.position.copy(pos).addScaledVector(axisDir, 0.022);
      wTop.quaternion.copy(q);
      const bolt = new THREE.Mesh(banjoHexGeom, this.mats.chromeSteel);
      bolt.position.copy(pos);
      bolt.quaternion.copy(q);
      const bCut: CuttableCategory = cylIdx === 0 ? 'singleCyl0' : 'exterior';
      for (const bm of [ring, wBot, wTop, bolt]) {
        this.registerMesh(bm, 'oil_lines', {
          transparentCat: 'pipes',
          cuttableCat: bCut,
          cylIndex: cylIdx
        });
        oilGroup.add(bm);
      }
    };

    for (let i = 0; i < 9; i++) {
      // 1) Intra-cylinder crossover tube between Left & Right Rocker Boxes across the rear V-saddle
      const inL = cylToWorld(i, -0.44, 4.86, 0.06);
      const inMid = cylToWorld(i, 0.0, 4.76, -0.14);
      const inR = cylToWorld(i, 0.44, 4.86, 0.06);
      const intraTube = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3([inL, inMid, inR]), 14, 0.018, 8, false),
        this.mats.agedCopper
      );
      this.registerMesh(intraTube, 'oil_lines', {
        transparentCat: 'pipes',
        cuttableCat: i === 0 ? 'singleCyl0' : 'exterior',
        cylIndex: i
      });
      oilGroup.add(intraTube);

      // 2) Taut Aerospace Inter-Cylinder Rocker-Box Scavenge Tube + Central Rubber Hose Coupling & Dual Stainless Clamps!
      // Anchored directly onto the cast lower drain bosses of each V-rocker housing (R ≈ 4.75, zero droopy string loops!)
      const outR = cylToWorld(i, 0.82, 4.68, 0.28);
      const outLThis = cylToWorld(i, -0.82, 4.68, 0.28);
      const uOutR = cylToWorld(i, 0.93, 0.36, 0).sub(cylToWorld(i, 0, 0, 0)).normalize();
      const uOutL = cylToWorld(i, -0.93, 0.36, 0).sub(cylToWorld(i, 0, 0, 0)).normalize();
      addBanjoFitting(outR, uOutR, i);
      addBanjoFitting(outLThis, uOutL, i);

      if (i !== 4) {
        const nextIdx = (i + 1) % 9;
        const nextL = cylToWorld(nextIdx, -0.82, 4.68, 0.28);
        const midAng = (i + 0.5) * ENGINE_SPECS.sectorAngleRad;
        // Taut circumferential arc at R = 4.72 (follows real P&W R-985 inter-rocker rigid drain tube geometry!)
        const arcMid = new THREE.Vector3(
          Math.sin(midAng) * 4.72,
          Math.cos(midAng) * 4.72,
          0.28
        );
        const interCurve = new THREE.CatmullRomCurve3([outR, arcMid, nextL]);
        const interTube = new THREE.Mesh(
          new THREE.TubeGeometry(interCurve, 16, 0.026, 10, false),
          this.mats.agedCopper
        );
        this.registerMesh(interTube, 'oil_lines', { transparentCat: 'pipes' });
        oilGroup.add(interTube);

        // Central Viton Rubber Vibration-Coupling Hose Sleeve + Twin Brushed-Stainless Spring Clamps!
        const cMid = interCurve.getPoint(0.5);
        const cTan = interCurve.getTangent(0.5);
        const cQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), cTan);
        const rubCouple = new THREE.Mesh(
          new THREE.CylinderGeometry(0.038, 0.038, 0.24, 14),
          this.mats.sealRubber
        );
        rubCouple.position.copy(cMid);
        rubCouple.quaternion.copy(cQuat);
        this.registerMesh(rubCouple, 'seals_gaskets', { transparentCat: 'pipes' });
        oilGroup.add(rubCouple);

        for (const clOff of [-0.085, 0.085]) {
          const sClamp = new THREE.Mesh(
            new THREE.CylinderGeometry(0.042, 0.042, 0.022, 14),
            this.mats.brushedStainless
          );
          sClamp.position.copy(cMid).addScaledVector(cTan, clOff);
          sClamp.quaternion.copy(cQuat);
          this.registerMesh(sClamp, 'pipe_flanges', { transparentCat: 'pipes' });
          oilGroup.add(sClamp);
        }
      } else {
        // Bottom Cylinder #5 (+X) and Cylinder #6 (-X) drain cleanly along cylinder flanks into the 6 o'clock oil sump!
        const drain5 = new THREE.CatmullRomCurve3([
          outR,
          new THREE.Vector3(0.56, -3.50, 0.16),
          new THREE.Vector3(0.24, -2.25, 0.04)
        ]);
        const drain6 = new THREE.CatmullRomCurve3([
          cylToWorld(5, -0.82, 4.68, 0.28),
          new THREE.Vector3(-0.56, -3.50, 0.16),
          new THREE.Vector3(-0.24, -2.25, 0.04)
        ]);
        for (const dc of [drain5, drain6]) {
          const dt = new THREE.Mesh(
            new THREE.TubeGeometry(dc, 18, 0.028, 10, false),
            this.mats.agedCopper
          );
          this.registerMesh(dt, 'oil_lines', { transparentCat: 'pipes' });
          oilGroup.add(dt);
        }
      }
    }

    // B) Finned Cast Dry-Sump Scavenge Chamber at 6 o'clock + Bolted Inspection Sump Plate + Braided Aeroquip Oil Hoses
    const sumpBodyShape = makeRoundedRectShape(0.62, 0.44, 0.14);
    const sumpCore = new THREE.Mesh(
      new THREE.ExtrudeGeometry(sumpBodyShape, {
        depth: 0.84,
        bevelEnabled: true,
        bevelThickness: 0.022,
        bevelSize: 0.020,
        bevelSegments: 2
      }).translate(0, -2.12, -0.52),
      this.mats.crankcaseGunmetal
    );
    this.registerMesh(sumpCore, 'oil_lines', { transparentCat: 'pipes' });
    oilGroup.add(sumpCore);

    const sumpFinShape = makeRoundedRectShape(0.72, 0.54, 0.16);
    for (let sf = -3; sf <= 3; sf++) {
      const fin = new THREE.Mesh(
        new THREE.ExtrudeGeometry(sumpFinShape, {
          depth: 0.020,
          bevelEnabled: true,
          bevelThickness: 0.003,
          bevelSize: 0.003,
          bevelSegments: 1
        }).translate(0, -2.12, -0.11 + sf * 0.105),
        this.mats.castAluminum
      );
      this.registerMesh(fin, 'oil_lines', { transparentCat: 'pipes' });
      oilGroup.add(fin);
    }

    const sumpDrainPlate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.20, 0.20, 0.028, 24),
      this.mats.machinedAluminum
    );
    sumpDrainPlate.position.set(0, -2.36, -0.10);
    // 6 Perimeter Cap Screws + Internal Brass Scavenge Mesh Strainer Basket & Safety-Wired Magnetic Drain Plug!
    for (let sb = 0; sb < 6; sb++) {
      const a = (sb / 6) * TAU;
      const sc = new THREE.Mesh(
        createSocketCapScrewGeometry(0.018, 0.018).rotateX(Math.PI),
        this.mats.chromeSteel
      );
      sc.position.set(Math.cos(a) * 0.155, -2.375, -0.10 + Math.sin(a) * 0.155);
      this.registerMesh(sc, 'oil_lines', { transparentCat: 'pipes' });
      oilGroup.add(sc);
    }
    const sumpStrainerScreen = new THREE.Mesh(
      new THREE.CylinderGeometry(0.115, 0.115, 0.24, 18),
      this.mats.warmBrass
    );
    sumpStrainerScreen.position.set(0, -2.22, -0.10);
    const sumpDrainPlug = new THREE.Mesh(
      createHexBoltGeometry(0.060, 0.046, 0.082, 0.03).rotateX(Math.PI),
      this.mats.warmBrass
    );
    sumpDrainPlug.position.set(0, -2.38, -0.10);
    this.registerMesh(sumpDrainPlate, 'oil_lines', { transparentCat: 'pipes' });
    this.registerMesh(sumpStrainerScreen, 'oil_lines', { transparentCat: 'pipes' });
    this.registerMesh(sumpDrainPlug, 'oil_lines', { transparentCat: 'pipes' });
    oilGroup.add(sumpDrainPlate, sumpStrainerScreen, sumpDrainPlug);

    // Knurled Brass Magnetic Metal-Chip Detector Bayonet Sensor & Shielded Cockpit Warning Lead on Lower Sump!
    const chipSensorBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.036, 0.085, 8).rotateZ(Math.PI * 0.5),
      this.mats.warmBrass
    );
    chipSensorBody.position.set(0.32, -2.24, -0.22);
    const chipLeadCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.36, -2.24, -0.22),
      new THREE.Vector3(0.58, -2.14, -0.82),
      new THREE.Vector3(0.62, -1.78, -1.52)
    ]);
    const chipSensorLead = new THREE.Mesh(
      new THREE.TubeGeometry(chipLeadCurve, 14, 0.011, 6, false),
      this.mats.braidedCable
    );
    this.registerMesh(chipSensorBody, 'oil_lines', { transparentCat: 'pipes' });
    this.registerMesh(chipSensorLead, 'oil_lines', { transparentCat: 'pipes' });
    oilGroup.add(chipSensorBody, chipSensorLead);

    const oilRoutes: Array<{ pts: THREE.Vector3[]; braided: boolean }> = [
      {
        pts: [
          new THREE.Vector3(0.20, -2.18, -0.52),
          new THREE.Vector3(0.42, -1.92, -1.18),
          new THREE.Vector3(0.32, -0.62, -1.92)
        ],
        braided: true
      },
      {
        pts: [
          new THREE.Vector3(-0.22, -1.15, 1.32),
          new THREE.Vector3(-0.30, -1.95, 0.88),
          new THREE.Vector3(-0.20, -2.12, 0.32)
        ],
        braided: false
      },
      {
        pts: [
          new THREE.Vector3(-0.36, -0.54, -1.92),
          new THREE.Vector3(-1.58, -1.08, -0.82),
          new THREE.Vector3(-1.52, -1.02, 0.66)
        ],
        braided: true
      }
    ];

    for (const route of oilRoutes) {
      const c = new THREE.CatmullRomCurve3(route.pts);
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(c, 24, route.braided ? 0.046 : 0.038, 12, false),
        route.braided ? this.mats.brushedStainless : this.mats.agedCopper
      );
      this.registerMesh(tube, 'oil_lines', { transparentCat: 'pipes' });
      oilGroup.add(tube);

      for (const endPt of [route.pts[0], route.pts[route.pts.length - 1]]) {
        const fit = new THREE.Mesh(
          new THREE.CylinderGeometry(0.070, 0.070, 0.085, 6),
          this.mats.warmBrass
        );
        fit.position.copy(endPt);
        this.registerMesh(fit, 'oil_lines', { transparentCat: 'pipes' });
        oilGroup.add(fit);
      }
    }
    this.registerExplodable(oilGroup, new THREE.Vector3(0, -1.25, -0.85), 2);

    // ---- 32 Jewel-Box Rear Accessory Gearbox: Starter + Solenoid, Generator, Vacuum Pump & Oil Pump ----
    const accGroup = new THREE.Group();
    accGroup.name = 'RearAccessoryCase';
    this.engineAssembly.add(accGroup);

    const accPts = [
      new THREE.Vector2(0.001, -1.96),
      new THREE.Vector2(1.12, -1.96),
      new THREE.Vector2(1.22, -1.84),
      new THREE.Vector2(1.28, -1.52),
      new THREE.Vector2(1.46, -1.38),
      new THREE.Vector2(1.46, -1.32),
      new THREE.Vector2(0.55, -1.32),
      new THREE.Vector2(0.001, -1.42)
    ];
    const accBody = new THREE.Mesh(
      new THREE.LatheGeometry(accPts, 48).rotateX(Math.PI * 0.5),
      this.mats.crankcaseGunmetal
    );
    const accRearFlange = new THREE.Mesh(
      new THREE.TorusGeometry(1.10, 0.044, 12, 48),
      this.mats.machinedAluminum
    );
    accRearFlange.position.z = -1.95;
    this.registerMesh(accBody, 'accessory_case', { transparentCat: 'accessories' });
    this.registerMesh(accRearFlange, 'accessory_case', { transparentCat: 'accessories' });
    accGroup.add(accBody, accRearFlange);

    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU;
      const rib = new THREE.Mesh(
        new THREE.BoxGeometry(0.042, 0.68, 0.040),
        this.mats.crankcaseGunmetal
      );
      rib.position.set(Math.cos(a) * 0.66, Math.sin(a) * 0.66, -1.96);
      rib.rotation.z = a + Math.PI * 0.5;
      this.registerMesh(rib, 'accessory_case', { transparentCat: 'accessories' });
      accGroup.add(rib);
    }

    // 12 External Cast Radial Gusset Ribs along the Conical Magnesium Accessory Gearbox Sidewall (R = 1.12..1.45, Z = -1.36..-1.94)
    const accGussetShape = new THREE.Shape();
    accGussetShape.moveTo(1.10, -1.94);
    accGussetShape.lineTo(1.24, -1.84);
    accGussetShape.lineTo(1.31, -1.52);
    accGussetShape.lineTo(1.45, -1.37);
    accGussetShape.lineTo(1.34, -1.37);
    accGussetShape.lineTo(1.06, -1.90);
    accGussetShape.closePath();
    const accSideGussetGeom = new THREE.ExtrudeGeometry(accGussetShape, {
      depth: 0.038,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.006,
      bevelSegments: 1
    });
    const agPos = accSideGussetGeom.attributes.position;
    for (let v = 0; v < agPos.count; v++) {
      const rv = agPos.getX(v);
      const zv = agPos.getY(v);
      const tv = agPos.getZ(v) - 0.019;
      agPos.setXYZ(v, tv, rv, zv);
    }
    accSideGussetGeom.computeVertexNormals();
    setGeometryCavity(accSideGussetGeom, 0.28);

    for (let k = 0; k < 12; k++) {
      const gMesh = new THREE.Mesh(accSideGussetGeom, this.mats.crankcaseGunmetal);
      gMesh.rotation.z = (k / 12) * TAU;
      this.registerMesh(gMesh, 'accessory_case', { transparentCat: 'accessories' });
      accGroup.add(gMesh);
    }

    // Center Brass Tachometer Drive Housing + Top Cast Crankcase Breather Gooseneck Elbow!
    const tachPad = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.25, 0.08, 24).rotateX(Math.PI * 0.5),
      this.mats.machinedAluminum
    );
    tachPad.position.set(0, -0.04, -1.99);
    const tachCap = new THREE.Mesh(
      createHexBoltGeometry(0.088, 0.085, 0.12, 0.03).rotateX(-Math.PI * 0.5),
      this.mats.warmBrass
    );
    tachCap.position.set(0, -0.04, -2.04);

    const breatherCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.32, 1.18, -1.62),
      new THREE.Vector3(0.42, 1.38, -1.68),
      new THREE.Vector3(0.52, 1.34, -1.86)
    ]);
    const breatherPipe = new THREE.Mesh(
      new THREE.TubeGeometry(breatherCurve, 14, 0.048, 14, false),
      this.mats.castAluminum
    );
    const breatherCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.064, 0.056, 0.052, 16).rotateX(Math.PI * 0.5),
      this.mats.warmBrass
    );
    breatherCap.position.set(0.52, 1.34, -1.88);

    for (const am of [tachPad, tachCap, breatherPipe, breatherCap]) {
      this.registerMesh(am, 'accessory_case', { transparentCat: 'accessories' });
      accGroup.add(am);
    }

    // Populate CAD-grade Eclipse Starter + Solenoid, Ventilated DC Generator, Finned Square Vacuum Pump & Figure-8 Oil Pump!
    populateDetailedRearAccessories(accGroup, this.mats, (m, pid) => {
      this.registerMesh(m, pid, { transparentCat: 'accessories' });
    });

    this.registerExplodable(accGroup, new THREE.Vector3(0, 0, -2.55), 2);

    // ---- 33 Dual Finned Bendix-Scintilla SF9RN-8 Aircraft Magnetos (Stage 1) ----
    const magGroup = new THREE.Group();
    magGroup.name = 'DualMagnetos';
    this.engineAssembly.add(magGroup);

    for (const side of [-1, 1] as const) {
      const mUnit = buildDetailedMagnetoGroup(this.mats, side, (m, pid) => {
        this.registerMesh(m, pid, { transparentCat: 'accessories' });
      });
      magGroup.add(mUnit);
    }
    this.registerExplodable(magGroup, new THREE.Vector3(0, 0.35, -3.55), 1);

    // ---- 34 Bendix-Stromberg NAR-9A Twin-Venturi Aircraft Carburetor, Sight Glass & FOD Scoop (Stage 1) ----
    const carbGroup = buildDetailedCarburetorGroup(this.mats, (m, pid) => {
      this.registerMesh(m, pid, { transparentCat: 'accessories' });
    });
    this.carbThrottleUpdater = carbGroup.userData.setThrottle as ((frac01: number) => void) | undefined;
    this.engineAssembly.add(carbGroup);
    this.registerExplodable(carbGroup, new THREE.Vector3(0, -1.75, -2.95), 1);

    // ---- 41 Engine-Driven Rotary-Vane Aviation Fuel Pump & Pressurized Braided Fuel Feed Hose (Stage 1) ----
    const fuelPumpGroup = buildDetailedFuelPumpGroup(this.mats, (m, pid) => {
      this.registerMesh(m, pid, { transparentCat: 'accessories' });
    });
    this.engineAssembly.add(fuelPumpGroup);
    this.registerExplodable(fuelPumpGroup, new THREE.Vector3(-0.95, -0.85, -3.25), 1);

    // ---- 43 Nine-Cylinder CHT Bayonet Thermocouple Probes & Rear Instrumentation Ring (Stage 2) ----
    const chtGroup = buildThermocoupleHarnessGroup(
      this.mats,
      cylToWorld,
      ENGINE_SPECS.sectorAngleRad,
      (m, pid, cIdx) => {
        this.registerMesh(m, pid, {
          transparentCat: 'pipes',
          cuttableCat: cIdx === 0 ? 'singleCyl0' : 'exterior',
          cylIndex: cIdx
        });
      }
    );
    this.engineAssembly.add(chtGroup);
    this.registerExplodable(chtGroup, new THREE.Vector3(0, 0, -2.65), 2);

    // ---- 39 Welded 4130 Chromoly Space-Frame Engine Mount Ring, Pierced Gussets & Forged Clevis Lugs ----
    const mountGroup = new THREE.Group();
    mountGroup.name = 'TubularEngineMount';
    this.engineAssembly.add(mountGroup);

    const mountR = 2.28;
    const mountZ = ENGINE_SPECS.rearMountRingZ;
    const mainRing = new THREE.Mesh(
      new THREE.TorusGeometry(mountR, 0.066, 16, 72),
      this.mats.mountFramePaint
    );
    mainRing.position.z = mountZ;
    this.registerMesh(mainRing, 'mount_frame', { transparentCat: 'accessories' });
    mountGroup.add(mainRing);

    const gussetGeom = createPiercedMountGussetGeometry();
    for (let i = 0; i < 9; i++) {
      const a = (i * 40 + 20) * (Math.PI / 180);
      const pRing = new THREE.Vector3(Math.sin(a) * mountR, Math.cos(a) * mountR, mountZ);
      const pCase = new THREE.Vector3(Math.sin(a) * 1.92, Math.cos(a) * 1.92, -0.72);
      const strut = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.LineCurve3(pCase, pRing), 4, 0.044, 10, false),
        this.mats.mountFramePaint
      );
      const gusset = new THREE.Mesh(gussetGeom, this.mats.mountFramePaint);
      gusset.position.copy(pRing);
      gusset.rotation.z = -a;

      const lordHousing = new THREE.Mesh(
        new THREE.CylinderGeometry(0.105, 0.105, 0.10, 18).rotateX(Math.PI * 0.5),
        this.mats.machinedSteel
      );
      lordHousing.position.copy(pRing);
      const lordBush = new THREE.Mesh(
        new THREE.CylinderGeometry(0.088, 0.088, 0.145, 16).rotateX(Math.PI * 0.5),
        this.mats.sealRubber
      );
      lordBush.position.copy(pRing);
      const lordBolt = new THREE.Mesh(
        createHexBoltGeometry(0.036, 0.028, 0.052, 0.18).rotateX(Math.PI * 0.5),
        this.mats.chromeSteel
      );
      lordBolt.position.copy(pRing).add(new THREE.Vector3(0, 0, 0.085));

      this.registerMesh(strut, 'mount_frame', { transparentCat: 'accessories' });
      this.registerMesh(gusset, 'mount_frame', { transparentCat: 'accessories' });
      this.registerMesh(lordHousing, 'mount_frame', { transparentCat: 'accessories' });
      this.registerMesh(lordBolt, 'mount_frame', { transparentCat: 'accessories' });
      this.registerMesh(lordBush, 'seals_gaskets', { transparentCat: 'accessories' });
      mountGroup.add(strut, gusset, lordHousing, lordBush, lordBolt);
    }

    const clevisLugGeom = createFirewallClevisLugGeometry();
    const firewallAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
    for (const fa of firewallAngles) {
      const padPos = new THREE.Vector3(Math.sin(fa) * 2.62, Math.cos(fa) * 2.62, -2.55);
      const pad = new THREE.Mesh(clevisLugGeom, this.mats.machinedSteel);
      pad.position.copy(padPos);
      pad.rotation.z = -fa;
      const clevisPin = new THREE.Mesh(
        createHexBoltGeometry(0.038, 0.030, 0.052, 0.22).rotateZ(Math.PI * 0.5),
        this.mats.chromeSteel
      );
      clevisPin.position.copy(padPos).add(new THREE.Vector3(0, 0, -0.10));
      clevisPin.rotation.z = -fa;
      const lordRubber = new THREE.Mesh(
        new THREE.CylinderGeometry(0.165, 0.165, 0.08, 18).rotateX(Math.PI * 0.5),
        this.mats.sealRubber
      );
      lordRubber.position.copy(padPos).add(new THREE.Vector3(0, 0, 0.08));
      this.registerMesh(pad, 'mount_frame', { transparentCat: 'accessories' });
      this.registerMesh(clevisPin, 'mount_frame', { transparentCat: 'accessories' });
      this.registerMesh(lordRubber, 'seals_gaskets', { transparentCat: 'accessories' });
      mountGroup.add(pad, clevisPin, lordRubber);

      for (const dAng of [-0.34, 0.34]) {
        const rPt = new THREE.Vector3(
          Math.sin(fa + dAng) * mountR,
          Math.cos(fa + dAng) * mountR,
          mountZ
        );
        const leg = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.LineCurve3(rPt, padPos), 4, 0.048, 10, false),
          this.mats.mountFramePaint
        );
        this.registerMesh(leg, 'mount_frame', { transparentCat: 'accessories' });
        mountGroup.add(leg);
      }
    }
    this.registerExplodable(mountGroup, new THREE.Vector3(0, 0, -3.75), 1);

    // Tag all external plumbing, harness, accessories & mount as 'exterior' for clean full-engine cutaways
    const markGroupExteriorCuttable = (grp: THREE.Object3D) => {
      grp.traverse((ch) => {
        if ((ch as THREE.Mesh).isMesh) {
          const m = ch as THREE.Mesh;
          if (m.userData.cuttableCat === 'internal') {
            m.userData.cuttableCat = 'exterior';
            const raw = this.meshBaseMaterial.get(m)!;
            const cIdxSuffix =
              m.userData.cylIndex !== undefined ? `_c${m.userData.cylIndex}` : '';
            const key = `${raw.uuid}_exterior${cIdxSuffix}`;
            let extMat = this.cutBucketMatCache.get(key);
            if (!extMat) {
              extMat = raw.clone();
              extMat.onBeforeCompile = raw.onBeforeCompile;
              extMat.customProgramCacheKey = raw.customProgramCacheKey;
              this.cutBucketMatCache.set(key, extMat);
            }
            m.material = extMat;
            this.meshBaseMaterial.set(m, extMat);
          }
        }
      });
    };
    markGroupExteriorCuttable(intakeGroup);
    markGroupExteriorCuttable(exhaustPipesGroup);
    markGroupExteriorCuttable(collectorGroup);
    markGroupExteriorCuttable(harnessGroup);
    markGroupExteriorCuttable(oilGroup);
    markGroupExteriorCuttable(accGroup);
    markGroupExteriorCuttable(magGroup);
    markGroupExteriorCuttable(carbGroup);
    markGroupExteriorCuttable(fuelPumpGroup);
    markGroupExteriorCuttable(chtGroup);
    markGroupExteriorCuttable(mountGroup);
  }

  // ============================================================================
  // 5B. Optional Mountable Airframe Assemblies (RIX-51 Propeller & RIX-52 NACA Cowling)
  // ============================================================================

  private buildOptionalAirframeAssemblies(): void {
    // 1) RIX-51: 3-Blade Hamilton Standard Hydromatic Variable-Pitch Propeller
    this.propellerHolderGroup.name = 'OptionalPropellerHolder';
    this.engineAssembly.add(this.propellerHolderGroup);
    this.propellerHolderGroup.add(this.propellerSpinGroup);

    const { propRoot, bladePivots } = buildVariablePitchPropellerAssembly(this.mats, (m, pid) => {
      this.registerMesh(m, pid, {
        transparentCat: 'accessories',
        cuttableCat: 'exterior'
      });
    });
    this.propellerSpinGroup.add(propRoot);
    this.propellerBladePivots = bladePivots;

    // Optical High-RPM Aerodynamic Motion-Blur Propeller Disc (fades in smoothly above 360 visual RPM!)
    const blurDiscGeom = new THREE.RingGeometry(0.82, 6.46, 96, 2);
    const blurDiscMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uAlpha: this.propellerBlurAlphaUniform
      },
      vertexShader: /* glsl */ `
        varying vec2 vLocalXY;
        void main() {
          vLocalXY = position.xy;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uAlpha;
        varying vec2 vLocalXY;
        void main() {
          if (uAlpha <= 0.002) discard;
          float r = length(vLocalXY);
          float ang = atan(vLocalXY.y, vLocalXY.x);

          // 3-blade rotational motion-streak harmonic + concentric spun-duralumin shimmer
          float streak3 = 0.58 + 0.42 * pow(abs(cos(ang * 3.0)), 1.6);
          float innerFade = smoothstep(0.82, 1.65, r);
          float outerFade = 1.0 - smoothstep(6.38, 6.46, r);
          float tipBand = smoothstep(6.08, 6.16, r) * (1.0 - smoothstep(6.40, 6.46, r));

          vec3 alumSweep = vec3(0.76, 0.80, 0.86);
          vec3 safetyYellowTip = vec3(0.95, 0.74, 0.22);
          vec3 col = mix(alumSweep, safetyYellowTip, tipBand * 0.92);

          float a = uAlpha * innerFade * outerFade * mix(streak3, 1.0, tipBand * 0.65);
          if (a < 0.004) discard;
          gl_FragColor = vec4(col, a);
        }
      `
    });
    this.propellerBlurDiscMesh = new THREE.Mesh(blurDiscGeom, blurDiscMat);
    this.propellerBlurDiscMesh.position.set(0, 0, 2.48);
    this.propellerBlurDiscMesh.renderOrder = 14;
    this.propellerBlurDiscMesh.raycast = () => {};
    this.propellerBlurDiscMesh.visible = false;
    this.propellerSpinGroup.add(this.propellerBlurDiscMesh);

    this.registerExplodable(this.propellerHolderGroup, new THREE.Vector3(0, 0, 3.65), 1);
    this.setPropellerPitchDeg(this.propellerPitchDeg);

    // 2) RIX-52: NACA Low-Drag Aerodynamic Ring Cowling & 12 Articulated Cowl Flaps
    this.cowlingHolderGroup.name = 'OptionalNacaCowlingHolder';
    this.engineAssembly.add(this.cowlingHolderGroup);

    const { cowlingRoot, flapPivots } = buildNacaCowlingAndFlapsAssembly(this.mats, (m, pid) => {
      this.registerMesh(m, pid, {
        transparentCat: 'accessories',
        cuttableCat: 'exterior'
      });
    });
    this.cowlingHolderGroup.add(cowlingRoot);
    this.cowlFlapPivots = flapPivots;
    this.registerExplodable(this.cowlingHolderGroup, new THREE.Vector3(0, 0, 4.15), 1);
    this.setCowlFlapAngleDeg(this.cowlFlapAngleDeg);

    this.updateVisibility();
  }

  public setPropellerInstalled(installed: boolean): void {
    this.propellerInstalled = installed;
    this.updateVisibility();
  }

  public isPropellerInstalled(): boolean {
    return this.propellerInstalled;
  }

  public setPropellerPitchDeg(deg: number): void {
    this.propellerPitchDeg = THREE.MathUtils.clamp(deg, 10, 84);
    // Blade baseline washout corresponds to ~14° fine takeoff pitch; rotate around radial +Y axis!
    const deltaRad = THREE.MathUtils.degToRad(this.propellerPitchDeg - 14);
    for (const bp of this.propellerBladePivots) {
      bp.rotation.y = deltaRad;
    }
  }

  public getPropellerPitchDeg(): number {
    return this.propellerPitchDeg;
  }

  public setCowlingInstalled(installed: boolean): void {
    this.cowlingInstalled = installed;
    this.updateVisibility();
  }

  public isCowlingInstalled(): boolean {
    return this.cowlingInstalled;
  }

  public setCowlFlapAngleDeg(deg: number): void {
    this.cowlFlapAngleDeg = THREE.MathUtils.clamp(deg, 0, 32);
    // Positive X rotation flares the trailing -Z edge radially outward (+Y)!
    const flapRad = THREE.MathUtils.degToRad(this.cowlFlapAngleDeg);
    for (const fp of this.cowlFlapPivots) {
      fp.rotation.x = flapRad;
    }
  }

  public getCowlFlapAngleDeg(): number {
    return this.cowlFlapAngleDeg;
  }

  public setThrottleFraction(frac01: number): void {
    this.carbThrottleUpdater?.(frac01);
  }

  // ============================================================================
  // 6. GPU-Instanced Precision Fasteners (35, 36)
  // ============================================================================

  private buildInstancedFasteners(): void {
    const cylDir = (i: number) => {
      const a = i * ENGINE_SPECS.sectorAngleRad;
      return new THREE.Vector3(Math.sin(a), Math.cos(a), 0);
    };
    const cylToWorld = (i: number, lx: number, ly: number, lz: number): THREE.Vector3 => {
      const ang = -i * ENGINE_SPECS.sectorAngleRad;
      const c = Math.cos(ang);
      const s = Math.sin(ang);
      return new THREE.Vector3(lx * c - ly * s, lx * s + ly * c, lz);
    };

    // 1) 27 Chrome Stud Acorn Nuts around Main Front Crankcase Flange (Z = 0.66, R = 1.97)
    for (let k = 0; k < 27; k++) {
      const a = (k / 27) * TAU;
      this.pushBoltInstance(
        this.studNutItems,
        new THREE.Vector3(Math.sin(a) * 1.97, Math.cos(a) * 1.97, 0.66),
        new THREE.Vector3(0, 0, 1),
        0.78,
        1.25,
        1
      );
    }

    // 2) 18 Nose-to-Cam Flange Chrome Acorn Nuts seated inside the 18 spot-faced bosses!
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * TAU;
      this.pushBoltInstance(
        this.studNutItems,
        new THREE.Vector3(Math.sin(a) * 1.28, Math.cos(a) * 1.28, 1.31),
        new THREE.Vector3(0, 0, 1),
        0.76,
        1.45,
        1
      );
    }

    // 3) 12 Front Thrust Bearing Cover Chrome Acorn Nuts (Z = 2.00, R = 0.56)
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * TAU;
      this.pushBoltInstance(
        this.studNutItems,
        new THREE.Vector3(Math.sin(a) * 0.56, Math.cos(a) * 0.56, 2.00),
        new THREE.Vector3(0, 0, 1),
        0.68,
        1.65,
        1
      );
    }

    // 4) Rear Diffuser & Accessory Case Flange Bolts (facing -Z)
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * TAU;
      this.pushBoltInstance(
        this.hexBoltItems,
        new THREE.Vector3(Math.sin(a) * 1.95, Math.cos(a) * 1.95, -0.69),
        new THREE.Vector3(0, 0, -1),
        0.82,
        1.15,
        1
      );
    }
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * TAU;
      this.pushBoltInstance(
        this.hexBoltItems,
        new THREE.Vector3(Math.sin(a) * 1.38, Math.cos(a) * 1.38, -1.39),
        new THREE.Vector3(0, 0, -1),
        0.78,
        1.65,
        1
      );
    }
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * TAU;
      this.pushBoltInstance(
        this.socketScrewItems,
        new THREE.Vector3(Math.sin(a) * 1.10, Math.cos(a) * 1.10, -1.99),
        new THREE.Vector3(0, 0, -1),
        0.85,
        1.95,
        1
      );
    }

    // 5) Per-Cylinder Fasteners: 8 Base Hold-Down Stud Nuts, 2 Tappet Block Cap Screws, 4 Port Bolts, 4 Sleek Brass Gland Nuts!
    const baseStudOffsets: Array<[number, number]> = [
      [-0.73, -0.45],
      [0.73, -0.45],
      [-0.73, 0.45],
      [0.73, 0.45],
      [-0.76, 0],
      [0.76, 0],
      [0, -0.49],
      [0, 0.49]
    ];

    for (let i = 0; i < 9; i++) {
      const u = cylDir(i);

      for (const [lx, lz] of baseStudOffsets) {
        this.pushBoltInstance(
          this.studNutItems,
          cylToWorld(i, lx, 2.11, lz),
          u,
          0.92,
          0.85,
          1
        );
      }

      // 2 Allen Cap Screws locking each Twin-Bore Tappet Block onto the Cam Housing
      for (const tx of [-0.26, 0.26]) {
        this.pushBoltInstance(
          this.socketScrewItems,
          cylToWorld(i, tx, 1.51, 1.08),
          u,
          0.78,
          1.15,
          1
        );
      }

      for (const side of [-1, 1]) {
        for (const ox of [-0.19, 0.19]) {
          this.pushBoltInstance(
            this.hexBoltItems,
            cylToWorld(i, side * 0.36 + ox, 4.18, -0.76),
            new THREE.Vector3(0, 0, -1),
            0.72,
            1.45,
            1
          );
        }
      }

      // 4 Sleek Turned Hex Brass Pushrod Gland Nuts aligned along the V-splayed pushrod tubes!
      for (const side of [-1, 1]) {
        const pStart = cylToWorld(i, side * 0.19, 1.48, 1.08);
        const pEnd = cylToWorld(i, side * 0.484, 4.64, 0.82);
        const tubeDir = pEnd.clone().sub(pStart).normalize();

        const botNutPos = pStart.clone().addScaledVector(tubeDir, 0.11);
        const topNutPos = pEnd.clone().addScaledVector(tubeDir, -0.11);

        this.pushBoltInstance(this.brassGlandItems, botNutPos, tubeDir, 0.96, 0.95, 1);
        this.pushBoltInstance(
          this.brassGlandItems,
          topNutPos,
          tubeDir.clone().negate(),
          0.96,
          1.45,
          1
        );
      }
    }

    this.hexBoltInstanced = new THREE.InstancedMesh(
      createHexBoltGeometry(0.042, 0.032, 0.056, 0.04),
      this.mats.blackOxideFin,
      this.hexBoltItems.length
    );
    this.socketScrewInstanced = new THREE.InstancedMesh(
      createSocketCapScrewGeometry(0.029, 0.028),
      this.mats.chromeSteel,
      this.socketScrewItems.length
    );
    this.studNutInstanced = new THREE.InstancedMesh(
      createStudNutWasherGeometry(0.045, 0.038),
      this.mats.chromeSteel,
      this.studNutItems.length
    );
    this.brassGlandInstanced = new THREE.InstancedMesh(
      createPushrodGlandNutGeometry(),
      this.mats.warmBrass,
      this.brassGlandItems.length
    );

    // 6) 60 Authentic Dual-Strand Twisted Stainless Aircraft Safety Lockwire S-Loops!
    const pushWireBetween = (
      pA: THREE.Vector3,
      pB: THREE.Vector3,
      upNormal: THREE.Vector3,
      explodeDist: number
    ) => {
      const mid = pA.clone().add(pB).multiplyScalar(0.5).addScaledVector(upNormal, 0.012);
      const spanVec = pB.clone().sub(pA);
      const spanLen = spanVec.length();
      if (spanLen < 0.02) return;
      const xAxis = spanVec.clone().normalize();
      const zAxis = new THREE.Vector3().crossVectors(xAxis, upNormal).normalize();
      if (zAxis.lengthSq() < 0.01) zAxis.set(0, 0, 1);
      const yAxis = new THREE.Vector3().crossVectors(zAxis, xAxis).normalize();
      const rotMat = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
      const baseQuat = new THREE.Quaternion().setFromRotationMatrix(rotMat);
      // Base prototype spanLen is 0.20, so scale X by (spanLen / 0.20)
      const baseScale = new THREE.Vector3(spanLen / 0.20, 1.0, 1.0);
      const baseMatrix = new THREE.Matrix4().compose(mid, baseQuat, baseScale);
      this.safetyWireItems.push({
        baseMatrix,
        basePos: mid,
        baseQuat,
        baseScale,
        explodeDirWorld: upNormal.clone().normalize(),
        explodeDist,
        stage: 1
      });
    };

    for (let i = 0; i < 9; i++) {
      const u = cylDir(i);
      // Twin-bore tappet guide block Allen cap screw pair
      pushWireBetween(
        cylToWorld(i, -0.26, 1.52, 1.08),
        cylToWorld(i, 0.26, 1.52, 1.08),
        u,
        1.15
      );
      // Cylinder base hold-down stud pairs on left & right flange flanks
      pushWireBetween(
        cylToWorld(i, -0.73, 2.12, -0.45),
        cylToWorld(i, -0.76, 2.12, 0.0),
        u,
        0.85
      );
      pushWireBetween(
        cylToWorld(i, -0.76, 2.12, 0.0),
        cylToWorld(i, -0.73, 2.12, 0.45),
        u,
        0.85
      );
      pushWireBetween(
        cylToWorld(i, 0.73, 2.12, -0.45),
        cylToWorld(i, 0.76, 2.12, 0.0),
        u,
        0.85
      );
      pushWireBetween(
        cylToWorld(i, 0.76, 2.12, 0.0),
        cylToWorld(i, 0.73, 2.12, 0.45),
        u,
        0.85
      );
    }
    // 9 Nose-to-Cam flange acorn nut pairs
    for (let m = 0; m < 9; m++) {
      const a0 = ((2 * m) / 18) * TAU;
      const a1 = ((2 * m + 1) / 18) * TAU;
      pushWireBetween(
        new THREE.Vector3(Math.sin(a0) * 1.28, Math.cos(a0) * 1.28, 1.32),
        new THREE.Vector3(Math.sin(a1) * 1.28, Math.cos(a1) * 1.28, 1.32),
        new THREE.Vector3(0, 0, 1),
        1.45
      );
    }
    // 6 Rear accessory flange cap screw pairs
    for (let m = 0; m < 6; m++) {
      const a0 = ((2 * m) / 12) * TAU;
      const a1 = ((2 * m + 1) / 12) * TAU;
      pushWireBetween(
        new THREE.Vector3(Math.sin(a0) * 1.10, Math.cos(a0) * 1.10, -2.00),
        new THREE.Vector3(Math.sin(a1) * 1.10, Math.cos(a1) * 1.10, -2.00),
        new THREE.Vector3(0, 0, -1),
        1.95
      );
    }

    this.safetyWireInstanced = new THREE.InstancedMesh(
      createTwistedSafetyLockwireGeometry(0.20, 0.0042),
      this.mats.brushedStainless,
      this.safetyWireItems.length
    );

    this.applyInstancedMatrices(this.hexBoltInstanced, this.hexBoltItems, 0);
    this.applyInstancedMatrices(this.socketScrewInstanced, this.socketScrewItems, 0);
    this.applyInstancedMatrices(this.studNutInstanced, this.studNutItems, 0);
    this.applyInstancedMatrices(this.brassGlandInstanced, this.brassGlandItems, 0);
    this.applyInstancedMatrices(this.safetyWireInstanced, this.safetyWireItems, 0);

    this.registerMesh(this.hexBoltInstanced, 'hex_bolts', { cuttableCat: 'exterior' });
    this.registerMesh(this.socketScrewInstanced, 'hex_bolts', { cuttableCat: 'crankcase' });
    this.registerMesh(this.studNutInstanced, 'nuts_washers', { cuttableCat: 'crankcase' });
    this.registerMesh(this.brassGlandInstanced, 'nuts_washers', { cuttableCat: 'exterior' });
    this.registerMesh(this.safetyWireInstanced, 'nuts_washers', { cuttableCat: 'exterior' });

    this.engineAssembly.add(
      this.hexBoltInstanced,
      this.socketScrewInstanced,
      this.studNutInstanced,
      this.brassGlandInstanced,
      this.safetyWireInstanced
    );
  }

  private applyInstancedMatrices(
    instMesh: THREE.InstancedMesh,
    items: InstancedFastenerItem[],
    explosionProgress: number
  ): void {
    const tmpMat = new THREE.Matrix4();
    const tmpPos = new THREE.Vector3();

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const [w0, w1] = STAGE_WINDOWS[it.stage];
      const tRaw = THREE.MathUtils.clamp((explosionProgress - w0) / (w1 - w0), 0, 1);
      const tSmooth = tRaw * tRaw * (3 - 2 * tRaw);

      if (tSmooth <= 0.0001) {
        instMesh.setMatrixAt(i, it.baseMatrix);
      } else {
        tmpPos
          .copy(it.basePos)
          .addScaledVector(it.explodeDirWorld, it.explodeDist * tSmooth);
        tmpMat.compose(tmpPos, it.baseQuat, it.baseScale);
        instMesh.setMatrixAt(i, tmpMat);
      }
    }
    instMesh.instanceMatrix.needsUpdate = true;
  }

  private buildExplosionGuideLines(): void {
    const anchored = this.explodables.filter((e) => e.guideWorldAnchor !== undefined);
    this.guidePositions = new Float32Array(anchored.length * 6);
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(this.guidePositions, 3));

    const mat = new THREE.LineDashedMaterial({
      color: 0xdfa84c,
      dashSize: 0.14,
      gapSize: 0.10,
      transparent: true,
      opacity: 0.48,
      depthWrite: false
    });

    this.guideLines = new THREE.LineSegments(geom, mat);
    this.guideLines.visible = false;
    this.guideLines.frustumCulled = false;
    this.guideLines.raycast = () => {};
    this.root.add(this.guideLines);
  }

  // ============================================================================
  // Real-Time Mechanical Kinematics Update
  // ============================================================================

  public updateKinematics(snapshot: EngineKinematicSnapshot, dt: number): void {
    const theta = snapshot.crankAngleRad;

    this.crankRotatingGroup.rotation.z = -theta;
    this.impellerGroup.rotation.z = -theta * 6.5;
    this.camRingGroup.rotation.z = -snapshot.camRingAngleRad;

    // Exact zero-slip epicyclic planetary nose gear kinematics (Zs=18, Zr=36, Zp=9):
    this.planetarySunGroup.rotation.z = -theta;
    const propReducedAngle = -theta * (2 / 3);
    this.planetaryCarrierGroup.rotation.z = -theta / 3;
    for (const pPivot of this.planetPinionPivots) {
      pPivot.rotation.z = theta * (4 / 3);
    }
    this.propellerSpinGroup.rotation.z = propReducedAngle;

    // Update High-RPM Optical Propeller Motion-Blur Disc (0 below 360 visual RPM -> 0.24 at 1450+ visual RPM)
    const propVisRpm = Math.abs(snapshot.rpm * snapshot.visualScale) * (2 / 3);
    const showPropDisc =
      this.propellerInstalled &&
      !this.blueprintActive &&
      (!this.isolatedPartId || this.isolatedPartId === 'variable_propeller') &&
      !this.hiddenLayers.has('crankTrain') &&
      propVisRpm > 240;
    if (this.propellerBlurDiscMesh) {
      this.propellerBlurDiscMesh.visible = showPropDisc;
      this.propellerBlurAlphaUniform.value = showPropDisc
        ? THREE.MathUtils.smoothstep(propVisRpm, 240, 960) * 0.24
        : 0.0;
    }

    // Update Crank-Synchronized Rear Exhaust Collector Tailpipe Thermal Plume
    if (this.tailpipePlumePoints && this.tailpipePlumePositions && this.tailpipePlumeColors) {
      const anySpark =
        this.combustionFX.frontSparkEnabled || this.combustionFX.rearSparkEnabled;
      const showPlume =
        this.combustionFX.enabled &&
        !this.combustionFX.suppressed &&
        anySpark &&
        !this.blueprintActive &&
        !this.isolatedPartId &&
        !this.hiddenLayers.has('exhaustSys') &&
        this.explosionProgress < 0.12 &&
        snapshot.rpm > 4;
      this.tailpipePlumePoints.visible = showPlume;
      if (showPlume) {
        const plumeSpeed = 0.45 + Math.min(2.2, (snapshot.rpm * snapshot.visualScale) / 140);
        this.tailpipePlumePhase = (this.tailpipePlumePhase + dt * plumeSpeed) % 1.0;
        const pulse45 = 0.5 + 0.5 * Math.sin(theta * 4.5);
        const count = this.tailpipePlumePositions.length / 3;

        for (let p = 0; p < count; p++) {
          const u = (p / count + this.tailpipePlumePhase) % 1.0;
          const dist = 0.08 + u * 1.45;
          // Helical turbulent wake expansion downstream of tailpipe lip
          const spreadR = 0.08 + u * 0.26;
          const swirlA = p * 2.39996 + theta * 0.35;
          const ox = Math.cos(swirlA) * spreadR;
          const oy = Math.sin(swirlA) * spreadR * 0.75;

          const ptr = p * 3;
          this.tailpipePlumePositions[ptr] =
            this.tailpipeOrigin.x + this.tailpipeExitDir.x * dist + ox;
          this.tailpipePlumePositions[ptr + 1] =
            this.tailpipeOrigin.y + this.tailpipeExitDir.y * dist + oy;
          this.tailpipePlumePositions[ptr + 2] =
            this.tailpipeOrigin.z + this.tailpipeExitDir.z * dist - u * 0.18;

          // Hot amber-orange glow right at tailpipe exit cooling rapidly into faint grey-blue exhaust vapor
          const fade = Math.sin(u * Math.PI) * (1.0 - u * 0.55) * (0.65 + 0.35 * pulse45);
          const hotGlow = Math.max(0, 1.0 - u * 2.6) * THREE.MathUtils.clamp(snapshot.rpm / 600, 0.25, 1.0);
          this.tailpipePlumeColors[ptr] = (0.36 + 0.64 * hotGlow) * fade;
          this.tailpipePlumeColors[ptr + 1] = (0.38 + 0.24 * hotGlow) * fade;
          this.tailpipePlumeColors[ptr + 2] = (0.42 - 0.22 * hotGlow) * fade;
        }
        (this.tailpipePlumePoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
        (this.tailpipePlumePoints.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
      }
    }

    // Live Stromberg carburetor butterfly & throttle bellcrank actuation linked to RPM!
    const throttleFrac =
      snapshot.rpm <= 1
        ? 0.04
        : THREE.MathUtils.clamp(0.08 + (snapshot.rpm / 2400) * 0.92, 0.04, 1.0);
    this.carbThrottleUpdater?.(throttleFrac);

    // 4.5th-order torsional dynamic pendulum oscillation of the Bifilar Counterweight Spool Rollers!
    const bifilarOsc = Math.sin(theta * 4.5) * 0.042;
    for (const rMesh of this.bifilarRollerMeshes) {
      rMesh.rotation.z = bifilarOsc;
    }

    // Live-meshing rotation of every individual rear accessory gearbox gear!
    for (const rg of this.rearRotatingGears) {
      rg.pivot.rotation.z = theta * rg.ratio;
    }

    this.counterGearGroup.rotation.z = theta * 0.95;
    for (const cage of this.bearingCageGroups) {
      cage.rotation.z = -theta * 0.46;
    }

    const cyl0 = snapshot.cylinders[0];
    this.masterRodGroup.position.set(cyl0.knuckleX, cyl0.knuckleY, 0);
    this.masterRodGroup.rotation.z = cyl0.rodAngleZ;

    for (let i = 1; i < ENGINE_SPECS.cylinderCount; i++) {
      const cState = snapshot.cylinders[i];
      const rodGrp = this.articulatingRodGroups[i - 1];
      rodGrp.position.set(cState.knuckleX, cState.knuckleY, 0);
      rodGrp.rotation.z = cState.rodAngleZ;
    }

    for (let i = 0; i < ENGINE_SPECS.cylinderCount; i++) {
      const cState = snapshot.cylinders[i];
      const refs = this.cylRefs[i];

      refs.pistonGroup.position.set(0, cState.wristPinDist, 0);
      refs.wristPinGroup.position.set(0, cState.wristPinDist, 0);

      const inTravel = cState.intakeLift * ENGINE_SPECS.maxValveLiftUnits;
      const exTravel = cState.exhaustLift * ENGINE_SPECS.maxValveLiftUnits;

      refs.intakeValveGroup.position.y = -inTravel;
      refs.exhaustValveGroup.position.y = -exTravel;

      const inSpringScale = Math.max(
        0.55,
        (this.valveSpringFreeLen - inTravel) / this.valveSpringFreeLen
      );
      const exSpringScale = Math.max(
        0.55,
        (this.valveSpringFreeLen - exTravel) / this.valveSpringFreeLen
      );

      refs.intakeSpringMesh.scale.y = inSpringScale;
      refs.intakeRetainerMesh.position.y = this.valveSpringFreeLen - inTravel;

      refs.exhaustSpringMesh.scale.y = exSpringScale;
      refs.exhaustRetainerMesh.position.y = this.valveSpringFreeLen - exTravel;

      refs.intakeRockerGroup.rotation.x = -cState.intakeLift * 0.24;
      refs.exhaustRockerGroup.rotation.x = -cState.exhaustLift * 0.24;

      refs.intakePushrodGroup.position.y = cState.intakeLift * 0.11;
      refs.exhaustPushrodGroup.position.y = cState.exhaustLift * 0.11;
      refs.intakeTappetGroup.position.y = cState.intakeLift * 0.11;
      refs.exhaustTappetGroup.position.y = cState.exhaustLift * 0.11;
    }

    this.combustionFX.update(snapshot, dt, this.explosionProgress);

    if (this.guideLines.visible) {
      this.refreshGuideLines();
    }
  }

  // ============================================================================
  // Explosion, Transparency, Selection, Layers & Blueprint Controllers
  // ============================================================================

  public setExplosionProgress(progress01: number): void {
    this.explosionProgress = THREE.MathUtils.clamp(progress01, 0, 1);

    for (const node of this.explodables) {
      const [w0, w1] = STAGE_WINDOWS[node.stage];
      const tRaw = THREE.MathUtils.clamp((this.explosionProgress - w0) / (w1 - w0), 0, 1);
      const tSmooth = tRaw * tRaw * tRaw * (tRaw * (tRaw * 6 - 15) + 10);
      node.obj.position
        .copy(node.basePos)
        .addScaledVector(node.explodeOffset, tSmooth);
    }

    this.applyInstancedMatrices(this.hexBoltInstanced, this.hexBoltItems, this.explosionProgress);
    this.applyInstancedMatrices(this.socketScrewInstanced, this.socketScrewItems, this.explosionProgress);
    this.applyInstancedMatrices(this.studNutInstanced, this.studNutItems, this.explosionProgress);
    this.applyInstancedMatrices(this.brassGlandInstanced, this.brassGlandItems, this.explosionProgress);
    if (this.safetyWireInstanced) {
      this.applyInstancedMatrices(this.safetyWireInstanced, this.safetyWireItems, this.explosionProgress);
    }

    this.guideLines.visible = this.explosionProgress > 0.025 && !this.isolatedPartId;
    if (this.guideLines.visible) {
      this.refreshGuideLines();
    }
  }

  public getExplosionProgress(): number {
    return this.explosionProgress;
  }

  private refreshGuideLines(): void {
    this.root.updateMatrixWorld(true);
    const anchored = this.explodables.filter((e) => e.guideWorldAnchor !== undefined);
    let ptr = 0;
    for (const node of anchored) {
      const [a, b] = node.guideWorldAnchor!();
      if (node.obj.visible && a.distanceToSquared(b) > 0.002) {
        this.guidePositions[ptr++] = a.x;
        this.guidePositions[ptr++] = a.y;
        this.guidePositions[ptr++] = a.z;
        this.guidePositions[ptr++] = b.x;
        this.guidePositions[ptr++] = b.y;
        this.guidePositions[ptr++] = b.z;
      } else {
        for (let k = 0; k < 6; k++) this.guidePositions[ptr++] = 0;
      }
    }
    const attr = this.guideLines.geometry.attributes.position as THREE.BufferAttribute;
    attr.needsUpdate = true;
    this.guideLines.computeLineDistances();
  }

  public applyVirtualAssemblyStep(completedSteps: number): void {
    const assembledIds = new Set<string>();
    for (let s = 0; s < completedSteps; s++) {
      const def = VIRTUAL_ASSEMBLY_STEPS[s];
      if (def) def.partIds.forEach((id) => assembledIds.add(id));
    }
    const nextDef = VIRTUAL_ASSEMBLY_STEPS[completedSteps];
    const previewIds = new Set<string>(nextDef ? nextDef.partIds : []);

    for (const mesh of this.allMeshes) {
      const pid = mesh.userData.partId as string;
      mesh.visible = assembledIds.has(pid) || previewIds.has(pid);
    }
    this.combustionFX.suppressed = completedSteps < VIRTUAL_ASSEMBLY_STEPS.length;
    this.applyMaterialStates(previewIds);
  }

  public exitVirtualAssembly(): void {
    this.combustionFX.suppressed = false;
    this.updateVisibility();
    this.applyMaterialStates();
  }

  public setTransparency(cfg: Partial<TransparencyConfig>): void {
    this.currentTransparency = { ...this.currentTransparency, ...cfg };
    this.applyMaterialStates();
  }

  public getTransparency(): TransparencyConfig {
    return { ...this.currentTransparency };
  }

  public setSelectedPart(partId: string | null): void {
    this.selectedPartId = partId;
    if (partId === 'variable_propeller' && !this.propellerInstalled) {
      this.propellerInstalled = true;
    } else if (partId === 'naca_cowling' && !this.cowlingInstalled) {
      this.cowlingInstalled = true;
    }
    if (!partId && this.isolatedPartId) {
      this.isolatedPartId = null;
    }
    this.updateVisibility();
    this.applyMaterialStates();
  }

  public setHoveredPart(partId: string | null): void {
    if (this.hoveredPartId === partId) return;
    this.hoveredPartId = partId;
    this.applyMaterialStates();
  }

  public setIsolatedPart(partId: string | null): void {
    this.isolatedPartId = partId;
    this.updateVisibility();
    this.applyMaterialStates();
  }

  public getIsolatedPart(): string | null {
    return this.isolatedPartId;
  }

  public setLayerVisible(layer: SystemLayerId, visible: boolean): void {
    if (visible) this.hiddenLayers.delete(layer);
    else this.hiddenLayers.add(layer);
    this.updateVisibility();
  }

  public isLayerVisible(layer: SystemLayerId): boolean {
    return !this.hiddenLayers.has(layer);
  }

  public resetAllLayers(): void {
    this.hiddenLayers.clear();
    this.isolatedPartId = null;
    this.updateVisibility();
    this.applyMaterialStates();
  }

  public setThermalMode(enabled: boolean): void {
    this.mats.sharedUniforms.thermalMix.value = enabled ? 0.88 : 0.0;
  }

  public setBlueprintMode(enabled: boolean): void {
    if (this.blueprintActive === enabled) return;
    this.blueprintActive = enabled;

    if (enabled && this.blueprintEdgeLines.length === 0) {
      for (const mesh of this.allMeshes) {
        if ((mesh as THREE.InstancedMesh).isInstancedMesh) continue;
        const edges = new THREE.EdgesGeometry(mesh.geometry, 28);
        const line = new THREE.LineSegments(edges, this.mats.blueprintLineMat);
        line.raycast = () => {};
        mesh.add(line);
        this.blueprintEdgeLines.push(line);
      }
    }

    for (const line of this.blueprintEdgeLines) {
      line.visible = enabled;
    }
    this.applyMaterialStates();
  }

  private updateVisibility(): void {
    for (const mesh of this.allMeshes) {
      const pid = mesh.userData.partId as string;
      const sys = mesh.userData.system as SystemLayerId;
      if (this.isolatedPartId) {
        mesh.visible = pid === this.isolatedPartId;
      } else if (pid === 'variable_propeller') {
        mesh.visible = this.propellerInstalled && !this.hiddenLayers.has(sys);
      } else if (pid === 'naca_cowling') {
        mesh.visible = this.cowlingInstalled && !this.hiddenLayers.has(sys);
      } else {
        mesh.visible = !this.hiddenLayers.has(sys);
      }
    }
    if (this.isolatedPartId) {
      if (this.guideLines) this.guideLines.visible = false;
      if (this.combustionFX) this.combustionFX.suppressed = true;
    } else {
      if (this.combustionFX) {
        this.combustionFX.suppressed = this.hiddenLayers.has('cylinderSys');
      }
      if (this.guideLines && this.explosionProgress > 0.025) {
        this.guideLines.visible = true;
      }
    }
  }

  private applyMaterialStates(ghostPreviewSet?: Set<string>): void {
    for (const mesh of this.allMeshes) {
      const baseMat = this.meshBaseMaterial.get(mesh)!;
      const pid = mesh.userData.partId as string;
      const cat = mesh.userData.transparentCat as TransparentCategory;

      if (this.blueprintActive) {
        mesh.material = this.mats.blueprintMeshMat;
        mesh.renderOrder = 0;
        continue;
      }

      if (ghostPreviewSet && ghostPreviewSet.has(pid)) {
        mesh.material = this.getVariantMaterial(baseMat, 0.34, 0xdfa84c, 0.35);
        mesh.renderOrder = 6;
        continue;
      }

      let transAmount = 0;
      if (cat !== 'none') {
        transAmount = this.currentTransparency[cat] ?? 0;
      }

      const isSelected = this.selectedPartId === pid;
      const isHovered = this.hoveredPartId === pid;
      const hasOtherSelection =
        this.selectedPartId !== null && !isSelected && !this.isolatedPartId;

      if (hasOtherSelection) {
        transAmount = Math.max(transAmount, 0.72);
      }

      if (isSelected) {
        mesh.material = this.getVariantMaterial(baseMat, 1.0, 0xdfa84c, 0.14);
        mesh.renderOrder = 2;
      } else if (isHovered) {
        mesh.material = this.getVariantMaterial(
          baseMat,
          1.0 - transAmount,
          0xe8c374,
          0.04
        );
        mesh.renderOrder = transAmount > 0.02 ? 8 : 1;
      } else if (transAmount > 0.015) {
        const opacity = Math.max(0.06, 1.0 - transAmount);
        mesh.material = this.getVariantMaterial(baseMat, opacity, 0x000000, 0);
        mesh.renderOrder = cat === 'cylinderHead' || cat === 'pipes' ? 10 : 9;
      } else {
        mesh.material = baseMat;
        mesh.renderOrder = 0;
      }
    }
  }

  private getVariantMaterial(
    baseMat: THREE.Material,
    opacity: number,
    emissiveHex: number,
    emissiveIntensity: number
  ): THREE.Material {
    const roundedOp = Math.round(opacity * 50) / 50;
    const key = `${baseMat.uuid}_${roundedOp}_${emissiveHex}_${emissiveIntensity.toFixed(2)}`;
    const cached = this.transparentMatCache.get(key);
    if (cached) {
      cached.clippingPlanes = baseMat.clippingPlanes;
      cached.clipIntersection = baseMat.clipIntersection;
      cached.side = baseMat.side;
      return cached;
    }

    const cloned = baseMat.clone() as THREE.MeshStandardMaterial;
    if (roundedOp < 0.99) {
      cloned.transparent = true;
      cloned.opacity = roundedOp;
      cloned.depthWrite = false;
    }
    if (emissiveIntensity > 0 && 'emissive' in cloned) {
      cloned.emissive = new THREE.Color(emissiveHex);
      cloned.emissiveIntensity = emissiveIntensity;
    }
    cloned.onBeforeCompile = baseMat.onBeforeCompile;
    cloned.customProgramCacheKey = baseMat.customProgramCacheKey;
    cloned.clippingPlanes = baseMat.clippingPlanes;
    cloned.clipIntersection = baseMat.clipIntersection;
    cloned.side = baseMat.side;

    this.transparentMatCache.set(key, cloned);
    return cloned;
  }

  public applyClippingToMesh(
    mesh: THREE.Mesh,
    planes: THREE.Plane[] | null,
    clipIntersection = false,
    doubleSide = false
  ): void {
    const targetSide = doubleSide ? THREE.DoubleSide : THREE.FrontSide;
    const baseMat = this.meshBaseMaterial.get(mesh);
    if (baseMat) {
      baseMat.clippingPlanes = planes;
      baseMat.clipIntersection = clipIntersection;
      baseMat.side = targetSide;
      baseMat.needsUpdate = true;
    }
    const m = mesh.material as THREE.Material;
    if (m && m !== baseMat) {
      m.clippingPlanes = planes;
      m.clipIntersection = clipIntersection;
      m.side = targetSide;
      m.needsUpdate = true;
    }
  }

  public getPartFocusTarget(partId: string): {
    center: THREE.Vector3;
    distance: number;
  } {
    this.root.updateMatrixWorld(true);
    const objs = this.partMeshesMap.get(partId);
    if (!objs || objs.length === 0) {
      return { center: new THREE.Vector3(0, 0, 0), distance: 12 };
    }

    const primary = objs.find((o) => o.userData.cylIndex === 0) ?? objs[0];

    const box = new THREE.Box3();
    if ((primary as THREE.InstancedMesh).isInstancedMesh) {
      const im = primary as THREE.InstancedMesh;
      const m4 = new THREE.Matrix4();
      im.getMatrixAt(0, m4);
      const p = new THREE.Vector3().setFromMatrixPosition(m4);
      im.localToWorld(p);
      return { center: p, distance: 3.8 };
    }

    box.setFromObject(primary);
    const sphere = new THREE.Sphere();
    box.getBoundingSphere(sphere);
    const dist = THREE.MathUtils.clamp(sphere.radius * 3.1 + 2.2, 3.4, 15.5);
    return { center: sphere.center, distance: dist };
  }

  public dispose(): void {
    this.combustionFX.dispose();
    for (const m of this.cutBucketMatCache.values()) m.dispose();
    for (const m of this.transparentMatCache.values()) m.dispose();
    for (const m of this.dimmedMatCache.values()) m.dispose();
    for (const l of this.blueprintEdgeLines) l.geometry.dispose();
    this.guideLines.geometry.dispose();
    (this.guideLines.material as THREE.Material).dispose();
  }
}
