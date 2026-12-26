import {
  CylinderKinematicState,
  EngineKinematicSnapshot,
  StrokePhase
} from '../types';
import {
  DEG2RAD,
  ENGINE_SPECS,
  FOUR_STROKE_RAD,
  RAD2DEG,
  TAU
} from './constants';

/**
 * Exact Master & Articulating Connecting-Rod Kinematic Solver
 * -----------------------------------------------------------
 * Cylinder i ∈ [0..8] (Cylinder #1..#9):
 *   α_i = i · 40°, unit cylinder axis u_i = (sin α_i, cos α_i, 0)
 *
 * Crankshaft angle θ (clockwise viewed from front +Z):
 *   Crankpin C(θ) = (r sin θ, r cos θ, 0)
 *
 * Master Rod (i = 0, Cylinder #1, length L_m):
 *   P_0 = s_0 · u_0, |P_0 - C| = L_m
 *   s_0 = C·u_0 + sqrt(L_m² - |C|² + (C·u_0)²)
 *
 * Master Rod rigid orientation rotZ_0 = atan2(-(P_0x - C_x), P_0y - C_y):
 *   Transforms local knuckle pin a_i^local = (R_{k,i} sin α_i, R_{k,i} cos α_i)
 *   to exact world coordinates A_i(θ).
 *
 * Articulating Rod i ∈ [1..8] (constant length L_a):
 *   P_i = s_i · u_i, |P_i - A_i| = L_a
 *   s_i = A_i·u_i + sqrt(L_a² - |A_i|² + (A_i·u_i)²)
 */

export interface CylinderStaticCalibration {
  index: number;
  cylNumber: number;
  alphaRad: number;
  ux: number;
  uy: number;
  knuckleRadius: number;       // Calibrated R_{k,i} so TDC matches master TDC (3.340 units)
  localKnuckleX: number;
  localKnuckleY: number;
  firingPhaseDeg: number;      // Ideal firing phase in 720° cycle: 0, 400, 80, 480, ...
  trueTdcOffsetDeg: number;    // Geometric TDC phase deviation (deg) due to master-rod tilt
  minS: number;                // True BDC wrist-pin position
  maxS: number;                // True TDC wrist-pin position
}

export interface CycleCurveSample {
  deg: number;                 // 0..720 step 2°
  displacementMm: number[];    // [9] per cylinder
  velocityNorm: number[];      // [9] ds/dθ in mm/rad (multiply by ω for m/s)
  accelNorm: number[];         // [9] d²s/dθ² in mm/rad² (multiply by ω² for m/s²)
  rodSwingDeg: number[];       // [9]
  intakeLiftMm: number[];      // [9]
  exhaustLiftMm: number[];     // [9]
  pressureNorm: number[];      // [9] schematic P-V curve
  volumeNorm: number[];        // [9] normalized cylinder volume
  knuckleTrailX: number[];     // [9]
  knuckleTrailY: number[];     // [9]
}

function solveMasterS(theta: number): {
  cx: number;
  cy: number;
  s0: number;
  rotZ0: number;
} {
  const r = ENGINE_SPECS.crankRadius;
  const Lm = ENGINE_SPECS.masterRodLength;
  const cx = r * Math.sin(theta);
  const cy = r * Math.cos(theta);
  // u_0 = (0, 1) => C·u_0 = cy, |C|² - (C·u_0)² = cx²
  const s0 = cy + Math.sqrt(Math.max(1e-8, Lm * Lm - cx * cx));
  // P0 = (0, s0) => dx = -cx, dy = s0 - cy
  const dx = -cx;
  const dy = s0 - cy;
  const rotZ0 = Math.atan2(-dx, dy);
  return { cx, cy, s0, rotZ0 };
}

