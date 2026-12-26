import * as THREE from 'three';
import { PARTS_MAP } from '../i18n/partsDatabase';
import { EngineKinematicSnapshot, Language } from '../types';
import { ENGINE_SPECS } from './constants';
import { RadialEngine3D } from './RadialEngine3D';

interface CalloutTargetDef {
  partId: string;
  anchorLocal: THREE.Vector3;
  radialOutOffset: THREE.Vector3;
}

const KEY_CALLOUT_DEFS: CalloutTargetDef[] = [
  {
    partId: 'prop_shaft',
    anchorLocal: new THREE.Vector3(0.0, 0.24, 2.72),
    radialOutOffset: new THREE.Vector3(-2.6, 1.9, 0.5)
  },
  {
    partId: 'front_crankcase',
    anchorLocal: new THREE.Vector3(-0.98, 0.65, 1.48),
    radialOutOffset: new THREE.Vector3(-3.2, 1.4, 0.3)
  },
  {
    partId: 'hoist_eye',
    anchorLocal: new THREE.Vector3(0.70, 1.92, 0.0),
    radialOutOffset: new THREE.Vector3(2.5, 1.85, 0.2)
  },
  {
    partId: 'ignition_harness',
    anchorLocal: new THREE.Vector3(1.38, 0.68, 1.24),
    radialOutOffset: new THREE.Vector3(3.1, 1.3, 0.4)
  },
  {
    partId: 'cylinder_head',
    anchorLocal: new THREE.Vector3(0.68, 4.78, 0.35),
    radialOutOffset: new THREE.Vector3(2.4, 1.1, 0.2)
  },
  {
    partId: 'rocker_cover',
    anchorLocal: new THREE.Vector3(-0.75, 5.22, 0.44),
    radialOutOffset: new THREE.Vector3(-2.4, 0.95, 0.2)
  },
  {
    partId: 'cooling_fins',
    anchorLocal: new THREE.Vector3(3.12, 1.14, 0.25),
    radialOutOffset: new THREE.Vector3(2.3, 0.55, 0.1)
  },
  {
    partId: 'pushrod_tube',
    anchorLocal: new THREE.Vector3(2.18, -1.62, 0.92),
    radialOutOffset: new THREE.Vector3(2.5, -1.1, 0.2)
  },
  {
    partId: 'oil_lines',
    anchorLocal: new THREE.Vector3(0.0, -2.28, -0.10),
    radialOutOffset: new THREE.Vector3(-2.6, -1.5, 0.1)
  },
  {
    partId: 'exhaust_collector',
    anchorLocal: new THREE.Vector3(-2.65, -1.48, -1.46),
    radialOutOffset: new THREE.Vector3(-2.2, -0.9, -0.2)
  },
  {
    partId: 'carburetor',
    anchorLocal: new THREE.Vector3(0.46, -1.52, -1.72),
    radialOutOffset: new THREE.Vector3(2.5, -1.35, -0.2)
  },
  {
    partId: 'fuel_pump',
    anchorLocal: new THREE.Vector3(-0.62, -0.46, -2.08),
    radialOutOffset: new THREE.Vector3(-2.8, -0.65, -0.3)
  },
  {
    partId: 'magnetos',
    anchorLocal: new THREE.Vector3(-0.92, 0.18, -2.14),
    radialOutOffset: new THREE.Vector3(-2.9, 0.4, -0.4)
  },
  {
    partId: 'prop_governor',
    anchorLocal: new THREE.Vector3(0.42, 1.16, 1.56),
    radialOutOffset: new THREE.Vector3(2.5, 1.65, 0.4)
  },
  {
    partId: 'inertia_starter',
    anchorLocal: new THREE.Vector3(0.0, 0.92, -2.38),
    radialOutOffset: new THREE.Vector3(2.6, 1.55, -0.4)
  },
  {
    partId: 'dc_generator',
    anchorLocal: new THREE.Vector3(-0.62, 0.58, -2.28),
    radialOutOffset: new THREE.Vector3(-2.8, 1.15, -0.4)
  },
  {
    partId: 'vacuum_pump',
    anchorLocal: new THREE.Vector3(0.62, 0.58, -2.18),
    radialOutOffset: new THREE.Vector3(2.8, 0.95, -0.4)
  },
  {
    partId: 'oil_pump',
    anchorLocal: new THREE.Vector3(0.24, -0.62, -2.22),
    radialOutOffset: new THREE.Vector3(2.6, -0.95, -0.4)
  },
  {
    partId: 'variable_propeller',
    anchorLocal: new THREE.Vector3(0.0, 2.85, 2.52),
    radialOutOffset: new THREE.Vector3(-2.9, 1.65, 0.5)
  },
  {
    partId: 'naca_cowling',
    anchorLocal: new THREE.Vector3(4.15, 3.85, 0.35),
    radialOutOffset: new THREE.Vector3(2.4, 1.45, 0.2)
  }
];

export interface CaliperMeasurement {
  pointA: THREE.Vector3;
  pointB: THREE.Vector3;
  partIdA: string;
  partIdB: string;
  distanceMm: number;
  dxMm: number;
  dyMm: number;
  dzMm: number;
}

export type MagnetoSelectMode = 'both' | 'left' | 'right' | 'off';

/**
 * Museum-Grade 3D Engineering Overlays (v8 Expansion):
 * 1) Interactive 2D/3D Leader-Line Part Callout Pins (`calloutsEnabled`, `L` key)
 * 2) Real-Time 3D Kinematic Force & Motion Vectors (`vectorsEnabled`, `V` key)
 * 3) Live 3D Dry-Sump Lubrication & Dual-Ignition HV Pulse Flow Network (`oilAndIgnitionFlowEnabled`, `O` key)
 *    — Pressurized golden oil feed particles (pump -> crankshaft -> crankpin -> governor/rockers)
 *    — Amber scavenge return particles (18 rocker boxes -> outer scavenge ring -> 6 o'clock sump -> scavenge pump)
 *    — Synchronized cyan-white HV ignition energy pulses travelling from Left/Right Bendix magnetos along
 *      main feeder trunks into the front copper manifold ring and out to the firing cylinder's spark plugs!
 * 4) Interactive 3D Metrology Point-to-Point Caliper Ruler (`caliperModeActive`, `K` key)
 *    — Click any 2 points on the 3D engine to measure exact Euclidean distance & ΔX/ΔY/ΔZ in millimeters (`1 unit = 100 mm`)!
 */
