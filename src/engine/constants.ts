/**
 * RADIAL IX — Physical & Geometric Constants (v3 High-Precision Aerospace Calibration)
 * Scale convention: 1 Three.js world unit = 100 mm (0.1 m).
 * Overall engine diameter ≈ 11.72 units (1172 mm), matching classic Pratt & Whitney R-985 Wasp Jr. proportions.
 */

export const DEG2RAD = Math.PI / 180;
export const RAD2DEG = 180 / Math.PI;
export const TAU = Math.PI * 2;
export const FOUR_STROKE_RAD = Math.PI * 4; // 720°

export const ENGINE_SPECS = {
  cylinderCount: 9,
  sectorAngleDeg: 40,
  sectorAngleRad: (40 * Math.PI) / 180,

  // Classic 9-cylinder radial firing order (clockwise numbering & clockwise rotation viewed from front +Z)
  firingOrder: [1, 3, 5, 7, 9, 2, 4, 6, 8] as const,
  firingIntervalDeg: 80,

  // Core crank-slider geometry (1 unit = 100 mm)
  crankRadius: 0.66,             // r = 66.0 mm -> nominal stroke = 132.0 mm
  masterRodLength: 2.68,         // L_m = 268.0 mm (L/r = 4.06)
  articulatingRodLength: 2.18,   // L_a = 218.0 mm
  nominalKnuckleRadius: 0.50,    // R_k ≈ 50.0 mm around master rod big-end center
  masterTdcDist: 3.34,           // r + L_m = 334.0 mm
  masterBdcDist: 2.02,           // L_m - r = 202.0 mm

  // Athletic P&W R-985 Cylinder & Piston proportions
  bore: 1.24,                    // 124.0 mm visual inner bore (sleek athletic cylinder aspect ratio)
  pistonRadius: 0.612,           // 61.2 mm radius inside 0.620 honed steel liner
  pistonCrownOffset: 0.44,       // wrist pin center to piston crown top (3.34 + 0.44 = 3.78 at TDC)
  pistonSkirtOffset: 0.40,       // wrist pin center to skirt bottom (2.02 - 0.40 = 1.62 at BDC)

  linerInnerRadius: 0.62,
  linerOuterRadius: 0.685,
  crankcaseDeckRadius: 1.96,     // radial distance of 9 machined octagonal cylinder mounting pads
  cylinderBarrelTop: 3.78,       // barrel-to-head shrink-thread mating plane
  combustionDomeTop: 3.98,       // inner hemispherical combustion chamber ceiling
  cylinderHeadTop: 4.96,         // top of finned V-ear head casting
  rockerBoxTop: 5.62,            // outer crown of angled die-cast rocker covers
  overallOuterRadius: 5.86,      // 586 mm radius -> 1172 mm engine outer diameter

  // Valvetrain parameters
  maxValveLiftMm: 13.6,
  maxValveLiftUnits: 0.136,
  camLobeCount: 4,               // 4-lobe dual-track cam ring geared at -1/8 crankshaft speed
  camSpeedRatio: -0.125,

  // Axial (Z) coordinates (+Z = front propeller side, 0 = main cylinder plane, -Z = rear accessory side)
  propShaftTipZ: 3.02,
  propFlangeZ: 2.12,
  noseConeFrontZ: 1.98,
  crankcaseFrontSplitZ: 0.66,
  cylinderPlaneZ: 0.0,
  crankcaseRearSplitZ: -0.66,
  camHousingZ: 0.88,
  ignitionRingZ: 1.18,
  intakeSpiderZ: -1.12,
  exhaustRingZ: -1.46,
  accessoryCaseZ: -1.78,
  rearMountRingZ: -1.34,
  magnetoZ: -2.18
} as const;

export const RPM_PRESETS = [
  0, 1, 5, 10, 30, 60, 120, 300, 600, 1200, 1800, 2400
] as const;

export const SLOW_MOTION_SCALES = [
  0.01, 0.05, 0.1, 0.25, 0.5, 1
] as const;
