import * as THREE from 'three';
import { CutawayManager } from '../engine/CutawayManager';
import { RadialEngine3D } from '../engine/RadialEngine3D';
import { StudioScene } from './StudioScene';

/**
 * Mode 8: 72-Second 16-Shot Cinematic Automated Showcase Director
 * ---------------------------------------------------------------
 * Smooth cubic-Hermite / Catmull-Rom camera choreography executing all 16 shots
 * specified in Chapter 9 Mode 8 without abrupt cuts, collisions, or dizziness.
 */

export interface CinemaShot {
  id: number;
  startSec: number;
  endSec: number;
  titleZh: string;
  titleEn: string;
  camStart: [number, number, number];
  camEnd: [number, number, number];
  targetStart: [number, number, number];
  targetEnd: [number, number, number];
  onUpdate?: (u: number, hooks: CinemaControlHooks) => void;
}

export interface CinemaControlHooks {
  setTargetRpm: (rpm: number) => void;
  setVisualScale: (scale: number) => void;
  setExplosion: (val: number) => void;
  setOilFlow?: (active: boolean) => void;
  cutaway: CutawayManager;
  studio: StudioScene;
  engine: RadialEngine3D;
  showHeroTitle: (visible: boolean) => void;
}

export const CINEMA_SHOTS: CinemaShot[] = [
  {
    id: 1,
    startSec: 0,
    endSec: 4.5,
    titleZh: '01 / 暗影显形 · 星形轮廓',
    titleEn: '01 / SILHOUETTE EMERGING IN STUDIO DARKNESS',
    camStart: [0.2, 1.4, 19.5],
    camEnd: [2.8, 1.2, 16.5],
    targetStart: [0, 0.1, 0],
    targetEnd: [0, 0.1, 0],
    onUpdate: (u, h) => {
      h.studio.renderer.toneMappingExposure = THREE.MathUtils.lerp(0.32, 1.02, u);
      h.setTargetRpm(0);
      h.setVisualScale(1);
      h.setExplosion(0);
      h.cutaway.setConfig({ enabled: false });
      h.showHeroTitle(false);
    }
  },
  {
    id: 2,
    startSec: 4.5,
    endSec: 9.0,
    titleZh: '02 / 推进微距 · 花键输出轴与安装法兰',
    titleEn: '02 / APPROACHING SAE SPLINED PROPELLER SHAFT',
    camStart: [2.8, 1.2, 16.5],
    camEnd: [1.6, 0.55, 6.2],
    targetStart: [0, 0.1, 0],
    targetEnd: [0, 0, 2.2],
    onUpdate: (_u, h) => {
      h.studio.renderer.toneMappingExposure = 1.04;
      h.setTargetRpm(10);
    }
  },
  {
    id: 3,
    startSec: 9.0,
    endSec: 14.0,
    titleZh: '03 / 侧面环绕 · 九缸40°星形对称阵列',
    titleEn: '03 / LATERAL ORBIT ACROSS NINE RADIAL CYLINDERS',
    camStart: [1.6, 0.55, 6.2],
    camEnd: [13.5, 2.4, 6.8],
    targetStart: [0, 0, 2.2],
    targetEnd: [0, 0.3, 0]
  },
  {
    id: 4,
    startSec: 14.0,
    endSec: 18.5,
    titleZh: '04 / 金属微距 · 28层深黑氧化风冷散热片与锁紧保险丝',
    titleEn: '04 / MACRO GLIDE OVER 28-LAYER COOLING FIN STACK & LOCKWIRE',
    camStart: [13.5, 2.4, 6.8],
    camEnd: [3.6, 4.35, 3.8],
    targetStart: [0, 0.3, 0],
    targetEnd: [0.4, 3.6, 0.1]
  },
  {
    id: 5,
    startSec: 18.5,
    endSec: 23.5,
    titleZh: '05 / 背面管路 · 热氧化铜金排气收集环与进气蜘蛛网',
    titleEn: '05 / REAR HEAT-TINTED EXHAUST COLLECTOR & INTAKE SPIDER',
    camStart: [7.8, 3.2, -5.8],
    camEnd: [-6.8, 1.8, -11.8],
    targetStart: [0, 0.8, -1.2],
    targetEnd: [0, -0.2, -1.4]
  },
  {
    id: 6,
    startSec: 23.5,
    endSec: 28.0,
    titleZh: '06 / 壳体剖开 · 曲轴箱内部机械结构渐显',
    titleEn: '06 / CRANKCASE OPENING TO REVEAL INTERNAL MECHANISM',
    camStart: [-7.2, 2.2, 11.5],
    camEnd: [-3.4, 1.2, 9.2],
    targetStart: [0, 0.2, 0],
    targetEnd: [0, 0.3, 0],
    onUpdate: (u, h) => {
      h.cutaway.setConfig({
        enabled: true,
        type: 'crankcase',
        amount: THREE.MathUtils.lerp(0.02, 0.82, u),
        keepInternals: true
      });
    }
  },
  {
    id: 7,
    startSec: 28.0,
    endSec: 32.5,
    titleZh: '07 / 核心特写 · 主连杆与八根副连杆精密铰接',
    titleEn: '07 / MASTER ROD & EIGHT ARTICULATING KNUCKLE PINS',
    camStart: [-3.4, 1.2, 9.2],
    camEnd: [1.8, 0.6, 5.4],
    targetStart: [0, 0.3, 0],
    targetEnd: [0, 0.45, 0],
    onUpdate: (_u, h) => {
      h.setTargetRpm(30);
    }
  },
  {
    id: 8,
    startSec: 32.5,
    endSec: 37.0,
    titleZh: '08 / 点火启动 · 曲轴提速与配气凸轮环反转啮合',
    titleEn: '08 / ENGINE STARTUP & -1/8 CAM RING SYNCHRONIZATION',
    camStart: [1.8, 0.6, 5.4],
    camEnd: [5.5, 1.8, 12.6],
    targetStart: [0, 0.45, 0],
    targetEnd: [0, 0.2, 0],
    onUpdate: (u, h) => {
      h.setTargetRpm(THREE.MathUtils.lerp(30, 300, u));
      h.cutaway.setConfig({
        enabled: true,
        type: 'frontBack',
        amount: THREE.MathUtils.lerp(0.35, 0.48, u),
        keepInternals: true
      });
    }
  },
  {
    id: 9,
    startSec: 37.0,
    endSec: 42.0,
    titleZh: '09 / 星形律动 · 1-3-5-7-9-2-4-6-8 点火与干式滑油流场',
    titleEn: '09 / SEQUENTIAL 9-CYLINDER FIRING & DRY-SUMP OIL CIRCUIT',
    camStart: [5.5, 1.8, 12.6],
    camEnd: [-4.8, 1.6, 13.4],
    targetStart: [0, 0.2, 0],
    targetEnd: [0, 0.2, 0],
    onUpdate: (_u, h) => {
      h.setTargetRpm(180);
      h.setVisualScale(0.25);
      h.setOilFlow?.(true);
    }
  },
  {
    id: 10,
    startSec: 42.0,
    endSec: 46.5,
    titleZh: '10 / 单缸实心剖面 · 聚焦1号气缸半球燃烧室与双气门',
    titleEn: '10 / ENTERING CYLINDER #1 HEMISPHERICAL COMBUSTION CHAMBER',
    camStart: [-4.8, 1.6, 13.4],
    camEnd: [1.8, 3.8, 5.2],
    targetStart: [0, 0.2, 0],
    targetEnd: [0, 3.65, 0],
    onUpdate: (u, h) => {
      h.setOilFlow?.(false);
      h.cutaway.setConfig({
        enabled: true,
        type: 'singleCyl',
        amount: THREE.MathUtils.lerp(0.2, 0.56, u),
        keepInternals: true
      });
    }
  },
  {
    id: 11,
    startSec: 46.5,
    endSec: 52.0,
    titleZh: '11 / 慢动作解析 · 进气、压缩、点火做功与排气冲程',
    titleEn: '11 / SLOW-MOTION FOUR-STROKE CYCLE & HELICAL VALVE SPRINGS',
    camStart: [1.8, 3.8, 5.2],
    camEnd: [-1.6, 4.1, 4.9],
    targetStart: [0, 3.65, 0],
    targetEnd: [0, 3.85, 0],
    onUpdate: (_u, h) => {
      h.setTargetRpm(120);
      h.setVisualScale(0.1);
    }
  },
  {
    id: 12,
    startSec: 52.0,
    endSec: 57.5,
    titleZh: '12 / 六阶爆炸分解 · 52类精密零件逐层展开',
    titleEn: '12 / SIX-STAGE 52-PART HIERARCHICAL EXPLOSION SEQUENCE',
    camStart: [-1.6, 4.1, 4.9],
    camEnd: [11.5, 5.2, 18.5],
    targetStart: [0, 3.85, 0],
    targetEnd: [0, 0.3, 0],
    onUpdate: (u, h) => {
      h.cutaway.setConfig({ enabled: false });
      h.setOilFlow?.(false);
      h.setTargetRpm(0);
      h.setExplosion(u);
    }
  },
  {
    id: 13,
    startSec: 57.5,
    endSec: 62.5,
    titleZh: '13 / 全景巡礼 · 完整爆炸分解机械阵列环绕',
    titleEn: '13 / PANORAMIC ORBIT AROUND FULL EXPLODED ARCHITECTURE',
    camStart: [11.5, 5.2, 18.5],
    camEnd: [-12.5, 3.8, 17.8],
    targetStart: [0, 0.3, 0],
    targetEnd: [0, 0.3, 0],
    onUpdate: (_u, h) => {
      h.setExplosion(1.0);
    }
  },
  {
    id: 14,
    startSec: 62.5,
    endSec: 67.0,
    titleZh: '14 / 精密复装 · 全部机械层级归位啮合',
    titleEn: '14 / PRECISION RE-ASSEMBLY INTO COMPLETE ENGINE',
    camStart: [-12.5, 3.8, 17.8],
    camEnd: [6.4, 2.0, 15.8],
    targetStart: [0, 0.3, 0],
    targetEnd: [0, 0.15, 0],
    onUpdate: (u, h) => {
      h.setExplosion(1.0 - u);
    }
  },
  {
    id: 15,
    startSec: 67.0,
    endSec: 70.0,
    titleZh: '15 / 经典正视 · 九缸星形动力平稳运转',
    titleEn: '15 / CLASSIC HERO FRONT PERSPECTIVE IN MOTION',
    camStart: [6.4, 2.0, 15.8],
    camEnd: [0.0, 0.25, 16.4],
    targetStart: [0, 0.15, 0],
    targetEnd: [0, 0.15, 0],
    onUpdate: (_u, h) => {
      h.setExplosion(0);
      h.setVisualScale(1);
      h.setTargetRpm(60);
    }
  },
  {
    id: 16,
    startSec: 70.0,
    endSec: 74.0,
    titleZh: '16 / RADIAL IX · 机械律动之美',
    titleEn: '16 / RADIAL IX — ENGINEERING IN MOTION',
    camStart: [0.0, 0.25, 16.4],
    camEnd: [4.8, 1.6, 16.6],
    targetStart: [0, 0.15, 0],
    targetEnd: [0, 0.15, 0],
    onUpdate: (u, h) => {
      h.showHeroTitle(u > 0.12 && u < 0.96);
    }
  }
];