function solveArticulatingS(
  theta: number,
  ux: number,
  uy: number,
  localKx: number,
  localKy: number
): {
  ax: number;
  ay: number;
  si: number;
  rotZi: number;
} {
  const { cx, cy, rotZ0 } = solveMasterS(theta);
  const cosR = Math.cos(rotZ0);
  const sinR = Math.sin(rotZ0);
  const ax = cx + localKx * cosR - localKy * sinR;
  const ay = cy + localKx * sinR + localKy * cosR;

  const La = ENGINE_SPECS.articulatingRodLength;
  const dot = ax * ux + ay * uy;
  const aSq = ax * ax + ay * ay;
  const perpSq = Math.max(0, aSq - dot * dot);
  const si = dot + Math.sqrt(Math.max(1e-8, La * La - perpSq));

  const px = si * ux;
  const py = si * uy;
  const dx = px - ax;
  const dy = py - ay;
  const rotZi = Math.atan2(-dx, dy);
  return { ax, ay, si, rotZi };
}

/**
 * Raised-cosine smooth valve lift bell curve (0..1)
 */
function smoothBellLift(phaseDeg: number, openDeg: number, closeDeg: number): number {
  let p = ((phaseDeg % 720) + 720) % 720;
  if (p < openDeg || p > closeDeg) return 0;
  const t = (p - openDeg) / (closeDeg - openDeg); // 0..1
  // sin^2(pi * t) with slight flat peak realism: sin(pi*t)^1.65
  const s = Math.sin(Math.PI * t);
  return Math.pow(Math.max(0, s), 1.65);
}

/**
 * Schematic indicator diagram pressure (0..1) for educational P-V visualization.
 * Explicitly marked as schematic indicator model (polytropic compression/expansion + combustion rise).
 */
function computeSchematicPressure(cycleDeg: number, volumeNorm: number): number {
  // volumeNorm ∈ [1.0 (TDC clearance), 7.5 (BDC max volume)]
  const vRatio = 1.0 / Math.max(1.0, volumeNorm); // 1 at TDC, ~0.133 at BDC
  if (cycleDeg >= 0 && cycleDeg < 180) {
    // Power stroke: rapid combustion peak near 14° ATDC then polytropic expansion v^-1.3
    const combRise = cycleDeg < 18
      ? 0.42 + 0.58 * Math.sin((cycleDeg / 18) * (Math.PI * 0.5))
      : 1.0;
    const poly = Math.pow(vRatio, 1.28);
    const blowdown = cycleDeg > 148 ? Math.max(0.08, 1 - (cycleDeg - 148) / 40) : 1.0;
    return Math.min(1.0, Math.max(0.06, 0.05 + 0.95 * combRise * poly * blowdown));
  } else if (cycleDeg >= 180 && cycleDeg < 360) {
    // Exhaust stroke: slightly above atmospheric (~0.075)
    return 0.072 + 0.015 * Math.sin(((cycleDeg - 180) / 180) * Math.PI);
  } else if (cycleDeg >= 360 && cycleDeg < 540) {
    // Intake stroke: slightly sub-atmospheric (~0.042)
    return 0.045 - 0.012 * Math.sin(((cycleDeg - 360) / 180) * Math.PI);
  } else {
    // Compression stroke (540..720): polytropic compression up to ~0.42 prior to ignition
    const sparkPre = cycleDeg > 710 ? ((cycleDeg - 710) / 10) * 0.14 : 0;
    return Math.min(1.0, 0.045 + 0.38 * Math.pow(vRatio, 1.32) + sparkPre);
  }
}

function computeGasTemperatureNorm(cycleDeg: number): number {
  if (cycleDeg < 180) {
    // Peak combustion heat decaying during expansion
    return 1.0 - 0.38 * (cycleDeg / 180);
  } else if (cycleDeg < 360) {
    // Exhaust cooling from 0.62 down to 0.22
    return 0.62 - 0.40 * ((cycleDeg - 180) / 180);
  } else if (cycleDeg < 540) {
    // Cool fresh air-fuel charge
    return 0.12;
  } else {
    // Compression heating from 0.12 to 0.42
    return 0.12 + 0.30 * Math.pow((cycleDeg - 540) / 180, 1.5);
  }
}

export class RadialKinematics {
  public readonly calibrations: CylinderStaticCalibration[] = [];
  public readonly curveSamples: CycleCurveSample[] = [];

  constructor() {
    this.calibrateCylinders();
    this.precomputeCycleCurves();
  }

