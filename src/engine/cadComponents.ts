import * as THREE from 'three';
import { EngineMaterialLibrary } from './materials';
import {
  createHexBoltGeometry,
  createSocketCapScrewGeometry,
  createSplinedShaftGeometry,
  createSpurGearGeometry,
  createStudNutWasherGeometry,
  normalizeForMerge,
  setGeometryCavity
} from './geometryHelpers';

const TAU = Math.PI * 2;

/**
 * Helper: Rounded-rectangle 2D shape centered at (0, 0)
 */
export function makeRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const cr = Math.min(r, hw * 0.9, hh * 0.9);
  const s = new THREE.Shape();
  s.moveTo(-hw + cr, -hh);
  s.lineTo(hw - cr, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  s.lineTo(hw, hh - cr);
  s.quadraticCurveTo(hw, hh, hw - cr, hh);
  s.lineTo(-hw + cr, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  s.lineTo(-hw, -hh + cr);
  s.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  s.closePath();
  return s;
}

/**
 * Helper: Smooth Figure-8 / Peanut 2D profile centered at (0, 0) with lobes at (±cx, 0)
 */
export function makeFigure8Shape(
  lobeCenterOffset: number,
  lobeRadius: number,
  waistHalfHeight: number,
  samples = 72
): THREE.Shape {
  const s = new THREE.Shape();
  const maxX = lobeCenterOffset + lobeRadius;
  for (let i = 0; i <= samples; i++) {
    const a = (i / samples) * TAU;
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    // Smooth figure-8 envelope
    const x = ux * maxX;
    const lobeFactor = Math.pow(Math.abs(ux), 1.35);
    const halfH = THREE.MathUtils.lerp(waistHalfHeight, lobeRadius, lobeFactor);
    // Round off the outer ends seamlessly
    const endCap = Math.sqrt(Math.max(0.0001, 1 - Math.pow(ux, 2)));
    const y = uy * Math.min(lobeRadius * 1.04, halfH * (0.42 + 0.72 * endCap) + lobeRadius * 0.35 * endCap);
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  s.closePath();
  return s;
}

// ============================================================================
// 1. Forged Aircraft Slipper-Skirt Piston, Slotted Oil Ring & Buttoned Wrist Pin
// ============================================================================

/**
 * Authentic Forged Aluminum Radial-Engine Slipper-Skirt Piston:
 * - Domed combustion crown with dual CNC-milled intake/exhaust valve-relief eyebrow pockets
 *   and 3 micro-turned anti-detonation heat-dam grooves on the top land
 * - 360° sealed 3-compression + 1-oil scraper ring lands
 * - Recessed machined wrist-pin side relief flats (±Z faces) with raised circular pin-boss collars
 *   and scalloped slipper-skirt bottom arches
 * - 12 radial oil-drainage holes in the oil-control ring groove
 * - Internal hollow under-crown waffle cooling ribs & diagonal pin-boss forging struts
 */
export function createForgedSlipperPistonGeometry(pistonRadius = 0.612): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const r = pistonRadius;
  const grooveR = r - 0.044;

  // Parametric 3D Outer + Crown Shell (72 angular × 38 profile stations)
  // Profile stations [baseRadius, baseY, isRingBelt] from crown center (0) -> outer skirt (-0.41) -> inner skirt (-0.41) -> inner undercrown (+0.33)
  const profile: Array<[number, number, string]> = [
    [0.0001, 0.452, 'crown'],
    [r * 0.18, 0.450, 'crown'],
    [r * 0.38, 0.444, 'crown'],
    [r * 0.58, 0.434, 'crown'],
    [r * 0.76, 0.420, 'crown'],
    [r * 0.92, 0.406, 'crown'],
    [r, 0.396, 'ring'],
    // Top land micro heat-dam grooves
    [r, 0.382, 'ring'],
    [r - 0.012, 0.378, 'groove'],
    [r, 0.374, 'ring'],
    [r, 0.364, 'ring'],
    [r - 0.012, 0.360, 'groove'],
    [r, 0.356, 'ring'],
    // 3 Compression ring grooves (y = 0.33, 0.26, 0.19)
    [r, 0.343, 'ring'],
    [grooveR, 0.343, 'groove'],
    [grooveR, 0.317, 'groove'],
    [r, 0.317, 'ring'],
    [r, 0.273, 'ring'],
    [grooveR, 0.273, 'groove'],
    [grooveR, 0.247, 'groove'],
    [r, 0.247, 'ring'],
    [r, 0.203, 'ring'],
    [grooveR, 0.203, 'groove'],
    [grooveR, 0.177, 'groove'],
    [r, 0.177, 'ring'],
    // Wrist-pin window skirt zone (y = 0.155 .. -0.185) — receives ±Z slipper pin-relief flats!
    [r, 0.155, 'ring'],
    [r, 0.115, 'window'],
    [r, 0.045, 'window'],
    [r, -0.045, 'window'],
    [r, -0.115, 'window'],
    [r, -0.165, 'window'],
    [r, -0.198, 'ring'],
    // Lower oil-scraper ring groove (y = -0.23)
    [r, -0.212, 'ring'],
    [grooveR, -0.212, 'groove'],
    [grooveR, -0.248, 'groove'],
    [r, -0.248, 'ring'],
    // Lower slipper skirt (y = -0.27 .. -0.41) — scalloped upward on ±Z pin sides!
    [r, -0.275, 'skirtBotUpper'],
    [r, -0.410, 'skirtBot'],
    [r - 0.068, -0.410, 'innerSkirtBot'],
    [r - 0.078, -0.180, 'innerWall'],
    [r - 0.084, 0.150, 'innerWall'],
    [r * 0.58, 0.315, 'innerCrown'],
    [0.0001, 0.335, 'innerCrown']
  ];

  const angSegs = 72;
  const profCount = profile.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const cavities: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < profCount; i++) {
    const [baseR, baseY, zone] = profile[i];
    for (let j = 0; j <= angSegs; j++) {
      const u = j / angSegs;
      const phi = u * TAU;
      const cosP = Math.cos(phi); // ±X (rod thrust faces)
      const sinP = Math.sin(phi); // ±Z (wrist-pin boss faces)

      let curR = baseR;
      let curY = baseY;
      let cav = 0.06;

      if (zone === 'crown' && baseR > 0.02) {
        const px = cosP * baseR;
        const pz = sinP * baseR;
        // Dual CNC-milled circular valve-relief eyebrow pockets at (x = ±0.25, z = +0.04)
        const dIn = Math.hypot(px - 0.25, pz - 0.04);
        const dEx = Math.hypot(px + 0.25, pz - 0.04);
        const inDepth = 0.028 * (1 - THREE.MathUtils.smoothstep(dIn, 0.16, 0.24));
        const exDepth = 0.025 * (1 - THREE.MathUtils.smoothstep(dEx, 0.15, 0.22));
        curY -= Math.max(inDepth, exDepth);
        if (Math.max(inDepth, exDepth) > 0.008) cav = 0.36;
      } else if (zone === 'groove') {
        cav = 0.72;
      } else if (zone === 'window') {
        // Recessed wrist-pin relief flat on ±Z sides (|sinP| > 0.52)
        const pinSideMask = THREE.MathUtils.smoothstep(Math.abs(sinP), 0.50, 0.82);
        curR -= 0.105 * pinSideMask;
        cav = THREE.MathUtils.lerp(0.06, 0.48, pinSideMask);
      } else if (zone === 'skirtBot' || zone === 'innerSkirtBot') {
        // Classic aircraft slipper-skirt arch cutout along ±Z pin faces
        const archLift = 0.105 * Math.pow(Math.abs(sinP), 2.2);
        curY += archLift;
        if (zone === 'innerSkirtBot') cav = 0.65;
      } else if (zone === 'innerWall' || zone === 'innerCrown') {
        cav = 0.74;
      }

      positions.push(cosP * curR, curY, sinP * curR);
      uvs.push(u, i / (profCount - 1));
      cavities.push(cav);
    }
  }

  const stride = angSegs + 1;
  for (let i = 0; i < profCount - 1; i++) {
    for (let j = 0; j < angSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      // Note winding so outward normals face away from piston wall
      indices.push(a, d, b, b, d, c);
    }
  }

  const shell = new THREE.BufferGeometry();
  shell.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  shell.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  shell.setAttribute('aCavityDeficit', new THREE.Float32BufferAttribute(cavities, 1));
  shell.setIndex(indices);
  shell.computeVertexNormals();
  parts.push(shell);

  // Hollow Bored Wrist-Pin Bosses (z = ±0.165 .. ±0.52, leaving 0.33 central gap for rod small-end!)
  const bossShape = new THREE.Shape();
  bossShape.absarc(0, 0, 0.152, 0, TAU, false);
  const pinHole = new THREE.Path();
  pinHole.absarc(0, 0, 0.074, 0, TAU, true);
  bossShape.holes.push(pinHole);

  for (const zSign of [-1, 1]) {
    const boss = new THREE.ExtrudeGeometry(bossShape, {
      depth: 0.345,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.007,
      bevelSegments: 1,
      curveSegments: 28
    });
    boss.translate(0, 0, zSign > 0 ? 0.165 : -0.510);
    setGeometryCavity(boss, 0.34);
    parts.push(boss);

    // Dual inclined forging web struts tying wrist-pin boss up into piston crown
    for (const xSign of [-1, 1]) {
      const strut = new THREE.BoxGeometry(0.042, 0.28, 0.22);
      strut.rotateZ(-xSign * 0.28);
      strut.translate(xSign * 0.18, 0.17, zSign * 0.32);
      setGeometryCavity(strut, 0.62);
      parts.push(strut);
    }
  }

  // Internal Concentric + Radial Under-Crown Forged Cooling Fins & 10 Oil-Control Groove Drainback Drillings!
  for (const rRing of [0.18, 0.34]) {
    const finRing = new THREE.Shape();
    finRing.absarc(0, 0, rRing + 0.014, 0, TAU, false);
    const finHole = new THREE.Path();
    finHole.absarc(0, 0, rRing - 0.014, 0, TAU, true);
    finRing.holes.push(finHole);
    const fg = new THREE.ExtrudeGeometry(finRing, { depth: 0.048, bevelEnabled: false, curveSegments: 32 });
    fg.rotateX(Math.PI * 0.5);
    fg.translate(0, 0.335, 0);
    setGeometryCavity(fg, 0.68);
    parts.push(fg);
  }
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI;
    const radRib = new THREE.BoxGeometry(0.84, 0.046, 0.022);
    radRib.rotateY(a);
    radRib.translate(0, 0.315, 0);
    setGeometryCavity(radRib, 0.68);
    parts.push(radRib);
  }

  // 10 Radial Oil-Return Drillings recessed inside the lower oil-control ring groove (y = -0.23)
  for (let d = 0; d < 10; d++) {
    const a = (d / 10) * TAU + 0.16;
    if (Math.abs(Math.sin(a)) > 0.86) continue; // skip wrist-pin boss centerlines
    const portCollar = new THREE.CylinderGeometry(0.016, 0.016, 0.06, 8);
    portCollar.rotateZ(Math.PI * 0.5);
    portCollar.rotateY(-a);
    portCollar.translate(Math.cos(a) * (grooveR - 0.01), -0.23, Math.sin(a) * (grooveR - 0.01));
    setGeometryCavity(portCollar, 0.88);
    parts.push(portCollar);
  }

  return normalizeForMerge(parts);
}


/**
 * Twin-Rail Slotted Oil-Control Scraper Ring (with 12 oil-return slots around perimeter)
 */
export function createSlottedOilControlRingGeometry(
  outerR = 0.617,
  innerR = 0.576,
  height = 0.038,
  gapRad = 0.08
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const makeRail = (yOffset: number, railH: number, rOut: number) => {
    const s = new THREE.Shape();
    s.absarc(0, 0, rOut, gapRad * 0.5, TAU - gapRad * 0.5, false);
    s.absarc(0, 0, innerR, TAU - gapRad * 0.5, gapRad * 0.5, true);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, {
      depth: railH,
      bevelEnabled: false,
      curveSegments: 44
    });
    g.rotateX(Math.PI * 0.5);
    g.translate(0, yOffset, 0);
    return g;
  };

  // Upper & lower scraper rails
  parts.push(makeRail(height * 0.5, height * 0.28, outerR));
  parts.push(makeRail(-height * 0.22, height * 0.28, outerR));

  // Slotted expander web bridges between upper and lower scraper rails (14 bridges = 14 oil drain slots!)
  const bridgeCount = 14;
  for (let k = 0; k < bridgeCount; k++) {
    const a0 = gapRad + (k / bridgeCount) * (TAU - gapRad * 2);
    const a1 = a0 + ((TAU - gapRad * 2) / bridgeCount) * 0.42;
    const bs = new THREE.Shape();
    bs.absarc(0, 0, outerR - 0.008, a0, a1, false);
    bs.absarc(0, 0, innerR + 0.004, a1, a0, true);
    bs.closePath();
    const bg = new THREE.ExtrudeGeometry(bs, {
      depth: height * 0.46,
      bevelEnabled: false,
      curveSegments: 4
    });
    bg.rotateX(Math.PI * 0.5);
    bg.translate(0, height * 0.23, 0);
    setGeometryCavity(bg, 0.45);
    parts.push(bg);
  }

  // Internal Sinusoidal Wave-Expander Spring backing the twin oil-scraper rails!
  const wavePts: THREE.Vector3[] = [];
  const waveSamples = 64;
  for (let w = 0; w <= waveSamples; w++) {
    const t = w / waveSamples;
    const a = gapRad + t * (TAU - gapRad * 2);
    const rWave = innerR + 0.014 + 0.008 * Math.sin(t * Math.PI * 28);
    const yWave = height * 0.14 + 0.006 * Math.cos(t * Math.PI * 28);
    wavePts.push(new THREE.Vector3(Math.cos(a) * rWave, yWave, Math.sin(a) * rWave));
  }
  const waveExpander = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(wavePts),
    56,
    0.0055,
    6,
    false
  );
  setGeometryCavity(waveExpander, 0.52);
  parts.push(waveExpander);

  return normalizeForMerge(parts);
}


/**
 * Internally Tapered Hollow Gudgeon Wrist Pin + Domed Brass Anti-Scuff Floating End-Buttons
 */
