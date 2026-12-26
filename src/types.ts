export type Language = 'zh' | 'en';

export type DisplayMode =
  | 'overview'     // 模式一：整机展示
  | 'cutaway'      // 模式二：动态剖切
  | 'explode'      // 模式三：爆炸分解
  | 'xray'         // 模式四：透明透视
  | 'fourStroke'   // 模式五：四冲程原理
  | 'handCrank'    // 模式六：手动盘车
  | 'blueprint'    // 模式七：工程蓝图
  | 'cinema';      // 模式八：电影级自动展示

export type CutawayType =
  | 'frontBack'    // 前后剖切
  | 'leftRight'    // 左右剖切
  | 'topBottom'    // 上下剖切
  | 'sector'       // 扇形剖切
  | 'singleCyl'    // 单独气缸剖切 (1号气缸)
  | 'crankcase';   // 仅切开曲轴箱

export type BlueprintView =
  | 'front'
  | 'side'
  | 'top'
  | 'rear'
  | 'iso';

export type QualityTier = 'performance' | 'standard' | 'high' | 'ultra';

export type StudioLightingPreset = 'museum' | 'dramatic' | 'warmHangars' | 'metrology';

export type SystemLayerId =
  | 'crankTrain'   // 曲柄连杆机构
  | 'cylinderSys'  // 气缸系统
  | 'valveTrain'   // 配气系统
  | 'ignitionSys'  // 点火系统
  | 'intakeSys'    // 进气系统
  | 'exhaustSys'   // 排气系统
  | 'lubrication'  // 润滑系统
  | 'housingSys'   // 外壳与附件系统
  | 'fasteners';   // 紧固件

export type StrokePhase = 'power' | 'exhaust' | 'intake' | 'compression';

export interface PartRecord {
  id: string;
  code: string;
  number: number; // 01 - 40
  nameZh: string;
  nameEn: string;
  system: SystemLayerId;
  materialZh: string;
  materialEn: string;
  functionZh: string;
  functionEn: string;
  principleZh: string;
  principleEn: string;
  connectionZh: string;
  connectionEn: string;
  motionZh: string;
  motionEn: string;
  explodeStage: 1 | 2 | 3 | 4 | 5 | 6;
  focusOffset?: [number, number, number];
}

export interface TransparencyConfig {
  crankcase: number;   // 0 (opaque) to 0.92 (transparent) — UI shows opacity or transparency
  cylinder: number;
  cylinderHead: number;
  pipes: number;
  accessories: number;
}

export interface CylinderKinematicState {
  index: number;           // 0..8
  cylNumber: number;       // 1..9
  axisAngleRad: number;    // i * 40 deg
  ux: number;              // sin(alpha)
  uy: number;              // cos(alpha)
  knuckleX: number;        // crankpin X (master) or knuckle pin Ai.x
  knuckleY: number;        // crankpin Y (master) or knuckle pin Ai.y
  wristPinDist: number;    // s_i along cylinder axis (1 unit = 100 mm)
  wristPinX: number;
  wristPinY: number;
  rodAngleZ: number;       // Three.js Z rotation for rod mesh
  rodSwingDeg: number;     // angle between rod and cylinder axis (deg)
  displacementMm: number;  // distance from TDC (0 mm at TDC, ~132 mm at BDC)
  velocityMps: number;     // m/s at current RPM
  accelMps2: number;       // m/s^2 at current RPM
  cycleDeg: number;        // 0..720 relative to this cylinder's ignition TDC
  stroke: StrokePhase;
  intakeLift: number;      // 0..1 normalized
  exhaustLift: number;     // 0..1 normalized
  intakeLiftMm: number;    // 0..13.5 mm
  exhaustLiftMm: number;   // 0..13.5 mm
  sparkIntensity: number;  // 0..1 flash right around ignition TDC
  gasTemperatureNorm: number; // 0..1 conceptual gas thermal state
  gasPressureNorm: number;    // 0..1 conceptual P-V indicator (teaching schematic)
}

export interface EngineKinematicSnapshot {
  crankAngleRad: number;       // continuous rad
  crankAngleDeg720: number;    // 0..720
  crankAngleDeg360: number;    // 0..360
  crankpinX: number;
  crankpinY: number;
  camRingAngleRad: number;     // -theta / 8
  activeFiringCylinder: number;// 1..9 currently firing or most recently fired
  rpm: number;
  visualScale: number;
  cylinders: CylinderKinematicState[];
}

export interface PerformanceMetrics {
  fps: number;
  frameTimeMs: number;
  triangles: number;
  drawCalls: number;
  geometries: number;
  materials: number;
  textures: number;
}