  private calibrateCylinders(): void {
    const targetTdc = ENGINE_SPECS.masterTdcDist; // 3.340

    for (let i = 0; i < ENGINE_SPECS.cylinderCount; i++) {
      const cylNumber = i + 1;
      const alphaRad = i * ENGINE_SPECS.sectorAngleRad;
      const ux = Math.sin(alphaRad);
      const uy = Math.cos(alphaRad);

      const orderIdx = ENGINE_SPECS.firingOrder.indexOf(cylNumber as any);
      const firingPhaseDeg = orderIdx * ENGINE_SPECS.firingIntervalDeg;

      if (i === 0) {
        this.calibrations.push({
          index: 0,
          cylNumber: 1,
          alphaRad: 0,
          ux: 0,
          uy: 1,
          knuckleRadius: 0,
          localKnuckleX: 0,
          localKnuckleY: 0,
          firingPhaseDeg,
          trueTdcOffsetDeg: 0,
          minS: ENGINE_SPECS.masterBdcDist,
          maxS: ENGINE_SPECS.masterTdcDist
        });
        continue;
      }

      // Calibrate knuckle pin radius R_{k,i} (just like real P&W / Wright radial master rods)
      // so all 9 cylinders achieve uniform TDC height (3.340 units = 334.0 mm) with constant L_a.
      let rk = ENGINE_SPECS.nominalKnuckleRadius;
      for (let iter = 0; iter < 8; iter++) {
        let maxS = -Infinity;
        for (let d = -18; d <= 18; d += 0.25) {
          const th = alphaRad + d * DEG2RAD;
          const { si } = solveArticulatingS(
            th,
            ux,
            uy,
            rk * Math.sin(alphaRad),
            rk * Math.cos(alphaRad)
          );
          if (si > maxS) maxS = si;
        }
        rk += (targetTdc - maxS) * 0.95;
      }

      const localKnuckleX = rk * Math.sin(alphaRad);
      const localKnuckleY = rk * Math.cos(alphaRad);

      // Measure exact TDC angle offset & min/max stroke across 360°
      let maxS = -Infinity;
      let minS = Infinity;
      let bestDeg = i * 40;
      for (let deg = 0; deg < 360; deg += 0.2) {
        const { si } = solveArticulatingS(
          deg * DEG2RAD,
          ux,
          uy,
          localKnuckleX,
          localKnuckleY
        );
        if (si > maxS) {
          maxS = si;
          bestDeg = deg;
        }
        if (si < minS) {
          minS = si;
        }
      }
      let offsetDeg = bestDeg - i * 40;
      if (offsetDeg > 180) offsetDeg -= 360;
      if (offsetDeg < -180) offsetDeg += 360;

      this.calibrations.push({
        index: i,
        cylNumber,
        alphaRad,
        ux,
        uy,
        knuckleRadius: rk,
        localKnuckleX,
        localKnuckleY,
        firingPhaseDeg,
        trueTdcOffsetDeg: offsetDeg,
        minS,
        maxS
      });
    }
  }

  /**
   * Raw wrist-pin radial coordinate s_i(θ) in world units (1 unit = 100 mm)
   */
  public solveWristPinS(cylIndex: number, thetaRad: number): number {
    if (cylIndex === 0) {
      return solveMasterS(thetaRad).s0;
    }
    const cal = this.calibrations[cylIndex];
    return solveArticulatingS(
      thetaRad,
      cal.ux,
      cal.uy,
      cal.localKnuckleX,
      cal.localKnuckleY
    ).si;
  }