export class EngineeringOverlays {
  public calloutsEnabled = false;
  public vectorsEnabled = false;
  public oilFlowEnabled = false;
  public airflowEnabled = false;
  public caliperModeActive = false;
  public magnetoMode: MagnetoSelectMode = 'both';
  public misfireCylinders = new Set<number>(); // 0..8 index for interactive fault simulation!

  private readonly domLayer: HTMLDivElement;
  private readonly svgEl: SVGSVGElement;
  private readonly pinEls: Array<{
    def: CalloutTargetDef;
    line: SVGPolylineElement;
    dot: SVGCircleElement;
    badge: HTMLButtonElement;
  }> = [];

  // 3D Force Vector Meshes
  public readonly vectorGroup = new THREE.Group();
  private readonly pistonArrows: THREE.ArrowHelper[] = [];
  private readonly rodForceLines: THREE.LineSegments;
  private readonly rodForcePositions: Float32Array;
  private readonly crankTorqueArrow: THREE.ArrowHelper;

  // 3D Dry-Sump Lubrication & HV Ignition Pulse Flow System
  public readonly flowGroup = new THREE.Group();
  private readonly oilPressurePaths: THREE.CatmullRomCurve3[] = [];
  private readonly oilScavengePaths: THREE.CatmullRomCurve3[] = [];
  private readonly magLeftFeederCurve: THREE.CatmullRomCurve3;
  private readonly magRightFeederCurve: THREE.CatmullRomCurve3;
  private readonly cylFrontLeadCurves: THREE.CatmullRomCurve3[] = [];
  private readonly cylRearLeadCurves: THREE.CatmullRomCurve3[] = [];

  private readonly pressureParticles: THREE.Points;
  private readonly pressurePositions: Float32Array;
  private readonly scavengeParticles: THREE.Points;
  private readonly scavengePositions: Float32Array;
  private readonly ignitionPulseParticles: THREE.Points;
  private readonly ignitionPulsePositions: Float32Array;
  private flowPhase = 0;

  // 3D NACA Aerodynamic Ram-Air Thermal Cooling Streamlines & Particles
  public readonly airflowGroup = new THREE.Group();
  private readonly airflowStreamLines: THREE.Line[] = [];
  private readonly airflowParticles: THREE.Points;
  private readonly airflowPositions: Float32Array;
  private readonly airflowColors: Float32Array;
  private airflowPhase = 0;
  private lastBuiltFlapDeg = -999;

  // 3D Metrology Point-to-Point Caliper Ruler
  public readonly caliperGroup = new THREE.Group();
  private readonly caliperSphereA: THREE.Mesh;
  private readonly caliperSphereB: THREE.Mesh;
  private readonly caliperLine: THREE.Line;
  private readonly caliperLinePos = new Float32Array(6);
  private readonly caliperBadge: HTMLDivElement;
  private caliperFirstHit: { point: THREE.Vector3; partId: string } | null = null;
  private currentMeasurement: CaliperMeasurement | null = null;
  private onCaliperChange?: (m: CaliperMeasurement | null, waitingSecond: boolean) => void;

  constructor(
    containerParent: HTMLElement,
    private readonly engine: RadialEngine3D,
    private readonly onPickPart: (partId: string) => void
  ) {
    // 1) Build 2D/SVG Callout Leader-Line DOM Overlay
    this.domLayer = document.createElement('div');
    this.domLayer.className = 'callout-overlay-layer hud-hideable hidden';
    containerParent.appendChild(this.domLayer);

    this.svgEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.svgEl.setAttribute('class', 'callout-svg');
    this.domLayer.appendChild(this.svgEl);

    for (const def of KEY_CALLOUT_DEFS) {
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
      line.setAttribute('fill', 'none');
      line.setAttribute('stroke', 'rgba(223, 168, 76, 0.72)');
      line.setAttribute('stroke-width', '1.15');
      this.svgEl.appendChild(line);

      const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      dot.setAttribute('r', '3.0');
      dot.setAttribute('fill', '#dfa84c');
      this.svgEl.appendChild(dot);

      const badge = document.createElement('button');
      badge.type = 'button';
      badge.className = 'callout-pin-badge';
      badge.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.onPickPart(def.partId);
      });
      this.domLayer.appendChild(badge);