export function createDetailedWristPinParts(): {
  steelPin: THREE.BufferGeometry;
  endButtons: THREE.BufferGeometry;
} {
  // Internally stepped/tapered hollow tubular wrist pin (thick under rod load, tapered thinner toward ends)
  const pinPts = [
    new THREE.Vector2(0.056, -0.46),
    new THREE.Vector2(0.072, -0.46),
    new THREE.Vector2(0.072, 0.46),
    new THREE.Vector2(0.056, 0.46),
    new THREE.Vector2(0.038, 0.22),
    new THREE.Vector2(0.038, -0.22),
    new THREE.Vector2(0.056, -0.46)
  ];
  const steelPin = new THREE.LatheGeometry(pinPts, 32).rotateX(Math.PI * 0.5);
  steelPin.computeVertexNormals();

  // Domed aluminum-bronze floating end-plugs ("mushroom buttons" that prevent circlip failure from scoring cylinder walls!)
  const btnParts: THREE.BufferGeometry[] = [];
  const btnPts = [
    new THREE.Vector2(0.001, 0.0),
    new THREE.Vector2(0.055, 0.0),
    new THREE.Vector2(0.055, 0.035),
    new THREE.Vector2(0.070, 0.035),
    new THREE.Vector2(0.070, 0.052),
    new THREE.Vector2(0.048, 0.068),
    new THREE.Vector2(0.001, 0.073)
  ];
  for (const zSign of [-1, 1]) {
    const b = new THREE.LatheGeometry(btnPts, 24);
    b.rotateX(zSign > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
    b.translate(0, 0, zSign * 0.435);
    btnParts.push(b);
  }

  return {
    steelPin,
    endButtons: normalizeForMerge(btnParts)
  };
}

// ============================================================================
// 2. Two-Piece Split Crankshaft, Bifilar Pendulum Counterweights & Caged Bearings
// ============================================================================

/**
 * Two-Piece Split Forged Radial Crankshaft Cheek Geometries:
 * - Front crank web: forged teardrop profile with recessed I-beam lightening pockets on both faces
 *   and raised journal/crankpin bosses
 * - Rear split crank web: open clamping split-slot + heavy transverse clamping bolt lugs
 *   (essential in real radial engines to slide the one-piece Master Rod onto the crankpin!)
 */
export function createSplitCrankWebGeometries(crankRadius = 0.66): {
  frontWeb: THREE.BufferGeometry;
  rearSplitWeb: THREE.BufferGeometry;
} {
  const r = crankRadius;

  const buildForgedCheek = (isRearSplit: boolean) => {
    const parts: THREE.BufferGeometry[] = [];

    // Outer forged perimeter rail
    const outerShape = new THREE.Shape();
    outerShape.moveTo(-0.48, -0.35);
    outerShape.quadraticCurveTo(-0.54, 0.18, -0.40, r + 0.06);
    outerShape.absarc(0, r, 0.40, Math.PI - 0.14, 0.14, true);
    outerShape.quadraticCurveTo(0.54, 0.18, 0.48, -0.35);
    outerShape.absarc(0, -0.35, 0.48, 0, Math.PI, true);
    outerShape.closePath();

    // Crankpin & Main Journal bores
    const pinBore = new THREE.Path();
    pinBore.absarc(0, r, 0.280, 0, TAU, true);
    outerShape.holes.push(pinBore);

    const mainBore = new THREE.Path();
    mainBore.absarc(0, 0, isRearSplit ? 0.315 : 0.345, 0, TAU, true);
    outerShape.holes.push(mainBore);

    // Inner recessed forging web (creates deep I-section perimeter rim!)
    const rimShape = outerShape.clone();
    // Carve two kidney forging pockets on left & right flanks so outer edge stands proud as a forged I-rim!
    const rimOnlyShape = outerShape;
    const bodyG = new THREE.ExtrudeGeometry(rimOnlyShape, {
      depth: 0.082,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.010,
      bevelSegments: 2,
      curveSegments: 36
    });
    bodyG.translate(0, 0, -0.041);
    setGeometryCavity(bodyG, 0.38);
    parts.push(bodyG);

    // Raised Perimeter Forging Flange & Boss Rings on front/rear faces (gives unmistakable forged I-section depth!)
    const makeBossRing = (cx: number, cy: number, rIn: number, rOut: number, depth: number) => {
      const s = new THREE.Shape();
      s.absarc(cx, cy, rOut, 0, TAU, false);
      const h = new THREE.Path();
      h.absarc(cx, cy, rIn, 0, TAU, true);
      s.holes.push(h);
      const g = new THREE.ExtrudeGeometry(s, {
        depth,
        bevelEnabled: true,
        bevelThickness: 0.010,
        bevelSize: 0.008,
        bevelSegments: 1,
        curveSegments: 32
      });
      g.translate(0, 0, -depth * 0.5);
      return g;
    };

    // Outer forged I-beam perimeter rail (stands proud around both flanks of the crank cheek, zero BoxGeometry!)
    const perimRailShape = new THREE.Shape();
    perimRailShape.moveTo(-0.48, -0.35);
    perimRailShape.quadraticCurveTo(-0.54, 0.18, -0.40, r + 0.06);
    perimRailShape.absarc(0, r, 0.40, Math.PI - 0.14, 0.14, true);
    perimRailShape.quadraticCurveTo(0.54, 0.18, 0.48, -0.35);
    perimRailShape.absarc(0, -0.35, 0.48, 0, Math.PI, true);
    perimRailShape.closePath();

    const innerPocket = new THREE.Path();
    innerPocket.moveTo(-0.41, -0.32);
    innerPocket.quadraticCurveTo(-0.46, 0.18, -0.34, r + 0.02);
    innerPocket.absarc(0, r, 0.34, Math.PI - 0.14, 0.14, true);
    innerPocket.quadraticCurveTo(0.46, 0.18, 0.41, -0.32);
    innerPocket.absarc(0, -0.32, 0.41, 0, Math.PI, true);
    innerPocket.closePath();
    perimRailShape.holes.push(innerPocket);

    const perimRail = new THREE.ExtrudeGeometry(perimRailShape, {
      depth: 0.148,
      bevelEnabled: true,
      bevelThickness: 0.009,
      bevelSize: 0.008,
      bevelSegments: 2,
      curveSegments: 36
    });
    perimRail.translate(0, 0, -0.074);
    parts.push(perimRail);

    parts.push(makeBossRing(0, r, 0.280, 0.395, 0.158));
    parts.push(makeBossRing(0, 0, isRearSplit ? 0.315 : 0.345, 0.455, 0.158));

    // Sculpted Forged T-Dovetail Counterweight Interlock Tenon at bottom of crank cheek (y = -0.44)
    const tenonS = new THREE.Shape();
    tenonS.moveTo(-0.26, -0.28);
    tenonS.lineTo(0.26, -0.28);
    tenonS.lineTo(0.26, -0.38);
    tenonS.lineTo(0.36, -0.38);
    tenonS.quadraticCurveTo(0.39, -0.45, 0.34, -0.50);
    tenonS.lineTo(-0.34, -0.50);
    tenonS.quadraticCurveTo(-0.39, -0.45, -0.36, -0.38);
    tenonS.lineTo(-0.26, -0.38);
    tenonS.closePath();
    const tenonG = new THREE.ExtrudeGeometry(tenonS, {
      depth: 0.142,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.007,
      bevelSegments: 2
    });
    tenonG.translate(0, 0, -0.071);
    setGeometryCavity(tenonG, 0.26);
    parts.push(tenonG);

    if (isRearSplit) {
      // Sculpted Rounded Split-Clamp Pinch-Bolt Lugs straddling the open y = r split kerf on +X flank!
      const earS = makeRoundedRectShape(0.25, 0.105, 0.036);
      const boltBore = new THREE.Path();
      boltBore.absarc(0.02, 0, 0.028, 0, TAU, true);
      earS.holes.push(boltBore);

      for (const yOff of [-0.082, 0.082]) {
        const ear = new THREE.ExtrudeGeometry(earS, {
          depth: 0.162,
          bevelEnabled: true,
          bevelThickness: 0.008,
          bevelSize: 0.007,
          bevelSegments: 2
        });
        ear.translate(0.41, r + yOff, -0.081);
        parts.push(ear);
      }
    }

    void rimShape;
    return normalizeForMerge(parts);
  };

  return {
    frontWeb: buildForgedCheek(false),
    rearSplitWeb: buildForgedCheek(true)
  };
}

/**
 * Pratt & Whitney / Wright Bifilar Dynamic Pendulum Counterweight Assembly:
 * - Sculpted T-root forged counterweight carrier blade with 3 oversized tuning ports & bolt pockets
 * - 3 Dual-flanged heavy dynamic pendulum spool rollers + eccentric suspension pins
 */
export function createBifilarCounterweightGeometries(): {
  blade: THREE.BufferGeometry;
  pendulumRollers: THREE.BufferGeometry;
  brassBushings: THREE.BufferGeometry;
} {
  const bladeParts: THREE.BufferGeometry[] = [];
  const rollerParts: THREE.BufferGeometry[] = [];
  const bushParts: THREE.BufferGeometry[] = [];

  const rIn = 0.36;
  const rOut = 1.34;
  const aStart = -Math.PI * 0.5 - 0.68;
  const aEnd = -Math.PI * 0.5 + 0.68;

  const cwShape = new THREE.Shape();
  cwShape.absarc(0, 0, rOut, aStart, aEnd, false);
  cwShape.lineTo(Math.cos(aEnd) * 0.58, Math.sin(aEnd) * 0.58);
  cwShape.absarc(0, 0, rIn, aEnd * 0.65 - Math.PI * 0.18, aStart * 0.65 - Math.PI * 0.82, true);
  cwShape.closePath();

  // Simpler clean symmetrical sector + T-neck
  const cleanShape = new THREE.Shape();
  cleanShape.absarc(0, 0, rOut, aStart, aEnd, false);
  cleanShape.lineTo(0.36, -0.34);
  cleanShape.lineTo(-0.36, -0.34);
  cleanShape.closePath();

  const rollerAngles = [-0.41, 0, 0.41];
  for (const ang of rollerAngles) {
    const a = -Math.PI * 0.5 + ang;
    const px = Math.cos(a) * 0.96;
    const py = Math.sin(a) * 0.96;
    const hole = new THREE.Path();
    hole.absarc(px, py, 0.115, 0, TAU, true);
    cleanShape.holes.push(hole);
  }

  void cwShape;
  const mainBlade = new THREE.ExtrudeGeometry(cleanShape, {
    depth: 0.135,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.014,
    bevelSegments: 2,
    curveSegments: 40
  });
  mainBlade.translate(0, 0, -0.0675);
  bladeParts.push(mainBlade);

  // Sculpted Forged T-Slot Interlocking Clamping Yoke (mates directly onto crank-cheek T-dovetail, zero BoxGeometry!)
  const saddleS = makeRoundedRectShape(0.66, 0.19, 0.055);
  const saddleG = new THREE.ExtrudeGeometry(saddleS, {
    depth: 0.172,
    bevelEnabled: true,
    bevelThickness: 0.010,
    bevelSize: 0.008,
    bevelSegments: 2
  });
  saddleG.translate(0, -0.44, -0.086);
  setGeometryCavity(saddleG, 0.25);
  bladeParts.push(saddleG);

  // Dual-flanged Bifilar Dynamic Pendulum Spool Rollers suspended inside the 3 kidney ports!
  const spoolPts = [
    new THREE.Vector2(0.038, -0.105),
    new THREE.Vector2(0.142, -0.105),
    new THREE.Vector2(0.142, -0.074),
    new THREE.Vector2(0.096, -0.068),
    new THREE.Vector2(0.096, 0.068),
    new THREE.Vector2(0.142, 0.074),
    new THREE.Vector2(0.142, 0.105),
    new THREE.Vector2(0.038, 0.105),
    new THREE.Vector2(0.038, -0.105)
  ];
  const spoolProto = new THREE.LatheGeometry(spoolPts, 24).rotateX(Math.PI * 0.5);

  for (const ang of rollerAngles) {
    const a = -Math.PI * 0.5 + ang;
    const px = Math.cos(a) * 0.99; // Slightly radially offset by centrifugal load
    const py = Math.sin(a) * 0.99;

    const sp = spoolProto.clone();
    sp.translate(px, py, 0);
    rollerParts.push(sp);

    const pin = new THREE.CylinderGeometry(0.038, 0.038, 0.23, 16).rotateX(Math.PI * 0.5);
    pin.translate(px, py, 0);
    rollerParts.push(pin);

    const bush = new THREE.CylinderGeometry(0.056, 0.056, 0.215, 16).rotateX(Math.PI * 0.5);
    bush.translate(px, py, 0);
    bushParts.push(bush);
  }

  for (const bx of [-0.22, -0.08, 0.08, 0.22]) {
    const bolt = createHexBoltGeometry(0.032, 0.024, 0.042, 0.02).rotateX(Math.PI * 0.5);
    bolt.translate(bx, -0.44, 0.088);
    rollerParts.push(bolt);
  }

  return {
    blade: normalizeForMerge(bladeParts),
    pendulumRollers: normalizeForMerge(rollerParts),
    brassBushings: normalizeForMerge(bushParts)
  };
}

/**
 * Aerospace Stepped Raceway & Two-Piece Riveted Brass-Caged Bearing Geometry
 */
export function createPrecisionBearingGeometries(
  innerR: number,
  outerR: number,
  elementCount: number,
  isBall: boolean,
  width = 0.165
): {
  races: THREE.BufferGeometry;
  brassCage: THREE.BufferGeometry;
  rollingElements: THREE.BufferGeometry;
} {
  const raceParts: THREE.BufferGeometry[] = [];
  const halfW = width * 0.5;
  const raceThick = 0.044;

  // Inner raceway with ground shoulder lips & central track groove
  const inPts = [
    new THREE.Vector2(innerR, -halfW),
    new THREE.Vector2(innerR + raceThick, -halfW),
    new THREE.Vector2(innerR + raceThick, -halfW * 0.55),
    new THREE.Vector2(innerR + raceThick * 0.78, -halfW * 0.45),
    new THREE.Vector2(innerR + raceThick * 0.78, halfW * 0.45),
    new THREE.Vector2(innerR + raceThick, halfW * 0.55),
    new THREE.Vector2(innerR + raceThick, halfW),
    new THREE.Vector2(innerR, halfW),
    new THREE.Vector2(innerR, -halfW)
  ];
  const innerRace = new THREE.LatheGeometry(inPts, 44).rotateX(Math.PI * 0.5);
  raceParts.push(innerRace);

  // Outer raceway with stepped shoulder lips + external circumferential oil-feed groove!
  const outPts = [
    new THREE.Vector2(outerR - raceThick, -halfW),
    new THREE.Vector2(outerR, -halfW),
    new THREE.Vector2(outerR, -halfW * 0.28),
    new THREE.Vector2(outerR - 0.012, -halfW * 0.20),
    new THREE.Vector2(outerR - 0.012, halfW * 0.20),
    new THREE.Vector2(outerR, halfW * 0.28),
    new THREE.Vector2(outerR, halfW),
    new THREE.Vector2(outerR - raceThick, halfW),
    new THREE.Vector2(outerR - raceThick, halfW * 0.55),
    new THREE.Vector2(outerR - raceThick * 0.78, halfW * 0.45),
    new THREE.Vector2(outerR - raceThick * 0.78, -halfW * 0.45),
    new THREE.Vector2(outerR - raceThick, -halfW * 0.55),
    new THREE.Vector2(outerR - raceThick, -halfW)
  ];
  const outerRace = new THREE.LatheGeometry(outPts, 48).rotateX(Math.PI * 0.5);
  raceParts.push(outerRace);

  // Two-piece Riveted Machined-Brass Pocketed Retainer Cage!
  const cageParts: THREE.BufferGeometry[] = [];
  const pitchR = (innerR + outerR) * 0.5;
  const elemR = (outerR - innerR - raceThick * 1.56) * 0.48;

  const makeCageSideRing = (zCenter: number) => {
    const s = new THREE.Shape();
    s.absarc(0, 0, pitchR + elemR * 0.58, 0, TAU, false);
    const h = new THREE.Path();
    h.absarc(0, 0, pitchR - elemR * 0.58, 0, TAU, true);
    s.holes.push(h);
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 0.018,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.003,
      bevelSegments: 1,
      curveSegments: 36
    });
    g.translate(0, 0, zCenter - 0.009);
    return g;
  };

  const cageZ = halfW * 0.76;
  cageParts.push(makeCageSideRing(cageZ));
  cageParts.push(makeCageSideRing(-cageZ));

  // Axial brass separator bridge pillars + domed brass rivets between every rolling element!
  for (let i = 0; i < elementCount; i++) {
    const aBridge = ((i + 0.5) / elementCount) * TAU;
    const bx = Math.cos(aBridge) * pitchR;
    const by = Math.sin(aBridge) * pitchR;
    const pillar = new THREE.CylinderGeometry(0.015, 0.015, cageZ * 2.04, 8).rotateX(Math.PI * 0.5);
    pillar.translate(bx, by, 0);
    setGeometryCavity(pillar, 0.25);
    cageParts.push(pillar);

    for (const zSign of [-1, 1]) {
      const rivet = new THREE.SphereGeometry(0.019, 8, 6);
      rivet.translate(bx, by, zSign * (cageZ + 0.011));
      cageParts.push(rivet);
    }
  }

  // Rolling elements (crowned cylindrical rollers with recessed dimple ends, or precision balls)
  const elemParts: THREE.BufferGeometry[] = [];
  const rollerPts = [
    new THREE.Vector2(0.001, -halfW * 0.58),
    new THREE.Vector2(elemR * 0.52, -halfW * 0.58),
    new THREE.Vector2(elemR * 0.58, -halfW * 0.68),
    new THREE.Vector2(elemR * 0.92, -halfW * 0.68),
    new THREE.Vector2(elemR, -halfW * 0.56),
    new THREE.Vector2(elemR, halfW * 0.56),
    new THREE.Vector2(elemR * 0.92, halfW * 0.68),
    new THREE.Vector2(elemR * 0.58, halfW * 0.68),
    new THREE.Vector2(elemR * 0.52, halfW * 0.58),
    new THREE.Vector2(0.001, halfW * 0.58)
  ];
  const elemProto = isBall
    ? new THREE.SphereGeometry(elemR * 1.05, 16, 14)
    : new THREE.LatheGeometry(rollerPts, 18).rotateX(Math.PI * 0.5);

  for (let i = 0; i < elementCount; i++) {
    const a = (i / elementCount) * TAU;
    const e = elemProto.clone();
    e.translate(Math.cos(a) * pitchR, Math.sin(a) * pitchR, 0);
    elemParts.push(e);
  }
  elemProto.dispose();

  return {
    races: normalizeForMerge(raceParts),
    brassCage: normalizeForMerge(cageParts),
    rollingElements: normalizeForMerge(elemParts)
  };
}

// ============================================================================
// 3. Overhead Roller Rocker Arm, Swaged Pushrod, Roller Tappet & Spring Retainer
// ============================================================================

/**
 * Forged I-Beam Overhead Roller Rocker Arm (Multi-Material: Forged I-Beam Body + Chrome Roller/Adjuster + Brass Bush/Locknut)
 * Bridges Z = +0.38 pushrod socket back to Z = -0.40 valve stem tip, pivoting around X axis at (0, 0, 0)
 */
export function createForgedRockerArmGeometries(): {
  forgedBody: THREE.BufferGeometry;
  chromeHardware: THREE.BufferGeometry;
  brassHardware: THREE.BufferGeometry;
} {
  const bodyParts: THREE.BufferGeometry[] = [];
  const chromeParts: THREE.BufferGeometry[] = [];
  const brassParts: THREE.BufferGeometry[] = [];

  // 1) Sculpted S-Arched Side Contour in (Z, Y) plane extruded along X!
  const armProfile = new THREE.Shape();
  armProfile.moveTo(-0.34, -0.045);
  armProfile.quadraticCurveTo(-0.18, -0.062, -0.075, -0.072);
  armProfile.absarc(0, 0, 0.086, -Math.PI * 0.65, -Math.PI * 0.35, false);
  armProfile.quadraticCurveTo(0.18, -0.060, 0.34, -0.042);
  armProfile.lineTo(0.43, -0.025);
  armProfile.lineTo(0.43, 0.052);
  armProfile.quadraticCurveTo(0.22, 0.068, 0.075, 0.086);
  armProfile.quadraticCurveTo(0.0, 0.105, -0.075, 0.086);
  armProfile.quadraticCurveTo(-0.22, 0.062, -0.35, 0.036);
  armProfile.closePath();

  const pivotHole = new THREE.Path();
  pivotHole.absarc(0, 0, 0.048, 0, TAU, true);
  armProfile.holes.push(pivotHole);

  // Inner thin I-beam web (X thickness = 0.030, deep cavity occlusion!)
  const innerWeb = new THREE.ExtrudeGeometry(armProfile, {
    depth: 0.030,
    bevelEnabled: false,
    curveSegments: 20
  });
  innerWeb.rotateY(Math.PI * 0.5);
  innerWeb.translate(-0.015, 0, 0);
  setGeometryCavity(innerWeb, 0.60);
  bodyParts.push(innerWeb);

  // Outer forged I-beam perimeter rails (top & bottom chords, full X width = 0.098!)
  const topChord = new THREE.Shape();
  topChord.moveTo(-0.35, 0.018);
  topChord.quadraticCurveTo(-0.20, 0.044, -0.075, 0.066);
  topChord.quadraticCurveTo(0, 0.084, 0.075, 0.066);
  topChord.quadraticCurveTo(0.20, 0.048, 0.42, 0.032);
  topChord.lineTo(0.42, 0.054);
  topChord.quadraticCurveTo(0.20, 0.072, 0.075, 0.090);
  topChord.quadraticCurveTo(0, 0.108, -0.075, 0.090);
  topChord.quadraticCurveTo(-0.20, 0.066, -0.35, 0.038);
  topChord.closePath();

  const topRail = new THREE.ExtrudeGeometry(topChord, {
    depth: 0.096,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.005,
    bevelSegments: 1
  });
  topRail.rotateY(Math.PI * 0.5);
  topRail.translate(-0.048, 0, 0);
  bodyParts.push(topRail);

  const botChord = new THREE.Shape();
  botChord.moveTo(-0.34, -0.048);
  botChord.quadraticCurveTo(-0.18, -0.066, -0.06, -0.074);
  botChord.lineTo(0.06, -0.074);
  botChord.quadraticCurveTo(0.18, -0.064, 0.42, -0.032);
  botChord.lineTo(0.42, -0.014);
  botChord.quadraticCurveTo(0.18, -0.044, 0.06, -0.054);
  botChord.lineTo(-0.06, -0.054);
  botChord.quadraticCurveTo(-0.18, -0.046, -0.34, -0.028);
  botChord.closePath();

  const botRail = new THREE.ExtrudeGeometry(botChord, {
    depth: 0.096,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.005,
    bevelSegments: 1
  });
  botRail.rotateY(Math.PI * 0.5);
  botRail.translate(-0.048, 0, 0);
  bodyParts.push(botRail);

  // Central Pivot Trunnion Boss (full width X = 0.148) + Top Oil-Metering Boss
  const hubShape = new THREE.Shape();
  hubShape.absarc(0, 0, 0.088, 0, TAU, false);
  const hubBore = new THREE.Path();
  hubBore.absarc(0, 0, 0.050, 0, TAU, true);
  hubShape.holes.push(hubBore);
  const hubG = new THREE.ExtrudeGeometry(hubShape, {
    depth: 0.148,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.007,
    bevelSegments: 1,
    curveSegments: 24
  });
  hubG.rotateY(Math.PI * 0.5);
  hubG.translate(-0.074, 0, 0);
  bodyParts.push(hubG);

  // Forked Valve-End Roller Clevis Cheeks at Z = -0.39 (two parallel ears at X = ±0.038!)
  const forkProfile = new THREE.Shape();
  forkProfile.moveTo(-0.31, -0.048);
  forkProfile.lineTo(-0.41, -0.058);
  forkProfile.absarc(-0.41, -0.022, 0.038, -Math.PI * 0.5, Math.PI * 0.5, true);
  forkProfile.lineTo(-0.31, 0.036);
  forkProfile.closePath();

  for (const xSide of [-1, 1]) {
    const cheek = new THREE.ExtrudeGeometry(forkProfile, {
      depth: 0.022,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 1
    });
    cheek.rotateY(Math.PI * 0.5);
    cheek.translate(xSide * 0.038 - 0.011, 0, 0);
    bodyParts.push(cheek);
  }

  // Pushrod-End Threaded Tappet Adjuster Boss at Z = +0.38
  const adjBoss = new THREE.CylinderGeometry(0.054, 0.058, 0.11, 18);
  adjBoss.translate(0, 0.012, 0.38);
  bodyParts.push(adjBoss);

  // 2) Chrome-Steel Precision Hardware: Crowned Valve-Tip Contact Roller + Axle Pin + Slotted Adjuster Screw
  const rollerPts = [
    new THREE.Vector2(0.016, -0.024),
    new THREE.Vector2(0.046, -0.024),
    new THREE.Vector2(0.052, -0.014),
    new THREE.Vector2(0.052, 0.014),
    new THREE.Vector2(0.046, 0.024),
    new THREE.Vector2(0.016, 0.024)
  ];
  const valveRoller = new THREE.LatheGeometry(rollerPts, 20).rotateZ(Math.PI * 0.5);
  valveRoller.translate(0, -0.026, -0.40);
  chromeParts.push(valveRoller);

  const rollerPin = new THREE.CylinderGeometry(0.017, 0.017, 0.112, 14).rotateZ(Math.PI * 0.5);
  rollerPin.translate(0, -0.026, -0.40);
  chromeParts.push(rollerPin);

  const adjScrew = new THREE.CylinderGeometry(0.024, 0.024, 0.16, 14);
  adjScrew.translate(0, 0.042, 0.38);
  chromeParts.push(adjScrew);

  const ballCup = new THREE.SphereGeometry(0.034, 12, 10);
  ballCup.translate(0, -0.045, 0.38);
  chromeParts.push(ballCup);

  // 3) Bronze Pivot Bushing + Brass 6-Point Tappet Jam Locknut
  const bushShape = new THREE.Shape();
  bushShape.absarc(0, 0, 0.051, 0, TAU, false);
  const bushHole = new THREE.Path();
  bushHole.absarc(0, 0, 0.042, 0, TAU, true);
  bushShape.holes.push(bushHole);
  const pivotBush = new THREE.ExtrudeGeometry(bushShape, { depth: 0.156, bevelEnabled: false, curveSegments: 20 });
  pivotBush.rotateY(Math.PI * 0.5);
  pivotBush.translate(-0.078, 0, 0);
  brassParts.push(pivotBush);

  const jamNut = new THREE.CylinderGeometry(0.042, 0.042, 0.034, 6);
  jamNut.translate(0, 0.084, 0.38);
  brassParts.push(jamNut);

  return {
    forgedBody: normalizeForMerge(bodyParts),
    chromeHardware: normalizeForMerge(chromeParts),
    brassHardware: normalizeForMerge(brassParts)
  };
}

/**
 * Tubular Chromoly Pushrod with Pressed Swaged Forged-Steel Ball-End Sockets & Hex Wrench Flats
 */
export function createDetailedPushrodGeometry(totalSpan: number): THREE.BufferGeometry {
  const half = totalSpan * 0.5;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, -half - 0.028),
    new THREE.Vector2(0.018, -half - 0.024),
    new THREE.Vector2(0.025, -half - 0.010),
    new THREE.Vector2(0.019, -half + 0.012),
    new THREE.Vector2(0.030, -half + 0.028),
    new THREE.Vector2(0.030, -half + 0.068),
    new THREE.Vector2(0.023, -half + 0.095),
    new THREE.Vector2(0.023, half - 0.095),
    new THREE.Vector2(0.030, half - 0.068),
    new THREE.Vector2(0.030, half - 0.028),
    new THREE.Vector2(0.019, half - 0.012),
    new THREE.Vector2(0.025, half + 0.010),
    new THREE.Vector2(0.018, half + 0.024),
    new THREE.Vector2(0.001, half + 0.028)
  ];
  const rod = new THREE.LatheGeometry(pts, 18);
  rod.computeVertexNormals();
  return rod;
}

/**
 * Slotted Forked-Clevis Cam-Follower Roller Tappet (with Oil Metering Groove, Clevis Ears, Roller & Cross-Pin)
 */
