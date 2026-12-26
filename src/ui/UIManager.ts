import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { EngineAudioSystem } from '../audio/EngineAudio';
import { BlueprintOverlay } from '../engine/BlueprintOverlay';
import {
  DEG2RAD,
  ENGINE_SPECS,
  RAD2DEG,
  RPM_PRESETS,
  SLOW_MOTION_SCALES
} from '../engine/constants';
import { CutawayManager } from '../engine/CutawayManager';
import {
  CaliperMeasurement,
  EngineeringOverlays,
  MagnetoSelectMode
} from '../engine/EngineeringOverlays';
import {
  RadialEngine3D,
  VIRTUAL_ASSEMBLY_STEPS
} from '../engine/RadialEngine3D';
import { UI_TEXT } from '../i18n/locales';
import { PARTS_DATABASE, PARTS_MAP, SYSTEM_LAYERS } from '../i18n/partsDatabase';
import { CinemaDirector, CinemaShot } from '../scene/CinemaDirector';
import { StudioScene } from '../scene/StudioScene';
import {
  BlueprintView,
  CutawayType,
  DisplayMode,
  EngineKinematicSnapshot,
  Language,
  PartRecord,
  PerformanceMetrics,
  QualityTier,
  StudioLightingPreset,
  TransparencyConfig
} from '../types';
import { AnalyticsPanel } from './AnalyticsPanel';
import { AxisGizmo } from './AxisGizmo';
import { ICONS } from './icons';

export interface AppControllerBridge {
  isRunning: () => boolean;
  setRunning: (run: boolean) => void;
  getTargetRpm: () => number;
  setTargetRpm: (rpm: number) => void;
  getVisualScale: () => number;
  setVisualScale: (scale: number) => void;
  getCrankAngleRad: () => number;
  setCrankAngleRad: (rad: number, pauseRun?: boolean) => void;
  stepToFiring: (dir: 1 | -1) => void;
  resetCamera: (
    preset?: 'hero' | 'front' | 'cyl1' | 'rear' | 'left' | 'right' | 'top' | 'bottom'
  ) => void;
  focusCylinder: (cylIndex: number) => void;
  focusPart: (partId: string) => void;
  toggleAutoRotate: () => boolean;
  isAutoRotate: () => boolean;
  setExplosionAnimated: (target: number) => void;
}

interface QuizQuestion {
  type: 'findPart' | 'mcq' | 'orderSequence';
  targetPartId?: string;
  promptZh: string;
  promptEn: string;
  optionsZh?: string[];
  optionsEn?: string[];
  answerIdx?: number;
  targetSequence?: number[];
}

const QUIZ_BANK: QuizQuestion[] = [
  {
    type: 'findPart',
    targetPartId: 'master_rod',
    promptZh: '请在三维发动机上点击选择：【主连杆 (Master Connecting Rod)】（提示：1号气缸内部，可开启透明或剖切观察）',
    promptEn: 'Click directly on the 3D model to locate the [Master Connecting Rod] inside Cylinder #1 (use Cutaway or X-Ray if needed).'
  },
  {
    type: 'mcq',
    promptZh: '经典单排九缸四冲程星形航空发动机的等间隔点火顺序与点火间隔角分别是？',
    promptEn: 'What is the firing order and crank firing interval of a classic 9-cylinder 4-stroke radial engine?',
    optionsZh: [
      '1-3-5-7-9-2-4-6-8，间隔 80°',
      '1-2-3-4-5-6-7-8-9，间隔 40°',
      '1-4-7-2-5-8-3-6-9，间隔 90°'
    ],
    optionsEn: [
      '1-3-5-7-9-2-4-6-8 at 80° crank intervals',
      '1-2-3-4-5-6-7-8-9 at 40° crank intervals',
      '1-4-7-2-5-8-3-6-9 at 90° crank intervals'
    ],
    answerIdx: 0
  },
  {
    type: 'findPart',
    targetPartId: 'exhaust_collector',
    promptZh: '请旋转至发动机背面，点击定位：【环形排气收集环 (Toroidal Exhaust Collector Ring)】',
    promptEn: 'Rotate to the rear of the engine and click on the [Toroidal Exhaust Collector Ring].'
  },
  {
    type: 'mcq',
    promptZh: '四凸轮峰（间隔90°）双轨配气凸轮环如何按80°点火间隔依次驱动九缸气门？',
    promptEn: 'How does a 4-lobe (90° pitch) cam ring actuate all 9 cylinders at 80° crank intervals?',
    optionsZh: [
      '以曲轴 1/8 转速反向旋转（曲轴正转80° + 凸轮反转10° = 90°凸轮间距）',
      '与曲轴 1:1 同速同向旋转',
      '以曲轴 1/2 转速同向旋转'
    ],
    optionsEn: [
      'Rotates opposite crankshaft at 1/8 speed (80° crank + 10° counter-cam = 90° lobe pitch)',
      'Rotates 1:1 with the crankshaft',
      'Rotates at 1/2 speed in the same direction'
    ],
    answerIdx: 0
  },
  {
    type: 'findPart',
    targetPartId: 'magnetos',
    promptZh: '请在发动机后部附件区点击找到提供双余度独立高压电的：【航空磁电机 (Dual Magnetos)】',
    promptEn: 'Locate and click the rear-mounted [Dual Aircraft Ignition Magnetos].'
  },
  {
    type: 'orderSequence',
    targetSequence: [1, 3, 5, 7, 9, 2, 4, 6, 8],
    promptZh: '互动点火排序挑战：请从 1 号气缸开始，按九缸四冲程星形发动机真实的等间隔 80° 点火顺序依次点击下方 9 个气缸编号！',
    promptEn: 'Interactive Firing-Order Challenge: Click all 9 cylinder buttons in the exact 80°-interval 4-stroke radial firing order starting from Cylinder #1!'
  },
  {
    type: 'findPart',
    targetPartId: 'hydrolock_drain',
    promptZh: '请在底部倒置的 5 号或 6 号气缸盖最低点，点击定位防止航前起动顶弯连杆的：【下部倒置气缸防液锁放油旋塞阀】',
    promptEn: 'Click on the lowest combustion boss of inverted Cylinder #5 or #6 to locate the [Anti-Hydrolock Oil Drain Petcock Valve].'
  },
  {
    type: 'mcq',
    promptZh: '曲轴平衡配重块上安装的活动滚轮销（双线摆减振器 Bifilar Pendulum）主要用来抵消哪一阶谐振扭振？',
    promptEn: 'Which dominant torsional vibration order do the Bifilar Dynamic Pendulum Counterweight rollers cancel on a 9-cylinder radial?',
    optionsZh: [
      '4.5 阶主点火扭振（曲轴每旋转 1 圈发生 4.5 次做功冲程脉冲）',
      '1 阶往复惯性力',
      '60Hz 工频电磁振动'
    ],
    optionsEn: [
      '4.5th-order primary firing torque harmonics (4.5 power pulses per crankshaft revolution)',
      '1st-order vertical shaking force',
      '60 Hz electrical alternator ripple'
    ],
    answerIdx: 0
  },
  {
    type: 'findPart',
    targetPartId: 'prop_governor',
    promptZh: '请在前曲轴箱鼻锥右上方驱动座点击定位控制恒速变距油压的：【汉密尔顿恒速螺旋桨液压调速器】',
    promptEn: 'Click on the upper-right nose housing pad to locate the [Hamilton Standard Constant-Speed Propeller Governor].'
  },
  {
    type: 'mcq',
    promptZh: '飞行员在地面试车（Run-Up）时将磁电机开关由 BOTH 切至单磁（L 或 R），正常发动机转速会发生什么物理现象？',
    promptEn: 'During a pre-takeoff cockpit Magneto Check, what happens when switching from BOTH to a single magneto (L or R)?',
    optionsZh: [
      '出现轻微且平稳的转速微降（Mag-Drop，因单火花塞火焰传播时间略长），若直接熄火则说明该侧磁电机故障',
      '转速瞬间翻倍上升',
      '曲轴立即反向旋转'
    ],
    optionsEn: [
      'A small smooth RPM Mag-Drop (~4%) due to single-plug flame travel; total cutout indicates a dead magneto circuit',
      'RPM immediately doubles',
      'The crankshaft reverses rotation'
    ],
    answerIdx: 0
  }
];

export class UIManager {
  public lang: Language = 'zh';
  public mode: DisplayMode = 'overview';
  public uiHidden = false;

  private readonly uiRoot: HTMLElement;
  private topBar!: HTMLElement;
  private leftDock!: HTMLElement;
  private contextPanel!: HTMLElement;
  private statusBox!: HTMLElement;
  private bottomBar!: HTMLElement;
  private rightDrawer!: HTMLElement;
  private drawerMode: 'closed' | 'parts' | 'tools' = 'closed';
  private hoverTooltip!: HTMLElement;
  private restorePill!: HTMLButtonElement;
  private perfBox!: HTMLElement;
  private perfVisible = false;
  private challengeCard!: HTMLElement;
  private cinemaBar!: HTMLElement;
  private cinemaHeroCard!: HTMLElement;
  private helpModal!: HTMLElement;
  private currentCamPreset: 'hero' | 'front' | 'rear' | 'left' | 'right' | 'cyl1' = 'hero';
  private axisGizmo!: AxisGizmo;

  // Dynamic input element refs for live telemetry updates
  private runBtn!: HTMLButtonElement;
  private rpmSlider!: HTMLInputElement;
  private rpmReadout!: HTMLElement;
  private rpmPresetSelect!: HTMLSelectElement;
  private slowMoSelect!: HTMLSelectElement;
  private explodeQuickSlider!: HTMLInputElement;
  private explodeQuickReadout!: HTMLElement;
  private cycleQuickSlider!: HTMLInputElement;
  private cycleQuickReadout!: HTMLElement;
  private autoOrbitBtn!: HTMLButtonElement;
  private combFxBtn!: HTMLButtonElement;
  private vectorsBtn!: HTMLButtonElement;
  private oilFlowBtn!: HTMLButtonElement;
  private caliperBtn!: HTMLButtonElement;
  private propBarBtn!: HTMLButtonElement;
  private caliperBanner!: HTMLElement;
  private soundBtn!: HTMLButtonElement;

  private partSearchQuery = '';
  private selectedPartId: string | null = null;
  private thermalEnabled = false;
  private quizOrderInput: number[] = [];

  // Virtual assembly & Quiz state
  public virtualAssemblyActive = false;
  private vaCompletedSteps = 0;
  public quizActive = false;
  private quizIndex = 0;
  private quizScore = 0;

  // MediaRecorder state
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  private isRecording = false;

  constructor(
    private readonly studio: StudioScene,
    private readonly engine: RadialEngine3D,
    private readonly cutaway: CutawayManager,
    private readonly blueprint: BlueprintOverlay,
    private readonly audio: EngineAudioSystem,
    private readonly cinema: CinemaDirector,
    private readonly analytics: AnalyticsPanel,
    private readonly overlays: EngineeringOverlays,
    private readonly bridge: AppControllerBridge
  ) {
    this.uiRoot = document.getElementById('ui-root')!;
    this.buildDOM();
    this.analytics.setOnVisibilityChange((vis) => {
      this.topBar.querySelector('#btn-top-analytics')?.classList.toggle('active', vis);
    });
    this.wireCinemaCallbacks();
    this.refreshAllText();
  }

  private t(key: string): string {
    return UI_TEXT[this.lang][key] ?? key;
  }