      this.pinEls.push({ def, line, dot, badge });
    }

    // 2) Build 3D Kinematic Force & Velocity Vector Group inside Engine Root
    this.vectorGroup.name = 'KinematicForceVectors';
    this.vectorGroup.visible = false;
    this.engine.root.add(this.vectorGroup);

    for (let i = 0; i < ENGINE_SPECS.cylinderCount; i++) {
      const a = i * ENGINE_SPECS.sectorAngleRad;
      const dir = new THREE.Vector3(Math.sin(a), Math.cos(a), 0);
      const arrow = new THREE.ArrowHelper(dir, new THREE.Vector3(), 0.8, 0xdfa84c, 0.22, 0.13);
      this.pistonArrows.push(arrow);
      this.vectorGroup.add(arrow);
    }

    this.rodForcePositions = new Float32Array(ENGINE_SPECS.cylinderCount * 6);
    const rodGeom = new THREE.BufferGeometry();
    rodGeom.setAttribute('position', new THREE.BufferAttribute(this.rodForcePositions, 3));
    const rodMat = new THREE.LineBasicMaterial({
      color: 0x56b4e9,
      transparent: true,
      opacity: 0.88,
      depthTest: false
    });
    this.rodForceLines = new THREE.LineSegments(rodGeom, rodMat);
    this.rodForceLines.renderOrder = 25;
    this.rodForceLines.frustumCulled = false;
    this.vectorGroup.add(this.rodForceLines);

    this.crankTorqueArrow = new THREE.ArrowHelper(
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(0, ENGINE_SPECS.crankRadius, 0.55),
      0.85,
      0x5cc8a1,
      0.22,
      0.13
    );
    this.vectorGroup.add(this.crankTorqueArrow);

    // 3) Build 3D Dry-Sump Oil Circuit & Dual-Magneto HV Ignition Pulse Flow System
    this.flowGroup.name = 'LubricationAndIgnitionFlowOverlay';
    this.flowGroup.visible = false;
    this.engine.root.add(this.flowGroup);

    const cylToWorld = (i: number, lx: number, ly: number, lz: number): THREE.Vector3 => {
      const ang = -i * ENGINE_SPECS.sectorAngleRad;
      const c = Math.cos(ang);
      const s = Math.sin(ang);
      return new THREE.Vector3(lx * c - ly * s, lx * s + ly * c, lz);
    };

    // Pressurized Golden Oil Feed Gallery Curves
    this.oilPressurePaths.push(
      // Rear pressure pump -> rear crank journal -> center crank gallery -> nose thrust bearing -> governor -> prop bore!
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.39, -0.62, -2.10),
        new THREE.Vector3(0.0, -0.58, -1.96),
        new THREE.Vector3(0.0, 0.0, -1.45),
        new THREE.Vector3(0.0, 0.0, -0.35),
        new THREE.Vector3(0.0, 0.0, 0.65),
        new THREE.Vector3(0.0, 0.0, 1.72),
        new THREE.Vector3(0.42, 0.96, 1.62),
        new THREE.Vector3(0.46, 0.34, 1.94),
        new THREE.Vector3(0.0, 0.0, 2.75)
      ]),
      // External pressure feed line from rear oil pump to front cam/tappet gallery
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.36, -0.54, -1.92),
        new THREE.Vector3(-1.58, -1.08, -0.82),
        new THREE.Vector3(-1.52, -1.02, 0.66),
        new THREE.Vector3(-1.15, 0.0, 0.96),
        new THREE.Vector3(0.0, 1.15, 0.96)
      ])
    );

    // Amber Scavenge Oil Return Curves (Left & Right rocker-box perimeter rings -> 6 o'clock dry sump -> rear scavenge pump!)
    const rightChainPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 4; i++) {
      rightChainPts.push(cylToWorld(i, 0.0, 4.76, 0.14));
      rightChainPts.push(cylToWorld(i, 0.82, 4.68, 0.28));
    }
    rightChainPts.push(
      new THREE.Vector3(0.56, -3.50, 0.16),
      new THREE.Vector3(0.24, -2.25, 0.04),
      new THREE.Vector3(0.20, -2.18, -0.52),
      new THREE.Vector3(0.42, -1.92, -1.18),
      new THREE.Vector3(0.32, -0.62, -1.92)
    );
    this.oilScavengePaths.push(new THREE.CatmullRomCurve3(rightChainPts));

    const leftChainPts: THREE.Vector3[] = [cylToWorld(0, -0.82, 4.68, 0.28)];
    for (let i = 8; i >= 5; i--) {
      leftChainPts.push(cylToWorld(i, 0.0, 4.76, 0.14));
      leftChainPts.push(cylToWorld(i, -0.82, 4.68, 0.28));
    }
    leftChainPts.push(
      new THREE.Vector3(-0.56, -3.50, 0.16),
      new THREE.Vector3(-0.24, -2.25, 0.04),
      new THREE.Vector3(0.0, -2.20, -0.30)
    );
    this.oilScavengePaths.push(new THREE.CatmullRomCurve3(leftChainPts));

    // Front nose drainback line into 6 o'clock sump
    this.oilScavengePaths.push(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.22, -1.15, 1.32),
        new THREE.Vector3(-0.30, -1.95, 0.88),
        new THREE.Vector3(-0.20, -2.12, 0.32)
      ])
    );

    const ringR = 1.53;
    const ringZ = 1.25;
    this.magLeftFeederCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.89, 0.50, -1.98),
      new THREE.Vector3(-1.84, 0.96, -1.25),
      new THREE.Vector3(-1.94, 0.98, 0.22),
      new THREE.Vector3(-ringR * 0.88, ringR * 0.475, ringZ)
    ]);
    this.magRightFeederCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.89, 0.50, -1.98),
      new THREE.Vector3(1.84, 0.96, -1.25),
      new THREE.Vector3(1.94, 0.98, 0.22),
      new THREE.Vector3(ringR * 0.88, ringR * 0.475, ringZ)
    ]);

    for (let i = 0; i < 9; i++) {
      const baseAng = i * ENGINE_SPECS.sectorAngleRad;
      const fAng = baseAng - 0.075;
      this.cylFrontLeadCurves.push(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(Math.sin(fAng) * ringR, Math.cos(fAng) * ringR, ringZ),
          cylToWorld(i, -0.22, 2.28, 1.09),
          cylToWorld(i, -0.18, 3.38, 1.04),
          cylToWorld(i, 0, 4.30, 1.04)
        ])
      );
      const rAng = baseAng + 0.21;
      this.cylRearLeadCurves.push(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(Math.sin(rAng) * ringR, Math.cos(rAng) * ringR, ringZ),
          cylToWorld(i, 0.84, 2.32, 0.50),
          cylToWorld(i, 0.80, 3.62, -0.68),
          cylToWorld(i, 0, 4.30, -1.04)
        ])
      );
    }

    // Guide schematic hairlines inside flowGroup so oil galleries are legible through opaque metal!
    for (const pc of this.oilPressurePaths) {
      const lineG = new THREE.BufferGeometry().setFromPoints(pc.getPoints(48));
      const lineM = new THREE.LineBasicMaterial({
        color: 0xffc845,
        transparent: true,
        opacity: 0.62,
        depthTest: false
      });
      const l = new THREE.Line(lineG, lineM);
      l.renderOrder = 22;
      this.flowGroup.add(l);
    }
    for (const sc of this.oilScavengePaths) {
      const lineG = new THREE.BufferGeometry().setFromPoints(sc.getPoints(64));
      const lineM = new THREE.LineBasicMaterial({
        color: 0xd97328,
        transparent: true,
        opacity: 0.52,
        depthTest: false
      });
      const l = new THREE.Line(lineG, lineM);
      l.renderOrder = 22;
      this.flowGroup.add(l);
    }

    const glowTex = this.createGlowDotTexture();

    // 72 Pressurized Oil Particles (includes live crankpin + 9 pushrod oil feeds!)
    const pCount = 72;
    this.pressurePositions = new Float32Array(pCount * 3);
    const pGeom = new THREE.BufferGeometry();
    pGeom.setAttribute('position', new THREE.BufferAttribute(this.pressurePositions, 3));
    this.pressureParticles = new THREE.Points(
      pGeom,
      new THREE.PointsMaterial({
        color: 0xffd24c,
        size: 0.26,
        map: glowTex,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthTest: false,
        depthWrite: false
      })
    );
    this.pressureParticles.renderOrder = 26;
    this.pressureParticles.frustumCulled = false;
    this.flowGroup.add(this.pressureParticles);

    // 64 Scavenge Return Oil Particles
    const sCount = 64;
    this.scavengePositions = new Float32Array(sCount * 3);
    const sGeom = new THREE.BufferGeometry();
    sGeom.setAttribute('position', new THREE.BufferAttribute(this.scavengePositions, 3));
    this.scavengeParticles = new THREE.Points(
      sGeom,
      new THREE.PointsMaterial({
        color: 0xe66c22,
        size: 0.23,
        map: glowTex,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthTest: false,
        depthWrite: false
      })
    );
    this.scavengeParticles.renderOrder = 26;
    this.scavengeParticles.frustumCulled = false;
    this.flowGroup.add(this.scavengeParticles);

    // 36 Cyan-White High-Voltage Ignition Energy Pulses!
    const igCount = 36;
    this.ignitionPulsePositions = new Float32Array(igCount * 3);
    const igGeom = new THREE.BufferGeometry();
    igGeom.setAttribute('position', new THREE.BufferAttribute(this.ignitionPulsePositions, 3));
    this.ignitionPulseParticles = new THREE.Points(
      igGeom,
      new THREE.PointsMaterial({
        color: 0x6ce6ff,
        size: 0.34,
        map: glowTex,
        transparent: true,
        opacity: 0.98,
        blending: THREE.AdditiveBlending,
        depthTest: false,
        depthWrite: false
      })
    );
    this.ignitionPulseParticles.renderOrder = 28;
    this.ignitionPulseParticles.frustumCulled = false;
    this.flowGroup.add(this.ignitionPulseParticles);

    // 3B) Build 3D NACA Aerodynamic Ram-Air Cooling Streamlines & Thermal Heat-Exchange Particles
    this.airflowGroup.name = 'NacaAerodynamicCoolingStreamlines';
    this.airflowGroup.visible = false;
    this.engine.root.add(this.airflowGroup);

    const streamMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.46,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    for (let s = 0; s < 18; s++) {
      const sg = new THREE.BufferGeometry();
      sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(28 * 3), 3));
      sg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(28 * 3), 3));
      const sl = new THREE.Line(sg, streamMat);
      sl.frustumCulled = false;
      sl.renderOrder = 21;
      this.airflowStreamLines.push(sl);
      this.airflowGroup.add(sl);
    }

    const airPCount = 144; // 8 particles along each of the 18 fin/baffle streamlines!
    this.airflowPositions = new Float32Array(airPCount * 3);
    this.airflowColors = new Float32Array(airPCount * 3);
    const airPGeom = new THREE.BufferGeometry();
    airPGeom.setAttribute('position', new THREE.BufferAttribute(this.airflowPositions, 3));
    airPGeom.setAttribute('color', new THREE.BufferAttribute(this.airflowColors, 3));
    this.airflowParticles = new THREE.Points(
      airPGeom,
      new THREE.PointsMaterial({
        size: 0.25,
        map: glowTex,
        vertexColors: true,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    this.airflowParticles.renderOrder = 25;
    this.airflowParticles.frustumCulled = false;
    this.airflowGroup.add(this.airflowParticles);
    this.rebuildAirflowStreamCurves(this.engine.getCowlFlapAngleDeg());

    // 4) Build 3D Point-to-Point Metrology Caliper Ruler
    this.caliperGroup.name = 'MetrologyCaliper3D';
    this.caliperGroup.visible = false;
    this.engine.root.add(this.caliperGroup);

    const markerMat = new THREE.MeshBasicMaterial({
      color: 0xdfa84c,
      depthTest: false
    });
    const markerGeom = new THREE.SphereGeometry(0.052, 14, 12);
    this.caliperSphereA = new THREE.Mesh(markerGeom, markerMat);
    this.caliperSphereB = new THREE.Mesh(markerGeom, markerMat);
    this.caliperSphereA.renderOrder = 30;
    this.caliperSphereB.renderOrder = 30;

    const calLineGeom = new THREE.BufferGeometry();
    calLineGeom.setAttribute('position', new THREE.BufferAttribute(this.caliperLinePos, 3));
    this.caliperLine = new THREE.Line(
      calLineGeom,
      new THREE.LineBasicMaterial({
        color: 0xffc857,
        depthTest: false,
        transparent: true,
        opacity: 0.95
      })
    );
    this.caliperLine.renderOrder = 29;
    this.caliperLine.frustumCulled = false;
    this.caliperGroup.add(this.caliperSphereA, this.caliperSphereB, this.caliperLine);

    this.caliperBadge = document.createElement('div');
    this.caliperBadge.className = 'caliper-floating-badge hud-hideable hidden';
    containerParent.appendChild(this.caliperBadge);
  }

  private createGlowDotTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.78)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }

  public setCalloutsEnabled(enabled: boolean): void {
    this.calloutsEnabled = enabled;
    this.domLayer.classList.toggle('hidden', !enabled);
  }

  public setVectorsEnabled(enabled: boolean): void {
    this.vectorsEnabled = enabled;
    this.vectorGroup.visible = enabled;
  }

  public setOilFlowEnabled(enabled: boolean): void {
    this.oilFlowEnabled = enabled;
    this.flowGroup.visible = enabled;
  }

  public setAirflowEnabled(enabled: boolean): void {
    this.airflowEnabled = enabled;
    this.airflowGroup.visible = enabled;
    if (enabled) {
      this.rebuildAirflowStreamCurves(this.engine.getCowlFlapAngleDeg());
    }
  }

  private sampleAirflowPointAndThermalColor(
    streamIdx: number,
    u: number,
    flapDeg: number,
    outPos: THREE.Vector3,
    outCol: THREE.Color
  ): void {
    // 18 radial channels: even indices flow over cylinder head/barrel fin crowns; odd indices squeeze through inter-cylinder pressure baffles!
    const isBaffleChannel = streamIdx % 2 === 1;
    const ang = (streamIdx / 18) * Math.PI * 2;
    const flapRad = THREE.MathUtils.degToRad(flapDeg);
    const exitFlare = Math.tan(flapRad) * 1.15;

    let r: number;
    let z: number;
    if (u < 0.32) {
      // Forward NACA intake throat compression (+Z = 3.1 -> +0.85)
      const t = u / 0.32;
      z = THREE.MathUtils.lerp(3.10, 0.85, t);
      const rIn = isBaffleChannel ? 3.25 : 3.65;
      const rChest = isBaffleChannel ? 3.45 : 4.55;
      r = THREE.MathUtils.lerp(rIn, rChest, t * t * (3 - 2 * t));
    } else if (u < 0.68) {
      // Finned cylinder barrel & V-head heat-exchange zone (+0.85 -> -0.82)
      const t = (u - 0.32) / 0.36;
      z = THREE.MathUtils.lerp(0.85, -0.82, t);
      const rMid = isBaffleChannel ? 3.55 : 4.82;
      const rHinge = isBaffleChannel ? 5.18 : 5.46;
      r = THREE.MathUtils.lerp(rMid, rHinge, t);
    } else {
      // Trailing 12-petal fish-gill cowl flap exit jet (-0.82 -> -2.45), deflected outward by cowl flap angle!
      const t = (u - 0.68) / 0.32;
      z = THREE.MathUtils.lerp(-0.82, -2.45, t);
      const rHinge = isBaffleChannel ? 5.18 : 5.46;
      r = rHinge + (0.22 + exitFlare) * t;
    }

    // Subtle helical propwash swirl component
    const swirlAng = ang + (u - 0.2) * 0.09;
    outPos.set(Math.sin(swirlAng) * r, Math.cos(swirlAng) * r, z);

    // Thermal color ramp: Cool cyan intake ram air -> warm golden fin heat pickup -> coral-orange heated exhaust wake!
    if (u < 0.34) {
      outCol.setRGB(0.22, 0.78, 1.0);
    } else if (u < 0.66) {
      const th = (u - 0.34) / 0.32;
      outCol.setRGB(
        THREE.MathUtils.lerp(0.22, 1.0, th),
        THREE.MathUtils.lerp(0.78, 0.68, th),
        THREE.MathUtils.lerp(1.0, 0.22, th)
      );
    } else {
      const th = (u - 0.66) / 0.34;
      outCol.setRGB(
        1.0,
        THREE.MathUtils.lerp(0.68, 0.36, th),
        THREE.MathUtils.lerp(0.22, 0.12, th)
      );
    }
  }

  private rebuildAirflowStreamCurves(flapDeg: number): void {
    this.lastBuiltFlapDeg = flapDeg;
    const pt = new THREE.Vector3();
    const col = new THREE.Color();
    const segs = 27;

    for (let s = 0; s < this.airflowStreamLines.length; s++) {
      const line = this.airflowStreamLines[s];
      const posAttr = line.geometry.attributes.position as THREE.BufferAttribute;
      const colAttr = line.geometry.attributes.color as THREE.BufferAttribute;
      for (let k = 0; k <= segs; k++) {
        const u = k / segs;
        this.sampleAirflowPointAndThermalColor(s, u, flapDeg, pt, col);
        posAttr.setXYZ(k, pt.x, pt.y, pt.z);
        colAttr.setXYZ(k, col.r, col.g, col.b);
      }
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
    }
  }

  public setCaliperMode(
    active: boolean,
    onChange?: (m: CaliperMeasurement | null, waitingSecond: boolean) => void
  ): void {
    this.caliperModeActive = active;
    if (onChange) this.onCaliperChange = onChange;
    if (!active) {
      this.clearCaliper();
    } else {
      this.onCaliperChange?.(this.currentMeasurement, this.caliperFirstHit !== null);
    }
  }

  public clearCaliper(): void {
    this.caliperFirstHit = null;
    this.currentMeasurement = null;
    this.caliperGroup.visible = false;
    this.caliperBadge.classList.add('hidden');
    this.onCaliperChange?.(null, false);
  }

  /**
   * Records a 3D surface hit when `caliperModeActive === true`.
   * Scale convention across RADIAL IX: `1.0 Three.js unit = 100.0 mm` (e.g. `crankRadius = 0.66` -> `132.0 mm` stroke!).
   */
  public recordCaliperPoint(worldPoint: THREE.Vector3, partId: string): void {
    const localPt = this.engine.root.worldToLocal(worldPoint.clone());
    if (!this.caliperFirstHit) {
      this.caliperFirstHit = { point: localPt, partId };
      this.currentMeasurement = null;
      this.caliperGroup.visible = true;
      this.caliperSphereA.visible = true;
      this.caliperSphereA.position.copy(localPt);
      this.caliperSphereB.visible = false;
      this.caliperLine.visible = false;
      this.caliperBadge.classList.add('hidden');
      this.onCaliperChange?.(null, true);
    } else {
      const pA = this.caliperFirstHit.point;
      const pB = localPt;
      const dxMm = Math.abs(pB.x - pA.x) * 100.0;
      const dyMm = Math.abs(pB.y - pA.y) * 100.0;
      const dzMm = Math.abs(pB.z - pA.z) * 100.0;
      const distanceMm = pA.distanceTo(pB) * 100.0;

      this.currentMeasurement = {
        pointA: pA.clone(),
        pointB: pB.clone(),
        partIdA: this.caliperFirstHit.partId,
        partIdB: partId,
        distanceMm,
        dxMm,
        dyMm,
        dzMm
      };
      this.caliperFirstHit = null; // Next click starts a fresh measurement!

      this.caliperSphereA.visible = true;
      this.caliperSphereB.visible = true;
      this.caliperLine.visible = true;
      this.caliperSphereA.position.copy(pA);
      this.caliperSphereB.position.copy(pB);
      this.caliperLinePos[0] = pA.x;
      this.caliperLinePos[1] = pA.y;
      this.caliperLinePos[2] = pA.z;
      this.caliperLinePos[3] = pB.x;
      this.caliperLinePos[4] = pB.y;
      this.caliperLinePos[5] = pB.z;
      (this.caliperLine.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;

      this.onCaliperChange?.(this.currentMeasurement, false);
    }
  }

  public getCaliperMeasurement(): CaliperMeasurement | null {
    return this.currentMeasurement;
  }

  public update(
    snap: EngineKinematicSnapshot,
    camera: THREE.Camera,
    lang: Language,
    uiHidden: boolean,
    dt = 0.016
  ): void {
    // 1) Update 3D Kinematic Force & Velocity Vectors
    if (this.vectorsEnabled) {
      const zPlane = 0.52;
      for (let i = 0; i < snap.cylinders.length; i++) {
        const c = snap.cylinders[i];
        const arrow = this.pistonArrows[i];
        const isMisfiring = this.misfireCylinders.has(i) || this.magnetoMode === 'off';

        const strokeColor =
          c.stroke === 'power'
            ? isMisfiring
              ? 0x555d66
              : 0xff9f2e
            : c.stroke === 'compression'
            ? 0xe86446
            : c.stroke === 'intake'
            ? 0x4db8ff
            : 0xa4b0be;

        const gasScale =
          isMisfiring
            ? 0.15
            : this.magnetoMode === 'both'
            ? 1.0
            : 0.94; // Single-magneto 3–5% power drop!
        const inwardGasPush =
          c.stroke === 'power' ? (-0.35 - c.gasPressureNorm * 1.15) * gasScale : 0;
        const signedMag =
          Math.abs(inwardGasPush) > 0.2
            ? inwardGasPush
            : THREE.MathUtils.clamp(c.velocityMps * 0.14, -1.15, 1.15) || 0.35;

        const dirSign = signedMag >= 0 ? 1 : -1;
        const vecLen = Math.max(0.32, Math.min(1.38, Math.abs(signedMag)));

        arrow.position.set(c.wristPinX, c.wristPinY, zPlane);
        arrow.setDirection(new THREE.Vector3(c.ux * dirSign, c.uy * dirSign, 0).normalize());
        arrow.setLength(vecLen, 0.22, 0.12);
        arrow.setColor(strokeColor);

        const ptr = i * 6;
        this.rodForcePositions[ptr] = c.knuckleX;
        this.rodForcePositions[ptr + 1] = c.knuckleY;
        this.rodForcePositions[ptr + 2] = zPlane;
        this.rodForcePositions[ptr + 3] = c.wristPinX;
        this.rodForcePositions[ptr + 4] = c.wristPinY;
        this.rodForcePositions[ptr + 5] = zPlane;
      }
      (this.rodForceLines.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;

      const cx = snap.crankpinX;
      const cy = snap.crankpinY;
      const tang = new THREE.Vector3(cy, -cx, 0).normalize();
      if (tang.lengthSq() > 0.1) {
        this.crankTorqueArrow.position.set(cx, cy, zPlane + 0.08);
        this.crankTorqueArrow.setDirection(tang);
        this.crankTorqueArrow.setLength(0.88, 0.22, 0.13);
      }
    }

    // 2) Update Live 3D Dry-Sump Oil Circulation & Dual-Ignition HV Pulses
    if (this.oilFlowEnabled) {
      const flowSpeed = 0.16 + Math.min(1.2, (snap.rpm * snap.visualScale) / 160);
      this.flowPhase = (this.flowPhase + dt * flowSpeed) % 1.0;

      const tmpPt = new THREE.Vector3();
      // A) 72 Pressurized Oil Particles: 45 along galleries + 9 radial crankpin-to-wristpin splash jets + 18 pushrod feeds
      let pIdx = 0;
      for (let k = 0; k < 30; k++) {
        const u = (k / 30 + this.flowPhase) % 1.0;
        this.oilPressurePaths[0].getPoint(u, tmpPt);
        this.pressurePositions[pIdx++] = tmpPt.x;
        this.pressurePositions[pIdx++] = tmpPt.y;
        this.pressurePositions[pIdx++] = tmpPt.z;
      }
      for (let k = 0; k < 15; k++) {
        const u = (k / 15 + this.flowPhase * 1.1) % 1.0;
        this.oilPressurePaths[1].getPoint(u, tmpPt);
        this.pressurePositions[pIdx++] = tmpPt.x;
        this.pressurePositions[pIdx++] = tmpPt.y;
        this.pressurePositions[pIdx++] = tmpPt.z;
      }
      // 9 Dynamic Crankpin -> Connecting-Rod -> Wrist-Pin Oil Throw Jets!
      for (let i = 0; i < 9; i++) {
        const c = snap.cylinders[i];
        const u = (this.flowPhase * 2.2 + i * 0.11) % 1.0;
        this.pressurePositions[pIdx++] = THREE.MathUtils.lerp(snap.crankpinX, c.wristPinX, u);
        this.pressurePositions[pIdx++] = THREE.MathUtils.lerp(snap.crankpinY, c.wristPinY, u);
        this.pressurePositions[pIdx++] = 0.0;
      }
      // 18 Pushrod upward oil-metering pulses (2 per cylinder)
      for (let i = 0; i < 9; i++) {
        const ang = -i * ENGINE_SPECS.sectorAngleRad;
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        for (const side of [-1, 1]) {
          const u = (this.flowPhase * 1.6 + i * 0.13 + (side > 0 ? 0.5 : 0)) % 1.0;
          const lx = THREE.MathUtils.lerp(side * 0.19, side * 0.484, u);
          const ly = THREE.MathUtils.lerp(1.48, 4.64, u);
          const lz = THREE.MathUtils.lerp(1.08, 0.82, u);
          this.pressurePositions[pIdx++] = lx * cosA - ly * sinA;
          this.pressurePositions[pIdx++] = lx * sinA + ly * cosA;
          this.pressurePositions[pIdx++] = lz;
        }
      }
      (this.pressureParticles.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;

      // B) 64 Scavenge Return Oil Particles
      let sIdx = 0;
      const counts = [28, 26, 10];
      for (let pathIdx = 0; pathIdx < 3; pathIdx++) {
        const cnt = counts[pathIdx];
        for (let k = 0; k < cnt; k++) {
          const u = (k / cnt + this.flowPhase * 0.85) % 1.0;
          this.oilScavengePaths[pathIdx].getPoint(u, tmpPt);
          this.scavengePositions[sIdx++] = tmpPt.x;
          this.scavengePositions[sIdx++] = tmpPt.y;
          this.scavengePositions[sIdx++] = tmpPt.z;
        }
      }
      (this.scavengeParticles.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;

      // C) 36 Synchronized High-Voltage Ignition Pulses along Active Magneto Trunks & Firing Cylinder Leads!
      let igIdx = 0;
      const leftMagActive = this.magnetoMode === 'both' || this.magnetoMode === 'left';
      const rightMagActive = this.magnetoMode === 'both' || this.magnetoMode === 'right';
      const fireIdx = Math.max(0, Math.min(8, snap.activeFiringCylinder - 1));
      const cylMisfire = this.misfireCylinders.has(fireIdx);

      // 18 pulses on Left Magneto -> Front Spark Plugs
      for (let k = 0; k < 18; k++) {
        if (!leftMagActive || cylMisfire) {
          this.ignitionPulsePositions[igIdx++] = 0;
          this.ignitionPulsePositions[igIdx++] = 0;
          this.ignitionPulsePositions[igIdx++] = -999;
          continue;
        }
        const u = (k / 18 + this.flowPhase * 3.4) % 1.0;
        if (k < 8) {
          this.magLeftFeederCurve.getPoint(u, tmpPt);
        } else {
          this.cylFrontLeadCurves[fireIdx].getPoint(u, tmpPt);
        }
        this.ignitionPulsePositions[igIdx++] = tmpPt.x;
        this.ignitionPulsePositions[igIdx++] = tmpPt.y;
        this.ignitionPulsePositions[igIdx++] = tmpPt.z;
      }

      // 18 pulses on Right Magneto -> Rear Spark Plugs
      for (let k = 0; k < 18; k++) {
        if (!rightMagActive || cylMisfire) {
          this.ignitionPulsePositions[igIdx++] = 0;
          this.ignitionPulsePositions[igIdx++] = 0;
          this.ignitionPulsePositions[igIdx++] = -999;
          continue;
        }
        const u = (k / 18 + this.flowPhase * 3.4) % 1.0;
        if (k < 8) {
          this.magRightFeederCurve.getPoint(u, tmpPt);
        } else {
          this.cylRearLeadCurves[fireIdx].getPoint(u, tmpPt);
        }
        this.ignitionPulsePositions[igIdx++] = tmpPt.x;
        this.ignitionPulsePositions[igIdx++] = tmpPt.y;
        this.ignitionPulsePositions[igIdx++] = tmpPt.z;
      }
      (this.ignitionPulseParticles.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }

    // 2B) Update Live 3D NACA Aerodynamic Ram-Air Cooling Streamlines & Thermal Particles
    if (this.airflowEnabled) {
      const flapDeg = this.engine.getCowlFlapAngleDeg();
      if (Math.abs(flapDeg - this.lastBuiltFlapDeg) > 0.25) {
        this.rebuildAirflowStreamCurves(flapDeg);
      }
      // Cooling mass flow scales with propwash RPM AND cowl-flap exit area!
      const flapMassFactor = 0.55 + (flapDeg / 30) * 0.75;
      const propwashSpeed = (0.20 + Math.min(1.35, (snap.rpm * snap.visualScale) / 150)) * flapMassFactor;
      this.airflowPhase = (this.airflowPhase + dt * propwashSpeed) % 1.0;

      const tmpAirPt = new THREE.Vector3();
      const tmpAirCol = new THREE.Color();
      let aPtr = 0;
      for (let s = 0; s < 18; s++) {
        for (let p = 0; p < 8; p++) {
          const u = (p / 8 + this.airflowPhase + (s % 3) * 0.04) % 1.0;
          this.sampleAirflowPointAndThermalColor(s, u, flapDeg, tmpAirPt, tmpAirCol);
          this.airflowPositions[aPtr] = tmpAirPt.x;
          this.airflowPositions[aPtr + 1] = tmpAirPt.y;
          this.airflowPositions[aPtr + 2] = tmpAirPt.z;
          this.airflowColors[aPtr] = tmpAirCol.r;
          this.airflowColors[aPtr + 1] = tmpAirCol.g;
          this.airflowColors[aPtr + 2] = tmpAirCol.b;
          aPtr += 3;
        }
      }
      (this.airflowParticles.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (this.airflowParticles.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    }

    // 3) Project 3D Metrology Caliper Floating Readout Badge
    if (this.currentMeasurement && !uiHidden) {
      const midW = this.currentMeasurement.pointA
        .clone()
        .add(this.currentMeasurement.pointB)
        .multiplyScalar(0.5);
      this.engine.root.localToWorld(midW);
      const proj = midW.project(camera);
      if (proj.z < 1.0) {
        const sx = (proj.x * 0.5 + 0.5) * window.innerWidth;
        const sy = (-proj.y * 0.5 + 0.5) * window.innerHeight;
        this.caliperBadge.classList.remove('hidden');
        this.caliperBadge.style.left = `${THREE.MathUtils.clamp(sx, 90, window.innerWidth - 140)}px`;
        this.caliperBadge.style.top = `${THREE.MathUtils.clamp(sy - 18, 68, window.innerHeight - 96)}px`;
        this.caliperBadge.innerHTML = `<strong>${this.currentMeasurement.distanceMm.toFixed(
          1
        )} mm</strong><span>ΔX ${this.currentMeasurement.dxMm.toFixed(
          1
        )} · ΔY ${this.currentMeasurement.dyMm.toFixed(
          1
        )} · ΔZ ${this.currentMeasurement.dzMm.toFixed(1)}</span>`;
      } else {
        this.caliperBadge.classList.add('hidden');
      }
    } else {
      this.caliperBadge.classList.add('hidden');
    }

    // 4) Update Projected 3D Leader-Line Part Callouts
    if (!this.calloutsEnabled || uiHidden) {
      return;
    }

    const w = window.innerWidth;
    const h = window.innerHeight;
    this.svgEl.setAttribute('viewBox', `0 0 ${w} ${h}`);

    const camPos = new THREE.Vector3();
    camera.getWorldPosition(camPos);

    const anchorW = new THREE.Vector3();
    const elbowW = new THREE.Vector3();
    const projA = new THREE.Vector3();
    const projB = new THREE.Vector3();

    const placedLeftY: number[] = [];
    const placedRightY: number[] = [];
    const minVerticalGap = 30;

    for (const item of this.pinEls) {
      const rec = PARTS_MAP.get(item.def.partId);
      if (!rec) continue;

      const pid = item.def.partId;
      const optionalHidden =
        (pid === 'variable_propeller' && !this.engine.isPropellerInstalled()) ||
        (pid === 'naca_cowling' && !this.engine.isCowlingInstalled()) ||
        !this.engine.isLayerVisible(rec.system);
      if (optionalHidden) {
        item.badge.style.display = 'none';
        item.line.style.display = 'none';
        item.dot.style.display = 'none';
        continue;
      }

      anchorW.copy(item.def.anchorLocal);
      this.engine.engineAssembly.localToWorld(anchorW);

      const toCam = camPos.clone().sub(anchorW).normalize();
      const partOutNorm = anchorW.clone().normalize();
      const facing = partOutNorm.dot(toCam);

      projA.copy(anchorW).project(camera);
      if (projA.z > 1.0 || facing < -0.22) {
        item.badge.style.display = 'none';
        item.line.style.display = 'none';
        item.dot.style.display = 'none';
        continue;
      }

      elbowW.copy(anchorW).add(item.def.radialOutOffset);
      projB.copy(elbowW).project(camera);

      const ax = (projA.x * 0.5 + 0.5) * w;
      const ay = (-projA.y * 0.5 + 0.5) * h;
      let bx = (projB.x * 0.5 + 0.5) * w;
      let by = (-projB.y * 0.5 + 0.5) * h;

      bx = THREE.MathUtils.clamp(bx, 128, w - 190);
      by = THREE.MathUtils.clamp(by, 84, h - 120);

      const shelfDir = bx >= ax ? 1 : -1;
      const bucket = shelfDir > 0 ? placedRightY : placedLeftY;

      for (let pass = 0; pass < 4; pass++) {
        for (const prevY of bucket) {
          if (Math.abs(by - prevY) < minVerticalGap) {
            by = by >= prevY ? prevY + minVerticalGap : prevY - minVerticalGap;
            by = THREE.MathUtils.clamp(by, 84, h - 120);
          }
        }
      }
      bucket.push(by);

      const sx = bx + shelfDir * 18;

      item.badge.style.display = 'inline-flex';
      item.line.style.display = 'block';
      item.dot.style.display = 'block';

      item.dot.setAttribute('cx', ax.toFixed(1));
      item.dot.setAttribute('cy', ay.toFixed(1));
      item.line.setAttribute(
        'points',
        `${ax.toFixed(1)},${ay.toFixed(1)} ${bx.toFixed(1)},${by.toFixed(1)} ${sx.toFixed(1)},${by.toFixed(1)}`
      );

      const labelName = lang === 'zh' ? rec.nameZh : rec.nameEn;
      item.badge.innerHTML = `<span class="c-num">${String(rec.number).padStart(2, '0')}</span><span>${labelName}</span>`;
      item.badge.style.left = `${sx}px`;
      item.badge.style.top = `${by}px`;
      item.badge.style.transform = shelfDir > 0 ? 'translate(0, -50%)' : 'translate(-100%, -50%)';
    }
  }
}