export function createDetailedRollerTappetGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // Stepped upper cylindrical tappet plunger with oil-distribution groove (y = 0.06 .. 0.25)
  const plungerPts = [
    new THREE.Vector2(0.046, 0.055),
    new THREE.Vector2(0.056, 0.065),
    new THREE.Vector2(0.056, 0.135),
    new THREE.Vector2(0.047, 0.142),
    new THREE.Vector2(0.047, 0.162),
    new THREE.Vector2(0.056, 0.169),
    new THREE.Vector2(0.056, 0.245),
    new THREE.Vector2(0.036, 0.245),
    new THREE.Vector2(0.026, 0.215),
    new THREE.Vector2(0.001, 0.208)
  ];
  const plunger = new THREE.LatheGeometry(plungerPts, 22);
  parts.push(plunger);

  // Rounded Forged Lower Clevis Fork Cheeks straddling the cam follower roller (at z = ±0.036, zero BoxGeometry!)
  const forkS = new THREE.Shape();
  forkS.moveTo(-0.048, 0.068);
  forkS.lineTo(-0.048, 0.0);
  forkS.absarc(0, 0, 0.048, Math.PI, TAU, false);
  forkS.lineTo(0.048, 0.068);
  forkS.closePath();
  const axleHole = new THREE.Path();
  axleHole.absarc(0, 0, 0.018, 0, TAU, true);
  forkS.holes.push(axleHole);

  for (const zSide of [-1, 1]) {
    const cheek = new THREE.ExtrudeGeometry(forkS, {
      depth: 0.018,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.003,
      bevelSegments: 1,
      curveSegments: 16
    });
    cheek.translate(0, 0, zSide * 0.036 - 0.009);
    parts.push(cheek);
  }

  // Anti-rotation guide key ring around mid-plunger
  const keyCollar = new THREE.CylinderGeometry(0.060, 0.060, 0.018, 18);
  keyCollar.translate(0, 0.195, 0);
  parts.push(keyCollar);

  // Crowned Cam-Follower Roller + Riveted Cross-Axle Pin
  const rollerPts = [
    new THREE.Vector2(0.018, -0.024),
    new THREE.Vector2(0.049, -0.024),
    new THREE.Vector2(0.055, -0.015),
    new THREE.Vector2(0.055, 0.015),
    new THREE.Vector2(0.049, 0.024),
    new THREE.Vector2(0.018, 0.024)
  ];
  const roller = new THREE.LatheGeometry(rollerPts, 24).rotateX(Math.PI * 0.5);
  parts.push(roller);

  const pin = new THREE.CylinderGeometry(0.018, 0.018, 0.104, 14).rotateX(Math.PI * 0.5);
  parts.push(pin);

  return normalizeForMerge(parts);
}


/**
 * Pierced 6-Hole Lightweight Upper Valve-Spring Retainer Dish + Split Tapered Stem Collet Keepers (Locks)
 */
export function createDetailedValveRetainerParts(): {
  retainerDish: THREE.BufferGeometry;
  splitKeepers: THREE.BufferGeometry;
  lowerSeatCup: THREE.BufferGeometry;
} {
  // 1) Stepped Upper Spring Retainer Dish with 6 circular lightening holes!
  const dishShape = new THREE.Shape();
  dishShape.absarc(0, 0, 0.136, 0, TAU, false);
  const centerColletBore = new THREE.Path();
  centerColletBore.absarc(0, 0, 0.054, 0, TAU, true);
  dishShape.holes.push(centerColletBore);

  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU;
    const lh = new THREE.Path();
    lh.absarc(Math.cos(a) * 0.094, Math.sin(a) * 0.094, 0.018, 0, TAU, true);
    dishShape.holes.push(lh);
  }

  const flange = new THREE.ExtrudeGeometry(dishShape, {
    depth: 0.020,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 1,
    curveSegments: 24
  });
  flange.rotateX(Math.PI * 0.5);
  flange.translate(0, 0.012, 0);

  // Inner dual-spring centering step collar underneath retainer dish
  const stepPts = [
    new THREE.Vector2(0.052, -0.024),
    new THREE.Vector2(0.096, -0.024),
    new THREE.Vector2(0.098, 0.0),
    new THREE.Vector2(0.062, 0.026),
    new THREE.Vector2(0.048, 0.026),
    new THREE.Vector2(0.052, -0.024)
  ];
  const stepCollar = new THREE.LatheGeometry(stepPts, 24);
  setGeometryCavity(stepCollar, 0.30);

  // 2) Two-Piece Split Valve Collet Keepers (with visible 2-half split slots!)
  const keeperParts: THREE.BufferGeometry[] = [];
  for (const halfIdx of [0, 1]) {
    const a0 = halfIdx * Math.PI + 0.12;
    const a1 = (halfIdx + 1) * Math.PI - 0.12;
    const ks = new THREE.Shape();
    ks.absarc(0, 0, 0.053, a0, a1, false);
    ks.absarc(0, 0, 0.035, a1, a0, true);
    ks.closePath();
    const kg = new THREE.ExtrudeGeometry(ks, {
      depth: 0.044,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.003,
      bevelSegments: 1,
      curveSegments: 12
    });
    kg.rotateX(Math.PI * 0.5);
    kg.translate(0, 0.038, 0);
    keeperParts.push(kg);
  }

  // 3) Lower Stepped Steel Valve-Spring Seat Cup
  const seatPts = [
    new THREE.Vector2(0.062, 0.0),
    new THREE.Vector2(0.142, 0.0),
    new THREE.Vector2(0.142, 0.028),
    new THREE.Vector2(0.130, 0.028),
    new THREE.Vector2(0.130, 0.012),
    new THREE.Vector2(0.062, 0.012)
  ];
  const lowerSeatCup = new THREE.LatheGeometry(seatPts, 24);
  lowerSeatCup.computeVertexNormals();

  return {
    retainerDish: normalizeForMerge([flange, stepCollar]),
    splitKeepers: normalizeForMerge(keeperParts),
    lowerSeatCup
  };
}

/**
 * CNC-Machined Figure-8 / Peanut Twin-Bore Tappet Guide Flange Block (Replaces rectangular BoxGeometry!)
 */
export function createTwinTappetGuideBlockGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // Smooth figure-8 double-boss body with outer bolting ears at x = ±0.26
  const s = new THREE.Shape();
  s.moveTo(-0.31, 0);
  s.quadraticCurveTo(-0.31, 0.085, -0.24, 0.095);
  s.quadraticCurveTo(-0.19, 0.132, -0.11, 0.115);
  s.quadraticCurveTo(0, 0.072, 0.11, 0.115);
  s.quadraticCurveTo(0.19, 0.132, 0.24, 0.095);
  s.quadraticCurveTo(0.31, 0.085, 0.31, 0);
  s.quadraticCurveTo(0.31, -0.085, 0.24, -0.095);
  s.quadraticCurveTo(0.19, -0.132, 0.11, -0.115);
  s.quadraticCurveTo(0, -0.072, -0.11, -0.115);
  s.quadraticCurveTo(-0.19, -0.132, -0.24, -0.095);
  s.quadraticCurveTo(-0.31, -0.085, -0.31, 0);
  s.closePath();

  for (const bx of [-0.19, 0.19]) {
    const hole = new THREE.Path();
    hole.absarc(bx, 0, 0.068, 0, TAU, true);
    s.holes.push(hole);
  }

  const basePlate = new THREE.ExtrudeGeometry(s, {
    depth: 0.085,
    bevelEnabled: true,
    bevelThickness: 0.010,
    bevelSize: 0.010,
    bevelSegments: 2,
    curveSegments: 16
  });
  basePlate.rotateX(Math.PI * 0.5);
  basePlate.translate(0, 0.042, 0);
  setGeometryCavity(basePlate, 0.18);
  parts.push(basePlate);

  // Raised machined guide turrets around each tappet bore (x = ±0.19)
  const turretShape = new THREE.Shape();
  turretShape.absarc(0, 0, 0.098, 0, TAU, false);
  const turretBore = new THREE.Path();
  turretBore.absarc(0, 0, 0.068, 0, TAU, true);
  turretShape.holes.push(turretBore);

  for (const side of [-1, 1]) {
    const turret = new THREE.ExtrudeGeometry(turretShape, {
      depth: 0.065,
      bevelEnabled: true,
      bevelThickness: 0.007,
      bevelSize: 0.006,
      bevelSegments: 1,
      curveSegments: 22
    });
    turret.rotateX(Math.PI * 0.5);
    turret.rotateZ(-side * 0.092);
    turret.translate(side * 0.19, 0.092, 0);
    parts.push(turret);
  }

  return normalizeForMerge(parts);
}


// ============================================================================
// 4. Cylinder Gasket, Curved Twin-Wing Air Baffle, T-Bolt Clamps & Clips
// ============================================================================

/**
 * Die-Cut Contoured Rounded-Octagonal 8-Hole Copper Cylinder Base Gasket (Replaces BoxGeometry!)
 */
export function createContouredBaseGasketGeometry(): THREE.BufferGeometry {
  const hw = 0.83;
  const hd = 0.57;
  const s = makeRoundedRectShape(hw * 2, hd * 2, 0.15);

  const bore = new THREE.Path();
  bore.absarc(0, 0, 0.685, 0, TAU, true);
  s.holes.push(bore);

  const studOffsets: Array<[number, number]> = [
    [-0.73, -0.45],
    [0.73, -0.45],
    [-0.73, 0.45],
    [0.73, 0.45],
    [-0.76, 0],
    [0.76, 0],
    [0, -0.49],
    [0, 0.49]
  ];
  for (const [sx, sz] of studOffsets) {
    const sh = new THREE.Path();
    sh.absarc(sx, sz, 0.036, 0, TAU, true);
    s.holes.push(sh);
  }

  const g = new THREE.ExtrudeGeometry(s, {
    depth: 0.016,
    bevelEnabled: false,
    curveSegments: 24
  });
  g.rotateX(Math.PI * 0.5);
  g.computeVertexNormals();
  return g;
}

/**
 * Curved Twin-Wing Formed Sheet-Metal Inter-Cylinder Pressure Cooling Baffle
 * Wraps smoothly along the inter-cylinder valley with rolled stiffening ribs!
 */
export function createCurvedAirBaffleGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // Curved V-channel baffle profile in XZ extruded vertically from y = 2.22 to y = 3.64
  const prof = new THREE.Shape();
  prof.moveTo(-0.42, -0.02);
  prof.quadraticCurveTo(-0.18, -0.26, 0, -0.28);
  prof.quadraticCurveTo(0.18, -0.26, 0.42, -0.02);
  prof.lineTo(0.40, 0.004);
  prof.quadraticCurveTo(0.17, -0.235, 0, -0.255);
  prof.quadraticCurveTo(-0.17, -0.235, -0.40, 0.004);
  prof.closePath();

  const shell = new THREE.ExtrudeGeometry(prof, {
    depth: 1.40,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 1,
    curveSegments: 18
  });
  shell.rotateX(-Math.PI * 0.5);
  shell.translate(0, 2.22, 0);
  // Taper narrower toward cylinder base so it fits naturally in the radial wedge!
  const pos = shell.attributes.position;
  for (let v = 0; v < pos.count; v++) {
    const py = pos.getY(v);
    const t = THREE.MathUtils.clamp((py - 2.22) / 1.40, 0, 1);
    const xScale = 0.56 + 0.52 * t;
    pos.setX(v, pos.getX(v) * xScale);
  }
  shell.computeVertexNormals();
  setGeometryCavity(shell, 0.46);
  parts.push(shell);

  // Horizontal rolled stiffening beads
  for (const ry of [2.56, 3.05, 3.48]) {
    const t = (ry - 2.22) / 1.40;
    const xMax = 0.36 * (0.56 + 0.52 * t);
    const beadCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-xMax, ry, -0.04),
      new THREE.Vector3(0, ry, -0.265),
      new THREE.Vector3(xMax, ry, -0.04)
    ]);
    const bead = new THREE.TubeGeometry(beadCurve, 12, 0.011, 6, false);
    setGeometryCavity(bead, 0.35);
    parts.push(bead);
  }

  return normalizeForMerge(parts);
}


/**
 * Aerospace Stainless T-Bolt Hose & Collector Slip-Joint Band Clamp (in XY plane, Z axis through pipe)
 */
export function createTBoltBandClampGeometry(pipeOuterRadius: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const r = pipeOuterRadius;

  // Flat stainless clamping band (width = 0.036, radial thickness = 0.009)
  const bandShape = new THREE.Shape();
  bandShape.absarc(0, 0, r + 0.010, 0.08, TAU - 0.08, false);
  bandShape.absarc(0, 0, r, TAU - 0.08, 0.08, true);
  bandShape.closePath();

  const band = new THREE.ExtrudeGeometry(bandShape, {
    depth: 0.034,
    bevelEnabled: true,
    bevelThickness: 0.002,
    bevelSize: 0.002,
    bevelSegments: 1,
    curveSegments: 28
  });
  band.translate(0, 0, -0.017);
  parts.push(band);

  // Twin rolled trunnion loops at top-right clamp split + tangential T-bolt screw & locknut!
  for (const yOff of [-0.022, 0.022]) {
    const loop = new THREE.CylinderGeometry(0.014, 0.014, 0.034, 10);
    loop.translate(r + 0.020, yOff, 0);
    parts.push(loop);
  }
  const tBolt = new THREE.CylinderGeometry(0.008, 0.008, 0.088, 8);
  tBolt.translate(r + 0.022, 0.004, 0);
  parts.push(tBolt);

  const nut = new THREE.CylinderGeometry(0.016, 0.016, 0.022, 6);
  nut.translate(r + 0.022, 0.038, 0);
  parts.push(nut);

  return normalizeForMerge(parts);
}


/**
 * Pierced A-Frame Machined Aluminum Ignition-Harness Standoff Bracket
 */
export function createPiercedHarnessStandoffGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.055, 0);
  s.lineTo(0.055, 0);
  s.lineTo(0.032, 0.28);
  s.lineTo(-0.032, 0.28);
  s.closePath();

  const hole = new THREE.Path();
  hole.absellipse(0, 0.13, 0.018, 0.062, 0, TAU, true, 0);
  s.holes.push(hole);

  const g = new THREE.ExtrudeGeometry(s, {
    depth: 0.038,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.004,
    bevelSegments: 1
  });
  g.translate(0, -0.14, -0.019);
  g.computeVertexNormals();
  return g;
}

/**
 * Figure-8 Double-Loop Stainless Pushrod & Ignition-Wire Guide Clip
 */
export function createFigure8WireClipGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // Big loop grips pushrod tube (r = 0.046), small loop grips braided spark lead (r = 0.024)
  const loop1 = new THREE.TorusGeometry(0.048, 0.007, 8, 18).rotateX(Math.PI * 0.5);
  loop1.translate(0.042, 0, 0);
  const loop2 = new THREE.TorusGeometry(0.026, 0.007, 8, 14).rotateX(Math.PI * 0.5);
  loop2.translate(-0.036, 0, 0);
  const tab = new THREE.BoxGeometry(0.034, 0.022, 0.016);
  const tinyScrew = new THREE.CylinderGeometry(0.009, 0.009, 0.026, 6).rotateX(Math.PI * 0.5);
  parts.push(loop1, loop2, tab, tinyScrew);
  return normalizeForMerge(parts);
}


/**
 * 4-Figure-8 Knuckle-Pin Locking Spider Retainer Plates for Master Connecting Rod Big-End
 */
export function createMasterRodKnuckleLockPlates(
  knuckleCoords: Array<{ x: number; y: number }>
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // Pair adjacent knuckle pins (0-1, 2-3, 4-5, 6-7) with figure-8 retaining keeper tabs + center lock screw!
  for (let p = 0; p < 4; p++) {
    const a = knuckleCoords[p * 2];
    const b = knuckleCoords[p * 2 + 1];
    if (!a || !b) continue;
    const mx = (a.x + b.x) * 0.5;
    const my = (a.y + b.y) * 0.5;
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const ang = Math.atan2(b.y - a.y, b.x - a.x);

    const plateS = makeRoundedRectShape(dist + 0.12, 0.11, 0.052);
    const g = new THREE.ExtrudeGeometry(plateS, {
      depth: 0.016,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.003,
      bevelSegments: 1
    });
    g.rotateZ(ang);
    g.translate(mx, my, 0.198);
    parts.push(g);

    const screw = createSocketCapScrewGeometry(0.022, 0.020).rotateX(Math.PI * 0.5);
    screw.translate(mx, my, 0.214);
    parts.push(screw);
  }
  return normalizeForMerge(parts);
}


// ============================================================================
// 5. Rear Jewel-Box Aerospace Accessories (Magnetos, Stromberg Carb, Gearbox, Mount)
// ============================================================================

/**
 * Bendix-Scintilla SF9RN-8 Nine-Cylinder Aircraft Magneto Sub-Assembly
 * Zero plain boxes: sculpted gothic-arch cast housing, 6 cooling fins, 3-ear slotted timing flange,
 * domed breaker cover with spring-steel wire bail latch, slanted dielectric distributor tower,
 * twin 45° cast-aluminum radio-shielded harness outlet elbows + knurled brass coupling nuts, and Bendix tag!
 */
export function buildDetailedMagnetoGroup(
  mats: EngineMaterialLibrary,
  side: -1 | 1,
  register: (mesh: THREE.Mesh, partId: string) => void
): THREE.Group {
  const mUnit = new THREE.Group();
  mUnit.position.set(side * 0.80, 0.05, -2.12);
  mUnit.rotation.z = -side * 0.16;
  mUnit.rotation.y = -side * 0.09;

  // 1) 3-Ear Slotted Timing-Adjustment Mounting Flange
  const flShape = new THREE.Shape();
  for (let s = 0; s <= 72; s++) {
    const a = (s / 72) * TAU;
    const ear = 0.065 * Math.max(0, Math.cos(a * 3 - Math.PI * 0.5));
    const r = 0.26 + ear;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (s === 0) flShape.moveTo(x, y);
    else flShape.lineTo(x, y);
  }
  flShape.closePath();
  const flGeom = new THREE.ExtrudeGeometry(flShape, {
    depth: 0.048,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 1
  });
  flGeom.translate(0, 0, 0.19);
  const mFlange = new THREE.Mesh(flGeom, mats.machinedAluminum);
  register(mFlange, 'magnetos');
  mUnit.add(mFlange);

  // Front Impulse-Coupling Drive Hub + Splined Drive Pinion Shaft (+Z face, visible when magnetos explode or isolate!)
  const drivePilot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.145, 0.155, 0.08, 24).rotateX(Math.PI * 0.5),
    mats.machinedSteel
  );
  drivePilot.position.z = 0.25;
  const driveGear = new THREE.Mesh(
    createSpurGearGeometry(0.115, 14, 0.065, 0.038, 0),
    mats.chromeSteel
  );
  driveGear.position.z = 0.32;
  const driveNut = new THREE.Mesh(
    createStudNutWasherGeometry(0.034, 0.028).rotateX(Math.PI * 0.5),
    mats.warmBrass
  );
  driveNut.position.z = 0.355;
  for (const dm of [drivePilot, driveGear, driveNut]) {
    register(dm, 'magnetos');
    mUnit.add(dm);
  }

  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * TAU + Math.PI * 0.5;
    const nut = new THREE.Mesh(
      createStudNutWasherGeometry(0.028, 0.026).rotateX(-Math.PI * 0.5),
      mats.chromeSteel
    );
    nut.position.set(Math.cos(a) * 0.285, Math.sin(a) * 0.285, 0.188);
    register(nut, 'magnetos');
    mUnit.add(nut);
  }

  // 2) Sculpted Gothic-Arch Bendix Cast Magneto Housing + 6 Integral Cooling Fins
  const makeArchShape = (scale: number) => {
    const s = new THREE.Shape();
    const w = 0.225 * scale;
    const hBot = -0.22 * scale;
    const hTop = 0.27 * scale;
    s.moveTo(-w, 0.02);
    s.absarc(0, -0.02, w, Math.PI, TAU, false);
    s.lineTo(w, 0.12 * scale);
    s.quadraticCurveTo(w * 0.88, hTop, 0, hTop);
    s.quadraticCurveTo(-w * 0.88, hTop, -w, 0.12 * scale);
    s.closePath();
    void hBot;
    return s;
  };

  const casingParts: THREE.BufferGeometry[] = [];
  const mainBody = new THREE.ExtrudeGeometry(makeArchShape(1.0), {
    depth: 0.40,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.014,
    bevelSegments: 2,
    curveSegments: 20
  });
  mainBody.translate(0, 0, -0.20);
  casingParts.push(mainBody);

  for (let mf = -2; mf <= 2; mf++) {
    const fin = new THREE.ExtrudeGeometry(makeArchShape(1.08), {
      depth: 0.015,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.003,
      bevelSegments: 1,
      curveSegments: 18
    });
    fin.translate(0, 0, mf * 0.068 - 0.0075);
    casingParts.push(fin);
  }
  const mCasing = new THREE.Mesh(normalizeForMerge(casingParts), mats.glossBlackEnamel);
  register(mCasing, 'magnetos');
  mUnit.add(mCasing);

  // 3) Domed Rear Breaker-Point Inspection Cover + Spring-Steel Bail Latch + Brass Vent Plug
  const coverPts = [
    new THREE.Vector2(0.001, -0.34),
    new THREE.Vector2(0.14, -0.33),
    new THREE.Vector2(0.205, -0.28),
    new THREE.Vector2(0.215, -0.20),
    new THREE.Vector2(0.001, -0.20)
  ];
  const breakerCover = new THREE.Mesh(
    new THREE.LatheGeometry(coverPts, 28).rotateX(Math.PI * 0.5),
    mats.machinedAluminum
  );
  register(breakerCover, 'magnetos');
  mUnit.add(breakerCover);

  // Spring-steel wire bail clamp arching across the rear breaker cover
  const bailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.22, 0.0, -0.21),
    new THREE.Vector3(-0.18, -0.02, -0.345),
    new THREE.Vector3(0.0, -0.02, -0.355),
    new THREE.Vector3(0.18, -0.02, -0.345),
    new THREE.Vector3(0.22, 0.0, -0.21)
  ]);
  const bailLatch = new THREE.Mesh(
    new THREE.TubeGeometry(bailCurve, 18, 0.011, 8, false),
    mats.chromeSteel
  );
  const ventPlug = new THREE.Mesh(
    createHexBoltGeometry(0.026, 0.022, 0.034, 0.01).rotateX(-Math.PI * 0.5),
    mats.warmBrass
  );
  ventPlug.position.set(0, -0.11, -0.31);
  register(bailLatch, 'magnetos');
  register(ventPlug, 'magnetos');
  mUnit.add(bailLatch, ventPlug);

  // 4) Sculpted Top Dielectric Distributor Tower + Twin 45° Shielded Harness Outlet Elbows & Knurled Brass Nuts
  const towerShape = makeRoundedRectShape(0.32, 0.24, 0.065);
  const towerGeom = new THREE.ExtrudeGeometry(towerShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.012,
    bevelSegments: 2
  });
  towerGeom.rotateX(-Math.PI * 0.5);
  towerGeom.translate(0, 0.21, 0.01);
  const distTower = new THREE.Mesh(towerGeom, mats.battleshipEnamel);
  register(distTower, 'magnetos');
  mUnit.add(distTower);

  for (const eSide of [-1, 1]) {
    const elbowCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(eSide * 0.085, 0.34, 0.01),
      new THREE.Vector3(eSide * 0.115, 0.43, 0.05),
      new THREE.Vector3(eSide * 0.165, 0.47, 0.14)
    ]);
    const elbowBody = new THREE.Mesh(
      new THREE.TubeGeometry(elbowCurve, 12, 0.044, 14, false),
      mats.machinedAluminum
    );
    const collarNut = new THREE.Mesh(
      new THREE.CylinderGeometry(0.060, 0.060, 0.048, 8),
      mats.warmBrass
    );
    collarNut.position.set(eSide * 0.085, 0.355, 0.01);
    const topNut = new THREE.Mesh(
      new THREE.CylinderGeometry(0.054, 0.054, 0.042, 6).rotateX(Math.PI * 0.35),
      mats.warmBrass
    );
    topNut.position.set(eSide * 0.165, 0.47, 0.14);

    register(elbowBody, 'magnetos');
    register(collarNut, 'magnetos');
    register(topNut, 'magnetos');
    mUnit.add(elbowBody, collarNut, topNut);
  }

  // Engraved Brass Bendix Spec Plate on outer flank
  const plateGeom = new THREE.ExtrudeGeometry(makeRoundedRectShape(0.19, 0.10, 0.016), {
    depth: 0.008,
    bevelEnabled: false
  });
  plateGeom.rotateY(side * Math.PI * 0.5);
  plateGeom.translate(side * 0.232, 0.02, 0);
  const specTag = new THREE.Mesh(plateGeom, mats.warmBrass);
  register(specTag, 'magnetos');
  mUnit.add(specTag);

  return mUnit;
}