  /**
   * Compute full kinematic snapshot at crankshaft angle θ (radians), RPM, and visual slow-motion scale.
   */
  public evaluate(
    crankAngleRad: number,
    rpm: number,
    visualScale = 1
  ): EngineKinematicSnapshot {
    const deg720 = (((crankAngleRad * RAD2DEG) % 720) + 720) % 720;
    const deg360 = deg720 % 360;

    const master = solveMasterS(crankAngleRad);
    const cosR0 = Math.cos(master.rotZ0);
    const sinR0 = Math.sin(master.rotZ0);

    // Angular velocity ω in rad/s (true mechanical RPM)
    const omega = (rpm * TAU) / 60;
    const dTheta = 0.002; // rad step for central finite difference derivatives

    const cylinders: CylinderKinematicState[] = [];
    let activeFiringCylinder = 1;
    let smallestFiringAge = 999;

    for (let i = 0; i < ENGINE_SPECS.cylinderCount; i++) {
      const cal = this.calibrations[i];

      let kx: number;
      let ky: number;
      let si: number;
      let rodAngleZ: number;

      if (i === 0) {
        kx = master.cx;
        ky = master.cy;
        si = master.s0;
        rodAngleZ = master.rotZ0;
      } else {
        kx = master.cx + cal.localKnuckleX * cosR0 - cal.localKnuckleY * sinR0;
        ky = master.cy + cal.localKnuckleX * sinR0 + cal.localKnuckleY * cosR0;
        const La = ENGINE_SPECS.articulatingRodLength;
        const dot = kx * cal.ux + ky * cal.uy;
        const perpSq = Math.max(0, kx * kx + ky * ky - dot * dot);
        si = dot + Math.sqrt(Math.max(1e-8, La * La - perpSq));
        const px = si * cal.ux;
        const py = si * cal.uy;
        rodAngleZ = Math.atan2(-(px - kx), py - ky);
      }

      const wristPinX = si * cal.ux;
      const wristPinY = si * cal.uy;

      // Rod swing angle relative to cylinder axis u_i
      const rodDirX = -Math.sin(rodAngleZ);
      const rodDirY = Math.cos(rodAngleZ);
      const cross = rodDirX * cal.uy - rodDirY * cal.ux;
      const dotAxis = Math.min(1, Math.max(-1, rodDirX * cal.ux + rodDirY * cal.uy));
      const rodSwingDeg = Math.atan2(cross, dotAxis) * RAD2DEG;

      // Central difference kinematic derivatives ds/dθ, d²s/dθ² (1 unit = 0.1 m = 100 mm)
      const sPlus = this.solveWristPinS(i, crankAngleRad + dTheta);
      const sMinus = this.solveWristPinS(i, crankAngleRad - dTheta);
      const dsDthetaMeters = ((sPlus - sMinus) / (2 * dTheta)) * 0.1;
      const d2sDtheta2Meters = ((sPlus - 2 * si + sMinus) / (dTheta * dTheta)) * 0.1;

      const velocityMps = dsDthetaMeters * omega;
      const accelMps2 = d2sDtheta2Meters * omega * omega;

      const displacementMm = Math.max(0, (cal.maxS - si) * 100);

      // 4-stroke 720° cycle phase relative to cylinder ignition TDC
      const cycleDeg = (((deg720 - cal.firingPhaseDeg) % 720) + 720) % 720;

      let stroke: StrokePhase;
      if (cycleDeg < 180) {
        stroke = 'power';
      } else if (cycleDeg < 360) {
        stroke = 'exhaust';
      } else if (cycleDeg < 540) {
        stroke = 'intake';
      } else {
        stroke = 'compression';
      }

      if (cycleDeg < smallestFiringAge) {
        smallestFiringAge = cycleDeg;
        activeFiringCylinder = cal.cylNumber;
      }

      // Realistic aircraft radial valve timing with slight overlap around 360° TDC:
      // Exhaust opens 154° (26° BBDC), closes 370° (10° ATDC)
      // Intake opens 350° (10° BTDC), closes 566° (26° ABDC)
      const exhaustLift = smoothBellLift(cycleDeg, 154, 370);
      const intakeLift = smoothBellLift(cycleDeg, 350, 566);

      // Spark plug ignition pulse right around TDC (714°..720° and 0°..18°)
      let sparkIntensity = 0;
      if (cycleDeg <= 18) {
        sparkIntensity = Math.cos((cycleDeg / 18) * (Math.PI * 0.5));
      } else if (cycleDeg >= 714) {
        sparkIntensity = ((cycleDeg - 714) / 6) * 0.85;
      }

      // Normalized volume 1.0 (TDC) .. 7.5 (BDC)
      const strokeFrac = Math.min(1, Math.max(0, (cal.maxS - si) / Math.max(0.01, cal.maxS - cal.minS)));
      const volumeNorm = 1.0 + 6.5 * strokeFrac;
      const gasPressureNorm = computeSchematicPressure(cycleDeg, volumeNorm);
      const gasTemperatureNorm = computeGasTemperatureNorm(cycleDeg);

      cylinders.push({
        index: i,
        cylNumber: cal.cylNumber,
        axisAngleRad: cal.alphaRad,
        ux: cal.ux,
        uy: cal.uy,
        knuckleX: kx,
        knuckleY: ky,
        wristPinDist: si,
        wristPinX,
        wristPinY,
        rodAngleZ,
        rodSwingDeg,
        displacementMm,
        velocityMps,
        accelMps2,
        cycleDeg,
        stroke,
        intakeLift,
        exhaustLift,
        intakeLiftMm: intakeLift * ENGINE_SPECS.maxValveLiftMm,
        exhaustLiftMm: exhaustLift * ENGINE_SPECS.maxValveLiftMm,
        sparkIntensity,
        gasTemperatureNorm,
        gasPressureNorm
      });
    }

    return {
      crankAngleRad,
      crankAngleDeg720: deg720,
      crankAngleDeg360: deg360,
      crankpinX: master.cx,
      crankpinY: master.cy,
      camRingAngleRad: crankAngleRad * ENGINE_SPECS.camSpeedRatio,
      activeFiringCylinder,
      rpm,
      visualScale,
      cylinders
    };
  }

