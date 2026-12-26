import './ui/styles.css';
import gsap from 'gsap';
import * as THREE from 'three';
import { EngineAudioSystem } from './audio/EngineAudio';
import { BlueprintOverlay } from './engine/BlueprintOverlay';
import { ENGINE_SPECS, TAU } from './engine/constants';
import { CutawayManager } from './engine/CutawayManager';
import { EngineeringOverlays } from './engine/EngineeringOverlays';
import { RadialKinematics } from './engine/kinematics';
import { EngineMaterialLibrary } from './engine/materials';
import { RadialEngine3D } from './engine/RadialEngine3D';
import { CinemaDirector } from './scene/CinemaDirector';
import { StudioScene } from './scene/StudioScene';
import { AnalyticsPanel } from './ui/AnalyticsPanel';
import { UIManager } from './ui/UIManager';

/**
 * RADIAL IX — Nine-Cylinder Radial Aircraft Engine
 * Main Interactive 3D Application Controller
 */
class RadialIXApplication {
  private studio!: StudioScene;
  private mats!: EngineMaterialLibrary;
  private kinematics!: RadialKinematics;
  private engine!: RadialEngine3D;
  private cutaway!: CutawayManager;
  private blueprint!: BlueprintOverlay;
  private audio!: EngineAudioSystem;
  private cinema!: CinemaDirector;
  private analytics!: AnalyticsPanel;
  private overlays!: EngineeringOverlays;
  private ui!: UIManager;

  // Engine dynamic motion state (Single unified crankshaft angle θ!)
  private crankAngleRad = 0;
  private isRunning = false;
  private targetRpm = 60;
  private currentRpm = 0;
  private visualScale = 1.0;

  // Raycasting & Direct 3D Output-Shaft Hand-Cranking
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private pointerDownPos = { x: 0, y: 0 };
  private draggingShaft = false;
  private prevShaftDragAngle = 0;

  private lastFrameTime = performance.now();
  private introFinished = false;