/**
 * Bendix-Stromberg NAR-9A Twin-Barrel Updraft Aircraft Carburetor Assembly
 * Zero plain boxes:
 * - Figure-8 Twin-Venturi Die-Cast Throttle Body with external ribs & 4-ear radiused bolting flange + copper gasket
 * - Radiused Cast-Brass Twin-Float Bowl with 6-screw flanged cover, circular fuel sight-glass window, hex strainer & copper tube
 * - Accelerator Pump Plunger Tower & Knurled Altitude Mixture Control Valve
 * - External Throttle Shaft, Pierced Brass Bellcrank, Idle-Stop Spring Screw & Ball-Joint Linkage Rod
 * - Swept Aerodynamic Cast-Aluminum Ram-Air Scoop with Stainless Crisscross Wire-Mesh FOD Intake Grille!
 */
export function buildDetailedCarburetorGroup(
  mats: EngineMaterialLibrary,
  register: (mesh: THREE.Mesh, partId: string) => void
): THREE.Group {
  const carbGroup = new THREE.Group();
  carbGroup.name = 'AircraftCarburetor';
  carbGroup.position.set(0, -1.52, -1.52);

  // 1) 4-Ear Radiused Top Mounting Flange + Copper Gasket + 4 Corner Hex Bolts
  const flShape = makeRoundedRectShape(0.76, 0.56, 0.11);
  for (const bx of [-0.165, 0.165]) {
    const throat = new THREE.Path();
    throat.absarc(bx, 0, 0.142, 0, TAU, true);
    flShape.holes.push(throat);
  }
  const topFlangeG = new THREE.ExtrudeGeometry(flShape, {
    depth: 0.048,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 1,
    curveSegments: 20
  });
  topFlangeG.rotateX(Math.PI * 0.5);
  topFlangeG.translate(0, 0.30, 0);
  const topFlange = new THREE.Mesh(topFlangeG, mats.machinedAluminum);

  const gasketG = new THREE.ExtrudeGeometry(flShape, { depth: 0.014, bevelEnabled: false });
  gasketG.rotateX(Math.PI * 0.5);
  gasketG.translate(0, 0.315, 0);
  const carbGasket = new THREE.Mesh(gasketG, mats.agedCopper);
  register(topFlange, 'carburetor');
  register(carbGasket, 'carburetor');
  carbGroup.add(topFlange, carbGasket);

  // 1B) Cast-Aluminum Oil-Jacketed Updraft Supercharger Induction Elbow ("Hot-Spot" Anti-Icing Adapter)
  // Bridges the carburetor top flange (local y = +0.315) smoothly upward & forward (+Z = +0.34) into the supercharger impeller eye!
  const adapterPadG = new THREE.ExtrudeGeometry(makeRoundedRectShape(0.76, 0.56, 0.11), {
    depth: 0.038,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.005,
    bevelSegments: 1
  });
  adapterPadG.rotateX(Math.PI * 0.5);
  adapterPadG.translate(0, 0.355, 0);

  const elbowRunnerL = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.15, 0.34, 0.0),
      new THREE.Vector3(-0.08, 0.56, 0.08),
      new THREE.Vector3(0.0, 0.78, 0.28)
    ]),
    16,
    0.155,
    18,
    false
  );
  const elbowRunnerR = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.15, 0.34, 0.0),
      new THREE.Vector3(0.08, 0.56, 0.08),
      new THREE.Vector3(0.0, 0.78, 0.28)
    ]),
    16,
    0.155,
    18,
    false
  );
  const hotSpotJacket = new THREE.CylinderGeometry(0.245, 0.265, 0.18, 24);
  hotSpotJacket.rotateX(0.55);
  hotSpotJacket.translate(0, 0.62, 0.14);

  const inductionElbowMesh = new THREE.Mesh(
    normalizeForMerge([adapterPadG, elbowRunnerL, elbowRunnerR, hotSpotJacket]),
    mats.castAluminum
  );
  register(inductionElbowMesh, 'carburetor');
  carbGroup.add(inductionElbowMesh);

  // Warm-Oil Anti-Icing Heating Jacket Copper Feed Line & Brass Banjo Fitting
  const antiIceOilLine = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.25, 0.60, 0.12),
        new THREE.Vector3(-0.34, 0.74, -0.18),
        new THREE.Vector3(-0.22, 0.90, -0.52)
      ]),
      14,
      0.016,
      8,
      false
    ),
    mats.agedCopper
  );
  const antiIceFitting = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.028, 0.052, 6).rotateZ(Math.PI * 0.5),
    mats.warmBrass
  );
  antiIceFitting.position.set(-0.25, 0.60, 0.12);
  register(antiIceOilLine, 'carburetor');
  register(antiIceFitting, 'carburetor');
  carbGroup.add(antiIceOilLine, antiIceFitting);

  for (const [cx, cz] of [
    [-0.30, -0.20],
    [0.30, -0.20],
    [-0.30, 0.20],
    [0.30, 0.20]
  ]) {
    const b = new THREE.Mesh(
      createHexBoltGeometry(0.030, 0.024, 0.040, 0.02).rotateX(Math.PI),
      mats.chromeSteel
    );
    b.position.set(cx, 0.252, cz);
    register(b, 'carburetor');
    carbGroup.add(b);
  }

  // 2) Sculpted Figure-8 Twin-Venturi Throttle Body + Brass Butterfly Plates
  const bodyShape = makeFigure8Shape(0.165, 0.195, 0.148, 72);
  for (const bx of [-0.165, 0.165]) {
    const bore = new THREE.Path();
    bore.absarc(bx, 0, 0.142, 0, TAU, true);
    bodyShape.holes.push(bore);
  }
  const fig8Body = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 0.52,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.010,
    bevelSegments: 2,
    curveSegments: 24
  });
  fig8Body.rotateX(Math.PI * 0.5);
  fig8Body.translate(0, 0.26, 0);

  // Horizontal waist reinforcement collar around throttle shaft zone
  const collarG = new THREE.ExtrudeGeometry(makeFigure8Shape(0.165, 0.212, 0.164, 56), {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 1
  });
  collarG.rotateX(Math.PI * 0.5);
  collarG.translate(0, 0.10, 0);
  const throttleBodyMesh = new THREE.Mesh(
    normalizeForMerge([fig8Body, collarG]),
    mats.darkCastAluminum
  );
  register(throttleBodyMesh, 'carburetor');
  carbGroup.add(throttleBodyMesh);

  const butterflyPlates: THREE.Mesh[] = [];
  for (const bx of [-0.165, 0.165]) {
    const plate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.138, 0.138, 0.015, 22),
      mats.warmBrass
    );
    plate.rotation.x = 0.22;
    plate.position.set(bx, 0.06, 0);
    butterflyPlates.push(plate);
    register(plate, 'carburetor');
    carbGroup.add(plate);

    // Internal Lathe-Turned Hourglass Boost Venturi Throat + Transverse Brass Main Fuel Discharge Nozzle Bar!
    const venturiPts = [
      new THREE.Vector2(0.138, -0.22),
      new THREE.Vector2(0.140, -0.22),
      new THREE.Vector2(0.102, -0.10),
      new THREE.Vector2(0.138, 0.01),
      new THREE.Vector2(0.141, 0.01),
      new THREE.Vector2(0.112, -0.10),
      new THREE.Vector2(0.141, -0.22)
    ];
    const venturi = new THREE.Mesh(new THREE.LatheGeometry(venturiPts, 24), mats.machinedAluminum);
    venturi.position.set(bx, 0.0, 0);
    const nozzleBar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.018, 0.24, 12).rotateZ(Math.PI * 0.5),
      mats.warmBrass
    );
    nozzleBar.position.set(bx, -0.10, 0);
    register(venturi, 'carburetor');
    register(nozzleBar, 'carburetor');
    carbGroup.add(venturi, nozzleBar);
  }

  // 3) Radiused Cast-Brass Twin-Float Chamber + 6-Screw Cover + Sight Glass + Fuel Strainer & Economizer Line
  const bowlShape = makeRoundedRectShape(0.36, 0.44, 0.095);
  const bowlGeom = new THREE.ExtrudeGeometry(bowlShape, {
    depth: 0.39,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.016,
    bevelSegments: 2
  });
  bowlGeom.rotateX(Math.PI * 0.5);
  bowlGeom.translate(0.47, 0.19, 0);
  const floatBowl = new THREE.Mesh(bowlGeom, mats.warmBrass);

  const lidShape = makeRoundedRectShape(0.41, 0.49, 0.105);
  const lidGeom = new THREE.ExtrudeGeometry(lidShape, {
    depth: 0.036,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 1
  });
  lidGeom.rotateX(Math.PI * 0.5);
  lidGeom.translate(0.47, 0.228, 0);
  const floatLid = new THREE.Mesh(lidGeom, mats.machinedAluminum);
  register(floatBowl, 'carburetor');
  register(floatLid, 'carburetor');
  carbGroup.add(floatBowl, floatLid);

  // 6 Perimeter Lid Cap Screws + Altitude Mixture Control Valve Tower on Float Lid
  const lidScrewProto = createSocketCapScrewGeometry(0.018, 0.018);
  for (const [lx, lz] of [
    [0.31, -0.18],
    [0.63, -0.18],
    [0.31, 0.0],
    [0.63, 0.0],
    [0.31, 0.18],
    [0.63, 0.18]
  ]) {
    const sc = new THREE.Mesh(lidScrewProto, mats.chromeSteel);
    sc.position.set(lx, 0.23, lz);
    register(sc, 'carburetor');
    carbGroup.add(sc);
  }

  // Circular Fuel Sight-Glass Bezel & Dark Fuel Window on Rear Face of Float Bowl (-Z)
  const sightBezel = new THREE.Mesh(
    new THREE.TorusGeometry(0.068, 0.014, 10, 22),
    mats.chromeSteel
  );
  sightBezel.position.set(0.49, -0.01, -0.236);
  const sightGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.062, 0.062, 0.012, 20).rotateX(Math.PI * 0.5),
    mats.glossBlackEnamel
  );
  sightGlass.position.set(0.49, -0.01, -0.235);

  // Hex Brass Fuel Strainer Screen Chamber & AN Flared Copper Fuel Inlet Fitting
  const strainerBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.068, 0.15, 6).rotateZ(Math.PI * 0.5),
    mats.warmBrass
  );
  strainerBody.position.set(0.71, -0.08, 0.08);
  const fuelAnNut = new THREE.Mesh(
    new THREE.CylinderGeometry(0.048, 0.048, 0.08, 6).rotateZ(Math.PI * 0.5),
    mats.agedCopper
  );
  fuelAnNut.position.set(0.81, -0.08, 0.08);

  // Copper Balance / Economizer Tube arching from Float Lid into Upper Venturi Body
  const balanceCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.47, 0.24, -0.08),
    new THREE.Vector3(0.36, 0.34, -0.10),
    new THREE.Vector3(0.20, 0.24, -0.14)
  ]);
  const balanceTube = new THREE.Mesh(
    new THREE.TubeGeometry(balanceCurve, 14, 0.018, 8, false),
    mats.agedCopper
  );

  for (const fm of [sightBezel, sightGlass, strainerBody, fuelAnNut, balanceTube]) {
    register(fm, 'carburetor');
    carbGroup.add(fm);
  }

  // 4) Accelerator Pump Plunger Cylinder (-X side) + Throttle Shaft, Pierced Bellcrank & Linkage Tie-Rod
  const pumpPts = [
    new THREE.Vector2(0.001, -0.22),
    new THREE.Vector2(0.064, -0.22),
    new THREE.Vector2(0.076, -0.16),
    new THREE.Vector2(0.076, 0.14),
    new THREE.Vector2(0.092, 0.16),
    new THREE.Vector2(0.092, 0.19),
    new THREE.Vector2(0.036, 0.19),
    new THREE.Vector2(0.036, 0.28),
    new THREE.Vector2(0.001, 0.28)
  ];
  const accelPump = new THREE.Mesh(new THREE.LatheGeometry(pumpPts, 20), mats.warmBrass);
  accelPump.position.set(-0.42, -0.02, -0.06);

  const throttleShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.024, 0.96, 14).rotateZ(Math.PI * 0.5),
    mats.chromeSteel
  );
  throttleShaft.position.set(-0.04, 0.06, -0.18);

  // Pierced Triangular/Teardrop Brass Throttle Bellcrank Lever + Ball-Joint Tie-Rod connecting to Accelerator Pump!
  const crankShape = new THREE.Shape();
  crankShape.moveTo(0, -0.04);
  crankShape.lineTo(0.22, 0.08);
  crankShape.absarc(0.22, 0.11, 0.032, -Math.PI * 0.5, Math.PI * 0.5, false);
  crankShape.lineTo(-0.03, 0.24);
  crankShape.absarc(-0.03, 0.0, 0.044, Math.PI * 0.5, Math.PI * 1.5, false);
  crankShape.closePath();
  const crankHole = new THREE.Path();
  crankHole.absarc(0.07, 0.10, 0.034, 0, TAU, true);
  crankShape.holes.push(crankHole);

  const bellcrankG = new THREE.ExtrudeGeometry(crankShape, {
    depth: 0.026,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 1
  });
  bellcrankG.rotateY(Math.PI * 0.5);
  const bellcrankPivot = new THREE.Group();
  bellcrankPivot.position.set(-0.48, 0.06, -0.18);
  const bellcrank = new THREE.Mesh(bellcrankG, mats.warmBrass);
  bellcrankPivot.add(bellcrank);

  const linkRod = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.LineCurve3(
        new THREE.Vector3(0.01, 0.20, 0.02),
        new THREE.Vector3(0.06, 0.19, 0.12)
      ),
      4,
      0.014,
      8,
      false
    ),
    mats.chromeSteel
  );
  bellcrankPivot.add(linkRod);
  carbGroup.add(bellcrankPivot);

  for (const lm of [accelPump, throttleShaft, bellcrank, linkRod]) {
    register(lm, 'carburetor');
  }
  carbGroup.add(accelPump, throttleShaft);

  // Live throttle butterfly & external bellcrank actuation callback (0 = idle, 1 = wide-open throttle)
  carbGroup.userData.setThrottle = (frac01: number) => {
    const f = THREE.MathUtils.clamp(frac01, 0, 1);
    // 0 -> ~12° nearly closed across throat; 1 -> ~88° edge-on wide-open throttle!
    const flapAngle = THREE.MathUtils.lerp(0.20, 1.52, f);
    for (const bp of butterflyPlates) {
      bp.rotation.x = flapAngle;
    }
    throttleShaft.rotation.x = flapAngle;
    bellcrankPivot.rotation.x = -f * 0.58;
    accelPump.position.y = -0.02 - f * 0.045;
  };

  // 5) Sculpted Swept Cast-Aluminum Lower Ram-Air Intake Scoop + Stainless Wire-Mesh FOD Grille!
  const scoopOuter = makeRoundedRectShape(0.72, 0.44, 0.14);
  const scoopInner = new THREE.Path();
  const hw = 0.31;
  const hh = 0.17;
  scoopInner.moveTo(-hw, -hh);
  scoopInner.lineTo(hw, -hh);
  scoopInner.lineTo(hw, hh);
  scoopInner.lineTo(-hw, hh);
  scoopInner.closePath();
  scoopOuter.holes.push(scoopInner);

  const scoopWall = new THREE.ExtrudeGeometry(scoopOuter, {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.014,
    bevelSegments: 2
  });
  scoopWall.rotateX(Math.PI * 0.5);
  scoopWall.translate(0, -0.25, 0);

  const scoopLipShape = makeRoundedRectShape(0.80, 0.52, 0.15);
  scoopLipShape.holes.push(scoopInner);
  const scoopLip = new THREE.ExtrudeGeometry(scoopLipShape, {
    depth: 0.032,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.005,
    bevelSegments: 1
  });
  scoopLip.rotateX(Math.PI * 0.5);
  scoopLip.translate(0, -0.46, 0);

  const scoopMesh = new THREE.Mesh(normalizeForMerge([scoopWall, scoopLip]), mats.castAluminum);
  register(scoopMesh, 'carburetor');
  carbGroup.add(scoopMesh);

  // Crisscross Stainless Steel FOD Wire-Mesh Screen recessed inside Lower Intake Mouth
  const grilleParts: THREE.BufferGeometry[] = [];
  for (let gx = -5; gx <= 5; gx++) {
    const wire = new THREE.CylinderGeometry(0.007, 0.007, 0.34, 6).rotateX(Math.PI * 0.5);
    wire.translate(gx * 0.056, -0.45, 0);
    grilleParts.push(wire);
  }
  for (let gz = -2; gz <= 2; gz++) {
    const wire = new THREE.CylinderGeometry(0.007, 0.007, 0.62, 6).rotateZ(Math.PI * 0.5);
    wire.translate(0, -0.45, gz * 0.065);
    grilleParts.push(wire);
  }
  const fodGrille = new THREE.Mesh(normalizeForMerge(grilleParts), mats.brushedStainless);
  register(fodGrille, 'carburetor');
  carbGroup.add(fodGrille);

  return carbGroup;
}

/**
 * Rear Magnesium Accessory Gearbox + Eclipse Starter & Solenoid + Ventilated DC Generator
 * + Finned Square Pesco Vacuum Pump + Figure-8 Dual-Stage Gear Oil Pump
 */