  private precomputeCycleCurves(): void {
    const dTheta = 0.002;
    for (let deg = 0; deg <= 720; deg += 2) {
      const rad = deg * DEG2RAD;
      const snap = this.evaluate(rad, 600, 1);
      const displacementMm: number[] = [];
      const velocityNorm: number[] = [];
      const accelNorm: number[] = [];
      const rodSwingDeg: number[] = [];
      const intakeLiftMm: number[] = [];
      const exhaustLiftMm: number[] = [];
      const pressureNorm: number[] = [];
      const volumeNorm: number[] = [];
      const knuckleTrailX: number[] = [];
      const knuckleTrailY: number[] = [];

      for (let i = 0; i < ENGINE_SPECS.cylinderCount; i++) {
        const c = snap.cylinders[i];
        const cal = this.calibrations[i];
        const sPlus = this.solveWristPinS(i, rad + dTheta);
        const sMinus = this.solveWristPinS(i, rad - dTheta);
        // mm/rad and mm/rad^2
        const dsMm = ((sPlus - sMinus) / (2 * dTheta)) * 100;
        const d2sMm = ((sPlus - 2 * c.wristPinDist + sMinus) / (dTheta * dTheta)) * 100;
        const strokeFrac = Math.min(
          1,
          Math.max(0, (cal.maxS - c.wristPinDist) / Math.max(0.01, cal.maxS - cal.minS))
        );

        displacementMm.push(c.displacementMm);
        velocityNorm.push(dsMm);
        accelNorm.push(d2sMm);
        rodSwingDeg.push(c.rodSwingDeg);
        intakeLiftMm.push(c.intakeLiftMm);
        exhaustLiftMm.push(c.exhaustLiftMm);
        pressureNorm.push(c.gasPressureNorm);
        volumeNorm.push(1.0 + 6.5 * strokeFrac);
        knuckleTrailX.push(c.knuckleX * 100);
        knuckleTrailY.push(c.knuckleY * 100);
      }

      this.curveSamples.push({
        deg,
        displacementMm,
        velocityNorm,
        accelNorm,
        rodSwingDeg,
        intakeLiftMm,
        exhaustLiftMm,
        pressureNorm,
        volumeNorm,
        knuckleTrailX,
        knuckleTrailY
      });
    }
  }

  /**
   * Jump crank angle (rad) forward or backward to the next ignition TDC event.
   */
  public stepToFiringEvent(currentRad: number, direction: 1 | -1): number {
    const currentDeg = currentRad * RAD2DEG;
    const step = ENGINE_SPECS.firingIntervalDeg; // 80°
    if (direction > 0) {
      const nextBucket = Math.floor(currentDeg / step + 0.02) + 1;
      return nextBucket * step * DEG2RAD;
    } else {
      const prevBucket = Math.ceil(currentDeg / step - 0.02) - 1;
      return prevBucket * step * DEG2RAD;
    }
  }
}
