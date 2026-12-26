import { DEG2RAD, ENGINE_SPECS, TAU } from '../engine/constants';
import { RadialKinematics } from '../engine/kinematics';
import { UI_TEXT } from '../i18n/locales';
import { EngineKinematicSnapshot, Language } from '../types';
import { ICONS } from './icons';

/**
 * Chapter 12: Real-Time 8-Chart Engineering Kinematics & Cycle Analytics Panel
 * ----------------------------------------------------------------------------
 * Hidden by default. Displays exact calculated piston s/v/a, rod swing, valve lifts,
 * firing timing distribution, master/articulating knuckle locus, 9-cyl phase radar,
 * and schematic P-V loop. Dragging on any θ-domain chart scrubs the 3D crankshaft!
 */
export class AnalyticsPanel {
  public visible = false;
  public selectedCylIndex = 0; // 0..8 -> Cyl #1..#9
  public overlayAllCylinders = false;

  private readonly root: HTMLElement;
  private readonly canvases: HTMLCanvasElement[] = [];
  private readonly chartTitles: HTMLElement[] = [];
  private readonly telemetryBar: HTMLElement;
  private readonly cylSelectWrap: HTMLElement;
  private readonly compareAllBtn: HTMLButtonElement;
  private readonly exportCsvBtn: HTMLButtonElement;
  private readonly titleEl: HTMLElement;
  private readonly disclaimerEl: HTMLElement;

  private lang: Language = 'zh';
  private isScrubbing = false;
  private hoverDeg720: number | null = null;
  private hoverChartIdx = -1;

  constructor(
    parent: HTMLElement,
    private readonly kinematics: RadialKinematics,
    private readonly onScrubCrankAngleRad: (rad: number) => void
  ) {
    this.root = document.createElement('div');
    this.root.className = 'analytics-overlay hidden';

    const header = document.createElement('div');
    header.className = 'analytics-header';

    this.titleEl = document.createElement('div');
    this.titleEl.className = 'analytics-title';

    const rightControls = document.createElement('div');
    rightControls.className = 'analytics-controls';

    this.cylSelectWrap = document.createElement('div');
    this.cylSelectWrap.className = 'analytics-cyl-tabs';
    for (let i = 0; i < 9; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cyl-tab-btn ${i === 0 ? 'active' : ''}`;
      btn.textContent = `#${i + 1}`;
      btn.addEventListener('click', () => {
        this.selectedCylIndex = i;
        this.updateCylTabUI();
      });
      this.cylSelectWrap.appendChild(btn);
    }

    this.compareAllBtn = document.createElement('button');
    this.compareAllBtn.type = 'button';
    this.compareAllBtn.className = 'cyl-tab-btn';
    this.compareAllBtn.style.padding = '0 8px';
    this.compareAllBtn.style.width = 'auto';
    this.compareAllBtn.addEventListener('click', () => {
      this.overlayAllCylinders = !this.overlayAllCylinders;
      this.compareAllBtn.classList.toggle('active', this.overlayAllCylinders);
    });

    this.exportCsvBtn = document.createElement('button');
    this.exportCsvBtn.type = 'button';
    this.exportCsvBtn.className = 'cyl-tab-btn';
    this.exportCsvBtn.style.padding = '0 8px';
    this.exportCsvBtn.style.width = 'auto';
    this.exportCsvBtn.addEventListener('click', () => {
      this.exportKinematicsCSV();
    });

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'icon-btn';
    closeBtn.innerHTML = ICONS.close;
    closeBtn.addEventListener('click', () => this.setVisible(false));

    rightControls.append(this.cylSelectWrap, this.compareAllBtn, this.exportCsvBtn, closeBtn);
    header.append(this.titleEl, rightControls);

    this.telemetryBar = document.createElement('div');
    this.telemetryBar.className = 'analytics-telemetry-strip';

    const grid = document.createElement('div');
    grid.className = 'analytics-grid';

    for (let c = 0; c < 8; c++) {
      const card = document.createElement('div');
      card.className = 'analytics-card';

      const ct = document.createElement('div');
      ct.className = 'analytics-card-title';
      this.chartTitles.push(ct);

      const cv = document.createElement('canvas');
      cv.className = 'analytics-canvas';
      cv.width = 320;
      cv.height = 150;

      // Charts 0..4 have 0..720° horizontal crank angle axis -> interactive crank cursor scrubbing & synchronized hover crosshair!
      if (c <= 4) {
        cv.style.cursor = 'ew-resize';
        const degFromEvent = (ev: PointerEvent): number => {
          const rect = cv.getBoundingClientRect();
          const padL = 38;
          const padR = 12;
          const xNorm = Math.min(
            1,
            Math.max(0, (ev.clientX - rect.left - padL) / Math.max(20, rect.width - padL - padR))
          );
          return xNorm * 720;
        };
        cv.addEventListener('pointerdown', (ev) => {
          this.isScrubbing = true;
          cv.setPointerCapture(ev.pointerId);
          const deg720 = degFromEvent(ev);
          this.hoverChartIdx = c;
          this.hoverDeg720 = deg720;
          this.onScrubCrankAngleRad(deg720 * DEG2RAD);
        });
        cv.addEventListener('pointermove', (ev) => {
          const deg720 = degFromEvent(ev);
          this.hoverChartIdx = c;
          this.hoverDeg720 = deg720;
          if (this.isScrubbing) {
            this.onScrubCrankAngleRad(deg720 * DEG2RAD);
          }
        });
        cv.addEventListener('pointerup', () => {
          this.isScrubbing = false;
        });
        cv.addEventListener('pointerleave', () => {
          if (!this.isScrubbing) {
            this.hoverDeg720 = null;
            this.hoverChartIdx = -1;
          }
        });
      }

      this.canvases.push(cv);
      card.append(ct, cv);
      grid.appendChild(card);
    }

    this.disclaimerEl = document.createElement('div');
    this.disclaimerEl.className = 'analytics-disclaimer';

    this.root.append(header, this.telemetryBar, grid, this.disclaimerEl);
    parent.appendChild(this.root);
    this.setLanguage('zh');
  }