export function populateDetailedRearAccessories(
  accGroup: THREE.Group,
  mats: EngineMaterialLibrary,
  register: (mesh: THREE.Mesh, partId: string) => void
): void {
  const boltProto = createHexBoltGeometry(0.024, 0.020, 0.032, 0.01).rotateX(-Math.PI * 0.5);

  // ---- 1) Top Eclipse Direct-Cranking / Inertia Electric Starter + Detailed Piggyback Solenoid ----
  const stX = 0;
  const stY = 0.66;
  const starterFlangeShape = new THREE.Shape();
  for (let s = 0; s <= 64; s++) {
    const a = (s / 64) * TAU;
    const r = 0.35 + 0.018 * Math.cos(a * 8);
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (s === 0) starterFlangeShape.moveTo(x, y);
    else starterFlangeShape.lineTo(x, y);
  }
  starterFlangeShape.closePath();
  const starterFlange = new THREE.Mesh(
    new THREE.ExtrudeGeometry(starterFlangeShape, {
      depth: 0.052,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.006,
      bevelSegments: 1
    }).translate(stX, stY, -2.01),
    mats.machinedAluminum
  );

  // Stepped Planetary Gear Neck + Gloss Black Field Barrel + Longitudinal Stator Ribs
  const stBarrelParts: THREE.BufferGeometry[] = [];
  const stBarrelPts = [
    new THREE.Vector2(0.31, -1.99),
    new THREE.Vector2(0.31, -2.14),
    new THREE.Vector2(0.275, -2.18),
    new THREE.Vector2(0.275, -2.58),
    new THREE.Vector2(0.23, -2.62),
    new THREE.Vector2(0.001, -2.62)
  ];
  stBarrelParts.push(new THREE.LatheGeometry(stBarrelPts, 32).rotateX(Math.PI * 0.5));
  for (let sr = 0; sr < 6; sr++) {
    const a = (sr / 6) * TAU;
    const rib = new THREE.BoxGeometry(0.028, 0.028, 0.16);
    rib.rotateZ(a);
    rib.translate(Math.cos(a) * 0.305, Math.sin(a) * 0.305, -2.08);
    stBarrelParts.push(rib);
  }
  const starterBarrel = new THREE.Mesh(
    normalizeForMerge(stBarrelParts).translate(stX, stY, 0),
    mats.glossBlackEnamel
  );

  // Brushed Stainless Brush-Inspection Band + Toggle Latch + Rear Hand-Crank Hex Drive Cap
  const starterBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.284, 0.284, 0.115, 32).rotateX(Math.PI * 0.5),
    mats.brushedStainless
  );
  starterBand.position.set(stX, stY, -2.47);
  const starterEndBell = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.255, 0.10, 28).rotateX(Math.PI * 0.5),
    mats.machinedAluminum
  );
  starterEndBell.position.set(stX, stY, -2.65);
  const handCrankCap = new THREE.Mesh(
    createHexBoltGeometry(0.068, 0.045, 0.088, 0.02).rotateX(-Math.PI * 0.5),
    mats.warmBrass
  );
  handCrankCap.position.set(stX, stY, -2.70);

  // Piggyback Solenoid with Dual Saddle Straps, Ceramic Insulators, Brass Terminal Studs & Copper Busbar
  const solenoidBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.108, 0.108, 0.34, 24).rotateX(Math.PI * 0.5),
    mats.machinedSteel
  );
  solenoidBody.position.set(stX, 1.03, -2.30);

  const strapParts: THREE.BufferGeometry[] = [];
  for (const sz of [-2.20, -2.40]) {
    const strap = new THREE.TorusGeometry(0.114, 0.011, 8, 22);
    strap.translate(stX, 1.03, sz);
    const legL = new THREE.BoxGeometry(0.022, 0.14, 0.026).translate(-0.11, 0.94, sz);
    const legR = new THREE.BoxGeometry(0.022, 0.14, 0.026).translate(0.11, 0.94, sz);
    strapParts.push(strap, legL, legR);
  }
  const solenoidStraps = new THREE.Mesh(normalizeForMerge(strapParts), mats.brushedStainless);

  for (const tx of [-0.048, 0.048]) {
    const insulator = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.030, 0.035, 14).rotateX(Math.PI * 0.5),
      mats.sparkCeramic
    );
    insulator.position.set(tx, 1.03, -2.485);
    const stud = new THREE.Mesh(
      createStudNutWasherGeometry(0.022, 0.022).rotateX(-Math.PI * 0.5),
      mats.warmBrass
    );
    stud.position.set(tx, 1.03, -2.502);
    register(insulator, 'inertia_starter');
    register(stud, 'inertia_starter');
    accGroup.add(insulator, stud);
  }

  // Heavy Bent Copper Busbar Strap from Solenoid Terminal down into Starter Field Post
  const busCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.048, 1.03, -2.50),
    new THREE.Vector3(0.14, 0.96, -2.48),
    new THREE.Vector3(0.19, 0.84, -2.36)
  ]);
  const copperBus = new THREE.Mesh(
    new THREE.TubeGeometry(busCurve, 12, 0.018, 8, false),
    mats.agedCopper
  );

  for (const sm of [
    starterFlange,
    starterBarrel,
    starterBand,
    starterEndBell,
    handCrankCap,
    solenoidBody,
    solenoidStraps,
    copperBus
  ]) {
    register(sm, 'inertia_starter');
    accGroup.add(sm);
  }
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU;
    const sb = new THREE.Mesh(boltProto, mats.chromeSteel);
    sb.position.set(stX + Math.cos(a) * 0.32, stY + Math.sin(a) * 0.32, -2.012);
    register(sb, 'inertia_starter');
    accGroup.add(sb);
  }

  // ---- 2) Upper-Left Eclipse 28V Ventilated Aircraft DC Generator + 90° AN Cannon Plug ----
  const gx = -0.58;
  const gy = 0.56;
  const genFlange = new THREE.Mesh(
    new THREE.CylinderGeometry(0.245, 0.245, 0.045, 24).rotateX(Math.PI * 0.5),
    mats.machinedAluminum
  );
  genFlange.position.set(gx, gy, -1.97);

  const genParts: THREE.BufferGeometry[] = [];
  genParts.push(new THREE.CylinderGeometry(0.192, 0.192, 0.44, 28).rotateX(Math.PI * 0.5));
  for (let gf = -2; gf <= 2; gf++) {
    genParts.push(
      new THREE.CylinderGeometry(0.208, 0.208, 0.014, 28)
        .rotateX(Math.PI * 0.5)
        .translate(0, 0, gf * 0.062)
    );
  }
  const genBody = new THREE.Mesh(normalizeForMerge(genParts), mats.battleshipEnamel);
  genBody.position.set(gx, gy, -2.21);

  // Internal Copper Commutator Core visible through Slotted Cast End-Bell Windows!
  const commutator = new THREE.Mesh(
    new THREE.CylinderGeometry(0.125, 0.125, 0.10, 20).rotateX(Math.PI * 0.5),
    mats.agedCopper
  );
  commutator.position.set(gx, gy, -2.47);

  // Slotted Cast Aluminum End-Bell Cage (8 radial ribs bridging to rear bearing cap!)
  const bellParts: THREE.BufferGeometry[] = [];
  bellParts.push(
    new THREE.CylinderGeometry(0.115, 0.135, 0.04, 20)
      .rotateX(Math.PI * 0.5)
      .translate(0, 0, -0.055)
  );
  for (let w = 0; w < 8; w++) {
    const a = (w / 8) * TAU;
    const strut = new THREE.BoxGeometry(0.024, 0.036, 0.095);
    strut.rotateZ(a);
    strut.translate(Math.cos(a) * 0.162, Math.sin(a) * 0.162, -0.015);
    bellParts.push(strut);
  }
  const genEndBell = new THREE.Mesh(normalizeForMerge(bellParts), mats.machinedAluminum);
  genEndBell.position.set(gx, gy, -2.46);

  // Side Terminal Junction Box + Knurled 90° Military AN Cannon Plug & Braided Conduit
  const juncBox = new THREE.Mesh(
    new THREE.ExtrudeGeometry(makeRoundedRectShape(0.12, 0.15, 0.025), {
      depth: 0.075,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.005,
      bevelSegments: 1
    }).rotateY(-Math.PI * 0.5),
    mats.glossBlackEnamel
  );
  juncBox.position.set(gx - 0.18, gy + 0.04, -2.22);

  const cannonPlug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.046, 0.09, 14),
    mats.warmBrass
  );
  cannonPlug.position.set(gx - 0.22, gy + 0.13, -2.22);

  for (const gm of [genFlange, genBody, commutator, genEndBell, juncBox, cannonPlug]) {
    register(gm, 'dc_generator');
    accGroup.add(gm);
  }

  // ---- 3) Upper-Right Pesco Finned Square Rotary-Vane Vacuum / Hydraulic Pump ----
  const vx = 0.58;
  const vy = 0.56;
  const vacFlange = new THREE.Mesh(
    new THREE.ExtrudeGeometry(makeRoundedRectShape(0.34, 0.34, 0.065), {
      depth: 0.042,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.005,
      bevelSegments: 1
    }),
    mats.machinedAluminum
  );
  vacFlange.position.set(vx, vy, -1.99);

  // 7-Layer Contoured Rounded-Square Cooling Fin Stack + Core Barrel
  const vacParts: THREE.BufferGeometry[] = [];
  vacParts.push(
    new THREE.CylinderGeometry(0.145, 0.145, 0.30, 20)
      .rotateX(Math.PI * 0.5)
      .translate(0, 0, -0.15)
  );
  const sqFinShape = makeRoundedRectShape(0.31, 0.31, 0.075);
  for (let vf = 0; vf < 7; vf++) {
    const fg = new THREE.ExtrudeGeometry(sqFinShape, {
      depth: 0.014,
      bevelEnabled: true,
      bevelThickness: 0.002,
      bevelSize: 0.002,
      bevelSegments: 1
    });
    fg.translate(0, 0, -0.03 - vf * 0.038);
    vacParts.push(fg);
  }
  const vacBody = new THREE.Mesh(normalizeForMerge(vacParts), mats.darkCastAluminum);
  vacBody.position.set(vx, vy, -1.99);

  const vacRearPlate = new THREE.Mesh(
    new THREE.ExtrudeGeometry(makeRoundedRectShape(0.29, 0.29, 0.065), {
      depth: 0.032,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.005,
      bevelSegments: 1
    }),
    mats.machinedAluminum
  );
  vacRearPlate.position.set(vx, vy, -2.32);

  for (const [cx, cy] of [
    [-0.105, -0.105],
    [0.105, -0.105],
    [-0.105, 0.105],
    [0.105, 0.105]
  ]) {
    const sc = new THREE.Mesh(
      createSocketCapScrewGeometry(0.018, 0.018).rotateX(-Math.PI * 0.5),
      mats.chromeSteel
    );
    sc.position.set(vx + cx, vy + cy, -2.322);
    register(sc, 'vacuum_pump');
    accGroup.add(sc);
  }

  // Dual 90° Brass AN Flared Suction/Discharge Fittings
  for (const sideS of [-1, 1]) {
    const fitCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(vx + sideS * 0.08, vy + 0.15, -2.14),
      new THREE.Vector3(vx + sideS * 0.09, vy + 0.24, -2.14),
      new THREE.Vector3(vx + sideS * 0.16, vy + 0.27, -2.08)
    ]);
    const anElbow = new THREE.Mesh(
      new THREE.TubeGeometry(fitCurve, 10, 0.028, 8, false),
      mats.warmBrass
    );
    const hexBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.044, 0.044, 0.045, 6),
      mats.warmBrass
    );
    hexBase.position.set(vx + sideS * 0.08, vy + 0.17, -2.14);
    register(anElbow, 'vacuum_pump');
    register(hexBase, 'vacuum_pump');
    accGroup.add(anElbow, hexBase);
  }

  register(vacFlange, 'vacuum_pump');
  register(vacBody, 'vacuum_pump');
  register(vacRearPlate, 'vacuum_pump');
  accGroup.add(vacFlange, vacBody, vacRearPlate);

  // ---- 4) Lower Figure-8 Dual-Stage Dry-Sump Gear Oil Pump & Ribbed Brass Filter Canister ----
  const py = -0.58;
  const pumpShape = makeFigure8Shape(0.145, 0.185, 0.145, 64);
  const pumpBody = new THREE.Mesh(
    new THREE.ExtrudeGeometry(pumpShape, {
      depth: 0.26,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.012,
      bevelSegments: 2
    }).translate(0, py, -2.24),
    mats.darkCastAluminum
  );

  const pumpCover = new THREE.Mesh(
    new THREE.ExtrudeGeometry(makeFigure8Shape(0.145, 0.198, 0.156, 64), {
      depth: 0.036,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.006,
      bevelSegments: 1
    }).translate(0, py, -2.28),
    mats.machinedAluminum
  );

  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU;
    const bx = Math.cos(a) * 0.27;
    const by = py + Math.sin(a) * 0.15;
    const pb = new THREE.Mesh(boltProto, mats.chromeSteel);
    pb.position.set(bx, by, -2.282);
    register(pb, 'oil_pump');
    accGroup.add(pb);
  }

  // Acorn Brass Oil-Pressure Relief Dome + Ribbed Brass Oil Strainer Canister
  const reliefPts = [
    new THREE.Vector2(0.001, -0.15),
    new THREE.Vector2(0.048, -0.14),
    new THREE.Vector2(0.056, -0.09),
    new THREE.Vector2(0.056, 0.0),
    new THREE.Vector2(0.001, 0.0)
  ];
  const reliefAcorn = new THREE.Mesh(
    new THREE.LatheGeometry(reliefPts, 18).rotateX(Math.PI * 0.5),
    mats.warmBrass
  );
  reliefAcorn.position.set(-0.145, py, -2.28);

  const filterPts = [
    new THREE.Vector2(0.001, -0.20),
    new THREE.Vector2(0.048, -0.20),
    new THREE.Vector2(0.048, -0.17),
    new THREE.Vector2(0.125, -0.16),
    new THREE.Vector2(0.134, -0.12),
    new THREE.Vector2(0.124, -0.08),
    new THREE.Vector2(0.134, -0.04),
    new THREE.Vector2(0.124, 0.0),
    new THREE.Vector2(0.134, 0.04),
    new THREE.Vector2(0.124, 0.08),
    new THREE.Vector2(0.142, 0.14),
    new THREE.Vector2(0.142, 0.18),
    new THREE.Vector2(0.001, 0.18)
  ];
  const filterCan = new THREE.Mesh(new THREE.LatheGeometry(filterPts, 24), mats.warmBrass);
  filterCan.position.set(0.39, -0.62, -2.12);

  for (const pm of [pumpBody, pumpCover, reliefAcorn, filterCan]) {
    register(pm, 'oil_pump');
    accGroup.add(pm);
  }
}

/**
 * Pierced Triangular Steel Space-Frame Gusset Plate (with circular lightening hole!)
 */
export function createPiercedMountGussetGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(0, -0.22);
  s.lineTo(0.24, -0.04);
  s.quadraticCurveTo(0.08, 0.02, 0, 0);
  s.closePath();

  const hole = new THREE.Path();
  hole.absarc(0.078, -0.088, 0.036, 0, TAU, true);
  s.holes.push(hole);

  const g = new THREE.ExtrudeGeometry(s, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.003,
    bevelSegments: 1
  });
  g.rotateY(Math.PI * 0.5);
  g.translate(-0.011, 0, 0);
  g.computeVertexNormals();
  return g;
}

/**
 * Machined Forged-Steel Firewall Clevis Fork Attachment Lug
 */
export function createFirewallClevisLugGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const baseCollar = new THREE.CylinderGeometry(0.125, 0.145, 0.10, 20).rotateX(Math.PI * 0.5);
  baseCollar.translate(0, 0, 0.06);
  parts.push(baseCollar);

  // Twin parallel clevis fork ears projecting rearward (-Z) with cross-bolt eye!
  const earShape = new THREE.Shape();
  earShape.moveTo(-0.095, 0.02);
  earShape.lineTo(-0.095, -0.10);
  earShape.absarc(0, -0.10, 0.095, Math.PI, TAU, false);
  earShape.lineTo(0.095, 0.02);
  earShape.closePath();
  const pinBore = new THREE.Path();
  pinBore.absarc(0, -0.10, 0.042, 0, TAU, true);
  earShape.holes.push(pinBore);

  for (const xSide of [-1, 1]) {
    const ear = new THREE.ExtrudeGeometry(earShape, {
      depth: 0.036,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.005,
      bevelSegments: 1
    });
    ear.rotateX(Math.PI * 0.5);
    ear.rotateZ(Math.PI * 0.5);
    ear.translate(xSide * 0.062 + 0.018, 0, 0);
    parts.push(ear);
  }

  return normalizeForMerge(parts);
}



// ============================================================================
// 6. v5 Additional Museum-Grade Mechanical Refinements
//    (Propeller Hub Spider, Corrugated Exhaust Bellows, Louvered Tailpipe Shroud,
//     3D-Threaded Cylinder Shrink-Band)
// ============================================================================

/**
 * Forged Hamilton-Standard Style Propeller Hub Mounting Spider Flange:
 * - Scalloped 8-lug rear flange + 8-ribbed conical forged hub spider + split-cone centering collar
 * - 8 safety-wired chrome retaining bolts!
 */
export function createDetailedPropellerHubFlangeParts(): {
  forgedHub: THREE.BufferGeometry;
  chromeBoltsAndWire: THREE.BufferGeometry;
  brassCones: THREE.BufferGeometry;
} {
  const hubParts: THREE.BufferGeometry[] = [];
  const chromeParts: THREE.BufferGeometry[] = [];
  const brassParts: THREE.BufferGeometry[] = [];

  const flShape = new THREE.Shape();
  const flSegs = 96;
  for (let i = 0; i <= flSegs; i++) {
    const a = (i / flSegs) * TAU;
    const lugSwell = 0.048 * Math.cos(a * 8);
    const rad = 0.66 + lugSwell;
    const x = Math.cos(a) * rad;
    const y = Math.sin(a) * rad;
    if (i === 0) flShape.moveTo(x, y);
    else flShape.lineTo(x, y);
  }
  flShape.closePath();

  const flHole = new THREE.Path();
  flHole.absarc(0, 0, 0.30, 0, TAU, true);
  flShape.holes.push(flHole);

  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) / 8) * TAU;
    const lh = new THREE.Path();
    lh.absarc(Math.cos(a) * 0.48, Math.sin(a) * 0.48, 0.048, 0, TAU, true);
    flShape.holes.push(lh);
  }

  const flGeom = new THREE.ExtrudeGeometry(flShape, {
    depth: 0.074,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.010,
    bevelSegments: 2
  });
  flGeom.translate(0, 0, -0.037);
  hubParts.push(flGeom);

  const hubBarrelPts = [
    new THREE.Vector2(0.30, -0.06),
    new THREE.Vector2(0.41, -0.06),
    new THREE.Vector2(0.41, 0.04),
    new THREE.Vector2(0.365, 0.14),
    new THREE.Vector2(0.365, 0.22),
    new THREE.Vector2(0.30, 0.22),
    new THREE.Vector2(0.30, -0.06)
  ];
  const barrel = new THREE.LatheGeometry(hubBarrelPts, 48).rotateX(Math.PI * 0.5);
  hubParts.push(barrel);

  // Internal 20-Tooth Broached Mating Spline Ring inside Propeller Hub Bore (visible when exploded/isolated!)
  const internalSplines = createSplinedShaftGeometry(0.304, 0.284, 0.270, 20, 0.24);
  internalSplines.translate(0, 0, -0.04);
  hubParts.push(internalSplines);

  // Contoured Forged S-Tapered Aerodynamic Spider Gussets + 8 Rear Hardened Drive Bushings!
  const gussetProf = new THREE.Shape();
  gussetProf.moveTo(0.35, -0.01);
  gussetProf.lineTo(0.62, -0.01);
  gussetProf.lineTo(0.58, 0.055);
  gussetProf.quadraticCurveTo(0.44, 0.095, 0.365, 0.19);
  gussetProf.lineTo(0.35, 0.19);
  gussetProf.closePath();
  const gussetProto = new THREE.ExtrudeGeometry(gussetProf, {
    depth: 0.032,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.004,
    bevelSegments: 1
  });
  const gpPos = gussetProto.attributes.position;
  for (let v = 0; v < gpPos.count; v++) {
    const rv = gpPos.getX(v);
    const zv = gpPos.getY(v);
    const tv = gpPos.getZ(v) - 0.016;
    gpPos.setXYZ(v, tv, rv, zv);
  }
  gussetProto.computeVertexNormals();

  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU;
    const holder = new THREE.Matrix4().makeRotationZ(a);
    const rib = gussetProto.clone().applyMatrix4(holder);
    setGeometryCavity(rib, 0.26);
    hubParts.push(rib);

    const lug = createStudNutWasherGeometry(0.045, 0.042).rotateX(Math.PI * 0.5);
    lug.translate(Math.cos(a) * 0.535, Math.sin(a) * 0.535, 0.038);
    chromeParts.push(lug);

    // Rear Hardened Drive Bushing Sleeve projecting behind flange face
    const driveBush = new THREE.CylinderGeometry(0.048, 0.048, 0.075, 16).rotateX(Math.PI * 0.5);
    driveBush.translate(Math.cos(a) * 0.535, Math.sin(a) * 0.535, -0.068);
    chromeParts.push(driveBush);
  }
  gussetProto.dispose();

  const wireRing = new THREE.TorusGeometry(0.535, 0.006, 6, 48);
  wireRing.translate(0, 0, 0.072);
  chromeParts.push(wireRing);

  // Two-Piece Split Bronze Front Centering Cone (with authentic 2-half split slots!)
  const conePts = [
    new THREE.Vector2(0.298, 0.16),
    new THREE.Vector2(0.352, 0.23),
    new THREE.Vector2(0.318, 0.245),
    new THREE.Vector2(0.298, 0.22)
  ];
  for (const halfIdx of [0, 1]) {
    const halfCone = new THREE.LatheGeometry(
      conePts,
      20,
      halfIdx * Math.PI + 0.06,
      Math.PI - 0.12
    ).rotateX(Math.PI * 0.5);
    brassParts.push(halfCone);
  }

  return {
    forgedHub: normalizeForMerge(hubParts),
    chromeBoltsAndWire: normalizeForMerge(chromeParts),
    brassCones: normalizeForMerge(brassParts)
  };
}