  public async init(): Promise<void> {
    const progressBar = document.getElementById('intro-progress-bar') as HTMLElement;
    const progressPct = document.getElementById('intro-progress-pct') as HTMLElement;
    const stageLabel = document.getElementById('intro-stage-label') as HTMLElement;
    const setProgress = async (pct: number, label: string) => {
      if (progressBar) progressBar.style.width = `${pct}%`;
      if (progressPct) progressPct.textContent = `${pct}%`;
      if (stageLabel) stageLabel.textContent = label;
      await new Promise((r) => requestAnimationFrame(() => r(null)));
    };

    await setProgress(14, 'INITIALIZING WEBGL2 STUDIO & PMREM HDRI...');
    const container = document.getElementById('canvas-container')!;
    this.studio = new StudioScene(container);

    await setProgress(32, 'SYNTHESIZING PBR METALLURGICAL TEXTURES...');
    this.mats = new EngineMaterialLibrary();

    await setProgress(48, 'CALIBRATING MASTER & 8 ARTICULATING ROD KINEMATICS...');
    this.kinematics = new RadialKinematics();

    await setProgress(76, 'MACHINING 52-PART NINE-CYLINDER RADIAL ASSEMBLY...');
    this.engine = new RadialEngine3D(this.kinematics, this.mats);
    this.studio.scene.add(this.engine.root);

    await setProgress(90, 'CONFIGURING STENCIL CUTAWAY, BLUEPRINT CAD & ACOUSTICS...');
    this.cutaway = new CutawayManager(this.engine);
    this.blueprint = new BlueprintOverlay('blueprint-overlay', this.engine);
    this.studio.onRenderStencilCap = (renderer, camera) => {
      this.cutaway.renderStencilCap(
        renderer,
        camera,
        this.blueprint.enabled,
        this.blueprint.lightPaperTheme
      );
    };
    this.audio = new EngineAudioSystem();

    this.cinema = new CinemaDirector({
      setTargetRpm: (rpm) => {
        this.targetRpm = rpm;
        this.isRunning = rpm > 0;
      },
      setVisualScale: (sc) => {
        this.visualScale = sc;
      },
      setExplosion: (v) => {
        this.engine.setExplosionProgress(v);
      },
      setOilFlow: (active) => {
        if (this.overlays && this.overlays.oilFlowEnabled !== active) {
          this.overlays.setOilFlowEnabled(active);
          document.getElementById('btn-bar-oilflow')?.classList.toggle('active', active);
        }
      },
      cutaway: this.cutaway,
      studio: this.studio,
      engine: this.engine,
      showHeroTitle: (vis) => {
        this.ui?.showCinemaHeroTitle(vis);
      }
    });

    const uiRootEl = document.getElementById('ui-root')!;
    void uiRootEl;
    this.analytics = new AnalyticsPanel(document.body, this.kinematics, (rad) => {
      this.setCrankAngle(rad, true);
    });

    this.overlays = new EngineeringOverlays(document.body, this.engine, (partId) => {
      this.ui.openPartDetails(partId);
      this.focusOnPart(partId);
    });

    this.ui = new UIManager(
      this.studio,
      this.engine,
      this.cutaway,
      this.blueprint,
      this.audio,
      this.cinema,
      this.analytics,
      this.overlays,
      {
        isRunning: () => this.isRunning,
        setRunning: (run) => this.setEngineRunning(run),
        getTargetRpm: () => this.targetRpm,
        setTargetRpm: (rpm) => {
          this.targetRpm = THREE.MathUtils.clamp(rpm, 0, 2400);
        },
        getVisualScale: () => this.visualScale,
        setVisualScale: (sc) => {
          this.visualScale = sc;
        },
        getCrankAngleRad: () => this.crankAngleRad,
        setCrankAngleRad: (rad, pauseRun = true) => this.setCrankAngle(rad, pauseRun),
        stepToFiring: (dir) => {
          const next = this.kinematics.stepToFiringEvent(this.crankAngleRad, dir);
          gsap.to(this, {
            crankAngleRad: next,
            duration: 0.28,
            ease: 'power2.out',
            onStart: () => {
              this.isRunning = false;
            }
          });
        },
        resetCamera: (preset = 'hero') => this.animateCameraPreset(preset),
        focusCylinder: (cylIndex) => this.focusOnCylinder(cylIndex),
        focusPart: (partId) => this.focusOnPart(partId),
        toggleAutoRotate: () => {
          this.studio.controls.autoRotate = !this.studio.controls.autoRotate;
          this.studio.controls.autoRotateSpeed = 1.1;
          return this.studio.controls.autoRotate;
        },
        isAutoRotate: () => this.studio.controls.autoRotate,
        setExplosionAnimated: (target) => {
          const proxy = { v: this.engine.getExplosionProgress() };
          gsap.to(proxy, {
            v: target,
            duration: 0.85,
            ease: 'power3.inOut',
            onUpdate: () => this.engine.setExplosionProgress(proxy.v)
          });
        }
      }
    );

    // Expose safe non-intrusive debug inspection hook for browser verification
    (window as any).__RADIAL_IX__ = {
      app: this,
      engine: this.engine,
      kinematics: this.kinematics,
      studio: this.studio,
      ui: this.ui,
      cutaway: this.cutaway,
      overlays: this.overlays,
      analytics: this.analytics
    };

    this.bindEvents();
    await setProgress(100, 'READY — LAUNCHING STUDIO...');

    // Start render loop immediately so studio light-up ritual is visible behind fading intro!
    this.lastFrameTime = performance.now();
    requestAnimationFrame((t) => this.animate(t));

    this.playLaunchRitual();
  }

  // ============================================================================
  // Chapter 13: Ceremonial Studio Light-Up & Camera Reveal (4.8s, Skippable)
  // ============================================================================