  private updateCylTabUI(): void {
    const btns = this.cylSelectWrap.querySelectorAll('.cyl-tab-btn');
    btns.forEach((b, idx) => {
      b.classList.toggle('active', idx === this.selectedCylIndex);
    });
  }

  private onVisibilityChange?: (vis: boolean) => void;

  public setOnVisibilityChange(cb: (vis: boolean) => void): void {
    this.onVisibilityChange = cb;
  }

  public setVisible(v: boolean): void {
    this.visible = v;
    this.root.classList.toggle('hidden', !v);
    this.onVisibilityChange?.(v);
  }

  public toggle(): boolean {
    this.setVisible(!this.visible);
    return this.visible;
  }

  public setLanguage(lang: Language): void {
    this.lang = lang;
    const t = UI_TEXT[lang];
    this.titleEl.textContent = t.anaTitle;
    this.disclaimerEl.textContent = t.anaDisclaimer;
    this.compareAllBtn.textContent = lang === 'zh' ? '九缸叠比' : '9-CYL OVERLAY';
    this.exportCsvBtn.textContent = lang === 'zh' ? '导出 CSV' : 'EXPORT CSV';
    for (let i = 0; i < 8; i++) {
      this.chartTitles[i].textContent = t[`chart${i + 1}`];
    }
  }