/**
 * Multi-Rib Corrugated Stainless Thermal-Expansion Bellows Joint for Exhaust Collector Ring
 */
export function createExhaustBellowsJointGeometry(localTubeR: number): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [new THREE.Vector2(localTubeR + 0.004, -0.095)];
  const ribs = 4;
  for (let i = 0; i < ribs; i++) {
    const y0 = -0.08 + (i / ribs) * 0.16;
    const ym = y0 + 0.02;
    const y1 = y0 + 0.04;
    pts.push(new THREE.Vector2(localTubeR + 0.006, y0));
    pts.push(new THREE.Vector2(localTubeR + 0.032, ym));
    pts.push(new THREE.Vector2(localTubeR + 0.006, y1));
  }
  pts.push(new THREE.Vector2(localTubeR + 0.004, 0.095));

  const bellows = new THREE.LatheGeometry(pts, 28);
  const pos = bellows.attributes.position;
  const cav = new Float32Array(pos.count);
  for (let v = 0; v < pos.count; v++) {
    const r = Math.hypot(pos.getX(v), pos.getZ(v));
    cav[v] = r < localTubeR + 0.015 ? 0.58 : 0.08;
  }
  bellows.setAttribute('aCavityDeficit', new THREE.BufferAttribute(cav, 1));
  bellows.computeVertexNormals();
  return bellows;
}

/**
 * Perforated / Slotted Double-Wall Stainless Cabin-Heater & Exhaust Tailpipe Muff Shroud
 */
export function createPerforatedTailpipeShroudGeometry(
  radius = 0.302,
  length = 0.52
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  const colSegs = 12;
  for (let c = 0; c < colSegs; c++) {
    const a0 = (c / colSegs) * TAU + 0.035;
    const a1 = ((c + 1) / colSegs) * TAU - 0.035;
    const arcS = new THREE.Shape();
    arcS.absarc(0, 0, radius + 0.010, a0, a1, false);
    arcS.absarc(0, 0, radius, a1, a0, true);
    arcS.closePath();

    const stave = new THREE.ExtrudeGeometry(arcS, {
      depth: length,
      bevelEnabled: false,
      curveSegments: 4
    });
    stave.rotateX(Math.PI * 0.5);
    stave.translate(0, length * 0.5, 0);
    parts.push(stave);
  }

  for (const yPos of [-length * 0.46, 0, length * 0.46]) {
    const band = createTBoltBandClampGeometry(radius + 0.008).rotateX(Math.PI * 0.5);
    band.translate(0, yPos, 0);
    parts.push(band);
  }

  const ductStub = new THREE.CylinderGeometry(0.068, 0.076, 0.14, 16).rotateZ(-Math.PI * 0.38);
  ductStub.translate(radius + 0.05, 0.08, 0);
  parts.push(ductStub);

  return normalizeForMerge(parts);
}

/**
 * Precision Cylinder Barrel with 3D External Head Shrink-Fit Buttress Threads,
 * Honed Chamfered Crankcase Spigot Skirt, O-Ring Seal Groove, and 8 Drilled Hold-Down Stud Holes!
 */
export function createDetailedCylinderBarrelGeometry(): THREE.BufferGeometry {
  const linerPts: THREE.Vector2[] = [
    new THREE.Vector2(0.62, 1.63),
    new THREE.Vector2(0.648, 1.60),
    new THREE.Vector2(0.680, 1.64),
    new THREE.Vector2(0.680, 1.91),
    new THREE.Vector2(0.666, 1.92), // Lower crankcase Viton O-ring seal groove!
    new THREE.Vector2(0.666, 1.945),
    new THREE.Vector2(0.696, 1.96),
    new THREE.Vector2(0.678, 1.98),
    new THREE.Vector2(0.696, 2.00),
    new THREE.Vector2(0.688, 2.13),
    new THREE.Vector2(0.688, 3.68)
  ];
  for (let th = 0; th < 7; th++) {
    const y0 = 3.68 + th * 0.0185;
    linerPts.push(new THREE.Vector2(0.706, y0 + 0.009));
    linerPts.push(new THREE.Vector2(0.686, y0 + 0.018));
  }
  linerPts.push(new THREE.Vector2(0.62, 3.81), new THREE.Vector2(0.62, 1.63));

  const liner = new THREE.LatheGeometry(linerPts, 60);
  liner.computeVertexNormals();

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

  const hw = 0.82;
  const hd = 0.56;
  const flShape = makeRoundedRectShape(hw * 2, hd * 2, 0.14);
  const hole = new THREE.Path();
  hole.absarc(0, 0, 0.685, 0, TAU, true);
  flShape.holes.push(hole);

  // 8 Genuine Drilled Stud Through-Holes in the Forged Steel Cylinder Base Flange!
  for (const [sx, sz] of baseStudOffsets) {
    const sh = new THREE.Path();
    sh.absarc(sx, sz, 0.033, 0, TAU, true);
    flShape.holes.push(sh);
  }

  const flange = new THREE.ExtrudeGeometry(flShape, {
    depth: 0.085,
    bevelEnabled: true,
    bevelThickness: 0.010,
    bevelSize: 0.010,
    bevelSegments: 2,
    curveSegments: 24
  });
  flange.rotateX(Math.PI * 0.5);
  flange.translate(0, 2.065, 0);

  const parts: THREE.BufferGeometry[] = [liner, flange];

  // Spot-faced annular washer bosses with matching central stud holes!
  const padS = new THREE.Shape();
  padS.absarc(0, 0, 0.072, 0, TAU, false);
  const padBore = new THREE.Path();
  padBore.absarc(0, 0, 0.033, 0, TAU, true);
  padS.holes.push(padBore);
  const padProto = new THREE.ExtrudeGeometry(padS, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.003,
    bevelSegments: 1,
    curveSegments: 16
  });
  padProto.rotateX(Math.PI * 0.5);

  for (const [sx, sz] of baseStudOffsets) {
    const pad = padProto.clone().translate(sx, 2.088, sz);
    parts.push(pad);
  }
  padProto.dispose();

  return normalizeForMerge(parts);
}

// ============================================================================
// 7. v7 Ultra-Precision CAD Sub-Assemblies (C-Clip Circlips, Stepped/Napier Rings,
//    Grooved Master-Rod Bearing Shell, 15-Vane Supercharger Diffuser Stator,
//    Complete Multi-Shaft Rear Accessory Gear Train, Beaded Port Copper Gaskets)
// ============================================================================

/**
 * Internal Spring-Steel C-Shaped Snap-Ring Circlip with Twin Plier-Lug Eyes (XY plane)
 */
export function createSnapRingCirclipGeometry(outerR = 0.075): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const gap = 0.34;
  s.absarc(0, 0, outerR, gap, TAU - gap, false);

  // Twin inward plier-lug ears at the open ends of the C-clip!
  const aEnd = TAU - gap;
  const aStart = gap;
  const lugR = outerR - 0.024;
  s.lineTo(Math.cos(aEnd - 0.10) * lugR, Math.sin(aEnd - 0.10) * lugR);
  s.absarc(0, 0, outerR - 0.013, aEnd - 0.16, aStart + 0.16, true);
  s.lineTo(Math.cos(aStart + 0.10) * lugR, Math.sin(aStart + 0.10) * lugR);
  s.closePath();

  for (const earAng of [aStart + 0.07, aEnd - 0.07]) {
    const ph = new THREE.Path();
    ph.absarc(
      Math.cos(earAng) * (outerR - 0.013),
      Math.sin(earAng) * (outerR - 0.013),
      0.0045,
      0,
      TAU,
      true
    );
    s.holes.push(ph);
  }

  const g = new THREE.ExtrudeGeometry(s, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.0015,
    bevelSize: 0.0015,
    bevelSegments: 1,
    curveSegments: 24
  });
  g.translate(0, 0, -0.006);
  g.computeVertexNormals();
  return g;
}

/**
 * Stepped Lap-Joint & Napier Scraper Aerospace Piston Compression Ring
 */
export function createSteppedCompressionRingGeometry(
  outerR = 0.617,
  innerR = 0.579,
  height = 0.024,
  gapRad = 0.055,
  isNapierScraper = false
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const halfH = height * 0.5;

  // Main split ring body with inner torsion chamfer
  const mainS = new THREE.Shape();
  mainS.absarc(0, 0, isNapierScraper ? outerR - 0.005 : outerR, gapRad, TAU - gapRad, false);
  mainS.absarc(0, 0, innerR, TAU - gapRad, gapRad, true);
  mainS.closePath();

  const upperG = new THREE.ExtrudeGeometry(mainS, {
    depth: isNapierScraper ? height * 0.58 : height,
    bevelEnabled: true,
    bevelThickness: 0.002,
    bevelSize: 0.002,
    bevelSegments: 1,
    curveSegments: 48
  });
  upperG.rotateX(Math.PI * 0.5);
  upperG.translate(0, halfH, 0);
  parts.push(upperG);

  if (isNapierScraper) {
    // Sharp lower Napier oil-scraping hook lip protruding to full outerR!
    const hookS = new THREE.Shape();
    hookS.absarc(0, 0, outerR, gapRad, TAU - gapRad, false);
    hookS.absarc(0, 0, innerR + 0.012, TAU - gapRad, gapRad, true);
    hookS.closePath();
    const hookG = new THREE.ExtrudeGeometry(hookS, {
      depth: height * 0.42,
      bevelEnabled: false,
      curveSegments: 48
    });
    hookG.rotateX(Math.PI * 0.5);
    hookG.translate(0, -height * 0.08, 0);
    parts.push(hookG);
  } else {
    // Interlocking stepped lap-joint tongues sealing the ring end gap!
    const tongue1 = new THREE.Shape();
    tongue1.absarc(0, 0, outerR, 0.005, gapRad + 0.01, false);
    tongue1.absarc(0, 0, innerR, gapRad + 0.01, 0.005, true);
    tongue1.closePath();
    const tg1 = new THREE.ExtrudeGeometry(tongue1, { depth: halfH * 0.92, bevelEnabled: false, curveSegments: 6 });
    tg1.rotateX(Math.PI * 0.5);
    tg1.translate(0, halfH, 0);

    const tongue2 = new THREE.Shape();
    tongue2.absarc(0, 0, outerR, TAU - gapRad - 0.01, TAU - 0.005, false);
    tongue2.absarc(0, 0, innerR, TAU - 0.005, TAU - gapRad - 0.01, true);
    tongue2.closePath();
    const tg2 = new THREE.ExtrudeGeometry(tongue2, { depth: halfH * 0.92, bevelEnabled: false, curveSegments: 6 });
    tg2.rotateX(Math.PI * 0.5);
    tg2.translate(0, 0, 0);
    parts.push(tg1, tg2);
  }

  return normalizeForMerge(parts);
}

/**
 * Steel-Backed Lead-Bronze / Silver Master-Rod Crankpin Sleeve Bearing Shell
 * with Internal Oil-Distribution Annulus & 8 Radial Knuckle-Pin Lubrication Ports!
 */
export function createGroovedMasterBearingShellGeometry(
  rOut = 0.298,
  rIn = 0.281,
  length = 0.43
): THREE.BufferGeometry {
  const halfL = length * 0.5;
  const pts = [
    new THREE.Vector2(rIn, -halfL),
    new THREE.Vector2(rOut + 0.016, -halfL),
    new THREE.Vector2(rOut + 0.016, -halfL + 0.022),
    new THREE.Vector2(rOut, -halfL + 0.024),
    new THREE.Vector2(rOut, halfL - 0.024),
    new THREE.Vector2(rOut + 0.016, halfL - 0.022),
    new THREE.Vector2(rOut + 0.016, halfL),
    new THREE.Vector2(rIn, halfL),
    new THREE.Vector2(rIn, 0.045),
    new THREE.Vector2(rIn + 0.008, 0.036), // Internal oil distribution groove!
    new THREE.Vector2(rIn + 0.008, -0.036),
    new THREE.Vector2(rIn, -0.045),
    new THREE.Vector2(rIn, -halfL)
  ];
  const shell = new THREE.LatheGeometry(pts, 44).rotateX(Math.PI * 0.5);
  const parts: THREE.BufferGeometry[] = [shell];

  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU;
    const port = new THREE.CylinderGeometry(0.016, 0.016, 0.024, 10);
    port.rotateZ(a + Math.PI * 0.5);
    port.translate(Math.cos(a) * ((rIn + rOut) * 0.5), Math.sin(a) * ((rIn + rOut) * 0.5), 0);
    setGeometryCavity(port, 0.85);
    parts.push(port);
  }
  return normalizeForMerge(parts);
}

/**
 * 15-Vane Stationary Aerodynamic Supercharger Diffuser Stator Ring
 * Surrounds the 5-Axis Centrifugal Impeller (R = 1.39 .. 1.82) inside the Rear Blower Scroll!
 */
export function createSuperchargerDiffuserVanesGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const rInner = 1.40;
  const rOuter = 1.81;

  // Slotted annular diffuser carrier shroud ring
  const ringS = new THREE.Shape();
  ringS.absarc(0, 0, rOuter + 0.02, 0, TAU, false);
  const ringBore = new THREE.Path();
  ringBore.absarc(0, 0, rInner - 0.015, 0, TAU, true);
  ringS.holes.push(ringBore);
  const shroud = new THREE.ExtrudeGeometry(ringS, {
    depth: 0.024,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 1,
    curveSegments: 64
  });
  shroud.translate(0, 0, -0.095);
  setGeometryCavity(shroud, 0.36);
  parts.push(shroud);

  // 15 Curved Cambered Airfoil Diffuser Stator Vanes converting impeller kinetic energy into boost pressure!
  const vaneCount = 15;
  const vaneProf = new THREE.Shape();
  const segs = 10;
  for (let s = 0; s <= segs; s++) {
    const u = s / segs;
    const r = THREE.MathUtils.lerp(rInner, rOuter, u);
    const sweep = 0.36 * Math.pow(u, 0.85);
    const halfT = (0.010 + 0.012 * Math.sin(u * Math.PI)) / r;
    const x = Math.cos(sweep + halfT) * r;
    const y = Math.sin(sweep + halfT) * r;
    if (s === 0) vaneProf.moveTo(x, y);
    else vaneProf.lineTo(x, y);
  }
  for (let s = segs; s >= 0; s--) {
    const u = s / segs;
    const r = THREE.MathUtils.lerp(rInner, rOuter, u);
    const sweep = 0.36 * Math.pow(u, 0.85);
    const halfT = (0.010 + 0.012 * Math.sin(u * Math.PI)) / r;
    vaneProf.lineTo(Math.cos(sweep - halfT) * r, Math.sin(sweep - halfT) * r);
  }
  vaneProf.closePath();

  const vaneProto = new THREE.ExtrudeGeometry(vaneProf, {
    depth: 0.135,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.003,
    bevelSegments: 1
  });
  vaneProto.translate(0, 0, -0.072);

  for (let k = 0; k < vaneCount; k++) {
    const a = (k / vaneCount) * TAU;
    const v = vaneProto.clone().applyMatrix4(new THREE.Matrix4().makeRotationZ(a));
    setGeometryCavity(v, 0.30);
    parts.push(v);
  }
  vaneProto.dispose();

  return normalizeForMerge(parts);
}

/**
 * Complete Internal Rear Accessory Gearbox Multi-Shaft Drive Train:
 * - High-speed 7:1 supercharger blower step-up compound cluster gear & bronze layshaft bearings
 * - Left & Right Bendix magneto drive timing gears
 * - Top Eclipse starter 3-tooth ratcheting claw-dog jaw clutch & spur gear
 * - Lower dual-stage oil-pump, DC generator & Pesco vacuum-pump drive idler gears
 */
export function createRearAccessoryGearTrainGeometries(): {
  steelGears: THREE.BufferGeometry;
  bronzeBearings: THREE.BufferGeometry;
} {
  const gearParts: THREE.BufferGeometry[] = [];
  const bronzeParts: THREE.BufferGeometry[] = [];

  // 1) Supercharger Step-Up Layshaft Cluster (at x = -0.34, y = -0.34, z = -1.46..-1.62)
  const blowerBig = createSpurGearGeometry(0.32, 24, 0.085, 0.075, 6);
  blowerBig.translate(-0.34, -0.34, -1.44);
  const blowerPinion = createSpurGearGeometry(0.16, 12, 0.095, 0.065, 0);
  blowerPinion.translate(-0.34, -0.34, -1.56);
  gearParts.push(blowerBig, blowerPinion);

  const layBush = new THREE.CylinderGeometry(0.082, 0.082, 0.28, 18).rotateX(Math.PI * 0.5);
  layBush.translate(-0.34, -0.34, -1.50);
  bronzeParts.push(layBush);

  // 2) Central Accessory Drive Spring-Cushioned Tail Hub & Starter Jaw-Clutch Dog (at 0, 0, -1.66)
  const centerTailGear = createSpurGearGeometry(0.36, 22, 0.09, 0.14, 5);
  centerTailGear.translate(0, 0, -1.66);
  gearParts.push(centerTailGear);

  // 3) Top Starter Drive Gear + Ratcheting 6-Tooth Starter Jaw Clutch (at 0, 0.66, -1.78)
  const starterGear = createSpurGearGeometry(0.31, 20, 0.085, 0.09, 5);
  starterGear.translate(0, 0.66, -1.74);
  gearParts.push(starterGear);
  for (let j = 0; j < 6; j++) {
    const a = (j / 6) * TAU;
    const jaw = new THREE.BoxGeometry(0.036, 0.052, 0.055);
    jaw.rotateZ(a);
    jaw.translate(Math.cos(a) * 0.13, 0.66 + Math.sin(a) * 0.13, -1.81);
    gearParts.push(jaw);
  }

  // 4) Left & Right Magneto Timing Drive Gears (matching magneto mounts at x = ±0.76, y = 0.05, z = -1.76)
  for (const side of [-1, 1]) {
    const magIdler = createSpurGearGeometry(0.24, 18, 0.075, 0.065, 4);
    magIdler.translate(side * 0.52, 0.03, -1.68);
    const magDrive = createSpurGearGeometry(0.21, 16, 0.08, 0.06, 0);
    magDrive.translate(side * 0.78, 0.05, -1.80);
    gearParts.push(magIdler, magDrive);

    const mb = new THREE.CylinderGeometry(0.072, 0.072, 0.18, 16).rotateX(Math.PI * 0.5);
    mb.translate(side * 0.52, 0.03, -1.68);
    bronzeParts.push(mb);
  }

  // 5) Generator (-0.58, 0.56), Vacuum Pump (+0.58, 0.56) & Lower Dual-Stage Gear Oil Pump (0, -0.58) Drive Pinions
  const genPinion = createSpurGearGeometry(0.18, 14, 0.075, 0.055, 0);
  genPinion.translate(-0.58, 0.56, -1.80);
  const vacPinion = createSpurGearGeometry(0.18, 14, 0.075, 0.055, 0);
  vacPinion.translate(0.58, 0.56, -1.80);
  // Twin meshing oil-pump gears inside the figure-8 lower oil pump!
  const oilGearL = createSpurGearGeometry(0.135, 11, 0.16, 0.042, 0);
  oilGearL.translate(-0.14, -0.58, -2.10);
  const oilGearR = createSpurGearGeometry(0.135, 11, 0.16, 0.042, 0);
  oilGearR.rotateZ(Math.PI / 11);
  oilGearR.translate(0.14, -0.58, -2.10);
  gearParts.push(genPinion, vacPinion, oilGearL, oilGearR);

  for (const [bx, by, bz] of [
    [-0.58, 0.56, -1.84],
    [0.58, 0.56, -1.84],
    [-0.14, -0.58, -2.10],
    [0.14, -0.58, -2.10]
  ]) {
    const pb = new THREE.CylinderGeometry(0.056, 0.056, 0.19, 14).rotateX(Math.PI * 0.5);
    pb.translate(bx, by, bz);
    bronzeParts.push(pb);
  }

  return {
    steelGears: normalizeForMerge(gearParts),
    bronzeBearings: normalizeForMerge(bronzeParts)
  };
}

/**
 * Beaded 2-Hole Copper-Clad Oval Intake/Exhaust Port Flange Gasket
 */
export function createPortCopperGasketGeometry(
  pipeRadius = 0.17,
  width = 0.56,
  height = 0.35
): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const hw = width * 0.505;
  const hh = height * 0.505;
  s.moveTo(0, hh);
  s.quadraticCurveTo(hw * 0.85, hh * 0.9, hw, 0);
  s.quadraticCurveTo(hw * 0.85, -hh * 0.9, 0, -hh);
  s.quadraticCurveTo(-hw * 0.85, -hh * 0.9, -hw, 0);
  s.quadraticCurveTo(-hw * 0.85, hh * 0.9, 0, hh);
  s.closePath();

  const bore = new THREE.Path();
  bore.absarc(0, 0, pipeRadius * 0.86, 0, TAU, true);
  s.holes.push(bore);

  for (const earSign of [-1, 1]) {
    const bh = new THREE.Path();
    bh.absarc(earSign * 0.19, 0, 0.026, 0, TAU, true);
    s.holes.push(bh);
  }

  const g = new THREE.ExtrudeGeometry(s, {
    depth: 0.012,
    bevelEnabled: false,
    curveSegments: 22
  });
  g.translate(0, 0, -0.006);
  g.computeVertexNormals();
  return g;
}