  private buildDOM(): void {
    this.uiRoot.innerHTML = '';

    // 1. Top Header Bar
    this.topBar = document.createElement('header');
    this.topBar.className = 'hud-top-bar hud-hideable';
    this.uiRoot.appendChild(this.topBar);

    // 2. Left 8-Mode Vertical Dock
    this.leftDock = document.createElement('nav');
    this.leftDock.className = 'left-mode-dock hud-hideable';
    this.uiRoot.appendChild(this.leftDock);

    // 3. Mode Context Panel
    this.contextPanel = document.createElement('aside');
    this.contextPanel.className = 'mode-context-panel hud-hideable hidden';
    this.uiRoot.appendChild(this.contextPanel);

    // 4. Bottom-Left Status Telemetry
    this.statusBox = document.createElement('div');
    this.statusBox.className = 'bottom-left-status hud-hideable';
    this.uiRoot.appendChild(this.statusBox);

    // 5. Bottom-Center Floating Mechanical Control Bar
    this.bottomBar = document.createElement('div');
    this.bottomBar.className = 'bottom-control-bar hud-hideable';
    this.uiRoot.appendChild(this.bottomBar);
    this.buildBottomControlBar();

    // 6. Bottom-Right 3D Coordinate Gizmo (Clickable 6-Axis CAD ViewCube!)
    const gizmoWrap = document.createElement('div');
    gizmoWrap.className = 'bottom-right-gizmo hud-hideable';
    this.uiRoot.appendChild(gizmoWrap);
    this.axisGizmo = new AxisGizmo(gizmoWrap, (preset) => {
      if (
        preset === 'hero' ||
        preset === 'front' ||
        preset === 'rear' ||
        preset === 'left' ||
        preset === 'right'
      ) {
        this.setCamPresetSelection(preset);
      }
      this.bridge.resetCamera(preset);
    });

    // 7. Right Slide-In Drawer (Part Encyclopedia / System Layers & Tools)
    this.rightDrawer = document.createElement('aside');
    this.rightDrawer.className = 'right-drawer hud-hideable closed';
    this.uiRoot.appendChild(this.rightDrawer);

    // 8. Floating 3D Part Hover Tooltip
    this.hoverTooltip = document.createElement('div');
    this.hoverTooltip.className = 'part-hover-tooltip hidden';
    this.uiRoot.appendChild(this.hoverTooltip);

    // 9. Restore UI Button (shown only when UI is hidden / Poster / Wallpaper mode)
    this.restorePill = document.createElement('button');
    this.restorePill.type = 'button';
    this.restorePill.className = 'restore-ui-pill hidden';
    this.restorePill.addEventListener('click', () => this.setUiHidden(false));
    this.uiRoot.appendChild(this.restorePill);

    // 10. GPU Performance Telemetry Box (default hidden)
    this.perfBox = document.createElement('div');
    this.perfBox.className = 'perf-debug-box hud-hideable hidden';
    this.uiRoot.appendChild(this.perfBox);

    // 11. Floating Virtual Assembly / Quiz Card
    this.challengeCard = document.createElement('div');
    this.challengeCard.className = 'floating-challenge-card hud-hideable hidden';
    this.uiRoot.appendChild(this.challengeCard);

    // 11b. 3D Metrology Caliper Status Banner
    this.caliperBanner = document.createElement('div');
    this.caliperBanner.className = 'caliper-status-banner hud-hideable hidden';
    this.uiRoot.appendChild(this.caliperBanner);

    // 12. Cinema Letterbox Controls & Final Hero Title Card
    this.cinemaHeroCard = document.createElement('div');
    this.cinemaHeroCard.className = 'cinema-hero-card hidden';
    this.cinemaHeroCard.innerHTML = `<h2>RADIAL IX</h2><p>ENGINEERING IN MOTION · 机械律动之美</p>`;
    this.uiRoot.appendChild(this.cinemaHeroCard);

    this.cinemaBar = document.createElement('div');
    this.cinemaBar.className = 'cinema-bar hidden';
    this.uiRoot.appendChild(this.cinemaBar);

    // 13. Keyboard Shortcut & Interaction Cheat-Sheet Modal (default hidden)
    this.helpModal = document.createElement('div');
    this.helpModal.className = 'shortcut-modal-backdrop hidden';
    this.helpModal.addEventListener('click', (ev) => {
      if (ev.target === this.helpModal) this.toggleHelpModal(false);
    });
    this.uiRoot.appendChild(this.helpModal);
  }

  private renderTopBar(): void {
    const q = this.studio.getQuality();
    const lp = this.studio.lightingPreset;
    this.topBar.innerHTML = `
      <div class="brand-block">
        <div class="brand-emblem">${ICONS.logoRadial}</div>
        <div class="brand-meta">
          <span class="brand-collection">${this.t('collectionTag')}</span>
          <span class="brand-name">RADIAL IX</span>
          <span class="brand-subtitle">${this.t('brandSub')}</span>
        </div>
      </div>

      <div class="top-utility-bar">
        <button type="button" class="util-btn" id="btn-top-parts" title="${this.t('partsTip')}">
          ${ICONS.book}<span>${this.t('partsBtn')}</span>
        </button>
        <button type="button" class="util-btn ${this.overlays.calloutsEnabled ? 'active' : ''}" id="btn-top-callouts" title="${this.t('calloutsTip')}">
          ${ICONS.tagPin}<span>${this.t('calloutsBtn')}</span>
        </button>
        <button type="button" class="util-btn ${this.analytics.visible ? 'active' : ''}" id="btn-top-analytics" title="${this.t('analyticsTip')}">
          ${ICONS.chart}<span>${this.t('analyticsBtn')}</span>
        </button>
        <button type="button" class="util-btn" id="btn-top-layers" title="${this.t('layersTip')}">
          ${ICONS.layers}<span>${this.t('layersBtn')}</span>
        </button>
        <select class="quality-select" id="sel-top-camview" title="${this.t('camViewTip')}">
          <option value="hero" ${this.currentCamPreset === 'hero' ? 'selected' : ''}>${this.t('cam_hero')}</option>
          <option value="front" ${this.currentCamPreset === 'front' ? 'selected' : ''}>${this.t('cam_front')}</option>
          <option value="rear" ${this.currentCamPreset === 'rear' ? 'selected' : ''}>${this.t('cam_rear')}</option>
          <option value="left" ${this.currentCamPreset === 'left' ? 'selected' : ''}>${this.t('cam_left')}</option>
          <option value="right" ${this.currentCamPreset === 'right' ? 'selected' : ''}>${this.t('cam_right')}</option>
          <option value="cyl1" ${this.currentCamPreset === 'cyl1' ? 'selected' : ''}>${this.t('cam_cyl1')}</option>
        </select>
        <select class="quality-select" id="sel-top-lighting" title="${this.t('lightTip')}">
          <option value="museum" ${lp === 'museum' ? 'selected' : ''}>${this.t('light_museum')}</option>
          <option value="dramatic" ${lp === 'dramatic' ? 'selected' : ''}>${this.t('light_dramatic')}</option>
          <option value="warmHangars" ${lp === 'warmHangars' ? 'selected' : ''}>${this.t('light_warmHangars')}</option>
          <option value="metrology" ${lp === 'metrology' ? 'selected' : ''}>${this.t('light_metrology')}</option>
        </select>
        <select class="quality-select" id="sel-top-quality" title="${this.t('qualityTip')}">
          <option value="performance" ${q === 'performance' ? 'selected' : ''}>${this.t('quality_performance')}</option>
          <option value="standard" ${q === 'standard' ? 'selected' : ''}>${this.t('quality_standard')}</option>
          <option value="high" ${q === 'high' ? 'selected' : ''}>${this.t('quality_high')}</option>
          <option value="ultra" ${q === 'ultra' ? 'selected' : ''}>${this.t('quality_ultra')}</option>
        </select>
        <button type="button" class="util-btn ${this.audio.enabled ? 'active' : ''}" id="btn-top-sound" title="${this.t('soundTip')}">
          ${this.audio.enabled ? ICONS.soundOn : ICONS.soundOff}
          <span>${this.audio.enabled ? this.t('soundOn') : this.t('soundOff')}</span>
        </button>
        <button type="button" class="util-btn" id="btn-top-lang" title="${this.t('langTip')}">
          <span>${this.t('langToggle')}</span>
        </button>
        <button type="button" class="icon-btn" id="btn-top-fs" title="${this.t('fullscreenTip')}">
          ${ICONS.fullscreen}
        </button>
        <button type="button" class="icon-btn" id="btn-top-hide" title="${this.t('hideUiTip')}">
          ${ICONS.eyeOff}
        </button>
        <button type="button" class="icon-btn" id="btn-top-help" title="${this.t('helpTip')}">
          ${ICONS.helpCircle}
        </button>
      </div>
    `;

    this.soundBtn = this.topBar.querySelector('#btn-top-sound') as HTMLButtonElement;

    this.topBar.querySelector('#btn-top-parts')!.addEventListener('click', () => {
      this.toggleDrawer('parts');
    });
    this.topBar.querySelector('#btn-top-callouts')!.addEventListener('click', (e) => {
      const next = !this.overlays.calloutsEnabled;
      this.overlays.setCalloutsEnabled(next);
      (e.currentTarget as HTMLElement).classList.toggle('active', next);
    });
    this.topBar.querySelector('#btn-top-layers')!.addEventListener('click', () => {
      this.toggleDrawer('tools');
    });
    this.topBar.querySelector('#btn-top-analytics')!.addEventListener('click', (e) => {
      const on = this.analytics.toggle();
      (e.currentTarget as HTMLElement).classList.toggle('active', on);
    });
    (this.topBar.querySelector('#sel-top-camview') as HTMLSelectElement).addEventListener(
      'change',
      (e) => {
        const preset = (e.target as HTMLSelectElement).value as
          | 'hero'
          | 'front'
          | 'rear'
          | 'left'
          | 'right'
          | 'cyl1';
        this.currentCamPreset = preset;
        this.bridge.resetCamera(preset);
      }
    );
    (this.topBar.querySelector('#sel-top-lighting') as HTMLSelectElement).addEventListener(
      'change',
      (e) => {
        this.studio.setLightingPreset((e.target as HTMLSelectElement).value as StudioLightingPreset);
      }
    );
    (this.topBar.querySelector('#sel-top-quality') as HTMLSelectElement).addEventListener(
      'change',
      (e) => {
        this.studio.setQuality((e.target as HTMLSelectElement).value as QualityTier);
      }
    );
    this.soundBtn.addEventListener('click', () => this.toggleSound());
    this.topBar.querySelector('#btn-top-lang')!.addEventListener('click', () => {
      this.setLanguage(this.lang === 'zh' ? 'en' : 'zh');
    });
    this.topBar.querySelector('#btn-top-fs')!.addEventListener('click', () => {
      this.toggleFullscreen();
    });
    this.topBar.querySelector('#btn-top-hide')!.addEventListener('click', () => {
      this.setUiHidden(true);
    });
    this.topBar.querySelector('#btn-top-help')!.addEventListener('click', () => {
      this.toggleHelpModal();
    });
  }