  private exportKinematicsCSV(): void {
    const rows: string[] = [
      'crank_deg_720,cyl1_master_s_mm,cyl2_s_mm,cyl3_s_mm,cyl4_s_mm,cyl5_s_mm,cyl6_s_mm,cyl7_s_mm,cyl8_s_mm,cyl9_s_mm,selected_cyl,selected_vel_norm,selected_acc_norm,intake_lift_mm,exhaust_lift_mm'
    ];
    const cIdx = this.selectedCylIndex;
    for (const s of this.kinematics.curveSamples) {
      const dispCols = s.displacementMm.map((d) => d.toFixed(3)).join(',');
      rows.push(
        `${s.deg},${dispCols},${cIdx + 1},${s.velocityNorm[cIdx].toFixed(4)},${s.accelNorm[cIdx].toFixed(4)},${s.intakeLiftMm[cIdx].toFixed(3)},${s.exhaustLiftMm[cIdx].toFixed(3)}`
      );
    }
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `RADIAL_IX_720deg_Kinematics_Cyl${cIdx + 1}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  private syncCanvasSize(canvas: HTMLCanvasElement): {
    ctx: CanvasRenderingContext2D;
    w: number;
    h: number;
  } {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.25);
    const cw = canvas.clientWidth;
    const ch = canvas.clientHeight;
    const w = cw > 24 ? cw : 320;
    const h = ch > 24 ? ch : 150;
    const targetW = Math.round(w * dpr);
    const targetH = Math.round(h * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx, w, h };
  }

  private drawReadoutBadge(
    ctx: CanvasRenderingContext2D,
    rightX: number,
    topY: number,
    text: string,
    accentColor: string,
    isHover: boolean
  ): void {
    ctx.save();
    ctx.font = '10px "JetBrains Mono", monospace';
    const textW = ctx.measureText(text).width;
    const padX = 6;
    const boxH = 16;
    const boxW = textW + padX * 2;
    const boxX = rightX - boxW;

    ctx.fillStyle = isHover ? 'rgba(13, 18, 24, 0.92)' : 'rgba(10, 13, 18, 0.76)';
    ctx.fillRect(boxX, topY, boxW, boxH);
    ctx.strokeStyle = isHover ? accentColor : 'rgba(232, 233, 235, 0.16)';
    ctx.lineWidth = 1;
    ctx.strokeRect(boxX + 0.5, topY + 0.5, boxW - 1, boxH - 1);

    ctx.fillStyle = isHover ? '#E8E9EB' : accentColor;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, rightX - padX, topY + boxH * 0.5 + 0.5);
    ctx.restore();
  }

  public render(snap: EngineKinematicSnapshot): void {
    if (!this.visible) return;

    const cIdx = this.selectedCylIndex;
    const cState = snap.cylinders[cIdx];
    const cal = this.kinematics.calibrations[cIdx];
    const t = UI_TEXT[this.lang];

    const strokeLabel = t[`stroke_${cState.stroke}`] ?? cState.stroke.toUpperCase();
    const rodKind =
      cIdx === 0
        ? this.lang === 'zh'
          ? '主连杆 (L=268mm)'
          : 'MASTER ROD (268mm)'
        : this.lang === 'zh'
        ? `副连杆 (L=218mm · TDC偏差 ${cal.trueTdcOffsetDeg >= 0 ? '+' : ''}${cal.trueTdcOffsetDeg.toFixed(2)}°)`
        : `ARTIC ROD (218mm · ΔTDC ${cal.trueTdcOffsetDeg >= 0 ? '+' : ''}${cal.trueTdcOffsetDeg.toFixed(2)}°)`;

    // Clearly-marked schematic run-up indicators (Chapter 12 strict rule: never disguise non-thermodynamic pressures as measured test data)
    const rpmFrac = Math.min(1, Math.max(0, snap.rpm / 2400));
    const schemOilPsi = snap.rpm < 5 ? 0 : Math.round(28 + 57 * Math.pow(rpmFrac, 0.62));
    const schemMapInHg =
      snap.rpm < 5 ? '29.9' : (14.5 + 22.0 * Math.pow(rpmFrac, 1.15)).toFixed(1);
    const schemTag = this.lang === 'zh' ? '示意' : 'SCHEM';

    this.telemetryBar.innerHTML = `
      <div class="tele-item"><span>CYL #${cState.cylNumber}</span><strong>${rodKind}</strong></div>
      <div class="tele-item"><span>θ (720°)</span><strong>${snap.crankAngleDeg720.toFixed(1)}°</strong></div>
      <div class="tele-item"><span>RPM</span><strong>${Math.round(snap.rpm)}</strong></div>
      <div class="tele-item"><span>s(θ)</span><strong>${cState.displacementMm.toFixed(1)} mm</strong></div>
      <div class="tele-item"><span>v(θ)</span><strong>${cState.velocityMps.toFixed(2)} m/s</strong></div>
      <div class="tele-item"><span>a(θ)</span><strong>${cState.accelMps2.toFixed(0)} m/s²</strong></div>
      <div class="tele-item"><span>β</span><strong>${cState.rodSwingDeg.toFixed(2)}°</strong></div>
      <div class="tele-item"><span>IN / EX</span><strong>${cState.intakeLiftMm.toFixed(1)} / ${cState.exhaustLiftMm.toFixed(1)} mm</strong></div>
      <div class="tele-item"><span>OIL/MAP(${schemTag})</span><strong>${schemOilPsi} psi · ${schemMapInHg}"</strong></div>
      <div class="tele-item"><span class="amber">${strokeLabel}</span><strong>${cState.sparkIntensity > 0.1 ? 'IGNITION!' : '—'}</strong></div>
    `;

    const samples = this.kinematics.curveSamples;
    const omega = (Math.max(snap.rpm, 60) * TAU) / 60; // Show 60 RPM normalized shape when parked at 0 RPM

    // 1. Displacement s(θ) [0..135 mm]
    this.drawAngleCurve(
      this.canvases[0],
      0,
      samples.map((s) => s.displacementMm[cIdx]),
      0,
      138,
      snap.crankAngleDeg720,
      '#DFA84C',
      'mm',
      1,
      true,
      this.overlayAllCylinders ? (k) => samples.map((s) => s.displacementMm[k]) : undefined
    );

    // 2. Linear Velocity v(θ) [m/s]
    const velArr = samples.map((s) => (s.velocityNorm[cIdx] * 0.001) * omega);
    const vMax = Math.max(0.5, ...velArr.map(Math.abs)) * 1.16;
    this.drawAngleCurve(
      this.canvases[1],
      1,
      velArr,
      -vMax,
      vMax,
      snap.crankAngleDeg720,
      '#6EC1E4',
      'm/s',
      2,
      false,
      this.overlayAllCylinders
        ? (k) => samples.map((s) => (s.velocityNorm[k] * 0.001) * omega)
        : undefined
    );

    // 3. Linear Acceleration a(θ) [m/s²]
    const accArr = samples.map((s) => (s.accelNorm[cIdx] * 0.001) * omega * omega);
    const aMax = Math.max(2, ...accArr.map(Math.abs)) * 1.22;
    this.drawAngleCurve(
      this.canvases[2],
      2,
      accArr,
      -aMax,
      aMax,
      snap.crankAngleDeg720,
      '#E07A5F',
      'm/s²',
      0,
      false,
      this.overlayAllCylinders
        ? (k) => samples.map((s) => (s.accelNorm[k] * 0.001) * omega * omega)
        : undefined
    );

    // 4. Nine-Cylinder 80° Firing Sequence Map
    this.drawFiringMap(this.canvases[3], snap);

    // 5. Dual Intake & Exhaust Valve Lift Curves [0..15 mm]
    this.drawDualValveCurve(this.canvases[4], cIdx, snap.crankAngleDeg720);

    // 6. Crankpin Circle & Articulating Knuckle Elliptical Locus
    this.drawKnuckleLocus(this.canvases[5], cIdx, snap);

    // 7. 9-Cylinder Four-Stroke Phase Radar
    this.drawPhaseRadar(this.canvases[6], snap);

    // 8. Schematic Indicator P-V Loop
    this.drawPVDiagram(this.canvases[7], cIdx, snap);
  }

  private drawAngleCurve(
    canvas: HTMLCanvasElement,
    chartIdx: number,
    values: number[],
    minY: number,
    maxY: number,
    cursorDeg720: number,
    color: string,
    unit: string,
    decimals: number,
    showMasterReference: boolean,
    multiCylGetter?: (cylIdx: number) => number[]
  ): void {
    const { ctx, w, h } = this.syncCanvasSize(canvas);

    const padL = 38;
    const padR = 12;
    const padT = 12;
    const padB = 20;
    const pw = Math.max(20, w - padL - padR);
    const ph = Math.max(20, h - padT - padB);

    // Grid & zero line
    ctx.strokeStyle = 'rgba(232,233,235,0.09)';
    ctx.lineWidth = 1;
    for (let k = 0; k <= 4; k++) {
      const gx = padL + (k / 4) * pw;
      ctx.beginPath();
      ctx.moveTo(gx, padT);
      ctx.lineTo(gx, padT + ph);
      ctx.stroke();
    }
    if (minY < 0 && maxY > 0) {
      const zy = padT + ph - ((0 - minY) / (maxY - minY)) * ph;
      ctx.strokeStyle = 'rgba(232,233,235,0.22)';
      ctx.beginPath();
      ctx.moveTo(padL, zy);
      ctx.lineTo(padL + pw, zy);
      ctx.stroke();
    }

    // Optional 9-Cylinder Simultaneous Envelope Overlay (highlights articulated rod kinematics variance!)
    if (multiCylGetter) {
      const palette = [
        '#DFA84C',
        '#56B4E9',
        '#009E73',
        '#F0E442',
        '#CC79A7',
        '#E69F00',
        '#7AD151',
        '#9B8BF4',
        '#E07A5F'
      ];
      for (let k = 0; k < 9; k++) {
        if (k === this.selectedCylIndex) continue;
        const arr = multiCylGetter(k);
        ctx.strokeStyle = palette[k];
        ctx.globalAlpha = 0.34;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        arr.forEach((val, idx) => {
          const deg = idx * 2;
          const x = padL + (deg / 720) * pw;
          const y = padT + ph - ((val - minY) / Math.max(1e-5, maxY - minY)) * ph;
          if (idx === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
      }
      ctx.globalAlpha = 1.0;
    } else if (showMasterReference && this.selectedCylIndex !== 0) {
      ctx.strokeStyle = 'rgba(232,233,235,0.22)';
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      this.kinematics.curveSamples.forEach((s, idx) => {
        const x = padL + (s.deg / 720) * pw;
        const y = padT + ph - ((s.displacementMm[0] - minY) / (maxY - minY)) * ph;
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Primary kinematic curve
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.85;
    ctx.beginPath();
    values.forEach((val, idx) => {
      const deg = idx * 2;
      const x = padL + (deg / 720) * pw;
      const y = padT + ph - ((val - minY) / Math.max(1e-5, maxY - minY)) * ph;
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Live vertical θ cursor + value dot
    const cx = padL + (cursorDeg720 / 720) * pw;
    const sampleIdx = Math.min(values.length - 1, Math.round(cursorDeg720 / 2));
    const cy =
      padT + ph - ((values[sampleIdx] - minY) / Math.max(1e-5, maxY - minY)) * ph;

    ctx.strokeStyle = 'rgba(223,168,76,0.78)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx, padT);
    ctx.lineTo(cx, padT + ph);
    ctx.stroke();

    ctx.fillStyle = '#E8E9EB';
    ctx.beginPath();
    ctx.arc(cx, cy, 3.6, 0, TAU);
    ctx.fill();

    // Synchronized hover probe crosshair across all θ-domain charts + instant value pill
    if (this.hoverDeg720 !== null) {
      const hx = padL + (this.hoverDeg720 / 720) * pw;
      const hIdx = Math.min(values.length - 1, Math.max(0, Math.round(this.hoverDeg720 / 2)));
      const hVal = values[hIdx];
      const hy = padT + ph - ((hVal - minY) / Math.max(1e-5, maxY - minY)) * ph;

      ctx.save();
      ctx.strokeStyle = 'rgba(130, 210, 245, 0.52)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(hx, padT);
      ctx.lineTo(hx, padT + ph);
      if (this.hoverChartIdx === chartIdx) {
        ctx.moveTo(padL, hy);
        ctx.lineTo(padL + pw, hy);
      }
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(hx, hy, 3.1, 0, TAU);
      ctx.fill();

      this.drawReadoutBadge(
        ctx,
        padL + pw - 2,
        padT + 2,
        `θ ${this.hoverDeg720.toFixed(0)}° · ${hVal.toFixed(decimals)} ${unit}`,
        color,
        this.hoverChartIdx === chartIdx
      );
    } else {
      this.drawReadoutBadge(
        ctx,
        padL + pw - 2,
        padT + 2,
        `${values[sampleIdx].toFixed(decimals)} ${unit}`,
        color,
        false
      );
    }

    // Axis labels
    ctx.fillStyle = '#89929E';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(maxY.toFixed(maxY >= 50 ? 0 : 1), padL - 5, padT + 8);
    ctx.fillText(minY.toFixed(Math.abs(minY) >= 50 ? 0 : 1), padL - 5, padT + ph);
    ctx.textAlign = 'center';
    ctx.fillText('0°', padL, h - 4);
    ctx.fillText('360°', padL + pw * 0.5, h - 4);
    ctx.fillText('720°', padL + pw, h - 4);
  }

  private drawFiringMap(canvas: HTMLCanvasElement, snap: EngineKinematicSnapshot): void {
    const { ctx, w, h } = this.syncCanvasSize(canvas);

    const padL = 38;
    const padR = 12;
    const padT = 10;
    const padB = 20;
    const pw = Math.max(20, w - padL - padR);
    const ph = Math.max(20, h - padT - padB);
    const rowH = ph / 9;

    ctx.font = '10px "JetBrains Mono", monospace';

    ENGINE_SPECS.firingOrder.forEach((cylNum, row) => {
      const y = padT + (row + 0.5) * rowH;
      const fireDeg = row * 80;

      ctx.strokeStyle = 'rgba(232,233,235,0.08)';
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + pw, y);
      ctx.stroke();

      // Power stroke bar (180° span starting at fireDeg, wrapping modulo 720°)
      ctx.fillStyle =
        cylNum - 1 === this.selectedCylIndex
          ? 'rgba(223,168,76,0.58)'
          : 'rgba(189,128,83,0.32)';
      const xStart = padL + (fireDeg / 720) * pw;
      const barW = (180 / 720) * pw;
      if (fireDeg + 180 <= 720) {
        ctx.fillRect(xStart, y - rowH * 0.32, barW, rowH * 0.64);
      } else {
        const w1 = ((720 - fireDeg) / 720) * pw;
        ctx.fillRect(xStart, y - rowH * 0.32, w1, rowH * 0.64);
        ctx.fillRect(padL, y - rowH * 0.32, barW - w1, rowH * 0.64);
      }

      // Ignition point spark dot
      ctx.fillStyle = '#DFA84C';
      ctx.beginPath();
      ctx.arc(xStart, y, 3, 0, TAU);
      ctx.fill();

      ctx.fillStyle = cylNum === snap.activeFiringCylinder ? '#DFA84C' : '#9AA3AE';
      ctx.textAlign = 'right';
      ctx.fillText(`#${cylNum}`, padL - 6, y + 3);
    });

    // Live cursor
    const cx = padL + (snap.crankAngleDeg720 / 720) * pw;
    ctx.strokeStyle = '#DFA84C';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx, padT);
    ctx.lineTo(cx, padT + ph);
    ctx.stroke();

    if (this.hoverDeg720 !== null) {
      const hx = padL + (this.hoverDeg720 / 720) * pw;
      ctx.save();
      ctx.strokeStyle = 'rgba(130, 210, 245, 0.52)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(hx, padT);
      ctx.lineTo(hx, padT + ph);
      ctx.stroke();
      ctx.restore();

      const slot = Math.floor(((this.hoverDeg720 % 720) + 720) % 720 / 80) % 9;
      const fireCyl = ENGINE_SPECS.firingOrder[slot];
      this.drawReadoutBadge(
        ctx,
        padL + pw - 2,
        padT + 2,
        `θ ${this.hoverDeg720.toFixed(0)}° · FIRE #${fireCyl}`,
        '#DFA84C',
        this.hoverChartIdx === 3
      );
    }

    ctx.fillStyle = '#89929E';
    ctx.textAlign = 'center';
    ctx.fillText('1-3-5-7-9-2-4-6-8 (Δ80°)', padL + pw * 0.5, h - 4);
  }

  private drawDualValveCurve(
    canvas: HTMLCanvasElement,
    cIdx: number,
    cursorDeg720: number
  ): void {
    const { ctx, w, h } = this.syncCanvasSize(canvas);

    const padL = 38;
    const padR = 12;
    const padT = 12;
    const padB = 20;
    const pw = Math.max(20, w - padL - padR);
    const ph = Math.max(20, h - padT - padB);
    const maxLift = 15.0;

    // Grid
    ctx.strokeStyle = 'rgba(232,233,235,0.09)';
    ctx.lineWidth = 1;
    for (let k = 0; k <= 4; k++) {
      const gx = padL + (k / 4) * pw;
      ctx.beginPath();
      ctx.moveTo(gx, padT);
      ctx.lineTo(gx, padT + ph);
      ctx.stroke();
    }

    // Exhaust lift (Amber #DFA84C)
    ctx.strokeStyle = '#DFA84C';
    ctx.lineWidth = 1.85;
    ctx.beginPath();
    this.kinematics.curveSamples.forEach((s, idx) => {
      const x = padL + (s.deg / 720) * pw;
      const y = padT + ph - (s.exhaustLiftMm[cIdx] / maxLift) * ph;
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Intake lift (Cyan #56B8E8)
    ctx.strokeStyle = '#56B8E8';
    ctx.lineWidth = 1.85;
    ctx.beginPath();
    this.kinematics.curveSamples.forEach((s, idx) => {
      const x = padL + (s.deg / 720) * pw;
      const y = padT + ph - (s.intakeLiftMm[cIdx] / maxLift) * ph;
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    const cx = padL + (cursorDeg720 / 720) * pw;
    ctx.strokeStyle = 'rgba(232,233,235,0.65)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(cx, padT);
    ctx.lineTo(cx, padT + ph);
    ctx.stroke();

    const probeDeg = this.hoverDeg720 !== null ? this.hoverDeg720 : cursorDeg720;
    const sIdx = Math.min(
      this.kinematics.curveSamples.length - 1,
      Math.max(0, Math.round(probeDeg / 2))
    );
    const probeSample = this.kinematics.curveSamples[sIdx];

    if (this.hoverDeg720 !== null) {
      const hx = padL + (this.hoverDeg720 / 720) * pw;
      ctx.save();
      ctx.strokeStyle = 'rgba(130, 210, 245, 0.52)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(hx, padT);
      ctx.lineTo(hx, padT + ph);
      ctx.stroke();
      ctx.restore();
    }

    this.drawReadoutBadge(
      ctx,
      padL + pw - 2,
      padT + 2,
      `${this.hoverDeg720 !== null ? `θ ${this.hoverDeg720.toFixed(0)}° · ` : ''}EX ${probeSample.exhaustLiftMm[cIdx].toFixed(1)} / IN ${probeSample.intakeLiftMm[cIdx].toFixed(1)} mm`,
      '#56B8E8',
      this.hoverChartIdx === 4
    );

    ctx.fillStyle = '#89929E';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText('13.6', padL - 5, padT + 10);
    ctx.fillText('0.0', padL - 5, padT + ph);
    ctx.textAlign = 'center';
    ctx.fillText(
      this.lang === 'zh' ? 'EX(琥珀) / IN(青蓝)' : 'EX (AMBER) / IN (CYAN)',
      padL + pw * 0.5,
      h - 4
    );
  }

  private drawKnuckleLocus(
    canvas: HTMLCanvasElement,
    cIdx: number,
    snap: EngineKinematicSnapshot
  ): void {
    const { ctx, w, h } = this.syncCanvasSize(canvas);

    const cx = w * 0.5;
    const cy = (h - 14) * 0.5 + 2;
    const maxRadiusPx = Math.max(42, Math.min(w, h - 18) * 0.42);
    const scale = maxRadiusPx / 118; // Dynamic responsive mm -> px scale (outer knuckle reaches ~114 mm)
    const crossR = maxRadiusPx * 1.08;

    // Crosshairs
    ctx.strokeStyle = 'rgba(232,233,235,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - crossR, cy);
    ctx.lineTo(cx + crossR, cy);
    ctx.moveTo(cx, cy - crossR);
    ctx.lineTo(cx, cy + crossR);
    ctx.stroke();

    // Master crankpin true circle (R = 66 mm)
    ctx.strokeStyle = 'rgba(232,233,235,0.35)';
    ctx.beginPath();
    ctx.arc(cx, cy, ENGINE_SPECS.crankRadius * 100 * scale, 0, TAU);
    ctx.stroke();

    // Optional all-8 articulating knuckle elliptical loci comparison!
    if (this.overlayAllCylinders) {
      for (let k = 1; k < 9; k++) {
        if (k === cIdx) continue;
        ctx.strokeStyle = 'rgba(110, 193, 228, 0.30)';
        ctx.lineWidth = 1.05;
        ctx.beginPath();
        for (let i = 0; i <= 180; i++) {
          const s = this.kinematics.curveSamples[i];
          const px = cx + s.knuckleTrailX[k] * scale;
          const py = cy - s.knuckleTrailY[k] * scale;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      }
    }

    // Selected cylinder knuckle pin closed orbital locus (elliptical distortion for articulating rods!)
    ctx.strokeStyle = '#DFA84C';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i <= 180; i++) {
      const s = this.kinematics.curveSamples[i];
      const px = cx + s.knuckleTrailX[cIdx] * scale;
      const py = cy - s.knuckleTrailY[cIdx] * scale;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();

    // Current crankpin & selected knuckle pin live vectors
    const cpx = cx + snap.crankpinX * 100 * scale;
    const cpy = cy - snap.crankpinY * 100 * scale;
    const kpx = cx + snap.cylinders[cIdx].knuckleX * 100 * scale;
    const kpy = cy - snap.cylinders[cIdx].knuckleY * 100 * scale;

    ctx.strokeStyle = '#89929E';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cpx, cpy);
    ctx.lineTo(kpx, kpy);
    ctx.stroke();

    ctx.fillStyle = '#6EC1E4';
    ctx.beginPath();
    ctx.arc(cpx, cpy, 3.4, 0, TAU);
    ctx.fill();

    ctx.fillStyle = '#DFA84C';
    ctx.beginPath();
    ctx.arc(kpx, kpy, 4.2, 0, TAU);
    ctx.fill();

    ctx.fillStyle = '#89929E';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      cIdx === 0 ? 'MASTER CRANKPIN R=66mm' : `CYL #${cIdx + 1} ELLIPTICAL KNUCKLE LOCUS`,
      cx,
      h - 4
    );
  }

  private drawPhaseRadar(canvas: HTMLCanvasElement, snap: EngineKinematicSnapshot): void {
    const { ctx, w, h } = this.syncCanvasSize(canvas);

    const cx = w * 0.5;
    const cy = h * 0.51;
    const maxR = Math.max(44, Math.min(w, h) * 0.37);
    const hubR = maxR * 0.22;

    ctx.strokeStyle = 'rgba(232,233,235,0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, maxR, 0, TAU);
    ctx.moveTo(cx + maxR * 0.45, cy);
    ctx.arc(cx, cy, maxR * 0.45, 0, TAU);
    ctx.stroke();

    const strokeColors: Record<string, string> = {
      power: '#DFA84C',
      exhaust: '#BD8053',
      intake: '#56B8E8',
      compression: '#9DB4CE'
    };

    for (let i = 0; i < 9; i++) {
      const c = snap.cylinders[i];
      const a = i * ENGINE_SPECS.sectorAngleRad;
      const ux = Math.sin(a);
      const uy = -Math.cos(a);

      // Piston radial travel fraction
      const normR = 0.42 + (1 - c.displacementMm / 134) * 0.54;
      const px = cx + ux * maxR * normR;
      const py = cy + uy * maxR * normR;

      ctx.strokeStyle = strokeColors[c.stroke] ?? '#E8E9EB';
      ctx.lineWidth = i === this.selectedCylIndex ? 3.4 : 2.1;
      ctx.beginPath();
      ctx.moveTo(cx + ux * hubR, cy + uy * hubR);
      ctx.lineTo(px, py);
      ctx.stroke();

      ctx.fillStyle = c.sparkIntensity > 0.1 ? '#FFFFFF' : strokeColors[c.stroke];
      ctx.beginPath();
      ctx.arc(px, py, c.sparkIntensity > 0.1 ? 5.0 : 3.6, 0, TAU);
      ctx.fill();

      ctx.fillStyle = i === this.selectedCylIndex ? '#DFA84C' : '#89929E';
      ctx.font = '10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${i + 1}`, cx + ux * (maxR + 12), cy + uy * (maxR + 12) + 3.5);
    }
  }

  private drawPVDiagram(
    canvas: HTMLCanvasElement,
    cIdx: number,
    snap: EngineKinematicSnapshot
  ): void {
    const { ctx, w, h } = this.syncCanvasSize(canvas);

    const padL = 36;
    const padR = 14;
    const padT = 12;
    const padB = 20;
    const pw = Math.max(20, w - padL - padR);
    const ph = Math.max(20, h - padT - padB);

    ctx.strokeStyle = 'rgba(232,233,235,0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, padT);
    ctx.lineTo(padL, padT + ph);
    ctx.lineTo(padL + pw, padT + ph);
    ctx.stroke();

    // Closed 4-stroke schematic indicator P-V loop
    ctx.strokeStyle = '#BD8053';
    ctx.lineWidth = 1.85;
    ctx.beginPath();
    this.kinematics.curveSamples.forEach((s, idx) => {
      const vNorm = (s.volumeNorm[cIdx] - 1.0) / 6.6; // 0 (TDC) .. 1 (BDC)
      const pNorm = s.pressureNorm[cIdx];
      const x = padL + 6 + vNorm * (pw - 12);
      const y = padT + ph - pNorm * (ph - 6);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.stroke();

    // Live operating state point on P-V loop
    const sampleIdx = Math.min(
      this.kinematics.curveSamples.length - 1,
      Math.round(snap.crankAngleDeg720 / 2)
    );
    const curS = this.kinematics.curveSamples[sampleIdx];
    const curX = padL + 6 + ((curS.volumeNorm[cIdx] - 1.0) / 6.6) * (pw - 12);
    const curY = padT + ph - curS.pressureNorm[cIdx] * (ph - 6);

    ctx.fillStyle = '#DFA84C';
    ctx.beginPath();
    ctx.arc(curX, curY, 4.2, 0, TAU);
    ctx.fill();

    this.drawReadoutBadge(
      ctx,
      padL + pw - 2,
      padT + 2,
      `V/Vc ${curS.volumeNorm[cIdx].toFixed(2)}× (${this.lang === 'zh' ? '示意' : 'SCHEM'})`,
      '#BD8053',
      false
    );

    ctx.fillStyle = '#89929E';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('V (TDC → BDC)', padL + pw * 0.5, h - 4);
    ctx.textAlign = 'right';
    ctx.fillText('P', padL - 6, padT + 10);
  }
}