// ============================================================================
// 8. v8 Complete 45-Part Aviation Engine Completion Pack:
//    - RIX-41: Romec / Pesco RD-7790 Engine-Driven Rotary-Vane Fuel Pump + Bypass Dome & Fuel Line
//    - RIX-42: Forged Steel Top Crankcase Hoist Lifting Eye & Clevis Shackle
//    - RIX-43: 9 Cylinder-Head Thermocouple CHT Bosses, Bayonet Leads & Firewall Collector Ring
//    - RIX-44: Cylinder #6 Lower-Skirt Hydraulic-Lock Oil Drain Cock & Hex Plug
//    - RIX-45: Propeller Reduction Planetary Torque Gear Ring & Carrier Assembly (or Internal Oil Slinger / Sump Magnetic Chip Detector)
// ============================================================================

/**
 * Romec / Pesco RD-7790 Engine-Driven Rotary-Vane Aviation Fuel Pump Assembly (RIX-41)
 * Mounted on lower-left rear accessory gearbox pad (-X, -Y) with:
 * - 4-bolt square mounting flange + splined drive coupling shaft
 * - Finned cast-iron rotor housing + 6-screw endplate
 * - Ribbed cast-brass pressure-relief & altitude-compensated diaphragm bypass dome + T-handle adjusting screw
 * - AN-6 brass inlet/outlet flared fittings + braided stainless pressurized fuel line directly into Stromberg carburetor strainer!
 */
export function buildDetailedFuelPumpGroup(
  mats: EngineMaterialLibrary,
  register: (mesh: THREE.Mesh, partId: string) => void
): THREE.Group {
  const fpGroup = new THREE.Group();

  const px = -0.62;
  const py = -0.46;
  const pz = -1.97;

  // 1) 4-Bolt Square Mounting Pad Flange + Splined Drive Tang (+Z side)
  const flShape = makeRoundedRectShape(0.30, 0.30, 0.055);
  const flange = new THREE.Mesh(
    new THREE.ExtrudeGeometry(flShape, {
      depth: 0.036,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 1
    }),
    mats.machinedAluminum
  );
  flange.position.set(px, py, pz - 0.018);

  const driveSpline = new THREE.Mesh(
    createSplinedShaftGeometry(0.052, 0.042, 0.018, 10, 0.14),
    mats.chromeSteel
  );
  driveSpline.position.set(px, py, pz + 0.02);

  // 2) Cast Rotor Barrel + 4 Radial Stiffening Webs + 6-Screw End Cover
  const bodyParts: THREE.BufferGeometry[] = [];
  bodyParts.push(
    new THREE.CylinderGeometry(0.128, 0.136, 0.22, 24)
      .rotateX(Math.PI * 0.5)
      .translate(0, 0, -0.11)
  );
  for (let r = 0; r < 4; r++) {
    const a = (r / 4) * TAU + Math.PI * 0.25;
    const web = new THREE.BoxGeometry(0.022, 0.048, 0.18);
    web.rotateZ(a);
    web.translate(Math.cos(a) * 0.135, Math.sin(a) * 0.135, -0.10);
    bodyParts.push(web);
  }
  const pumpBody = new THREE.Mesh(normalizeForMerge(bodyParts), mats.crankcaseGunmetal);
  pumpBody.position.set(px, py, pz);

  // 3) Upper Cast-Brass Diaphragm Pressure-Relief & Bypass Dome + Acorn Adjusting Locknut
  const domePts = [
    new THREE.Vector2(0.001, 0.23),
    new THREE.Vector2(0.032, 0.23),
    new THREE.Vector2(0.036, 0.19),
    new THREE.Vector2(0.088, 0.17),
    new THREE.Vector2(0.102, 0.11),
    new THREE.Vector2(0.118, 0.095), // Diaphragm clamping flange
    new THREE.Vector2(0.118, 0.070),
    new THREE.Vector2(0.092, 0.065),
    new THREE.Vector2(0.092, 0.0),
    new THREE.Vector2(0.001, 0.0)
  ];
  const reliefDome = new THREE.Mesh(new THREE.LatheGeometry(domePts, 24), mats.warmBrass);
  reliefDome.position.set(px - 0.04, py + 0.11, pz - 0.12);

  const adjAcorn = new THREE.Mesh(
    createStudNutWasherGeometry(0.024, 0.024),
    mats.chromeSteel
  );
  adjAcorn.position.set(px - 0.04, py + 0.34, pz - 0.12);

  // 4) Corner Mounting Cap Screws + AN-6 Flared Brass Fuel Fittings
  const screwProto = createSocketCapScrewGeometry(0.017, 0.017).rotateX(-Math.PI * 0.5);
  for (const [cx, cy] of [
    [-0.105, -0.105],
    [0.105, -0.105],
    [-0.105, 0.105],
    [0.105, 0.105]
  ]) {
    const sc = new THREE.Mesh(screwProto, mats.chromeSteel);
    sc.position.set(px + cx, py + cy, pz - 0.02);
    register(sc, 'fuel_pump');
    fpGroup.add(sc);
  }

  const inletFitting = new THREE.Mesh(
    new THREE.CylinderGeometry(0.040, 0.040, 0.075, 6).rotateZ(Math.PI * 0.5),
    mats.warmBrass
  );
  inletFitting.position.set(px - 0.16, py - 0.03, pz - 0.12);

  const outletFitting = new THREE.Mesh(
    new THREE.CylinderGeometry(0.040, 0.040, 0.075, 6),
    mats.warmBrass
  );
  outletFitting.position.set(px + 0.04, py - 0.15, pz - 0.12);

  // 5) Pressurized Braided Stainless Aeroquip Fuel Feed Hose + AN-6 Brass Swivel Nut mating coaxially into Carburetor Strainer!
  // Carburetor group is at (0, -1.52, -1.52) with fuelAnNut at (+0.81, -0.08, +0.08) -> exact world (0.81, -1.60, -1.44)
  const fuelCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(px + 0.04, py - 0.18, pz - 0.12),
    new THREE.Vector3(-0.42, -1.24, -2.02),
    new THREE.Vector3(0.32, -1.62, -1.82),
    new THREE.Vector3(0.92, -1.60, -1.44),
    new THREE.Vector3(0.83, -1.60, -1.44)
  ]);
  const fuelHose = new THREE.Mesh(
    new THREE.TubeGeometry(fuelCurve, 32, 0.028, 10, false),
    mats.brushedStainless
  );

  const carbSwivelNut = new THREE.Mesh(
    new THREE.CylinderGeometry(0.044, 0.044, 0.065, 6).rotateZ(Math.PI * 0.5),
    mats.warmBrass
  );
  carbSwivelNut.position.set(0.855, -1.60, -1.44);

  // Adel P-Clamp anchoring pressurized fuel line cleanly to lower oil pump boss
  const clampBand = new THREE.Mesh(
    new THREE.TorusGeometry(0.034, 0.007, 8, 16).rotateY(Math.PI * 0.5),
    mats.brushedStainless
  );
  clampBand.position.copy(fuelCurve.getPoint(0.46));

  for (const m of [
    flange,
    driveSpline,
    pumpBody,
    reliefDome,
    adjAcorn,
    inletFitting,
    outletFitting,
    fuelHose,
    carbSwivelNut,
    clampBand
  ]) {
    register(m, 'fuel_pump');
    fpGroup.add(m);
  }

  return fpGroup;
}

/**
 * Forged Alloy-Steel Crankcase Top Hoist Lifting Eye & Clevis Pad (RIX-42)
 * Bolted onto the upper crankcase split-flange crest between Cylinders #9 and #1 (or #1 and #2)
 * so ground crew hoists can sling the 290 kg radial engine safely!
 */
export function createForgedHoistEyeGeometry(): {
  forgedEye: THREE.BufferGeometry;
  mountingBolts: THREE.BufferGeometry;
} {
  const eyeParts: THREE.BufferGeometry[] = [];
  const boltParts: THREE.BufferGeometry[] = [];

  // 2-Bolt Contoured Saddle Base Pad
  const padShape = makeRoundedRectShape(0.28, 0.36, 0.065);
  const pad = new THREE.ExtrudeGeometry(padShape, {
    depth: 0.034,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.005,
    bevelSegments: 1
  });
  pad.rotateX(Math.PI * 0.5);
  pad.translate(0, 0.017, 0);
  eyeParts.push(pad);

  // Heavy Drop-Forged Teardrop Lifting Ring Lug with Chamfered Crane-Hook Bore!
  const lugS = new THREE.Shape();
  lugS.moveTo(-0.11, 0.02);
  lugS.lineTo(-0.125, 0.17);
  lugS.absarc(0, 0.18, 0.125, Math.PI, 0, true);
  lugS.lineTo(0.11, 0.02);
  lugS.closePath();

  const hookHole = new THREE.Path();
  hookHole.absarc(0, 0.185, 0.062, 0, TAU, true);
  lugS.holes.push(hookHole);

  const lugG = new THREE.ExtrudeGeometry(lugS, {
    depth: 0.056,
    bevelEnabled: true,
    bevelThickness: 0.010,
    bevelSize: 0.008,
    bevelSegments: 2,
    curveSegments: 24
  });
  lugG.rotateY(Math.PI * 0.5);
  lugG.translate(-0.028, 0, 0);
  eyeParts.push(lugG);

  // Raised circular reinforcement collar around crane-hook eye
  const eyeBossS = new THREE.Shape();
  eyeBossS.absarc(0, 0.185, 0.088, 0, TAU, false);
  eyeBossS.holes.push(hookHole);
  const eyeBoss = new THREE.ExtrudeGeometry(eyeBossS, {
    depth: 0.072,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.005,
    bevelSegments: 1,
    curveSegments: 24
  });
  eyeBoss.rotateY(Math.PI * 0.5);
  eyeBoss.translate(-0.036, 0, 0);
  eyeParts.push(eyeBoss);

  for (const bz of [-0.115, 0.115]) {
    const b = createHexBoltGeometry(0.028, 0.024, 0.038, 0.03);
    b.translate(0, 0.034, bz);
    boltParts.push(b);
  }

  return {
    forgedEye: normalizeForMerge(eyeParts),
    mountingBolts: normalizeForMerge(boltParts)
  };
}

/**
 * Nine-Cylinder CHT (Cylinder Head Temperature) Bayonet Thermocouple Probes & Shielded Sensor Harness (RIX-43)
 * Aviation engines monitor CHT via bayonet/gasket Iron-Constantan thermocouples threaded into the rear
 * cylinder head combustion zone, routed to a rear firewall cannon-plug junction ring!
 */
export function buildThermocoupleHarnessGroup(
  mats: EngineMaterialLibrary,
  cylToWorld: (i: number, lx: number, ly: number, lz: number) => THREE.Vector3,
  sectorAngleRad: number,
  register: (mesh: THREE.Mesh, partId: string, cylIdx?: number) => void
): THREE.Group {
  const chtGroup = new THREE.Group();

  // Rear CHT Collector Ring mounted neatly inside the tubular engine mount perimeter (R = 2.06, Z = -1.62)
  const ringR = 2.04;
  const ringZ = -1.60;
  const conduitRing = new THREE.Mesh(
    new THREE.TorusGeometry(ringR, 0.018, 10, 72),
    mats.blackOxideFin
  );
  conduitRing.position.z = ringZ;
  register(conduitRing, 'cht_thermocouple');
  chtGroup.add(conduitRing);

  // Knurled Brass Bayonet Thermocouple Probe Prototype
  const probePts = [
    new THREE.Vector2(0.018, -0.04),
    new THREE.Vector2(0.028, -0.04),
    new THREE.Vector2(0.028, 0.02),
    new THREE.Vector2(0.036, 0.025),
    new THREE.Vector2(0.036, 0.065),
    new THREE.Vector2(0.024, 0.072),
    new THREE.Vector2(0.024, 0.105),
    new THREE.Vector2(0.001, 0.105)
  ];
  const probeGeom = new THREE.LatheGeometry(probePts, 14);

  for (let i = 0; i < 9; i++) {
    const pHead = cylToWorld(i, -0.18, 4.38, -0.62);
    const pMid = cylToWorld(i, -0.20, 3.25, -1.36);
    const ang = i * sectorAngleRad - 0.08;
    const pRing = new THREE.Vector3(Math.sin(ang) * ringR, Math.cos(ang) * ringR, ringZ);

    const probe = new THREE.Mesh(probeGeom, mats.warmBrass);
    probe.position.copy(pHead);
    probe.rotation.z = -i * sectorAngleRad;
    probe.rotation.x = -1.32;

    const lead = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3([pHead, pMid, pRing]), 18, 0.010, 6, false),
      mats.braidedCable
    );

    register(probe, 'cht_thermocouple', i);
    register(lead, 'cht_thermocouple', i);
    chtGroup.add(probe, lead);
  }

  // Firewall Multi-Pin AN Instrumentation Cannon-Plug Receptacle at 8 o'clock on mount ring
  const plugBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.056, 0.062, 0.13, 16).rotateX(Math.PI * 0.5),
    mats.machinedAluminum
  );
  plugBody.position.set(-1.82, -0.92, -1.64);
  const plugNut = new THREE.Mesh(
    new THREE.CylinderGeometry(0.070, 0.070, 0.036, 8).rotateX(Math.PI * 0.5),
    mats.warmBrass
  );
  plugNut.position.set(-1.82, -0.92, -1.70);
  register(plugBody, 'cht_thermocouple');
  register(plugNut, 'cht_thermocouple');
  chtGroup.add(plugBody, plugNut);

  return chtGroup;
}

/**
 * Lower Inverted-Cylinder Anti-Hydrolock Oil Drain Petcock Valve & Safety-Wired T-Handle (RIX-44)
 * Installed on the lowest combustion/skirt drain bosses of Cylinders #5 and #6 (5 & 7 o'clock)
 * to drain pooled oil before pre-flight cranking and prevent catastrophic connecting-rod hydraulic lock!
 */
export function createAntiHydrolockDrainValveGeometry(): {
  brassBody: THREE.BufferGeometry;
  steelTHandle: THREE.BufferGeometry;
} {
  const brassParts: THREE.BufferGeometry[] = [];
  const steelParts: THREE.BufferGeometry[] = [];

  // Hex threaded base + conical petcock valve barrel + downward drip nozzle
  const hexBase = new THREE.CylinderGeometry(0.036, 0.036, 0.042, 6);
  hexBase.translate(0, 0.021, 0);
  brassParts.push(hexBase);

  const barrel = new THREE.CylinderGeometry(0.026, 0.030, 0.072, 16);
  barrel.translate(0, 0.075, 0);
  brassParts.push(barrel);

  const spout = new THREE.CylinderGeometry(0.012, 0.016, 0.055, 12).rotateX(Math.PI * 0.35);
  spout.translate(0, 0.105, 0.024);
  brassParts.push(spout);

  // Cross-drilled knurled Steel T-Handle Petcock Lever
  const stem = new THREE.CylinderGeometry(0.011, 0.011, 0.075, 10).rotateZ(Math.PI * 0.5);
  stem.translate(0, 0.078, 0);
  const crossBar = new THREE.CylinderGeometry(0.009, 0.009, 0.095, 10);
  crossBar.translate(0.038, 0.078, 0);
  steelParts.push(stem, crossBar);

  return {
    brassBody: normalizeForMerge(brassParts),
    steelTHandle: normalizeForMerge(steelParts)
  };
}

/**
 * Epicyclic / Planetary Nose Reduction Bell-Gear & 6-Pinion Carrier Spider Assembly (RIX-45)
 * Housed inside the Battleship Blue-Grey Conical Nose Section (Z = 1.32 .. 1.72), visible in Cutaway, X-Ray & Exploded views!
 * Authentic radial-engine nose mechanical structure:
 * - Stationary internal-tooth anchor sun ringsplined to nose housing
 * - 6 Forged bevel/spur planetary pinions on bronze trunnion pins carried by a pierced 6-arm forged spider cage!
 */
export function createPlanetaryNoseReductionGeometries(): {
  stationaryRingGear: THREE.BufferGeometry;
  sunGear: THREE.BufferGeometry;
  carrierCage: THREE.BufferGeometry;
  bronzeTrunnions: THREE.BufferGeometry;
  planetPinionProto: THREE.BufferGeometry;
  orbitRadius: number;
} {
  // Exact Zero-Slip Epicyclic Planetary Geometry:
  // Stationary Internal Ring Gear: Zr = 36, Rr = 0.78
  // Crankshaft-Driven Central Sun Gear: Zs = 18, Rs = 0.39
  // 6 Orbiting Planet Pinions: Zp = 9, Rp = 0.195, Orbit Radius Rc = (Rs + Rr)/2 = 0.585
  const orbitRadius = 0.585;

  // 1) Stationary Outer 36-Tooth Internal Ring Gear anchored inside Nose Cone
  const outerRingS = new THREE.Shape();
  outerRingS.absarc(0, 0, 0.89, 0, TAU, false);
  const innerToothedHole = new THREE.Path();
  const ringTeeth = 36;
  for (let i = 0; i <= ringTeeth; i++) {
    const a = (i / ringTeeth) * TAU;
    const aMid = a + (0.5 / ringTeeth) * TAU;
    const rTip = 0.768;
    const rRoot = 0.816;
    if (i === 0) innerToothedHole.moveTo(Math.cos(a) * rRoot, Math.sin(a) * rRoot);
    else innerToothedHole.lineTo(Math.cos(a) * rRoot, Math.sin(a) * rRoot);
    if (i < ringTeeth) {
      innerToothedHole.lineTo(Math.cos(aMid) * rTip, Math.sin(aMid) * rTip);
    }
  }
  innerToothedHole.closePath();
  outerRingS.holes.push(innerToothedHole);

  const stationaryRingGear = new THREE.ExtrudeGeometry(outerRingS, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 1
  });
  stationaryRingGear.translate(0, 0, -0.06);
  setGeometryCavity(stationaryRingGear, 0.36);
  stationaryRingGear.computeVertexNormals();

  // 2) Central 18-Tooth Crankshaft Sun Gear & Internal Splined Coupling Collar
  const sunParts: THREE.BufferGeometry[] = [];
  sunParts.push(createSpurGearGeometry(0.39, 18, 0.115, 0.295, 0));
  const sunCollar = createSplinedShaftGeometry(0.302, 0.285, 0.268, 16, 0.19);
  sunParts.push(sunCollar);
  const sunGear = normalizeForMerge(sunParts);

  // 3) Pierced 6-Arm Forged Planetary Carrier Spider Cage + 6 Bronze Trunnion Pins
  const carrierParts: THREE.BufferGeometry[] = [];
  const bronzeParts: THREE.BufferGeometry[] = [];

  const carrierFlangeS = new THREE.Shape();
  carrierFlangeS.absarc(0, 0, 0.70, 0, TAU, false);
  const centerBore = new THREE.Path();
  centerBore.absarc(0, 0, 0.415, 0, TAU, true);
  carrierFlangeS.holes.push(centerBore);

  for (let k = 0; k < 6; k++) {
    const a = ((k + 0.5) / 6) * TAU;
    const lh = new THREE.Path();
    lh.absarc(Math.cos(a) * 0.54, Math.sin(a) * 0.54, 0.056, 0, TAU, true);
    carrierFlangeS.holes.push(lh);
  }

  for (const zOff of [-0.082, 0.082]) {
    const plate = new THREE.ExtrudeGeometry(carrierFlangeS, {
      depth: 0.022,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 1,
      curveSegments: 36
    });
    plate.translate(0, 0, zOff - 0.011);
    carrierParts.push(plate);
  }

  // 6 Spacer Bridge Pillars between front & rear carrier plates
  for (let k = 0; k < 6; k++) {
    const a = ((k + 0.5) / 6) * TAU;
    const pillar = new THREE.CylinderGeometry(0.028, 0.028, 0.145, 10).rotateX(Math.PI * 0.5);
    pillar.translate(Math.cos(a) * 0.635, Math.sin(a) * 0.635, 0);
    carrierParts.push(pillar);
  }

  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU;
    const trunnion = new THREE.CylinderGeometry(0.058, 0.058, 0.21, 16).rotateX(Math.PI * 0.5);
    trunnion.translate(Math.cos(a) * orbitRadius, Math.sin(a) * orbitRadius, 0);
    bronzeParts.push(trunnion);
  }

  // 4) Individual 9-Tooth Spur Planet Pinion Prototype (instantiated on 6 counter-rotating pivots!)
  const planetPinionProto = createSpurGearGeometry(0.195, 9, 0.106, 0.060, 0);

  return {
    stationaryRingGear,
    sunGear,
    carrierCage: normalizeForMerge(carrierParts),
    bronzeTrunnions: normalizeForMerge(bronzeParts),
    planetPinionProto,
    orbitRadius
  };
}

// ============================================================================
// 9. v9 Museum Summit Expansion:
//    - Twisted Dual-Strand Stainless Safety Lockwire S-Loops
//    - Stamped Top Cylinder-Head Cooling-Air Deflector Shrouds
//    - Mountable 3-Blade Hamilton Standard Hydromatic Variable-Pitch Propeller (RIX-51)
//    - Mountable NACA Aerodynamic Ring Cowling & 12 Articulated Cowl Flaps (RIX-52)
// ============================================================================

/**
 * Authentic Dual-Strand Twisted Stainless Aircraft Safety Lockwire S-Loop
 * Bridges two drilled bolt heads separated by `spanLen` along X, with twisted helical strands!
 */