  private renderLeftDock(): void {
    const modes: Array<{ id: DisplayMode; icon: string }> = [
      { id: 'overview', icon: ICONS.overview },
      { id: 'cutaway', icon: ICONS.cutaway },
      { id: 'explode', icon: ICONS.explode },
      { id: 'xray', icon: ICONS.xray },
      { id: 'fourStroke', icon: ICONS.fourStroke },
      { id: 'handCrank', icon: ICONS.handCrank },
      { id: 'blueprint', icon: ICONS.blueprint },
      { id: 'cinema', icon: ICONS.cinema }
    ];

    this.leftDock.innerHTML = '';
    for (const m of modes) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mode-dock-btn ${this.mode === m.id ? 'active' : ''}`;
      btn.innerHTML = `${m.icon}<span class="mode-dock-label">${this.t(`mode_${m.id}`)}</span>`;
      btn.addEventListener('click', () => this.setMode(m.id));
      this.leftDock.appendChild(btn);
    }
  }

  private buildBottomControlBar(): void {
    this.bottomBar.innerHTML = `
      <div class="ctrl-group">
        <button type="button" class="primary-run-btn" id="btn-bar-run"></button>
        <button type="button" class="icon-btn" id="btn-bar-restart" title="Restart"></button>
      </div>
      <div class="ctrl-divider"></div>
      <div class="ctrl-group">
        <div class="bar-slider-block">
          <div class="bar-slider-label"><span id="lbl-bar-rpm">RPM</span><strong id="val-bar-rpm">60 RPM</strong></div>
          <input type="range" class="mech-slider" id="rng-bar-rpm" min="0" max="2400" step="1" value="60"/>
        </div>
        <select class="rpm-preset-select" id="sel-bar-rpm-preset"></select>
        <select class="rpm-preset-select" id="sel-bar-slowmo"></select>
      </div>
      <div class="ctrl-divider"></div>
      <div class="ctrl-group">
        <div class="bar-slider-block">
          <div class="bar-slider-label"><span id="lbl-bar-exp">EXPLODE</span><strong id="val-bar-exp">0%</strong></div>
          <input type="range" class="mech-slider" id="rng-bar-exp" min="0" max="100" step="1" value="0"/>
        </div>
        <div class="bar-slider-block">
          <div class="bar-slider-label"><span id="lbl-bar-cyc">720°</span><strong id="val-bar-cyc">0°</strong></div>
          <input type="range" class="mech-slider" id="rng-bar-cyc" min="0" max="720" step="1" value="0"/>
        </div>
      </div>
      <div class="ctrl-divider"></div>
      <div class="ctrl-group">
        <button type="button" class="icon-btn active" id="btn-bar-comb">${ICONS.flame}</button>
        <button type="button" class="icon-btn" id="btn-bar-oilflow">${ICONS.oilDrop}</button>
        <button type="button" class="icon-btn" id="btn-bar-vectors">${ICONS.vectors}</button>
        <button type="button" class="icon-btn" id="btn-bar-caliper">${ICONS.caliper}</button>
        <button type="button" class="icon-btn" id="btn-bar-prop">${ICONS.propeller}</button>
        <button type="button" class="icon-btn" id="btn-bar-orbit">${ICONS.orbit}</button>
        <button type="button" class="icon-btn" id="btn-bar-reset">${ICONS.resetCam}</button>
      </div>
    `;

    this.runBtn = this.bottomBar.querySelector('#btn-bar-run') as HTMLButtonElement;
    const restartBtn = this.bottomBar.querySelector('#btn-bar-restart') as HTMLButtonElement;
    restartBtn.innerHTML = ICONS.restart;

    this.rpmSlider = this.bottomBar.querySelector('#rng-bar-rpm') as HTMLInputElement;
    this.rpmReadout = this.bottomBar.querySelector('#val-bar-rpm') as HTMLElement;
    this.rpmPresetSelect = this.bottomBar.querySelector('#sel-bar-rpm-preset') as HTMLSelectElement;
    this.slowMoSelect = this.bottomBar.querySelector('#sel-bar-slowmo') as HTMLSelectElement;
    this.explodeQuickSlider = this.bottomBar.querySelector('#rng-bar-exp') as HTMLInputElement;
    this.explodeQuickReadout = this.bottomBar.querySelector('#val-bar-exp') as HTMLElement;
    this.cycleQuickSlider = this.bottomBar.querySelector('#rng-bar-cyc') as HTMLInputElement;
    this.cycleQuickReadout = this.bottomBar.querySelector('#val-bar-cyc') as HTMLElement;
    this.combFxBtn = this.bottomBar.querySelector('#btn-bar-comb') as HTMLButtonElement;
    this.oilFlowBtn = this.bottomBar.querySelector('#btn-bar-oilflow') as HTMLButtonElement;
    this.vectorsBtn = this.bottomBar.querySelector('#btn-bar-vectors') as HTMLButtonElement;
    this.caliperBtn = this.bottomBar.querySelector('#btn-bar-caliper') as HTMLButtonElement;
    this.propBarBtn = this.bottomBar.querySelector('#btn-bar-prop') as HTMLButtonElement;
    this.autoOrbitBtn = this.bottomBar.querySelector('#btn-bar-orbit') as HTMLButtonElement;
    const resetCamBtn = this.bottomBar.querySelector('#btn-bar-reset') as HTMLButtonElement;

    for (const p of RPM_PRESETS) {
      const opt = document.createElement('option');
      opt.value = String(p);
      opt.textContent = p === 0 ? '0 RPM' : `${p} RPM`;
      this.rpmPresetSelect.appendChild(opt);
    }

    for (const sc of SLOW_MOTION_SCALES) {
      const opt = document.createElement('option');
      opt.value = String(sc);
      opt.textContent = `${sc}×`;
      if (sc === 1) opt.selected = true;
      this.slowMoSelect.appendChild(opt);
    }

    this.runBtn.addEventListener('click', () => {
      const next = !this.bridge.isRunning();
      if (next && this.bridge.getTargetRpm() < 1) {
        this.bridge.setTargetRpm(60);
      }
      this.bridge.setRunning(next);
    });

    restartBtn.addEventListener('click', () => {
      this.bridge.setCrankAngleRad(0, false);
      if (this.bridge.getTargetRpm() < 1) this.bridge.setTargetRpm(60);
      this.bridge.setRunning(true);
    });

    this.rpmSlider.addEventListener('input', () => {
      const val = Number(this.rpmSlider.value);
      this.bridge.setTargetRpm(val);
      if (val > 0 && !this.bridge.isRunning()) {
        this.bridge.setRunning(true);
      }
    });

    this.rpmPresetSelect.addEventListener('change', () => {
      const val = Number(this.rpmPresetSelect.value);
      this.bridge.setTargetRpm(val);
      this.bridge.setRunning(val > 0);
    });

    this.slowMoSelect.addEventListener('change', () => {
      this.bridge.setVisualScale(Number(this.slowMoSelect.value));
    });

    this.explodeQuickSlider.addEventListener('input', () => {
      const pct = Number(this.explodeQuickSlider.value) / 100;
      this.engine.setExplosionProgress(pct);
      this.explodeQuickReadout.textContent = `${Math.round(pct * 100)}%`;
      if (this.mode === 'explode') this.renderModeContextPanel();
    });

    this.cycleQuickSlider.addEventListener('input', () => {
      const deg = Number(this.cycleQuickSlider.value);
      this.bridge.setCrankAngleRad(deg * DEG2RAD, true);
    });

    this.combFxBtn.addEventListener('click', () => {
      this.engine.combustionFX.enabled = !this.engine.combustionFX.enabled;
      this.combFxBtn.classList.toggle('active', this.engine.combustionFX.enabled);
    });

    this.oilFlowBtn.addEventListener('click', () => {
      this.toggleOilFlow();
    });

    this.vectorsBtn.addEventListener('click', () => {
      const next = !this.overlays.vectorsEnabled;
      this.overlays.setVectorsEnabled(next);
      this.vectorsBtn.classList.toggle('active', next);
    });

    this.caliperBtn.addEventListener('click', () => {
      this.toggleCaliperMode();
    });

    this.propBarBtn.addEventListener('click', () => {
      this.togglePropeller();
    });

    this.autoOrbitBtn.addEventListener('click', () => {
      const on = this.bridge.toggleAutoRotate();
      this.autoOrbitBtn.classList.toggle('active', on);
    });

    resetCamBtn.addEventListener('click', () => {
      this.bridge.resetCamera('hero');
    });
  }

  // ============================================================================
  // Mode Switching & Contextual Mode Controls (8 Core Showcase Modes)
  // ============================================================================

  public setMode(newMode: DisplayMode): void {
    // Clean up outgoing special modes
    if (this.mode === 'cinema' && newMode !== 'cinema') {
      this.cinema.stop();
      this.cinemaBar.classList.add('hidden');
      this.bottomBar.classList.remove('hidden');
    }
    if (this.mode === 'blueprint' && newMode !== 'blueprint') {
      this.blueprint.setEnabled(false);
      this.engine.setBlueprintMode(false);
      this.studio.setBlueprintStyle(false);
    }
    if (this.mode === 'fourStroke' && newMode !== 'fourStroke') {
      if (newMode !== 'cutaway') {
        this.cutaway.setConfig({ enabled: false });
      }
    }
    if (this.mode === 'xray' && newMode !== 'xray') {
      this.engine.setTransparency({
        crankcase: 0,
        cylinder: 0,
        cylinderHead: 0,
        pipes: 0,
        accessories: 0
      });
    }

    this.mode = newMode;
    this.renderLeftDock();

    switch (newMode) {
      case 'overview':
        this.cutaway.setConfig({ enabled: false });
        this.contextPanel.classList.add('hidden');
        break;

      case 'cutaway':
        this.cutaway.setConfig({ enabled: true });
        this.renderModeContextPanel();
        break;

      case 'explode':
        if (this.engine.getExplosionProgress() < 0.05) {
          this.bridge.setExplosionAnimated(0.68);
        }
        this.renderModeContextPanel();
        break;

      case 'xray':
        if (
          this.engine.getTransparency().crankcase < 0.05 &&
          this.engine.getTransparency().cylinder < 0.05
        ) {
          this.engine.setTransparency({
            crankcase: 0.76,
            cylinder: 0.70,
            cylinderHead: 0.68,
            pipes: 0.50,
            accessories: 0.40
          });
        }
        this.renderModeContextPanel();
        break;

      case 'fourStroke':
        this.engine.setExplosionProgress(0);
        this.engine.combustionFX.enabled = true;
        this.combFxBtn.classList.add('active');
        this.cutaway.setConfig({
          enabled: true,
          type: 'singleCyl',
          amount: 0.74,
          keepInternals: true
        });
        if (this.bridge.getTargetRpm() > 180) {
          this.bridge.setTargetRpm(60);
        }
        this.bridge.focusCylinder(this.cutaway.targetCylIndex);
        this.renderModeContextPanel();
        break;

      case 'handCrank':
        this.bridge.setRunning(false);
        this.cutaway.setConfig({
          enabled: true,
          type: 'crankcase',
          amount: 0.68,
          keepInternals: true
        });
        this.bridge.resetCamera('front');
        this.renderModeContextPanel();
        break;

      case 'blueprint':
        this.cutaway.setConfig({ enabled: false });
        this.matsBlueprintColor(this.blueprint.lightPaperTheme);
        this.engine.setBlueprintMode(true);
        this.studio.setBlueprintStyle(true, this.blueprint.lightPaperTheme);
        this.studio.setBlueprintView(this.blueprint.currentView);
        this.blueprint.setEnabled(true);
        this.renderModeContextPanel();
        break;

      case 'cinema':
        this.contextPanel.classList.add('hidden');
        this.bottomBar.classList.add('hidden');
        this.cinemaBar.classList.remove('hidden');
        this.cinema.start();
        break;
    }
  }

  private renderModeContextPanel(): void {
    if (this.mode === 'overview' || this.mode === 'cinema') {
      this.contextPanel.classList.add('hidden');
      return;
    }
    this.contextPanel.classList.remove('hidden');

    if (this.mode === 'cutaway') {
      const types: CutawayType[] = [
        'frontBack',
        'leftRight',
        'topBottom',
        'sector',
        'singleCyl',
        'crankcase'
      ];
      this.contextPanel.innerHTML = `
        <div class="ctx-panel-title"><span>${this.t('mode_cutaway')}</span></div>
        <div class="ctx-btn-grid">
          ${types
            .map(
              (ct) =>
                `<button type="button" class="ctx-chip-btn ${
                  this.cutaway.type === ct ? 'active' : ''
                }" data-cut="${ct}">${this.t(`cutType_${ct}`)}</button>`
            )
            .join('')}
        </div>
        ${
          this.cutaway.type === 'singleCyl'
            ? `<div style="margin-top:6px;">
                 <div style="font-size:10.5px;color:var(--ink-secondary);margin-bottom:4px;">${this.t('cutTargetCyl')}</div>
                 <div style="display:grid;grid-template-columns:repeat(9,1fr);gap:3px;">
                   ${Array.from({ length: 9 }, (_, idx) => `<button type="button" class="ctx-chip-btn ${this.cutaway.targetCylIndex === idx ? 'active' : ''}" style="padding:3px 0;font-size:10.5px;" data-cut-cyl="${idx}">#${idx + 1}</button>`).join('')}
                 </div>
               </div>`
            : ''
        }
        <div class="ctx-slider-row">
          <div class="ctx-slider-head">
            <span>${this.t('cutDepth')}</span>
            <span id="ctx-cut-val">${Math.round(this.cutaway.amount * 100)}%</span>
          </div>
          <input type="range" class="mech-slider" id="ctx-cut-rng" min="0" max="100" value="${Math.round(
            this.cutaway.amount * 100
          )}"/>
        </div>
        <label class="ctx-check-row">
          <input type="checkbox" id="ctx-cut-keep" ${
            this.cutaway.keepInternals ? 'checked' : ''
          }/>
          <span>${this.t('cutKeepInternals')}</span>
        </label>
      `;

      this.contextPanel.querySelectorAll('[data-cut]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const ct = (btn as HTMLElement).dataset.cut as CutawayType;
          this.cutaway.setConfig({ enabled: true, type: ct });
          this.renderModeContextPanel();
        });
      });
      this.contextPanel.querySelectorAll('[data-cut-cyl]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const ci = Number((btn as HTMLElement).dataset.cutCyl);
          this.cutaway.setConfig({ enabled: true, type: 'singleCyl', targetCylIndex: ci });
          this.bridge.focusCylinder(ci);
          this.renderModeContextPanel();
        });
      });
      const rng = this.contextPanel.querySelector('#ctx-cut-rng') as HTMLInputElement;
      const valEl = this.contextPanel.querySelector('#ctx-cut-val')!;
      rng.addEventListener('input', () => {
        const v = Number(rng.value) / 100;
        valEl.textContent = `${Math.round(v * 100)}%`;
        this.cutaway.setConfig({ enabled: true, amount: v });
      });
      const keepChk = this.contextPanel.querySelector('#ctx-cut-keep') as HTMLInputElement;
      keepChk.addEventListener('change', () => {
        this.cutaway.setConfig({ keepInternals: keepChk.checked });
      });
      return;
    }

    if (this.mode === 'explode') {
      const p = this.engine.getExplosionProgress();
      const stageNum = Math.min(6, Math.max(1, Math.ceil(p * 6 || 1)));
      this.contextPanel.innerHTML = `
        <div class="ctx-panel-title"><span>${this.t('explodeTitle')}</span></div>
        <div class="ctx-slider-row">
          <div class="ctx-slider-head">
            <span>${this.t('explodeProgress')}</span>
            <span id="ctx-exp-val">${Math.round(p * 100)}%</span>
          </div>
          <input type="range" class="mech-slider" id="ctx-exp-rng" min="0" max="100" value="${Math.round(
            p * 100
          )}"/>
        </div>
        <div class="ctx-stage-note" id="ctx-exp-stage">${this.t(
          `explodeStage${stageNum}`
        )}</div>
        <div class="ctx-btn-grid">
          <button type="button" class="ctx-chip-btn" id="btn-exp-zero">${this.t(
            'btnAssembleBack'
          )}</button>
          <button type="button" class="ctx-chip-btn" id="btn-exp-full">${this.t(
            'btnFullExplode'
          )}</button>
        </div>
      `;

      const rng = this.contextPanel.querySelector('#ctx-exp-rng') as HTMLInputElement;
      const valEl = this.contextPanel.querySelector('#ctx-exp-val')!;
      const stEl = this.contextPanel.querySelector('#ctx-exp-stage')!;
      rng.addEventListener('input', () => {
        const v = Number(rng.value) / 100;
        this.engine.setExplosionProgress(v);
        valEl.textContent = `${Math.round(v * 100)}%`;
        const sn = Math.min(6, Math.max(1, Math.ceil(v * 6 || 1)));
        stEl.textContent = this.t(`explodeStage${sn}`);
        this.audio.playMechanicalClink(0.85 + v * 0.4);
      });
      this.contextPanel.querySelector('#btn-exp-zero')!.addEventListener('click', () => {
        this.bridge.setExplosionAnimated(0);
      });
      this.contextPanel.querySelector('#btn-exp-full')!.addEventListener('click', () => {
        this.bridge.setExplosionAnimated(1);
      });
      return;
    }

    if (this.mode === 'xray') {
      const tr = this.engine.getTransparency();
      const channels: Array<keyof TransparencyConfig> = [
        'crankcase',
        'cylinder',
        'cylinderHead',
        'pipes',
        'accessories'
      ];
      this.contextPanel.innerHTML = `
        <div class="ctx-panel-title"><span>${this.t('xrayTitle')}</span></div>
        ${channels
          .map(
            (ch) => `
          <div class="ctx-slider-row">
            <div class="ctx-slider-head">
              <span>${this.t(`xray_${ch}`)}</span>
              <span id="val-xr-${ch}">${Math.round(tr[ch] * 100)}%</span>
            </div>
            <input type="range" class="mech-slider" data-xr="${ch}" min="0" max="90" value="${Math.round(
              tr[ch] * 100
            )}"/>
          </div>`
          )
          .join('')}
        <div class="ctx-btn-grid">
          <button type="button" class="ctx-chip-btn" id="btn-xr-core">${this.t(
            'xrayPresetInternal'
          )}</button>
          <button type="button" class="ctx-chip-btn" id="btn-xr-reset">${this.t(
            'xrayPresetReset'
          )}</button>
        </div>
      `;

      this.contextPanel.querySelectorAll('[data-xr]').forEach((inp) => {
        inp.addEventListener('input', () => {
          const el = inp as HTMLInputElement;
          const ch = el.dataset.xr as keyof TransparencyConfig;
          const val = Number(el.value) / 100;
          this.contextPanel.querySelector(`#val-xr-${ch}`)!.textContent = `${Math.round(
            val * 100
          )}%`;
          this.engine.setTransparency({ [ch]: val });
        });
      });
      this.contextPanel.querySelector('#btn-xr-core')!.addEventListener('click', () => {
        this.engine.setTransparency({
          crankcase: 0.84,
          cylinder: 0.78,
          cylinderHead: 0.75,
          pipes: 0.65,
          accessories: 0.55
        });
        this.renderModeContextPanel();
      });
      this.contextPanel.querySelector('#btn-xr-reset')!.addEventListener('click', () => {
        this.engine.setTransparency({
          crankcase: 0,
          cylinder: 0,
          cylinderHead: 0,
          pipes: 0,
          accessories: 0
        });
        this.renderModeContextPanel();
      });
      return;
    }

    if (this.mode === 'fourStroke') {
      const curCyl = this.cutaway.targetCylIndex;
      this.contextPanel.innerHTML = `
        <div class="ctx-panel-title"><span>#${curCyl + 1} · ${this.t('fourStrokeTitle')}</span></div>
        <div style="display:grid;grid-template-columns:repeat(9,1fr);gap:3px;margin-bottom:8px;">
          ${Array.from({ length: 9 }, (_, idx) => `<button type="button" class="ctx-chip-btn ${curCyl === idx ? 'active' : ''}" style="padding:3px 0;font-size:10.5px;" data-fs-cyl="${idx}">#${idx + 1}</button>`).join('')}
        </div>
        <div class="status-state" id="fs-phase-badge">—</div>
        <div class="ctx-stage-note" id="fs-phase-desc">—</div>
        <div class="ctx-slider-row">
          <div class="ctx-slider-head">
            <span>${this.t('lblCrankAngle')}</span>
            <span id="fs-deg-val">0°</span>
          </div>
          <input type="range" class="mech-slider" id="fs-deg-rng" min="0" max="720" step="1" value="0"/>
        </div>
        <div class="ctx-btn-grid">
          <button type="button" class="ctx-chip-btn" data-jump="420">${this.t('stroke_intake').split(' ')[0]}</button>
          <button type="button" class="ctx-chip-btn" data-jump="620">${this.t('stroke_compression').split(' ')[0]}</button>
          <button type="button" class="ctx-chip-btn" data-jump="25">${this.t('stroke_power').split(' ')[0]}</button>
          <button type="button" class="ctx-chip-btn" data-jump="250">${this.t('stroke_exhaust').split(' ')[0]}</button>
        </div>
        <div style="font-size:10.5px;color:var(--ink-secondary);margin-top:6px;">${this.t(
          'fourStrokeDisclaimer'
        )}</div>
      `;

      this.contextPanel.querySelectorAll('[data-fs-cyl]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const ci = Number((btn as HTMLElement).dataset.fsCyl);
          this.cutaway.setConfig({ enabled: true, type: 'singleCyl', targetCylIndex: ci });
          this.bridge.focusCylinder(ci);
          this.renderModeContextPanel();
        });
      });

      const rng = this.contextPanel.querySelector('#fs-deg-rng') as HTMLInputElement;
      rng.addEventListener('input', () => {
        this.bridge.setCrankAngleRad(Number(rng.value) * DEG2RAD, true);
      });
      this.contextPanel.querySelectorAll('[data-jump]').forEach((b) => {
        b.addEventListener('click', () => {
          const d = Number((b as HTMLElement).dataset.jump);
          const fireOffset = ((curCyl * 4) % 9) * 80;
          this.bridge.setCrankAngleRad(((fireOffset + d) % 720) * DEG2RAD, true);
        });
      });
      return;
    }

    if (this.mode === 'handCrank') {
      this.contextPanel.innerHTML = `
        <div class="ctx-panel-title"><span>${this.t('handCrankTitle')}</span></div>
        <div style="font-size:11px;color:var(--ink-secondary);line-height:1.45;">${this.t(
          'handCrankHint'
        )}</div>
        <div class="vernier-dial-wrap">
          <div class="vernier-ring" id="vernier-dial">
            <div class="vernier-knob" id="vernier-knob"></div>
            <div class="vernier-readout" id="vernier-deg">0.0°</div>
          </div>
        </div>
        <div class="ctx-btn-grid" style="grid-template-columns:repeat(3,1fr);">
          <button type="button" class="ctx-chip-btn" data-step="-10">-10°</button>
          <button type="button" class="ctx-chip-btn" data-step="-5">-5°</button>
          <button type="button" class="ctx-chip-btn" data-step="-1">-1°</button>
          <button type="button" class="ctx-chip-btn" data-step="1">+1°</button>
          <button type="button" class="ctx-chip-btn" data-step="5">+5°</button>
          <button type="button" class="ctx-chip-btn" data-step="10">+10°</button>
        </div>
        <div class="ctx-btn-grid">
          <button type="button" class="ctx-chip-btn" id="btn-hc-prev">${this.t(
            'prevFire'
          )}</button>
          <button type="button" class="ctx-chip-btn" id="btn-hc-next">${this.t(
            'nextFire'
          )}</button>
        </div>
        <div id="hc-cyl-phases" style="font-family:var(--font-mono);font-size:10.5px;line-height:1.55;color:var(--ink-secondary);"></div>
      `;

      const dial = this.contextPanel.querySelector('#vernier-dial') as HTMLElement;
      let dragging = false;
      let prevDialAngle = 0;
      const calcDialAng = (ev: PointerEvent) => {
        const r = dial.getBoundingClientRect();
        return Math.atan2(ev.clientX - (r.left + r.width / 2), -(ev.clientY - (r.top + r.height / 2)));
      };
      dial.addEventListener('pointerdown', (ev) => {
        dragging = true;
        dial.setPointerCapture(ev.pointerId);
        prevDialAngle = calcDialAng(ev);
      });
      dial.addEventListener('pointermove', (ev) => {
        if (!dragging) return;
        const cur = calcDialAng(ev);
        let delta = cur - prevDialAngle;
        if (delta > Math.PI) delta -= Math.PI * 2;
        if (delta < -Math.PI) delta += Math.PI * 2;
        prevDialAngle = cur;
        this.bridge.setCrankAngleRad(this.bridge.getCrankAngleRad() + delta, true);
      });
      dial.addEventListener('pointerup', () => {
        dragging = false;
      });

      this.contextPanel.querySelectorAll('[data-step]').forEach((b) => {
        b.addEventListener('click', () => {
          const d = Number((b as HTMLElement).dataset.step);
          this.bridge.setCrankAngleRad(
            this.bridge.getCrankAngleRad() + d * DEG2RAD,
            true
          );
          this.audio.playMechanicalClink(1.1);
        });
      });
      this.contextPanel.querySelector('#btn-hc-prev')!.addEventListener('click', () => {
        this.bridge.stepToFiring(-1);
        this.audio.playMechanicalClink(0.95);
      });
      this.contextPanel.querySelector('#btn-hc-next')!.addEventListener('click', () => {
        this.bridge.stepToFiring(1);
        this.audio.playMechanicalClink(1.15);
      });
      return;
    }

    if (this.mode === 'blueprint') {
      const views: BlueprintView[] = ['front', 'side', 'top', 'rear', 'iso'];
      this.contextPanel.innerHTML = `
        <div class="ctx-panel-title"><span>${this.t('blueprintTitle')}</span></div>
        <div class="ctx-btn-grid">
          ${views
            .map(
              (vw) =>
                `<button type="button" class="ctx-chip-btn ${
                  this.blueprint.currentView === vw ? 'active' : ''
                }" data-bpv="${vw}">${this.t(`bp_${vw}`)}</button>`
            )
            .join('')}
        </div>
        <div class="ctx-btn-grid">
          <button type="button" class="ctx-chip-btn ${
            !this.blueprint.lightPaperTheme ? 'active' : ''
          }" id="btn-bp-blue">${this.t('bp_themeBlue')}</button>
          <button type="button" class="ctx-chip-btn ${
            this.blueprint.lightPaperTheme ? 'active' : ''
          }" id="btn-bp-paper">${this.t('bp_themePaper')}</button>
        </div>
      `;

      this.contextPanel.querySelectorAll('[data-bpv]').forEach((b) => {
        b.addEventListener('click', () => {
          const vw = (b as HTMLElement).dataset.bpv as BlueprintView;
          this.blueprint.currentView = vw;
          this.studio.setBlueprintView(vw);
          this.renderModeContextPanel();
        });
      });
      this.contextPanel.querySelector('#btn-bp-blue')!.addEventListener('click', () => {
        this.blueprint.lightPaperTheme = false;
        this.studio.setBlueprintStyle(true, false);
        this.matsBlueprintColor(false);
        this.renderModeContextPanel();
      });
      this.contextPanel.querySelector('#btn-bp-paper')!.addEventListener('click', () => {
        this.blueprint.lightPaperTheme = true;
        this.studio.setBlueprintStyle(true, true);
        this.matsBlueprintColor(true);
        this.renderModeContextPanel();
      });
    }
  }

  private matsBlueprintColor(lightPaper: boolean): void {
    this.engine.mats.blueprintMeshMat.color.setHex(lightPaper ? 0xe5edf5 : 0x091a2e);
    this.engine.mats.blueprintLineMat.color.setHex(lightPaper ? 0x163960 : 0xd8ecff);
  }

  // ============================================================================
  // Right Drawer: 40-Part Encyclopedia & 9-System Layers + Advanced Engineering Tools
  // ============================================================================

  public toggleDrawer(target: 'parts' | 'tools'): void {
    if (this.drawerMode === target) {
      this.drawerMode = 'closed';
      this.rightDrawer.classList.add('closed');
    } else {
      this.drawerMode = target;
      this.rightDrawer.classList.remove('closed');
      this.renderRightDrawer();
    }
  }

  public openPartDetails(partId: string): void {
    this.selectedPartId = partId;
    this.engine.setSelectedPart(partId);
    this.propBarBtn.classList.toggle('active', this.engine.isPropellerInstalled());
    this.drawerMode = 'parts';
    this.rightDrawer.classList.remove('closed');
    this.renderRightDrawer();

    // Check if Knowledge Quiz is asking for this part!
    if (this.quizActive) {
      this.handleQuizPartPick(partId);
    }
  }

  public clearPartSelection(): void {
    this.selectedPartId = null;
    this.engine.setSelectedPart(null);
    if (this.drawerMode === 'parts') {
      this.renderRightDrawer();
    }
  }

  private renderRightDrawer(): void {
    if (this.drawerMode === 'closed') return;

    if (this.drawerMode === 'parts') {
      if (this.selectedPartId && PARTS_MAP.has(this.selectedPartId)) {
        this.renderPartDetailView(PARTS_MAP.get(this.selectedPartId)!);
      } else {
        this.renderPartDirectoryView();
      }
      return;
    }

    if (this.drawerMode === 'tools') {
      this.renderToolsAndLayersView();
    }
  }

  private renderPartDirectoryView(): void {
    const q = this.partSearchQuery.trim().toLowerCase();
    const filtered = PARTS_DATABASE.filter(
      (p) =>
        !q ||
        p.nameZh.toLowerCase().includes(q) ||
        p.nameEn.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q)
    );

    this.rightDrawer.innerHTML = `
      <div class="drawer-header">
        <span class="drawer-title">${this.t('partsBtn')} (${PARTS_DATABASE.length})</span>
        <button type="button" class="icon-btn" id="btn-drawer-close">${ICONS.close}</button>
      </div>
      <div class="drawer-body">
        <input type="text" class="part-search-input" id="inp-part-search" placeholder="${this.t(
          'drawerSearchPlaceholder'
        )}" value="${this.partSearchQuery}"/>
        <div id="part-list-container">
          ${filtered
            .map(
              (p) => `
            <div class="part-list-item" data-pid="${p.id}">
              <span class="part-list-num">${String(p.number).padStart(2, '0')}</span>
              <div class="part-list-names">
                <div class="part-list-zh">${this.lang === 'zh' ? p.nameZh : p.nameEn}</div>
                <div class="part-list-en">${this.lang === 'zh' ? p.nameEn : p.code}</div>
              </div>
            </div>`
            )
            .join('')}
        </div>
      </div>
    `;

    this.rightDrawer.querySelector('#btn-drawer-close')!.addEventListener('click', () => {
      this.drawerMode = 'closed';
      this.rightDrawer.classList.add('closed');
    });

    const inp = this.rightDrawer.querySelector('#inp-part-search') as HTMLInputElement;
    inp.addEventListener('input', () => {
      this.partSearchQuery = inp.value;
      const cursor = inp.selectionStart ?? inp.value.length;
      this.renderPartDirectoryView();
      const nextInp = this.rightDrawer.querySelector('#inp-part-search') as HTMLInputElement;
      nextInp.focus();
      nextInp.setSelectionRange(cursor, cursor);
    });

    this.rightDrawer.querySelectorAll('[data-pid]').forEach((row) => {
      row.addEventListener('click', () => {
        const pid = (row as HTMLElement).dataset.pid!;
        this.openPartDetails(pid);
        this.bridge.focusPart(pid);
      });
    });
  }

  private renderPartDetailView(p: PartRecord): void {
    const sys = SYSTEM_LAYERS.find((s) => s.id === p.system);
    const sysName = sys ? (this.lang === 'zh' ? sys.nameZh : sys.nameEn) : p.system;
    const isIsolated = this.engine.getIsolatedPart() === p.id;

    this.rightDrawer.innerHTML = `
      <div class="drawer-header">
        <button type="button" class="util-btn" id="btn-back-list">← ${this.t('btnBackToList')}</button>
        <button type="button" class="icon-btn" id="btn-drawer-close">${ICONS.close}</button>
      </div>
      <div class="drawer-body">
        <div class="part-detail-badge">${p.code} · #${String(p.number).padStart(2, '0')} / ${PARTS_DATABASE.length}</div>
        <h2 class="part-detail-h2">${this.lang === 'zh' ? p.nameZh : p.nameEn}</h2>
        <div class="part-detail-en">${this.lang === 'zh' ? p.nameEn : p.nameZh}</div>

        <div class="part-spec-section">
          <div class="part-spec-label">${this.t('partSystem')}</div>
          <div class="part-spec-val">${sysName}</div>
        </div>
        <div class="part-spec-section">
          <div class="part-spec-label">${this.t('partMaterial')}</div>
          <div class="part-spec-val">${this.lang === 'zh' ? p.materialZh : p.materialEn}</div>
        </div>
        <div class="part-spec-section">
          <div class="part-spec-label">${this.t('partFunction')}</div>
          <div class="part-spec-val">${this.lang === 'zh' ? p.functionZh : p.functionEn}</div>
        </div>
        <div class="part-spec-section">
          <div class="part-spec-label">${this.t('partPrinciple')}</div>
          <div class="part-spec-val">${this.lang === 'zh' ? p.principleZh : p.principleEn}</div>
        </div>
        <div class="part-spec-section">
          <div class="part-spec-label">${this.t('partConnection')}</div>
          <div class="part-spec-val">${this.lang === 'zh' ? p.connectionZh : p.connectionEn}</div>
        </div>
        <div class="part-spec-section">
          <div class="part-spec-label">${this.t('partMotion')}</div>
          <div class="part-spec-val">${this.lang === 'zh' ? p.motionZh : p.motionEn}</div>
        </div>

        <div class="part-action-row">
          <button type="button" class="ctx-chip-btn ${isIsolated ? 'active' : ''}" id="btn-part-isolate">
            ${this.t('btnIsolatePart')}
          </button>
          <button type="button" class="ctx-chip-btn" id="btn-part-restore">
            ${this.t('btnExitIsolate')}
          </button>
        </div>
      </div>
    `;

    this.rightDrawer.querySelector('#btn-back-list')!.addEventListener('click', () => {
      this.clearPartSelection();
    });
    this.rightDrawer.querySelector('#btn-drawer-close')!.addEventListener('click', () => {
      this.clearPartSelection();
      this.drawerMode = 'closed';
      this.rightDrawer.classList.add('closed');
    });
    this.rightDrawer.querySelector('#btn-part-isolate')!.addEventListener('click', () => {
      if (this.engine.getIsolatedPart() === p.id) {
        this.engine.setIsolatedPart(null);
      } else {
        this.engine.setIsolatedPart(p.id);
      }
      this.renderPartDetailView(p);
    });
    this.rightDrawer.querySelector('#btn-part-restore')!.addEventListener('click', () => {
      this.engine.setIsolatedPart(null);
      this.clearPartSelection();
      this.bridge.resetCamera('hero');
    });
  }

  private renderToolsAndLayersView(): void {
    this.rightDrawer.innerHTML = `
      <div class="drawer-header">
        <span class="drawer-title">${this.t('advToolsHeader')}</span>
        <button type="button" class="icon-btn" id="btn-drawer-close">${ICONS.close}</button>
      </div>
      <div class="drawer-body">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <span class="part-spec-label">${this.t('layersSubHeader')}</span>
          <button type="button" class="util-btn" id="btn-layers-all" style="height:22px;font-size:10px;">${this.t(
            'btnShowAllLayers'
          )}</button>
        </div>
        ${SYSTEM_LAYERS.map(
          (layer) => `
          <label class="layer-row">
            <span><i class="layer-dot" style="background:${layer.color}"></i>${
            this.lang === 'zh' ? layer.nameZh : layer.nameEn
          }</span>
            <input type="checkbox" data-layer="${layer.id}" ${
            this.engine.isLayerVisible(layer.id) ? 'checked' : ''
          }/>
          </label>`
        ).join('')}

        <div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--line-subtle);">
          <div class="part-spec-label" style="margin-bottom:6px;">${this.t('airframeHeader')}</div>
          <button type="button" class="ctx-chip-btn ${
            this.engine.isPropellerInstalled() ? 'active' : ''
          }" id="btn-tool-prop" style="width:100%;margin-bottom:6px;">
            ${this.t('propToggle')}
          </button>
          ${
            this.engine.isPropellerInstalled()
              ? `
            <div class="ctx-slider-row" style="margin-bottom:6px;">
              <div class="ctx-slider-head">
                <span>${this.t('propPitchLbl')}</span>
                <span id="val-prop-pitch">${Math.round(this.engine.getPropellerPitchDeg())}°</span>
              </div>
              <input type="range" class="mech-slider" id="rng-prop-pitch" min="12" max="82" step="1" value="${Math.round(
                this.engine.getPropellerPitchDeg()
              )}"/>
            </div>
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:4px;margin-bottom:8px;">
              <button type="button" class="ctx-chip-btn" data-pitch-preset="14" style="font-size:10px;padding:3px 2px;">${this.t(
                'propPitchFine'
              )}</button>
              <button type="button" class="ctx-chip-btn" data-pitch-preset="28" style="font-size:10px;padding:3px 2px;">${this.t(
                'propPitchCruise'
              )}</button>
              <button type="button" class="ctx-chip-btn" data-pitch-preset="82" style="font-size:10px;padding:3px 2px;">${this.t(
                'propPitchFeather'
              )}</button>
            </div>`
              : ''
          }
          <button type="button" class="ctx-chip-btn ${
            this.engine.isCowlingInstalled() ? 'active' : ''
          }" id="btn-tool-cowl" style="width:100%;margin-bottom:6px;">
            ${this.t('cowlToggle')}
          </button>
          ${
            this.engine.isCowlingInstalled()
              ? `
            <div class="ctx-slider-row" style="margin-bottom:6px;">
              <div class="ctx-slider-head">
                <span>${this.t('cowlFlapLbl')}</span>
                <span id="val-cowl-flap">${Math.round(this.engine.getCowlFlapAngleDeg())}°</span>
              </div>
              <input type="range" class="mech-slider" id="rng-cowl-flap" min="0" max="30" step="1" value="${Math.round(
                this.engine.getCowlFlapAngleDeg()
              )}"/>
            </div>`
              : ''
          }
          <button type="button" class="ctx-chip-btn ${
            this.overlays.airflowEnabled ? 'active' : ''
          }" id="btn-tool-airflow" style="width:100%;margin-bottom:4px;">
            ${this.t('airflowToggle')}
          </button>
        </div>

        <div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--line-subtle);">
          <div class="part-spec-label" style="margin-bottom:6px;">${this.t('diagHeader')}</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;margin-bottom:8px;">
            ${(['both', 'left', 'right', 'off'] as MagnetoSelectMode[])
              .map(
                (m) =>
                  `<button type="button" class="ctx-chip-btn ${
                    this.overlays.magnetoMode === m ? 'active' : ''
                  }" data-mag-mode="${m}" style="font-size:10.5px;">${this.t(`mag_${m}`)}</button>`
              )
              .join('')}
          </div>
          <div style="font-size:10.5px;color:var(--ink-secondary);margin-bottom:6px;">${this.t(
            'misfireSub'
          )}</div>
          <div style="display:grid;grid-template-columns:repeat(9,1fr);gap:3px;margin-bottom:6px;">
            ${Array.from({ length: 9 }, (_, ci) => {
              const faulted = this.overlays.misfireCylinders.has(ci);
              return `<button type="button" class="ctx-chip-btn ${
                faulted ? 'fault-chip' : ''
              }" data-misfire-cyl="${ci}" style="padding:3px 0;font-size:10.5px;${
                faulted ? 'border-color:#e05a47;color:#ff806e;background:rgba(224,90,71,0.16);' : ''
              }">#${ci + 1}</button>`;
            }).join('')}
          </div>
          ${
            this.overlays.misfireCylinders.size > 0 || this.overlays.magnetoMode !== 'both'
              ? `<button type="button" class="ctx-chip-btn" id="btn-misfire-clear" style="width:100%;font-size:10.5px;">${this.t(
                  'misfireClear'
                )}</button>`
              : ''
          }
        </div>

        <div class="adv-tool-list">
          <button type="button" class="ctx-chip-btn ${
            this.overlays.oilFlowEnabled ? 'active' : ''
          }" id="btn-tool-oilflow">
            ${this.t('toolOilFlow')}
          </button>
          <button type="button" class="ctx-chip-btn ${
            this.overlays.caliperModeActive ? 'active' : ''
          }" id="btn-tool-caliper">
            ${this.t('toolCaliper')}
          </button>
          <button type="button" class="ctx-chip-btn ${this.thermalEnabled ? 'active' : ''}" id="btn-tool-thermal">
            ${this.t('toolThermal')}
          </button>
          ${
            this.thermalEnabled
              ? `<div style="font-size:10.5px;color:var(--accent-amber);">${this.t('thermalDisclaimer')}</div>`
              : ''
          }
          <button type="button" class="ctx-chip-btn" id="btn-tool-va">${this.t(
            'toolVirtualAssembly'
          )}</button>
          <button type="button" class="ctx-chip-btn" id="btn-tool-quiz">${this.t(
            'toolQuiz'
          )}</button>
          <button type="button" class="ctx-chip-btn" id="btn-tool-shot">${this.t(
            'toolScreenshot'
          )}</button>
          <button type="button" class="ctx-chip-btn" id="btn-tool-wallpaper">${this.t(
            'toolWallpaper'
          )}</button>
          <button type="button" class="ctx-chip-btn ${this.isRecording ? 'active' : ''}" id="btn-tool-record">
            ${this.isRecording ? this.t('toolRecordStop') : this.t('toolRecordStart')}
          </button>
          <button type="button" class="ctx-chip-btn" id="btn-tool-glb">${this.t(
            'toolExportGlb'
          )}</button>
          <button type="button" class="ctx-chip-btn ${this.perfVisible ? 'active' : ''}" id="btn-tool-perf">
            ${this.t('toolPerfPanel')}
          </button>
        </div>
      </div>
    `;

    this.rightDrawer.querySelector('#btn-drawer-close')!.addEventListener('click', () => {
      this.drawerMode = 'closed';
      this.rightDrawer.classList.add('closed');
    });

    this.rightDrawer.querySelector('#btn-layers-all')!.addEventListener('click', () => {
      this.engine.resetAllLayers();
      this.renderToolsAndLayersView();
    });

    this.rightDrawer.querySelectorAll('[data-layer]').forEach((chk) => {
      chk.addEventListener('change', () => {
        const el = chk as HTMLInputElement;
        this.engine.setLayerVisible(el.dataset.layer as any, el.checked);
      });
    });

    this.rightDrawer.querySelector('#btn-tool-prop')?.addEventListener('click', () => {
      this.togglePropeller();
    });

    const pitchSlider = this.rightDrawer.querySelector('#rng-prop-pitch') as HTMLInputElement | null;
    if (pitchSlider) {
      pitchSlider.addEventListener('input', () => {
        const deg = Number(pitchSlider.value);
        this.engine.setPropellerPitchDeg(deg);
        const lbl = this.rightDrawer.querySelector('#val-prop-pitch');
        if (lbl) lbl.textContent = `${deg}°`;
      });
    }

    this.rightDrawer.querySelectorAll('[data-pitch-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const deg = Number((btn as HTMLElement).dataset.pitchPreset);
        this.engine.setPropellerPitchDeg(deg);
        this.audio.playMechanicalClink(1.05);
        this.renderToolsAndLayersView();
      });
    });

    this.rightDrawer.querySelector('#btn-tool-cowl')?.addEventListener('click', () => {
      const next = !this.engine.isCowlingInstalled();
      this.engine.setCowlingInstalled(next);
      if (this.cutaway.enabled) this.cutaway.apply();
      this.audio.playMechanicalClink(0.92);
      this.renderToolsAndLayersView();
    });

    const flapSlider = this.rightDrawer.querySelector('#rng-cowl-flap') as HTMLInputElement | null;
    if (flapSlider) {
      flapSlider.addEventListener('input', () => {
        const deg = Number(flapSlider.value);
        this.engine.setCowlFlapAngleDeg(deg);
        const lbl = this.rightDrawer.querySelector('#val-cowl-flap');
        if (lbl) lbl.textContent = `${deg}°`;
      });
    }

    this.rightDrawer.querySelector('#btn-tool-airflow')?.addEventListener('click', () => {
      this.toggleAirflow();
    });

    this.rightDrawer.querySelectorAll('[data-mag-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = (btn as HTMLElement).dataset.magMode as MagnetoSelectMode;
        this.setMagnetoMode(mode);
        this.renderToolsAndLayersView();
      });
    });

    this.rightDrawer.querySelectorAll('[data-misfire-cyl]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ci = Number((btn as HTMLElement).dataset.misfireCyl);
        this.toggleCylinderMisfire(ci);
        this.renderToolsAndLayersView();
      });
    });

    this.rightDrawer.querySelector('#btn-misfire-clear')?.addEventListener('click', () => {
      this.overlays.misfireCylinders.clear();
      this.engine.combustionFX.misfireCylinders.clear();
      this.setMagnetoMode('both');
      this.renderToolsAndLayersView();
    });

    this.rightDrawer.querySelector('#btn-tool-oilflow')!.addEventListener('click', () => {
      this.toggleOilFlow();
      this.renderToolsAndLayersView();
    });

    this.rightDrawer.querySelector('#btn-tool-caliper')!.addEventListener('click', () => {
      this.toggleCaliperMode();
      this.renderToolsAndLayersView();
    });

    this.rightDrawer.querySelector('#btn-tool-thermal')!.addEventListener('click', () => {
      this.thermalEnabled = !this.thermalEnabled;
      this.engine.setThermalMode(this.thermalEnabled);
      this.renderToolsAndLayersView();
    });

    this.rightDrawer.querySelector('#btn-tool-va')!.addEventListener('click', () => {
      this.startVirtualAssembly();
    });

    this.rightDrawer.querySelector('#btn-tool-quiz')!.addEventListener('click', () => {
      this.startKnowledgeQuiz();
    });

    this.rightDrawer.querySelector('#btn-tool-shot')!.addEventListener('click', () => {
      this.exportCleanPosterPNG();
    });

    this.rightDrawer.querySelector('#btn-tool-wallpaper')!.addEventListener('click', () => {
      this.enterWallpaperMode();
    });

    this.rightDrawer.querySelector('#btn-tool-record')!.addEventListener('click', () => {
      this.toggleVideoRecording();
      this.renderToolsAndLayersView();
    });

    this.rightDrawer.querySelector('#btn-tool-glb')!.addEventListener('click', () => {
      this.exportEngineGLB();
    });

    this.rightDrawer.querySelector('#btn-tool-perf')!.addEventListener('click', () => {
      this.perfVisible = !this.perfVisible;
      this.perfBox.classList.toggle('hidden', !this.perfVisible);
      this.renderToolsAndLayersView();
    });
  }

  // ============================================================================
  // Extra Advanced Features (Chapter 14: Screenshot, Wallpaper, Virtual Assembly, Quiz, Video, GLB)
  // ============================================================================

  private exportCleanPosterPNG(): void {
    const dataUrl = this.studio.captureHighResPNG();
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `RADIAL_IX_Poster_${Date.now()}.png`;
    a.click();
  }

  private enterWallpaperMode(): void {
    this.drawerMode = 'closed';
    this.rightDrawer.classList.add('closed');
    if (this.bridge.getTargetRpm() < 5) this.bridge.setTargetRpm(30);
    this.bridge.setRunning(true);
    if (!this.bridge.isAutoRotate()) {
      const on = this.bridge.toggleAutoRotate();
      this.autoOrbitBtn.classList.toggle('active', on);
    }
    this.setUiHidden(true);
  }

  private toggleVideoRecording(): void {
    if (this.isRecording && this.mediaRecorder) {
      this.mediaRecorder.stop();
      this.isRecording = false;
      return;
    }

    const canvas = this.studio.renderer.domElement;
    if (typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
      return;
    }

    const stream = canvas.captureStream(60);
    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : 'video/webm';

    this.recordedChunks = [];
    this.mediaRecorder = new MediaRecorder(stream, {
      mimeType: mime,
      videoBitsPerSecond: 12_000_000
    });
    this.mediaRecorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) this.recordedChunks.push(ev.data);
    };
    this.mediaRecorder.onstop = () => {
      const blob = new Blob(this.recordedChunks, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `RADIAL_IX_Showcase_${Date.now()}.webm`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    };
    this.mediaRecorder.start();
    this.isRecording = true;
  }

  private exportEngineGLB(): void {
    const exporter = new GLTFExporter();
    exporter.parse(
      this.engine.engineAssembly,
      (result) => {
        const blob =
          result instanceof ArrayBuffer
            ? new Blob([result], { type: 'model/gltf-binary' })
            : new Blob([JSON.stringify(result)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'RADIAL_IX_9Cyl_Radial_Engine.glb';
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
      },
      (err) => {
        console.error('GLB Export Error:', err);
      },
      { binary: true, onlyVisible: true }
    );
  }

  private startVirtualAssembly(): void {
    this.quizActive = false;
    this.virtualAssemblyActive = true;
    this.vaCompletedSteps = 0;
    this.drawerMode = 'closed';
    this.rightDrawer.classList.add('closed');
    this.bridge.setRunning(false);
    this.engine.setExplosionProgress(0.28);
    this.engine.applyVirtualAssemblyStep(0);
    this.renderVirtualAssemblyCard();
  }

  private renderVirtualAssemblyCard(): void {
    this.challengeCard.classList.remove('hidden');
    const total = VIRTUAL_ASSEMBLY_STEPS.length;
    const done = this.vaCompletedSteps >= total;
    const cur = VIRTUAL_ASSEMBLY_STEPS[Math.min(total - 1, this.vaCompletedSteps)];

    if (done) {
      this.challengeCard.innerHTML = `
        <div class="ctx-panel-title"><span>${this.t('vaTitle')} (${total}/${total})</span></div>
        <div class="ctx-stage-note">${this.t('vaCompleteMsg')}</div>
        <div class="ctx-btn-grid">
          <button type="button" class="ctx-chip-btn" id="btn-va-reset">${this.t('vaResetBtn')}</button>
          <button type="button" class="ctx-chip-btn active" id="btn-va-exit">${this.t('vaExitBtn')}</button>
        </div>
      `;
    } else {
      this.challengeCard.innerHTML = `
        <div class="ctx-panel-title">
          <span>${this.t('vaTitle')} · ${cur.step} / ${total}</span>
        </div>
        <div style="font-size:14px;font-weight:600;color:var(--ink-primary);margin-bottom:4px;">
          ${this.lang === 'zh' ? cur.titleZh : cur.titleEn}
        </div>
        <div class="ctx-stage-note">${this.lang === 'zh' ? cur.descZh : cur.descEn}</div>
        <div class="ctx-btn-grid">
          <button type="button" class="ctx-chip-btn active" id="btn-va-install">${this.t('vaInstallBtn')}</button>
          <button type="button" class="ctx-chip-btn" id="btn-va-exit">${this.t('vaExitBtn')}</button>
        </div>
      `;

      this.challengeCard.querySelector('#btn-va-install')!.addEventListener('click', () => {
        this.vaCompletedSteps++;
        const rem = Math.max(0, 1 - this.vaCompletedSteps / total) * 0.28;
        this.bridge.setExplosionAnimated(rem);
        this.engine.applyVirtualAssemblyStep(this.vaCompletedSteps);
        this.audio.playMechanicalClink(0.9 + this.vaCompletedSteps * 0.08);
        this.renderVirtualAssemblyCard();
      });
    }

    const rBtn = this.challengeCard.querySelector('#btn-va-reset');
    if (rBtn) {
      rBtn.addEventListener('click', () => this.startVirtualAssembly());
    }
    this.challengeCard.querySelector('#btn-va-exit')!.addEventListener('click', () => {
      this.virtualAssemblyActive = false;
      this.challengeCard.classList.add('hidden');
      this.engine.exitVirtualAssembly();
      this.bridge.setExplosionAnimated(0);
    });
  }

  private startKnowledgeQuiz(): void {
    this.virtualAssemblyActive = false;
    this.engine.exitVirtualAssembly();
    this.quizActive = true;
    this.quizIndex = 0;
    this.quizScore = 0;
    this.drawerMode = 'closed';
    this.rightDrawer.classList.add('closed');
    this.renderQuizCard();
  }

  private renderQuizCard(feedbackMsg?: string, isCorrect?: boolean): void {
    this.challengeCard.classList.remove('hidden');
    const q = QUIZ_BANK[this.quizIndex % QUIZ_BANK.length];
    const opts = this.lang === 'zh' ? q.optionsZh : q.optionsEn;

    this.challengeCard.innerHTML = `
      <div class="ctx-panel-title">
        <span>${this.t('quizTitle')}</span>
        <span>${this.t('quizScore')}: ${this.quizScore}</span>
      </div>
      <div style="font-size:12.5px;line-height:1.55;color:var(--ink-primary);margin-bottom:10px;">
        Q${this.quizIndex + 1}. ${this.lang === 'zh' ? q.promptZh : q.promptEn}
      </div>
      ${
        opts
          ? `<div style="display:flex;flex-direction:column;gap:6px;margin-bottom:10px;">
              ${opts
                .map(
                  (o, idx) =>
                    `<button type="button" class="ctx-chip-btn" data-qopt="${idx}" style="text-align:left;">${o}</button>`
                )
                .join('')}
            </div>`
          : ''
      }
      ${
        q.type === 'orderSequence'
          ? `<div style="font-family:var(--font-mono);font-size:12px;color:var(--accent-amber);background:rgba(0,0,0,0.35);padding:6px 8px;margin-bottom:8px;min-height:28px;">
               ${this.quizOrderInput.length ? this.quizOrderInput.map((n) => `#${n}`).join(' → ') : (this.lang === 'zh' ? '请依次点击下方气缸编号...' : 'Click cylinder numbers in firing sequence...')}
             </div>
             <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:5px;margin-bottom:10px;">
               ${Array.from({ length: 9 }, (_, idx) => {
                 const num = idx + 1;
                 const used = this.quizOrderInput.includes(num);
                 return `<button type="button" class="ctx-chip-btn ${used ? 'active' : ''}" data-qseq="${num}">#${num}</button>`;
               }).join('')}
               <button type="button" class="ctx-chip-btn" id="btn-qseq-clear">${this.lang === 'zh' ? '重排' : 'Reset'}</button>
             </div>`
          : ''
      }
      ${
        feedbackMsg
          ? `<div style="font-size:12px;margin-bottom:10px;color:${
              isCorrect ? '#5CC8A1' : '#E07A5F'
            };">${feedbackMsg}</div>`
          : ''
      }
      <div class="ctx-btn-grid">
        <button type="button" class="ctx-chip-btn" id="btn-quiz-next">${this.t('quizNextBtn')}</button>
        <button type="button" class="ctx-chip-btn" id="btn-quiz-close">${this.t('quizCloseBtn')}</button>
      </div>
    `;

    this.challengeCard.querySelectorAll('[data-qopt]').forEach((b) => {
      b.addEventListener('click', () => {
        const picked = Number((b as HTMLElement).dataset.qopt);
        const ok = picked === q.answerIdx;
        if (ok) {
          this.quizScore += 20;
          this.audio.playMechanicalClink(1.3);
        }
        this.renderQuizCard(
          ok
            ? this.lang === 'zh'
              ? '回答正确！+20 分'
              : 'Correct! +20 pts'
            : this.lang === 'zh'
            ? '回答有误，请点击下一题继续挑战'
            : 'Not quite — try the next question!',
          ok
        );
      });
    });

    this.challengeCard.querySelectorAll('[data-qseq]').forEach((b) => {
      b.addEventListener('click', () => {
        const num = Number((b as HTMLElement).dataset.qseq);
        if (this.quizOrderInput.includes(num)) return;
        const expected = q.targetSequence![this.quizOrderInput.length];
        if (num !== expected) {
          this.audio.playMechanicalClink(0.65);
          this.renderQuizCard(
            this.lang === 'zh'
              ? `#${num} 顺序有误！提示：单排奇数星形机隔缸跳火（1→3→5...）`
              : `#${num} is out of sequence! Hint: Odd-cylinder radials skip alternate cylinders (1→3→5...)`,
            false
          );
          return;
        }
        this.quizOrderInput.push(num);
        this.audio.playMechanicalClink(1.0 + this.quizOrderInput.length * 0.06);
        if (this.quizOrderInput.length === 9) {
          this.quizScore += 30;
          this.renderQuizCard(
            this.lang === 'zh'
              ? '完美排列 1→3→5→7→9→2→4→6→8 等间隔 80° 点火顺序！+30 分'
              : 'Perfect 1→3→5→7→9→2→4→6→8 80°-interval firing order! +30 pts',
            true
          );
        } else {
          this.renderQuizCard();
        }
      });
    });

    this.challengeCard.querySelector('#btn-qseq-clear')?.addEventListener('click', () => {
      this.quizOrderInput = [];
      this.renderQuizCard();
    });

    this.challengeCard.querySelector('#btn-quiz-next')!.addEventListener('click', () => {
      this.quizOrderInput = [];
      this.quizIndex = (this.quizIndex + 1) % QUIZ_BANK.length;
      this.renderQuizCard();
    });
    this.challengeCard.querySelector('#btn-quiz-close')!.addEventListener('click', () => {
      this.quizActive = false;
      this.challengeCard.classList.add('hidden');
    });
  }

  private handleQuizPartPick(partId: string): void {
    const q = QUIZ_BANK[this.quizIndex % QUIZ_BANK.length];
    if (q.type !== 'findPart') return;
    const ok = partId === q.targetPartId;
    if (ok) {
      this.quizScore += 20;
      this.audio.playMechanicalClink(1.35);
      this.renderQuizCard(
        this.lang === 'zh'
          ? '精准定位目标零件！+20 分'
          : 'Target component accurately identified! +20 pts',
        true
      );
    } else {
      const pickedRec = PARTS_MAP.get(partId);
      const pickedName = pickedRec
        ? this.lang === 'zh'
          ? pickedRec.nameZh
          : pickedRec.nameEn
        : partId;
      this.renderQuizCard(
        this.lang === 'zh'
          ? `当前点击的是「${pickedName}」，请继续寻找目标零件`
          : `You clicked [${pickedName}] — keep looking for the target component!`,
        false
      );
    }
  }

  // ============================================================================
  // Cinema Director Callbacks & Live Frame Telemetry Sync
  // ============================================================================

  private wireCinemaCallbacks(): void {
    this.cinema.onProgress((elapsed, total, shot: CinemaShot | null, finished) => {
      if (finished) {
        if (this.mode === 'cinema') {
          this.setMode('overview');
        }
        return;
      }
      const pct = Math.min(100, (elapsed / total) * 100);
      const shotText = shot
        ? this.lang === 'zh'
          ? shot.titleZh
          : shot.titleEn
        : '';

      this.cinemaBar.innerHTML = `
        <div class="cinema-shot-row">
          <span>${shotText}</span>
          <span>${elapsed.toFixed(0)}s / ${total.toFixed(0)}s</span>
        </div>
        <div class="intro-progress-track" style="margin-bottom:10px;">
          <div class="intro-progress-bar" style="width:${pct.toFixed(1)}%;transition:none;"></div>
        </div>
        <div style="display:flex;gap:8px;justify-content:flex-end;">
          <button type="button" class="ctx-chip-btn" id="btn-cin-pause">${
            this.cinema.paused ? this.t('cinemaResume') : this.t('cinemaPause')
          }</button>
          <button type="button" class="ctx-chip-btn" id="btn-cin-replay">${this.t('cinemaReplay')}</button>
          <button type="button" class="ctx-chip-btn active" id="btn-cin-exit">${this.t('cinemaExit')}</button>
        </div>
      `;

      this.cinemaBar.querySelector('#btn-cin-pause')!.addEventListener('click', () => {
        this.cinema.togglePause();
      });
      this.cinemaBar.querySelector('#btn-cin-replay')!.addEventListener('click', () => {
        this.cinema.replay();
      });
      this.cinemaBar.querySelector('#btn-cin-exit')!.addEventListener('click', () => {
        this.setMode('overview');
      });
    });
  }

  public showCinemaHeroTitle(visible: boolean): void {
    this.cinemaHeroCard.classList.toggle('hidden', !visible);
  }

  public updateHoverTooltip(
    partId: string | null,
    clientX: number,
    clientY: number
  ): void {
    if (!partId || this.uiHidden) {
      this.hoverTooltip.classList.add('hidden');
      return;
    }
    const rec = PARTS_MAP.get(partId);
    if (!rec) {
      this.hoverTooltip.classList.add('hidden');
      return;
    }
    this.hoverTooltip.classList.remove('hidden');
    const name = this.lang === 'zh' ? rec.nameZh : rec.nameEn;
    this.hoverTooltip.innerHTML = `<span class="code">${rec.code}</span>${name}`;
    const clampedX = Math.min(window.innerWidth - 220, clientX);
    const clampedY = Math.max(36, Math.min(window.innerHeight - 36, clientY));
    this.hoverTooltip.style.left = `${clampedX}px`;
    this.hoverTooltip.style.top = `${clampedY}px`;
  }

  /**
   * Called every animation frame to update live telemetry, sliders, gizmo & perf panel.
   */
  public updateFrame(
    snap: EngineKinematicSnapshot,
    camera: THREE.Camera,
    perf: PerformanceMetrics
  ): void {
    this.axisGizmo.update(camera);

    const running = this.bridge.isRunning();
    const explodedDeep = this.engine.getExplosionProgress() > 0.72;

    let stateLabel = running ? this.t('statusRunning') : this.t('statusStopped');
    if (this.mode === 'cinema') stateLabel = this.t('statusCinema');
    else if (this.mode === 'handCrank') stateLabel = this.t('statusHandCrank');
    else if (explodedDeep) stateLabel = this.t('statusExploded');

    const magMode = this.overlays.magnetoMode;
    const magBadgeText =
      magMode === 'both'
        ? 'BOTH (L+R)'
        : magMode === 'left'
        ? 'LEFT ONLY (-4.2%)'
        : magMode === 'right'
        ? 'RIGHT ONLY (-4.2%)'
        : 'OFF (GROUNDED)';
    const magColor =
      magMode === 'both'
        ? 'var(--ink-primary)'
        : magMode === 'off'
        ? '#ff6b5b'
        : 'var(--accent-amber)';
    const misfireList =
      this.overlays.misfireCylinders.size > 0
        ? Array.from(this.overlays.misfireCylinders)
            .sort((a, b) => a - b)
            .map((i) => `#${i + 1}`)
            .join(',')
        : '';

    this.statusBox.innerHTML = `
      <div class="status-kicker">${this.t('statusHeader')}</div>
      <div class="status-state">${stateLabel}</div>
      <div class="status-metrics">
        <span class="k">${this.t('lblSetRpm')}</span>
        <span class="v">${Math.round(snap.rpm)} RPM (${snap.visualScale}×)</span>
        <span class="k">${this.t('lblCrankAngle')}</span>
        <span class="v">${snap.crankAngleDeg720.toFixed(1)}°</span>
        <span class="k">${this.t('lblFiringCyl')}</span>
        <span class="v" style="color:var(--accent-amber);">CYL #${snap.activeFiringCylinder}</span>
        <span class="k">${this.t('lblMagHud')}</span>
        <span class="v" style="color:${magColor};">${magBadgeText}</span>
        ${
          misfireList
            ? `<span class="k" style="color:#ff806e;">${this.t('lblMisfireHud')}</span><span class="v" style="color:#ff806e;">${misfireList}</span>`
            : ''
        }
      </div>
    `;

    // Sync bottom mechanical control bar widgets
    this.runBtn.innerHTML = running
      ? `${ICONS.pause}<span>${this.t('btnPause')}</span>`
      : `${ICONS.play}<span>${this.t('btnStart')}</span>`;

    const targetRpm = Math.round(this.bridge.getTargetRpm());
    if (document.activeElement !== this.rpmSlider) {
      this.rpmSlider.value = String(targetRpm);
    }
    this.rpmReadout.textContent = `${Math.round(snap.rpm)} RPM`;

    const expPct = Math.round(this.engine.getExplosionProgress() * 100);
    if (document.activeElement !== this.explodeQuickSlider) {
      this.explodeQuickSlider.value = String(expPct);
    }
    this.explodeQuickReadout.textContent = `${expPct}%`;

    const cycDeg = Math.round(snap.crankAngleDeg720);
    if (document.activeElement !== this.cycleQuickSlider) {
      this.cycleQuickSlider.value = String(cycDeg);
    }
    this.cycleQuickReadout.textContent = `${cycDeg}°`;

    // Mode 5 Four-Stroke live phase sync (tracks currently selected cylinder #1..#9!)
    if (this.mode === 'fourStroke') {
      const cTarget = snap.cylinders[this.cutaway.targetCylIndex] ?? snap.cylinders[0];
      const badge = this.contextPanel.querySelector('#fs-phase-badge');
      const desc = this.contextPanel.querySelector('#fs-phase-desc');
      const degVal = this.contextPanel.querySelector('#fs-deg-val');
      const rng = this.contextPanel.querySelector('#fs-deg-rng') as HTMLInputElement | null;
      if (badge) badge.textContent = this.t(`stroke_${cTarget.stroke}`);
      if (desc) desc.textContent = this.t(`fourStrokeDesc_${cTarget.stroke}`);
      if (degVal) degVal.textContent = `${cTarget.cycleDeg.toFixed(0)}°`;
      if (rng && document.activeElement !== rng) {
        rng.value = String(Math.round(snap.crankAngleDeg720));
      }
    }

    // Mode 6 Hand-Crank live vernier knob & 9-cyl phase readout
    if (this.mode === 'handCrank') {
      const knob = this.contextPanel.querySelector('#vernier-knob') as HTMLElement | null;
      const vDeg = this.contextPanel.querySelector('#vernier-deg');
      const table = this.contextPanel.querySelector('#hc-cyl-phases');
      if (knob) {
        const ang = snap.crankAngleDeg360 * DEG2RAD;
        const rPx = 50;
        knob.style.left = `${59 + Math.sin(ang) * rPx}px`;
        knob.style.top = `${59 - Math.cos(ang) * rPx}px`;
      }
      if (vDeg) vDeg.textContent = `${snap.crankAngleDeg720.toFixed(1)}°`;
      if (table) {
        table.innerHTML = snap.cylinders
          .map(
            (c) =>
              `<span style="display:inline-block;width:32%;color:${
                c.cylNumber === snap.activeFiringCylinder ? 'var(--accent-amber)' : 'inherit'
              }">#${c.cylNumber}:${c.stroke.slice(0, 3).toUpperCase()}</span>`
          )
          .join('');
      }
    }

    // Real-time GPU Performance Debug Panel (Chapter 15)
    if (this.perfVisible) {
      this.perfBox.innerHTML = `
        <div>FPS        : <strong>${perf.fps}</strong> (${perf.frameTimeMs} ms)</div>
        <div>TRIANGLES  : <strong>${perf.triangles.toLocaleString()}</strong></div>
        <div>DRAW CALLS : <strong>${perf.drawCalls}</strong></div>
        <div>GEOMETRIES : <strong>${perf.geometries}</strong></div>
        <div>SHADERS    : <strong>${perf.materials}</strong></div>
        <div>TEXTURES   : <strong>${perf.textures}</strong></div>
      `;
    }
  }

  public setLanguage(lang: Language): void {
    this.lang = lang;
    this.analytics.setLanguage(lang);
    this.refreshAllText();
  }

  private refreshAllText(): void {
    this.renderTopBar();
    this.renderLeftDock();
    this.renderModeContextPanel();
    this.renderRightDrawer();
    this.restorePill.textContent = this.t('restoreUi');
    this.bottomBar.querySelector('#lbl-bar-rpm')!.textContent = this.t('lblSpeedSlider');
    this.bottomBar.querySelector('#lbl-bar-exp')!.textContent = this.t('lblExplodeQuick');
    this.bottomBar.querySelector('#lbl-bar-cyc')!.textContent = this.t('lblCycleQuick');
    this.combFxBtn.title = this.t('btnCombustion');
    this.oilFlowBtn.title = this.t('oilFlowTip');
    this.vectorsBtn.title = this.t('vectorsTip');
    this.caliperBtn.title = this.t('caliperTip');
    this.propBarBtn.title = this.t('propBarTip');
    this.propBarBtn.classList.toggle('active', this.engine.isPropellerInstalled());
    this.autoOrbitBtn.title = this.t('btnAutoRotate');
    if (this.overlays.caliperModeActive) {
      this.renderCaliperBanner(this.overlays.getCaliperMeasurement(), false);
    }
    (this.bottomBar.querySelector('#btn-bar-reset') as HTMLElement).title = this.t('btnResetView');
    if (this.virtualAssemblyActive) this.renderVirtualAssemblyCard();
    if (this.quizActive) this.renderQuizCard();
    if (!this.helpModal.classList.contains('hidden')) this.renderHelpModal();
  }

  public toggleAirflow(): boolean {
    const next = !this.overlays.airflowEnabled;
    this.overlays.setAirflowEnabled(next);
    if (this.drawerMode === 'tools') this.renderToolsAndLayersView();
    return next;
  }

  public toggleHelpModal(force?: boolean): boolean {
    const currentlyOpen = !this.helpModal.classList.contains('hidden');
    const next = force !== undefined ? force : !currentlyOpen;
    this.helpModal.classList.toggle('hidden', !next);
    if (next) this.renderHelpModal();
    return next;
  }

  public isHelpModalOpen(): boolean {
    return !this.helpModal.classList.contains('hidden');
  }

  public setCamPresetSelection(
    preset: 'hero' | 'front' | 'rear' | 'left' | 'right' | 'cyl1'
  ): void {
    this.currentCamPreset = preset;
    const sel = this.topBar.querySelector('#sel-top-camview') as HTMLSelectElement | null;
    if (sel) sel.value = preset;
  }

  private renderHelpModal(): void {
    const items: Array<[string, string, string]> = [
      ['Space', '启动 / 暂停发动机运转', 'Start / Pause Engine'],
      ['1 – 6', '快速切换 6 大标准观察视角 (含后附件舱)', '6 Quick Camera Presets (Hero/Front/Rear/Sides/Cyl#1)'],
      ['R', '复位经典 45° 展示主视角', 'Reset Default Hero Camera'],
      ['C', '动态剖切模式 (Stencil 实心 45° 金属封口)', 'Dynamic Solid Stencil Cutaway Mode'],
      ['E', '0%–100% 六阶段爆炸分解与复装', '6-Stage Hierarchical Explosion Mode'],
      ['T', '五通道分层透明透视 (X-Ray)', '5-Channel Layered X-Ray Transparency'],
      ['P', '一键装卸三叶恒速液压变距螺旋桨', 'Toggle 3-Blade Variable-Pitch Propeller'],
      ['A', '开启 / 关闭三维冲压风冷气动热交换流场', 'Toggle 3D Ram-Air Cooling Thermal Streamlines'],
      ['O', '开启 / 关闭三维干式滑油与双磁点火脉冲流场', 'Toggle 3D Dry-Sump Oil & HV Ignition Flow'],
      ['V', '开启 / 关闭活塞推力与连杆载荷三维力学矢量', 'Toggle 3D Piston/Rod Kinematic Force Vectors'],
      ['K', '三维点对点精密几何卡尺 (实测任意两处 mm)', '3D Point-to-Point Millimeter Caliper'],
      ['L', '开启 / 关闭三维机械零件引线标注', 'Toggle 3D Leader-Line Part Callouts'],
      ['M', '开启 / 关闭曲轴同步程序化航空发动机音效', 'Toggle Crank-Synchronized Engine Audio'],
      ['F / H', '全屏沉浸展示 / 隐藏全部 UI (海报模式)', 'Toggle Fullscreen / Clean Poster View'],
      ['双击零件', '平滑聚焦该零件并打开 52 项百科详情', 'Double-Click Part to Focus & Inspect Specs'],
      ['拖拽轴头', '手动盘车模式下直接拖拽输出轴旋转曲轴', 'Drag Output Shaft Directly to Hand-Crank']
    ];

    this.helpModal.innerHTML = `
      <div class="shortcut-modal-card">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span class="drawer-title">${this.t('helpModalTitle')}</span>
          <button type="button" class="icon-btn" id="btn-help-close">${ICONS.close}</button>
        </div>
        <div class="shortcut-grid">
          ${items
            .map(
              ([kbd, zh, en]) => `
            <div class="shortcut-row">
              <span>${this.lang === 'zh' ? zh : en}</span>
              <kbd class="shortcut-kbd">${kbd}</kbd>
            </div>`
            )
            .join('')}
        </div>
      </div>
    `;
    this.helpModal.querySelector('#btn-help-close')?.addEventListener('click', () => {
      this.toggleHelpModal(false);
    });
  }

  public toggleSound(): void {
    this.audio.toggle();
    this.renderTopBar();
  }

  public toggleFullscreen(): void {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  }

  public togglePropeller(): boolean {
    const next = !this.engine.isPropellerInstalled();
    this.engine.setPropellerInstalled(next);
    this.propBarBtn.classList.toggle('active', next);
    if (this.cutaway.enabled) this.cutaway.apply();
    this.audio.playMechanicalClink(next ? 1.08 : 0.94);
    if (this.drawerMode === 'tools') this.renderToolsAndLayersView();
    return next;
  }

  public toggleOilFlow(): boolean {
    const next = !this.overlays.oilFlowEnabled;
    this.overlays.setOilFlowEnabled(next);
    this.oilFlowBtn.classList.toggle('active', next);
    if (this.drawerMode === 'tools') this.renderToolsAndLayersView();
    return next;
  }

  public toggleCaliperMode(): boolean {
    const next = !this.overlays.caliperModeActive;
    this.overlays.setCaliperMode(next, (m, waitingSecond) => {
      this.renderCaliperBanner(m, waitingSecond);
    });
    this.caliperBtn.classList.toggle('active', next);
    this.caliperBanner.classList.toggle('hidden', !next);
    if (next) {
      this.renderCaliperBanner(this.overlays.getCaliperMeasurement(), false);
    }
    if (this.drawerMode === 'tools') this.renderToolsAndLayersView();
    return next;
  }

  private renderCaliperBanner(m: CaliperMeasurement | null, waitingSecond: boolean): void {
    if (!this.overlays.caliperModeActive) {
      this.caliperBanner.classList.add('hidden');
      return;
    }
    this.caliperBanner.classList.remove('hidden');
    if (m) {
      const pA = PARTS_MAP.get(m.partIdA);
      const pB = PARTS_MAP.get(m.partIdB);
      const nA = pA ? (this.lang === 'zh' ? pA.nameZh : pA.nameEn) : m.partIdA;
      const nB = pB ? (this.lang === 'zh' ? pB.nameZh : pB.nameEn) : m.partIdB;
      this.caliperBanner.innerHTML = `
        <div class="caliper-banner-row">
          <span><strong>${m.distanceMm.toFixed(1)} mm</strong> (${nA} → ${nB}) · ΔX ${m.dxMm.toFixed(
        1
      )} / ΔY ${m.dyMm.toFixed(1)} / ΔZ ${m.dzMm.toFixed(1)} mm</span>
          <button type="button" class="util-btn" id="btn-caliper-clear" style="height:22px;padding:0 8px;">${this.t(
            'caliperClearBtn'
          )}</button>
        </div>
      `;
      this.caliperBanner.querySelector('#btn-caliper-clear')?.addEventListener('click', () => {
        this.overlays.clearCaliper();
      });
    } else {
      this.caliperBanner.innerHTML = `<span>${
        waitingSecond ? this.t('caliperPrompt2') : this.t('caliperPrompt1')
      }</span>`;
    }
  }

  public setMagnetoMode(mode: MagnetoSelectMode): void {
    this.overlays.magnetoMode = mode;
    this.engine.combustionFX.frontSparkEnabled = mode === 'both' || mode === 'left';
    this.engine.combustionFX.rearSparkEnabled = mode === 'both' || mode === 'right';
  }

  public toggleCylinderMisfire(cylIndex: number): void {
    if (this.overlays.misfireCylinders.has(cylIndex)) {
      this.overlays.misfireCylinders.delete(cylIndex);
      this.engine.combustionFX.misfireCylinders.delete(cylIndex);
    } else {
      this.overlays.misfireCylinders.add(cylIndex);
      this.engine.combustionFX.misfireCylinders.add(cylIndex);
    }
  }

  public setUiHidden(hide: boolean): void {
    this.uiHidden = hide;
    document.body.classList.toggle('ui-hidden', hide);
    this.restorePill.classList.toggle('hidden', !hide);
    if (hide) {
      this.hoverTooltip.classList.add('hidden');
    }
  }
}