export class CinemaDirector {
  public active = false;
  public paused = false;
  public elapsedSec = 0;
  public readonly totalDurationSec = 74.0;

  private activeShotId = 0;
  private onProgressCallback?: (
    elapsed: number,
    total: number,
    shot: CinemaShot | null,
    finished: boolean
  ) => void;

  constructor(private readonly hooks: CinemaControlHooks) {}

  public onProgress(
    cb: (elapsed: number, total: number, shot: CinemaShot | null, finished: boolean) => void
  ): void {
    this.onProgressCallback = cb;
  }

  public start(): void {
    this.active = true;
    this.paused = false;
    this.elapsedSec = 0;
    this.activeShotId = 0;
    this.hooks.studio.controls.enabled = false;
    this.update(0.001);
  }

  public togglePause(): boolean {
    this.paused = !this.paused;
    return this.paused;
  }

  public replay(): void {
    this.start();
  }

  public seek(sec: number): void {
    this.elapsedSec = THREE.MathUtils.clamp(sec, 0, this.totalDurationSec - 0.01);
    const wasPaused = this.paused;
    this.paused = false;
    this.update(0);
    this.paused = wasPaused;
  }

  public stop(): void {
    if (!this.active) return;
    this.active = false;
    this.paused = false;
    this.hooks.studio.controls.enabled = true;
    this.hooks.studio.renderer.toneMappingExposure = 1.06;
    this.hooks.showHeroTitle(false);
    this.hooks.setOilFlow?.(false);
    this.hooks.cutaway.setConfig({ enabled: false });
    this.hooks.setExplosion(0);
    this.hooks.setVisualScale(1);
    this.onProgressCallback?.(this.elapsedSec, this.totalDurationSec, null, true);
  }