export function createTwistedSafetyLockwireGeometry(
  spanLen = 0.20,
  wireRadius = 0.0042
): THREE.BufferGeometry {
  const half = spanLen * 0.5;
  const parts: THREE.BufferGeometry[] = [];
  const segs = 28;
  const twists = 5.5;

  for (const strandSign of [-1, 1]) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const x = THREE.MathUtils.lerp(-half, half, u);
      // Gentle S-curve following aircraft positive-tension lockwire routing rule!
      const sCurveY = Math.sin((u - 0.5) * Math.PI) * (spanLen * 0.085);
      const envelope = Math.sin(u * Math.PI);
      const twistPhase = u * twists * TAU + (strandSign > 0 ? 0 : Math.PI);
      const dy = Math.cos(twistPhase) * wireRadius * 0.95 * envelope;
      const dz = Math.sin(twistPhase) * wireRadius * 0.95 * envelope;
      pts.push(new THREE.Vector3(x, sCurveY + dy, dz));
    }
    parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), segs, wireRadius, 5, false));
  }

  // Pigtail twisted end stub on +half bolt head
  const pigtail = new THREE.CylinderGeometry(wireRadius * 1.15, wireRadius * 0.8, 0.026, 5);
  pigtail.rotateZ(-0.65);
  pigtail.translate(half + 0.012, 0.010, 0.004);
  parts.push(pigtail);

  return normalizeForMerge(parts);
}

/**
 * Stamped Black-Anodized Sheet-Metal Cylinder Head Top Air-Deflector Shroud & Spring Latch
 * Wraps closely over the upper-rear fin crown of each cylinder head to force ram cooling air
 * deep down through the 21 head fins and 19 vertical valley comb fins!
 */
export function createCylinderHeadDeflectorShroudGeometry(): {
  anodizedShroud: THREE.BufferGeometry;
  springWireClips: THREE.BufferGeometry;
} {
  const shroudParts: THREE.BufferGeometry[] = [];
  const clipParts: THREE.BufferGeometry[] = [];

  // Contoured saddle hood wrapping rear half of cylinder head fin crown (Y = 4.02..4.68, Z = -0.10..-0.78)
  const archProfile = new THREE.Shape();
  const archPts: Array<[number, number]> = [
    [-0.78, 4.02],
    [-0.82, 4.38],
    [-0.74, 4.62],
    [-0.36, 4.56],
    [0.0, 4.52],
    [0.36, 4.56],
    [0.74, 4.62],
    [0.82, 4.38],
    [0.78, 4.02]
  ];
  // Outer sheet surface
  archProfile.moveTo(archPts[0][0], archPts[0][1]);
  for (let i = 1; i < archPts.length; i++) {
    archProfile.lineTo(archPts[i][0], archPts[i][1]);
  }
  // Inner sheet surface (0.016 thickness)
  for (let i = archPts.length - 1; i >= 0; i--) {
    const [px, py] = archPts[i];
    const nx = px * 0.978;
    const ny = py - 0.016;
    archProfile.lineTo(nx, ny);
  }
  archProfile.closePath();

  const hood = new THREE.ExtrudeGeometry(archProfile, {
    depth: 0.52,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 1
  });
  hood.translate(0, 0, -0.70);
  setGeometryCavity(hood, 0.35);
  shroudParts.push(hood);

  // Rolled stiffening bead along trailing rear edge (Z = -0.70)
  const beadPts = archPts.map(([px, py]) => new THREE.Vector3(px, py - 0.008, -0.70));
  shroudParts.push(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(beadPts), 22, 0.012, 8, false)
  );

  // Twin Stainless Retention Spring Hooks latching shroud flanks down to barrel baffle clips
  for (const side of [-1, 1]) {
    const hookCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.79, 4.10, -0.44),
      new THREE.Vector3(side * 0.83, 3.82, -0.36),
      new THREE.Vector3(side * 0.80, 3.55, -0.24)
    ]);
    clipParts.push(new THREE.TubeGeometry(hookCurve, 10, 0.008, 6, false));
  }

  return {
    anodizedShroud: normalizeForMerge(shroudParts),
    springWireClips: normalizeForMerge(clipParts)
  };
}

/**
 * Mountable 3-Blade Hamilton Standard Hydromatic Variable-Pitch Propeller Assembly (RIX-51)
 * - Forged 3-Socket Split Hub Barrel + 12 Clamping Bolts
 * - Polished Duralumin Front Hydraulic Pitch-Change Cam Dome + Acorn Filler Nut
 * - 3 Twisted Clark-Y Airfoil Forged Aluminum Blades with:
 *     * Satin-polished aluminum forward thrust face
 *     * Matte-black anti-glare pilot-side rear face (prevents cockpit sun strobe!)
 *     * Safety-yellow aerodynamic blade tips
 *     * Brass blade-root roller-bearing retention collars & pitch index hash marks
 */
export function buildVariablePitchPropellerAssembly(
  mats: EngineMaterialLibrary,
  register: (mesh: THREE.Mesh, partId: string) => void
): {
  propRoot: THREE.Group;
  bladePivots: THREE.Group[];
} {
  const propRoot = new THREE.Group();
  propRoot.name = 'HamiltonStandardHydromaticPropeller';
  // Seated coaxially onto front 20-spline output shaft (Z = 2.48)
  propRoot.position.set(0, 0, 2.48);

  // 1) Forged 3-Way Central Split Barrel Hub + Clamping Lugs
  const hubCoreParts: THREE.BufferGeometry[] = [];
  const mainBarrel = new THREE.CylinderGeometry(0.42, 0.44, 0.44, 36).rotateX(Math.PI * 0.5);
  hubCoreParts.push(mainBarrel);

  for (let b = 0; b < 3; b++) {
    const a = (b / 3) * TAU;
    const arm = new THREE.CylinderGeometry(0.24, 0.27, 0.68, 24);
    arm.rotateZ(-a);
    arm.translate(Math.sin(a) * 0.36, Math.cos(a) * 0.36, 0);
    hubCoreParts.push(arm);

    // Split clamping ears + cross clamping bolts along each blade socket
    for (const side of [-1, 1]) {
      const lug = new THREE.BoxGeometry(0.08, 0.16, 0.14);
      lug.translate(side * 0.25, 0.54, 0);
      lug.rotateZ(-a);
      hubCoreParts.push(lug);
    }
  }
  const hubMesh = new THREE.Mesh(normalizeForMerge(hubCoreParts), mats.forgedAlloySteel);
  register(hubMesh, 'variable_propeller');
  propRoot.add(hubMesh);

  // 12 Chrome Clamping Bolts around the 3 split blade sockets
  const clampBoltParts: THREE.BufferGeometry[] = [];
  const cbProto = createHexBoltGeometry(0.026, 0.022, 0.036, 0.16).rotateX(Math.PI * 0.5);
  for (let b = 0; b < 3; b++) {
    const a = (b / 3) * TAU;
    for (const side of [-1, 1]) {
      for (const rPos of [0.49, 0.60]) {
        const bg = cbProto.clone().translate(side * 0.25, rPos, 0.075);
        bg.rotateZ(-a);
        clampBoltParts.push(bg);
      }
    }
  }
  cbProto.dispose();
  const hubBoltsMesh = new THREE.Mesh(normalizeForMerge(clampBoltParts), mats.chromeSteel);
  register(hubBoltsMesh, 'variable_propeller');
  propRoot.add(hubBoltsMesh);

  // 2) Iconic Polished Aluminum Front Hydromatic Pitch-Change Cam Dome + Brass Breather Cap
  const domePts = [
    new THREE.Vector2(0.001, 0.86),
    new THREE.Vector2(0.09, 0.85),
    new THREE.Vector2(0.21, 0.78),
    new THREE.Vector2(0.31, 0.64),
    new THREE.Vector2(0.355, 0.44),
    new THREE.Vector2(0.365, 0.22),
    new THREE.Vector2(0.41, 0.22),
    new THREE.Vector2(0.41, 0.18),
    new THREE.Vector2(0.33, 0.18)
  ];
  const domeMesh = new THREE.Mesh(
    new THREE.LatheGeometry(domePts, 48).rotateX(Math.PI * 0.5),
    mats.chromeSteel
  );
  const domeAcorn = new THREE.Mesh(
    createHexBoltGeometry(0.048, 0.044, 0.068, 0.02).rotateX(Math.PI * 0.5),
    mats.warmBrass
  );
  domeAcorn.position.z = 0.87;
  register(domeMesh, 'variable_propeller');
  register(domeAcorn, 'variable_propeller');
  propRoot.add(domeMesh, domeAcorn);

  // 3) Build Twisted Clark-Y Airfoil Blade Prototype (Span R = 0.66 .. 6.45 -> Ø 1.29 m scaled display diameter!)
  // Split into 3 material regions:
  //   a) Forged brushed duralumin main blade + forward face (R = 0.66 .. 6.12)
  //   b) Matte-black anti-glare rear face lamination (-Z pilot side)
  //   c) High-visibility Aviation Yellow tip stripe (R = 6.12 .. 6.45)
  const buildTwistedBladeSegment = (
    rStart: number,
    rEnd: number,
    stations: number,
    faceMode: 'full' | 'rearGlareCoat'
  ): THREE.BufferGeometry => {
    const profileSamples = 32;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let s = 0; s <= stations; s++) {
      const uGlobal = THREE.MathUtils.clamp(
        (THREE.MathUtils.lerp(rStart, rEnd, s / stations) - 0.66) / (6.45 - 0.66),
        0,
        1
      );
      const r = THREE.MathUtils.lerp(rStart, rEnd, s / stations);

      // Smooth transition from circular root shank (u=0) -> wide elliptical paddle mid-chord -> rounded tip (u=1)
      const rootBlend = THREE.MathUtils.smoothstep(uGlobal, 0.0, 0.22);
      const tipTaper = 1.0 - Math.pow(Math.max(0, (uGlobal - 0.62) / 0.38), 1.85);
      const halfChord = THREE.MathUtils.lerp(0.175, 0.44 * Math.max(0.24, tipTaper), rootBlend);
      const halfThick = THREE.MathUtils.lerp(
        0.175,
        0.056 * Math.max(0.20, 1.0 - 0.72 * uGlobal),
        rootBlend
      );

      // Built-in aerodynamic washout twist along blade radius (+24° at root -> +4° near tip, added on top of collective pitch!)
      const washoutRad = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(24.0, 3.5, uGlobal));
      const cosT = Math.cos(washoutRad);
      const sinT = Math.sin(washoutRad);

      for (let p = 0; p <= profileSamples; p++) {
        const phi = (p / profileSamples) * TAU;
        // Airfoil camber: flatter pressure face (-Z toward engine), cambered suction face (+Z forward)
        const rawX = Math.cos(phi) * halfChord;
        let rawZ = Math.sin(phi) * halfThick;
        if (rawZ > 0) {
          rawZ *= 1.22; // Cambered forward suction back
        } else {
          rawZ *= 0.68; // Flatter rear thrust face
        }

        if (faceMode === 'rearGlareCoat') {
          rawZ -= 0.0025; // Slight offset on rear face
        }

        const xRot = rawX * cosT - rawZ * sinT;
        const zRot = rawX * sinT + rawZ * cosT;
        positions.push(xRot, r, zRot);
        uvs.push(p / profileSamples, uGlobal * 3.0);
      }
    }

    const rowStride = profileSamples + 1;
    for (let s = 0; s < stations; s++) {
      for (let p = 0; p < profileSamples; p++) {
        if (faceMode === 'rearGlareCoat') {
          // Only include rear (-Z) half of airfoil perimeter (phi in PI..2*PI -> p >= profileSamples/2)
          if (p < Math.floor(profileSamples * 0.52) || p > Math.floor(profileSamples * 0.96)) {
            continue;
          }
        }
        const a = s * rowStride + p;
        const b = a + 1;
        const c = (s + 1) * rowStride + p;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    // Cap tip if rEnd >= 6.44 and full mode
    if (faceMode === 'full' && rEnd >= 6.44) {
      const tipCenterIdx = positions.length / 3;
      positions.push(0, rEnd + 0.015, 0);
      uvs.push(0.5, 3.05);
      const lastRow = stations * rowStride;
      for (let p = 0; p < profileSamples; p++) {
        indices.push(lastRow + p, tipCenterIdx, lastRow + p + 1);
      }
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  };

  const mainBladeGeom = buildTwistedBladeSegment(0.66, 6.12, 24, 'full');
  const antiGlareGeom = buildTwistedBladeSegment(1.35, 6.08, 18, 'rearGlareCoat');
  const yellowTipGeom = buildTwistedBladeSegment(6.12, 6.45, 5, 'full');
  const rootCollarGeom = new THREE.CylinderGeometry(0.215, 0.235, 0.11, 24);
  rootCollarGeom.translate(0, 0.69, 0);

  // Subtle Aviation Safety-Yellow Tip Material (derived cleanly from warmBrass/enamel look)
  const yellowTipMat = mats.warmBrass;

  const bladePivots: THREE.Group[] = [];
  for (let b = 0; b < 3; b++) {
    const radialHolder = new THREE.Group();
    radialHolder.rotation.z = -(b / 3) * TAU;
    propRoot.add(radialHolder);

    // Pitch-change pivot rotates around local +Y (the blade's radial span axis!)
    const pitchPivot = new THREE.Group();
    radialHolder.add(pitchPivot);
    bladePivots.push(pitchPivot);

    const bladeAlum = new THREE.Mesh(mainBladeGeom, mats.machinedAluminum);
    const bladeAntiGlare = new THREE.Mesh(antiGlareGeom, mats.blackOxideFin);
    const bladeTip = new THREE.Mesh(yellowTipGeom, yellowTipMat);
    const rootCollar = new THREE.Mesh(rootCollarGeom, mats.warmBrass);

    for (const bm of [bladeAlum, bladeAntiGlare, bladeTip, rootCollar]) {
      register(bm, 'variable_propeller');
      pitchPivot.add(bm);
    }
  }

  return { propRoot, bladePivots };
}

/**
 * Mountable NACA Low-Drag Aerodynamic Ring Cowling & 12 Articulated Trailing Cowl Flaps (RIX-52)
 * - Spun Alclad Aluminum Airfoil Leading-Edge Lip & Contoured Outer/Inner Double-Skin Nose Ring
 * - Internal Channel-Section Structural Former Rings & 9 Rocker-Clearance Support Brackets
 * - 12 Individual Hinged Trailing "Fish-Gill" Cowl Flaps (Z = -0.82 .. -1.68) with Synchronized Toggle Struts!
 */
export function buildNacaCowlingAndFlapsAssembly(
  mats: EngineMaterialLibrary,
  register: (mesh: THREE.Mesh, partId: string) => void
): {
  cowlingRoot: THREE.Group;
  flapPivots: THREE.Group[];
} {
  const cowlingRoot = new THREE.Group();
  cowlingRoot.name = 'NacaAerodynamicRingCowling';

  // 1) Thick Airfoil-Section Spun Aluminum NACA Leading Lip & Main Barrel (smooth SplineCurve profile — zero faceted specular steps!)
  const outerLipSpline = new THREE.SplineCurve([
    new THREE.Vector2(3.88, 1.56),
    new THREE.Vector2(4.15, 1.72),
    new THREE.Vector2(4.56, 1.76),
    new THREE.Vector2(5.02, 1.62),
    new THREE.Vector2(5.42, 1.32),
    new THREE.Vector2(5.64, 0.86),
    new THREE.Vector2(5.72, 0.25),
    new THREE.Vector2(5.70, -0.82)
  ]);
  const innerLipSpline = new THREE.SplineCurve([
    new THREE.Vector2(5.62, -0.82),
    new THREE.Vector2(5.64, 0.25),
    new THREE.Vector2(5.56, 0.84),
    new THREE.Vector2(5.33, 1.26),
    new THREE.Vector2(4.94, 1.54),
    new THREE.Vector2(4.54, 1.67),
    new THREE.Vector2(4.18, 1.63),
    new THREE.Vector2(3.94, 1.48),
    new THREE.Vector2(3.88, 1.56)
  ]);
  const cowlPts = [...outerLipSpline.getPoints(36), ...innerLipSpline.getPoints(28)].reverse();
  const cowlBarrelGeom = new THREE.LatheGeometry(cowlPts, 108).rotateX(Math.PI * 0.5);
  const cowlBarrelMesh = new THREE.Mesh(cowlBarrelGeom, mats.castAluminum);
  register(cowlBarrelMesh, 'naca_cowling');
  cowlingRoot.add(cowlBarrelMesh);

  // Exterior Battleship Blue-Grey Anti-Glare Nose Trim Band (CCW outward manifold!)
  const trimOuter = new THREE.SplineCurve([
    new THREE.Vector2(4.55, 1.768),
    new THREE.Vector2(4.80, 1.715),
    new THREE.Vector2(5.03, 1.628),
    new THREE.Vector2(5.30, 1.428)
  ]).getPoints(16);
  const trimPts = [
    ...trimOuter,
    new THREE.Vector2(5.28, 1.40),
    new THREE.Vector2(4.53, 1.74),
    trimOuter[0].clone()
  ].reverse();
  const noseTrimBand = new THREE.Mesh(
    new THREE.LatheGeometry(trimPts, 108).rotateX(Math.PI * 0.5),
    mats.battleshipEnamel
  );
  register(noseTrimBand, 'naca_cowling');
  cowlingRoot.add(noseTrimBand);

  // 2) Internal Structural Z-Channel Ring Formers & 9 Cushioned Cylinder-Head Support Brackets (100% closed manifold!)
  const ringStructParts: THREE.BufferGeometry[] = [];
  for (const zRing of [0.76, -0.68]) {
    const fRing = new THREE.TorusGeometry(5.56, 0.048, 8, 72);
    fRing.translate(0, 0, zRing);
    ringStructParts.push(fRing);
  }
  for (let i = 0; i < 9; i++) {
    const a = (i * 40 + 20) * (Math.PI / 180);
    const pIn = new THREE.Vector3(Math.sin(a) * 4.74, Math.cos(a) * 4.74, -0.58);
    const pOut = new THREE.Vector3(Math.sin(a) * 5.56, Math.cos(a) * 5.56, -0.68);
    const strutVec = pOut.clone().sub(pIn);
    const strutMid = pIn.clone().add(pOut).multiplyScalar(0.5);
    const strutCyl = new THREE.CylinderGeometry(0.032, 0.032, strutVec.length(), 8);
    const qStrut = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      strutVec.normalize()
    );
    strutCyl.applyQuaternion(qStrut);
    strutCyl.translate(strutMid.x, strutMid.y, strutMid.z);
    ringStructParts.push(strutCyl);
  }
  const internalFormers = new THREE.Mesh(normalizeForMerge(ringStructParts), mats.darkCastAluminum);
  register(internalFormers, 'naca_cowling');
  cowlingRoot.add(internalFormers);

  // 3) 12 Articulated Trailing "Fish-Gill" Cowl Flaps around Rear Perimeter (Z = -0.82 .. -1.68)
  const flapCount = 12;
  const arcHalf = (TAU / flapCount) * 0.478;
  const rHinge = 5.68;

  // Build curved single cowl-flap petal with hinge-axis at local origin (Y = rHinge, Z = 0), extending to Z = -0.86!
  const flapShape = new THREE.Shape();
  const arcSteps = 14;
  for (let s = 0; s <= arcSteps; s++) {
    const a = THREE.MathUtils.lerp(-arcHalf, arcHalf, s / arcSteps);
    const x = Math.sin(a) * rHinge;
    const y = Math.cos(a) * rHinge - rHinge;
    if (s === 0) flapShape.moveTo(x, y);
    else flapShape.lineTo(x, y);
  }
  for (let s = arcSteps; s >= 0; s--) {
    const a = THREE.MathUtils.lerp(-arcHalf, arcHalf, s / arcSteps);
    const x = Math.sin(a) * (rHinge - 0.042);
    const y = Math.cos(a) * (rHinge - 0.042) - rHinge;
    flapShape.lineTo(x, y);
  }
  flapShape.closePath();

  const flapPetalGeom = new THREE.ExtrudeGeometry(flapShape, {
    depth: 0.86,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 1
  });
  // Extrude goes +Z 0..0.86; shift to -Z (-0.86..0) so local Z=0 is exact forward piano-hinge line!
  flapPetalGeom.translate(0, 0, -0.86);

  // Internal stamped hat-section stiffener rib + actuator linkage arm under each cowl flap
  const flapRibGeom = new THREE.BoxGeometry(0.14, 0.05, 0.72);
  flapRibGeom.translate(0, -0.055, -0.44);
  const mergedPetalGeom = normalizeForMerge([flapPetalGeom, flapRibGeom]);

  const actuatorStrutGeom = new THREE.CylinderGeometry(0.018, 0.018, 0.56, 8);
  actuatorStrutGeom.rotateX(Math.PI * 0.25);
  actuatorStrutGeom.translate(0, -0.24, -0.42);

  const flapPivots: THREE.Group[] = [];
  for (let f = 0; f < flapCount; f++) {
    const sectorHolder = new THREE.Group();
    sectorHolder.rotation.z = -(f / flapCount) * TAU;
    cowlingRoot.add(sectorHolder);

    const hingePivot = new THREE.Group();
    hingePivot.position.set(0, rHinge, -0.82);
    sectorHolder.add(hingePivot);
    flapPivots.push(hingePivot);

    const petalMesh = new THREE.Mesh(mergedPetalGeom, mats.machinedAluminum);
    const strutMesh = new THREE.Mesh(actuatorStrutGeom, mats.chromeSteel);
    register(petalMesh, 'naca_cowling');
    register(strutMesh, 'naca_cowling');
    hingePivot.add(petalMesh, strutMesh);
  }

  return { cowlingRoot, flapPivots };
}