  private playLaunchRitual(): void {
    const overlay = document.getElementById('intro-overlay');
    const skipBtn = document.getElementById('intro-skip-btn');

    // Start from dramatic dark silhouette & 32° side-front low-key angle
    this.studio.keyLight.intensity = 0.05;
    this.studio.fillLight.intensity = 0.0;
    this.studio.rimLight.intensity = 0.25;
    this.studio.topStripLight.intensity = 0.0;
    this.studio.copperBounceLight.intensity = 0.0;
    this.studio.rearStudioLight.intensity = 0.0;

    this.studio.perspCamera.position.set(11.4, 3.1, 18.2);
    this.studio.controls.target.set(0, 0.05, 0);
    this.studio.controls.update();

    this.targetRpm = 24;
    this.isRunning = true;

    const tl = gsap.timeline({
      onComplete: () => {
        this.finishIntro();
      }
    });

    tl.to(overlay, {
      opacity: 0,
      duration: 0.75,
      delay: 0.35,
      ease: 'power2.out',
      onComplete: () => overlay?.classList.add('fade-out')
    })
      // Sequential studio lighting turn-on: Rim -> Overhead Strip -> Soft Key -> Cool Fill & Warm Copper Bounce
      .to(this.studio.rimLight, { intensity: 3.0, duration: 0.8, ease: 'power2.out' }, 0.45)
      .to(this.studio.topStripLight, { intensity: 0.72, duration: 0.8, ease: 'power2.out' }, 0.85)
      .to(this.studio.keyLight, { intensity: 2.25, duration: 1.1, ease: 'power2.out' }, 1.15)
      .to(
        this.studio.fillLight,
        { intensity: 0.92, duration: 0.9, ease: 'power2.out' },
        1.55
      )
      .to(
        this.studio.copperBounceLight,
        { intensity: 1.05, duration: 0.9, ease: 'power2.out' },
        1.65
      )
      .to(
        this.studio.rearStudioLight,
        { intensity: 0.95, duration: 0.9, ease: 'power2.out' },
        1.65
      )
      // Smooth 30° side-front glide into hero showcase framing (occupying ~80% screen height cleanly)
      .to(
        this.studio.perspCamera.position,
        {
          x: 6.4,
          y: 1.9,
          z: 18.4,
          duration: 3.4,
          ease: 'power3.out'
        },
        0.55
      );

    skipBtn?.addEventListener('click', () => {
      tl.progress(1);
      this.finishIntro();
    });
  }

  private finishIntro(): void {
    if (this.introFinished) return;
    this.introFinished = true;
    document.getElementById('intro-overlay')?.classList.add('fade-out');
    this.studio.keyLight.intensity = 2.25;
    this.studio.fillLight.intensity = 0.92;
    this.studio.rimLight.intensity = 3.0;
    this.studio.topStripLight.intensity = 0.72;
    this.studio.copperBounceLight.intensity = 1.05;
    this.studio.rearStudioLight.intensity = 0.95;
    this.targetRpm = 60;
  }

  // ============================================================================
  // Main Loop & Mechanical Speed Physics
  // ============================================================================

  private setEngineRunning(run: boolean): void {
    if (run && !this.isRunning && this.currentRpm < 15) {
      this.audio.playStarterEngage();
    }
    this.isRunning = run;
  }

  private setCrankAngle(rad: number, pauseRun: boolean): void {
    if (pauseRun) {
      this.isRunning = false;
      this.currentRpm = 0;
    }
    this.crankAngleRad = rad;
  }