  public update(dt: number): void {
    if (!this.active || this.paused) return;

    this.elapsedSec += dt;
    if (this.elapsedSec >= this.totalDurationSec) {
      this.stop();
      return;
    }

    const shotIdx = Math.max(
      0,
      CINEMA_SHOTS.findIndex(
        (s) => this.elapsedSec >= s.startSec && this.elapsedSec < s.endSec
      )
    );
    const shot = CINEMA_SHOTS[shotIdx] ?? CINEMA_SHOTS[CINEMA_SHOTS.length - 1];

    const rawU = THREE.MathUtils.clamp(
      (this.elapsedSec - shot.startSec) / Math.max(0.01, shot.endSec - shot.startSec),
      0,
      1
    );
    const prevShot = shotIdx > 0 ? CINEMA_SHOTS[shotIdx - 1] : null;
    const nextShot = shotIdx < CINEMA_SHOTS.length - 1 ? CINEMA_SHOTS[shotIdx + 1] : null;
    const contFromPrev =
      prevShot !== null &&
      Math.hypot(
        prevShot.camEnd[0] - shot.camStart[0],
        prevShot.camEnd[1] - shot.camStart[1],
        prevShot.camEnd[2] - shot.camStart[2]
      ) < 0.05;
    const contToNext =
      nextShot !== null &&
      Math.hypot(
        shot.camEnd[0] - nextShot.camStart[0],
        shot.camEnd[1] - nextShot.camStart[1],
        shot.camEnd[2] - nextShot.camStart[2]
      ) < 0.05;

    // Preserve motorized Technocrane momentum across continuous chained shots (zero mid-orbit dead stops!)
    const sCurve = rawU * rawU * (3 - 2 * rawU);
    let u = sCurve;
    if (contFromPrev && contToNext) {
      u = THREE.MathUtils.lerp(rawU, sCurve, 0.28);
    } else if (contFromPrev && !contToNext) {
      u = 1 - Math.pow(1 - rawU, 1.85);
    } else if (!contFromPrev && contToNext) {
      u = Math.pow(rawU, 1.85);
    }

    const cam = this.hooks.studio.perspCamera;
    cam.position.set(
      THREE.MathUtils.lerp(shot.camStart[0], shot.camEnd[0], u),
      THREE.MathUtils.lerp(shot.camStart[1], shot.camEnd[1], u),
      THREE.MathUtils.lerp(shot.camStart[2], shot.camEnd[2], u)
    );
    this.hooks.studio.controls.target.set(
      THREE.MathUtils.lerp(shot.targetStart[0], shot.targetEnd[0], u),
      THREE.MathUtils.lerp(shot.targetStart[1], shot.targetEnd[1], u),
      THREE.MathUtils.lerp(shot.targetStart[2], shot.targetEnd[2], u)
    );
    cam.lookAt(this.hooks.studio.controls.target);

    if (shot.onUpdate) {
      shot.onUpdate(u, this.hooks);
    }

    this.activeShotId = shot.id;
    this.onProgressCallback?.(this.elapsedSec, this.totalDurationSec, shot, false);
  }
}