  private animate(now: number): void {
    requestAnimationFrame((t) => this.animate(t));

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) * 0.001));
    this.lastFrameTime = now;

    // 1. Update Cinema Director if active
    this.cinema.update(dt);

    // 2. Smooth mechanical inertia acceleration, cockpit Mag-Drop & cylinder misfire torque physics
    // Pause mechanical running when deeply exploded (> 72%) per Chapter 9 Mode 3, auto-resume on reassembly!
    const deepExploded = this.engine.getExplosionProgress() > 0.72;
    const magMode = this.overlays.magnetoMode;
    const misfireCount = this.overlays.misfireCylinders.size;
    // Authentic aircraft run-up physics: single magneto causes ~4.2% RPM Mag-Drop; OFF grounds ignition; misfires cut torque!
    const magRpmFactor =
      magMode === 'off' ? 0.0 : magMode === 'left' || magMode === 'right' ? 0.958 : 1.0;
    const healthRpmFactor =
      misfireCount >= 7 ? 0.0 : Math.max(0.28, 1.0 - misfireCount * 0.082);
    const desiredRpm =
      this.isRunning && !deepExploded ? this.targetRpm * magRpmFactor * healthRpmFactor : 0;

    const accelRate = desiredRpm > this.currentRpm ? 2.6 : 1.9;
    this.currentRpm += (desiredRpm - this.currentRpm) * Math.min(1, dt * accelRate);
    if (Math.abs(this.currentRpm - desiredRpm) < 0.08) {
      this.currentRpm = desiredRpm;
    }

    // Advance unified crankshaft angle θ
    // Anti-stroboscopic / wagon-wheel safeguard at high visual RPM (avoids 40° 9-cyl and 120° 3-blade harmonic lock @ 60Hz!)
    const effectiveVisualRpm = this.currentRpm * this.visualScale;
    let deltaRad = ((effectiveVisualRpm * TAU) / 60) * dt;
    if (Math.abs(deltaRad) > 0.88) {
      const excess = Math.abs(deltaRad) - 0.88;
      // Golden-ratio irrational visual phase increment prevents both crankshaft and 3-blade propeller from freezing or reversing
      deltaRad = Math.sign(deltaRad) * (0.88 + (excess % 0.37) * 0.6180339);
    }
    this.crankAngleRad += deltaRad;

    // 3. Evaluate exact Master + 8 Articulating Rod kinematics & 720° 4-stroke cycle
    const snapshot = this.kinematics.evaluate(
      this.crankAngleRad,
      this.currentRpm,
      this.visualScale
    );

    // 4. Drive all 3D parts, valves, helical springs & combustion FX (+ subtle torsional vibration when misfire simulated!)
    this.engine.updateKinematics(snapshot, dt);
    if (this.overlays.misfireCylinders.size > 0 && this.currentRpm > 5) {
      const fireIdx = Math.max(0, Math.min(8, snapshot.activeFiringCylinder - 1));
      const shakeAmp = this.overlays.misfireCylinders.has(fireIdx) ? 0.014 : 0.005;
      this.engine.engineAssembly.rotation.z =
        Math.sin(this.crankAngleRad * 4.5) * shakeAmp * Math.min(1, this.currentRpm / 120);
    } else {
      this.engine.engineAssembly.rotation.z = 0;
    }

    // 5. Update procedural crank-synchronized radial engine audio (coupled with magneto switch & misfire skip!)
    this.audio.update(
      this.crankAngleRad,
      effectiveVisualRpm,
      this.currentRpm,
      this.overlays.magnetoMode,
      this.overlays.misfireCylinders
    );

    // 6. Render WebGL2 Studio + EffectComposer
    this.studio.render(dt);

    // 7. Render Blueprint CAD Overlay, 3D Callout/Vector/Oil/Caliper Overlays & Engineering Analytics if active
    this.blueprint.render(this.studio.activeCamera, this.ui.lang);
    this.overlays.update(snapshot, this.studio.activeCamera, this.ui.lang, this.ui.uiHidden, dt);
    this.analytics.render(snapshot);

    // 8. Refresh HUD telemetry & 3D coordinate gizmo
    this.ui.updateFrame(
      snapshot,
      this.studio.activeCamera,
      this.studio.getPerformanceMetrics()
    );
  }

  // ============================================================================
  // Camera Presets, Part Picking, Direct Output-Shaft Cranking & Keyboard Shortcuts
  // ============================================================================

  public animateCameraPreset(
    preset: 'hero' | 'front' | 'cyl1' | 'rear' | 'left' | 'right' | 'top' | 'bottom'
  ): void {
    const poses: Record<
      string,
      { pos: [number, number, number]; target: [number, number, number] }
    > = {
      hero: { pos: [6.2, 1.85, 18.4], target: [0, 0.05, 0] },
      front: { pos: [0.0, 0.05, 19.0], target: [0, 0.05, 0] },
      cyl1: { pos: [2.2, 3.85, 5.8], target: [0, 3.65, 0] },
      rear: { pos: [-4.4, 1.7, -18.2], target: [0, 0.0, -0.8] },
      left: { pos: [-18.5, 0.8, 0.6], target: [0, 0.05, 0] },
      right: { pos: [18.5, 0.8, 0.6], target: [0, 0.05, 0] },
      top: { pos: [0.0, 19.2, 1.2], target: [0, 0.05, 0] },
      bottom: { pos: [0.0, -18.8, -1.2], target: [0, -0.4, -0.4] }
    };
    const p = poses[preset] ?? poses.hero;

    gsap.to(this.studio.perspCamera.position, {
      x: p.pos[0],
      y: p.pos[1],
      z: p.pos[2],
      duration: 0.95,
      ease: 'power3.inOut'
    });
    gsap.to(this.studio.controls.target, {
      x: p.target[0],
      y: p.target[1],
      z: p.target[2],
      duration: 0.95,
      ease: 'power3.inOut'
    });
  }

  public focusOnCylinder(cylIndex: number): void {
    const a = cylIndex * ENGINE_SPECS.sectorAngleRad;
    const ux = Math.sin(a);
    const uy = Math.cos(a);
    const tx = ux * 3.65;
    const ty = uy * 3.65;
    // Slight tangential offset so 3D depth of the V-ear valves, springs, and piston crown reads crisply!
    const px = tx + uy * 1.45;
    const py = ty - ux * 1.45;

    gsap.to(this.studio.perspCamera.position, {
      x: px,
      y: py,
      z: 6.1,
      duration: 0.9,
      ease: 'power3.inOut'
    });
    gsap.to(this.studio.controls.target, {
      x: tx,
      y: ty,
      z: 0.0,
      duration: 0.9,
      ease: 'power3.inOut'
    });
  }

  private focusOnPart(partId: string): void {
    const { center, distance } = this.engine.getPartFocusTarget(partId);
    const camDir = this.studio.perspCamera.position
      .clone()
      .sub(this.studio.controls.target)
      .normalize();
    if (camDir.lengthSq() < 0.01) camDir.set(0.35, 0.2, 0.9);
    const dest = center.clone().addScaledVector(camDir, distance);

    gsap.to(this.studio.perspCamera.position, {
      x: dest.x,
      y: dest.y,
      z: dest.z,
      duration: 0.85,
      ease: 'power3.out'
    });
    gsap.to(this.studio.controls.target, {
      x: center.x,
      y: center.y,
      z: center.z,
      duration: 0.85,
      ease: 'power3.out'
    });
  }

  private raycastEngineHit(
    clientX: number,
    clientY: number
  ): { partId: string; point: THREE.Vector3 } | null {
    this.pointerNdc.x = (clientX / window.innerWidth) * 2 - 1;
    this.pointerNdc.y = -(clientY / window.innerHeight) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.studio.activeCamera);

    const visibleMeshes = this.engine.allMeshes.filter((m) => m.visible);
    const hits = this.raycaster.intersectObjects(visibleMeshes, false);
    if (hits.length === 0) return null;

    // Respect active local clipping planes during raycast picking!
    for (const hit of hits) {
      const mat = hit.object instanceof THREE.Mesh ? (hit.object.material as THREE.Material) : null;
      if (mat && mat.clippingPlanes && mat.clippingPlanes.length > 0) {
        if (mat.clipIntersection) {
          const clippedAll = mat.clippingPlanes.every(
            (pl) => pl.distanceToPoint(hit.point) < 0
          );
          if (clippedAll) continue;
        } else {
          const clippedAny = mat.clippingPlanes.some(
            (pl) => pl.distanceToPoint(hit.point) < 0
          );
          if (clippedAny) continue;
        }
      }
      const pid = hit.object.userData.partId as string | undefined;
      if (pid) return { partId: pid, point: hit.point.clone() };
    }
    return null;
  }

  private pickPartAt(clientX: number, clientY: number): string | null {
    return this.raycastEngineHit(clientX, clientY)?.partId ?? null;
  }

  private bindEvents(): void {
    const dom = this.studio.renderer.domElement;

    window.addEventListener('resize', () => {
      this.studio.handleResize();
      this.blueprint.resize();
    });

    // Pointer Down: check if dragging propeller shaft / flange in Hand-Crank mode!
    dom.addEventListener('pointerdown', (ev) => {
      this.pointerDownPos = { x: ev.clientX, y: ev.clientY };

      if (this.ui.mode === 'handCrank' && ev.button === 0) {
        const hitPart = this.pickPartAt(ev.clientX, ev.clientY);
        if (hitPart === 'prop_shaft' || hitPart === 'prop_flange') {
          this.draggingShaft = true;
          this.studio.controls.enabled = false;
          dom.setPointerCapture(ev.pointerId);
          this.prevShaftDragAngle = this.screenAngleAroundOrigin(ev.clientX, ev.clientY);
        }
      }
    });

    dom.addEventListener('pointermove', (ev) => {
      if (this.draggingShaft) {
        const curAng = this.screenAngleAroundOrigin(ev.clientX, ev.clientY);
        let delta = curAng - this.prevShaftDragAngle;
        if (delta > Math.PI) delta -= TAU;
        if (delta < -Math.PI) delta += TAU;
        this.prevShaftDragAngle = curAng;
        this.setCrankAngle(this.crankAngleRad + delta, true);
        return;
      }

      if (ev.buttons !== 0 || this.ui.uiHidden) {
        this.engine.setHoveredPart(null);
        this.ui.updateHoverTooltip(null, 0, 0);
        return;
      }

      const pid = this.pickPartAt(ev.clientX, ev.clientY);
      this.engine.setHoveredPart(pid);
      dom.style.cursor = pid ? 'pointer' : 'grab';
      this.ui.updateHoverTooltip(pid, ev.clientX, ev.clientY);
    });

    dom.addEventListener('pointerleave', () => {
      this.engine.setHoveredPart(null);
      dom.style.cursor = 'grab';
      this.ui.updateHoverTooltip(null, 0, 0);
    });

    window.addEventListener('pointermove', (ev) => {
      if (ev.target !== dom && !this.draggingShaft) {
        this.engine.setHoveredPart(null);
        this.ui.updateHoverTooltip(null, 0, 0);
      }
    });

    dom.addEventListener('pointerup', (ev) => {
      if (this.draggingShaft) {
        this.draggingShaft = false;
        this.studio.controls.enabled = true;
        return;
      }

      // Click (minimal drag distance) -> Select part and open encyclopedia detail!
      const dist = Math.hypot(
        ev.clientX - this.pointerDownPos.x,
        ev.clientY - this.pointerDownPos.y
      );
      if (dist < 5 && ev.button === 0) {
        const hitInfo = this.raycastEngineHit(ev.clientX, ev.clientY);
        if (this.overlays.caliperModeActive && hitInfo) {
          this.overlays.recordCaliperPoint(hitInfo.point, hitInfo.partId);
          return;
        }
        if (hitInfo) {
          this.ui.openPartDetails(hitInfo.partId);
        } else if (!this.ui.quizActive) {
          this.ui.clearPartSelection();
        }
      }
    });

    // Double-click -> Smooth camera focus onto clicked component (or reset hero view if background)
    dom.addEventListener('dblclick', (ev) => {
      const pid = this.pickPartAt(ev.clientX, ev.clientY);
      if (pid) {
        this.ui.openPartDetails(pid);
        this.focusOnPart(pid);
      } else {
        this.ui.clearPartSelection();
        this.animateCameraPreset('hero');
      }
    });

    // Chapter 16: Full Desktop Keyboard Shortcuts
    window.addEventListener('keydown', (ev) => {
      if (
        document.activeElement &&
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)
      ) {
        if (ev.key === 'Escape') (document.activeElement as HTMLElement).blur();
        return;
      }

      switch (ev.code) {
        case 'Space':
          ev.preventDefault();
          if (this.targetRpm < 1 && !this.isRunning) this.targetRpm = 60;
          this.setEngineRunning(!this.isRunning);
          break;
        case 'KeyR':
          this.animateCameraPreset('hero');
          break;
        case 'KeyE':
          this.ui.setMode(this.ui.mode === 'explode' ? 'overview' : 'explode');
          break;
        case 'KeyC':
          this.ui.setMode(this.ui.mode === 'cutaway' ? 'overview' : 'cutaway');
          break;
        case 'KeyT':
          this.ui.setMode(this.ui.mode === 'xray' ? 'overview' : 'xray');
          break;
        case 'KeyF':
          this.ui.toggleFullscreen();
          break;
        case 'KeyH':
          this.engine.setHoveredPart(null);
          this.ui.updateHoverTooltip(null, 0, 0);
          this.ui.setUiHidden(!this.ui.uiHidden);
          break;
        case 'KeyM':
          this.ui.toggleSound();
          break;
        case 'KeyL': {
          const nextL = !this.overlays.calloutsEnabled;
          this.overlays.setCalloutsEnabled(nextL);
          document.getElementById('btn-top-callouts')?.classList.toggle('active', nextL);
          break;
        }
        case 'KeyV': {
          const nextV = !this.overlays.vectorsEnabled;
          this.overlays.setVectorsEnabled(nextV);
          document.getElementById('btn-bar-vectors')?.classList.toggle('active', nextV);
          break;
        }
        case 'KeyO': {
          this.ui.toggleOilFlow();
          break;
        }
        case 'KeyK': {
          this.ui.toggleCaliperMode();
          break;
        }
        case 'KeyP': {
          this.ui.togglePropeller();
          break;
        }
        case 'KeyA': {
          this.ui.toggleAirflow();
          break;
        }
        case 'Digit1':
          this.ui.setCamPresetSelection('hero');
          this.animateCameraPreset('hero');
          break;
        case 'Digit2':
          this.ui.setCamPresetSelection('front');
          this.animateCameraPreset('front');
          break;
        case 'Digit3':
          this.ui.setCamPresetSelection('rear');
          this.animateCameraPreset('rear');
          break;
        case 'Digit4':
          this.ui.setCamPresetSelection('left');
          this.animateCameraPreset('left');
          break;
        case 'Digit5':
          this.ui.setCamPresetSelection('right');
          this.animateCameraPreset('right');
          break;
        case 'Digit6':
          this.ui.setCamPresetSelection('cyl1');
          this.animateCameraPreset('cyl1');
          break;
        case 'Slash':
          if (ev.shiftKey || ev.key === '?') {
            this.ui.toggleHelpModal();
          }
          break;
        case 'Escape':
          if (this.ui.isHelpModalOpen()) {
            this.ui.toggleHelpModal(false);
          } else if (this.ui.uiHidden) {
            this.ui.setUiHidden(false);
          } else if (this.overlays.caliperModeActive) {
            this.ui.toggleCaliperMode();
          } else if (this.analytics.visible) {
            this.analytics.setVisible(false);
          } else if (this.ui.mode !== 'overview') {
            this.ui.setMode('overview');
          } else {
            this.engine.setIsolatedPart(null);
            this.ui.clearPartSelection();
          }
          break;
      }
    });
  }

  private screenAngleAroundOrigin(clientX: number, clientY: number): number {
    const center = new THREE.Vector3(0, 0, 1.8).project(this.studio.activeCamera);
    const ox = (center.x * 0.5 + 0.5) * window.innerWidth;
    const oy = (-center.y * 0.5 + 0.5) * window.innerHeight;
    return Math.atan2(clientX - ox, -(clientY - oy));
  }
}

const app = new RadialIXApplication();
app.init().catch((err) => console.error('RADIAL IX Init Error:', err));
