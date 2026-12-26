import * as THREE from 'three';

export type AxisSnapPreset = 'hero' | 'front' | 'rear' | 'left' | 'right' | 'top' | 'bottom';

interface ProjectedCap {
  id: string;
  label: string;
  positive: boolean;
  preset: AxisSnapPreset;
  color: string;
  sx: number;
  sy: number;
  sz: number;
  radius: number;
  tip: string;
}

/**
 * Interactive CAD-Grade 6-Axis Clickable 3D Coordinate Navigator (Chapter 10.1)
 * -----------------------------------------------------------------------------
 * Displays real-time +/- X, Y, Z axes aligned with the active Three.js camera.
 * Clicking any axis cap (+X/-X/+Y/-Y/+Z/-Z) or center pivot smoothly orbits the
 * camera to that inspection orientation just like CATIA / SolidWorks / Blender.
 */
export class AxisGizmo {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly invQuat = new THREE.Quaternion();
  private readonly tmpVec = new THREE.Vector3();
  private projectedCaps: ProjectedCap[] = [];
  private hoveredId: string | null = null;
  private readonly sizeCss = 84;
  private readonly dpr = Math.min(window.devicePixelRatio || 1, 2.5);

  constructor(
    parent: HTMLElement,
    private readonly onSnapAxis?: (preset: AxisSnapPreset) => void
  ) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'axis-gizmo-canvas';
    this.canvas.width = Math.round(this.sizeCss * this.dpr);
    this.canvas.height = Math.round(this.sizeCss * this.dpr);
    this.canvas.style.width = `${this.sizeCss}px`;
    this.canvas.style.height = `${this.sizeCss}px`;
    this.ctx = this.canvas.getContext('2d')!;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    parent.appendChild(this.canvas);

    this.canvas.addEventListener('pointermove', (ev) => {
      const hit = this.hitTest(ev);
      const nextId = hit ? hit.id : null;
      this.hoveredId = nextId;
      this.canvas.style.cursor = hit ? 'pointer' : 'default';
      this.canvas.title = hit ? hit.tip : '点击坐标轴快速对准视角 / Click axis to snap camera';
    });

    this.canvas.addEventListener('pointerleave', () => {
      this.hoveredId = null;
      this.canvas.style.cursor = 'default';
    });

    this.canvas.addEventListener('click', (ev) => {
      const hit = this.hitTest(ev);
      if (hit && this.onSnapAxis) {
        ev.stopPropagation();
        this.onSnapAxis(hit.preset);
      }
    });
  }

  private hitTest(ev: PointerEvent): ProjectedCap | null {
    const rect = this.canvas.getBoundingClientRect();
    const mx = ev.clientX - rect.left;
    const my = ev.clientY - rect.top;

    // Front-to-back hit test so frontmost cap wins when overlapping
    for (let i = this.projectedCaps.length - 1; i >= 0; i--) {
      const cap = this.projectedCaps[i];
      if (Math.hypot(mx - cap.sx, my - cap.sy) <= cap.radius + 3.5) {
        return cap;
      }
    }
    const cx = this.sizeCss * 0.5;
    const cy = this.sizeCss * 0.5;
    if (Math.hypot(mx - cx, my - cy) <= 7.5) {
      return {
        id: 'CENTER',
        label: 'O',
        positive: true,
        preset: 'hero',
        color: '#E8E9EB',
        sx: cx,
        sy: cy,
        sz: 0,
        radius: 5,
        tip: '复位 45° 主展示视角 / Reset Hero View (R)'
      };
    }
    return null;
  }

  public update(camera: THREE.Camera): void {
    const ctx = this.ctx;
    const w = this.sizeCss;
    const h = this.sizeCss;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.5;
    const len = 27;

    // Subtle glass-compass backing ring
    ctx.fillStyle =
      this.hoveredId !== null ? 'rgba(14, 18, 24, 0.72)' : 'rgba(10, 13, 17, 0.42)';
    ctx.strokeStyle =
      this.hoveredId !== null
        ? 'rgba(223, 168, 76, 0.36)'
        : 'rgba(232, 233, 235, 0.14)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.arc(cx, cy, 38, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    this.invQuat.copy(camera.quaternion).invert();

    const baseDefs: Array<{
      axis: string;
      dir: THREE.Vector3;
      color: string;
      posPreset: AxisSnapPreset;
      negPreset: AxisSnapPreset;
      posTip: string;
      negTip: string;
    }> = [
      {
        axis: 'X',
        dir: new THREE.Vector3(1, 0, 0),
        color: '#CF6A4C',
        posPreset: 'right',
        negPreset: 'left',
        posTip: '+X 右侧视图 / Right View (5)',
        negTip: '-X 左侧视图 / Left View (4)'
      },
      {
        axis: 'Y',
        dir: new THREE.Vector3(0, 1, 0),
        color: '#DFA84C',
        posPreset: 'top',
        negPreset: 'bottom',
        posTip: '+Y 俯视图 (#1缸顶) / Top View',
        negTip: '-Y 仰视图 (油底壳与化油器) / Bottom Sump View'
      },
      {
        axis: 'Z',
        dir: new THREE.Vector3(0, 0, 1),
        color: '#6CA6CD',
        posPreset: 'front',
        negPreset: 'rear',
        posTip: '+Z 正视图 (输出轴) / Front View (2)',
        negTip: '-Z 后视图 (附件齿轮舱) / Rear Gearbox View (3)'
      }
    ];

    const caps: ProjectedCap[] = [];
    for (const d of baseDefs) {
      this.tmpVec.copy(d.dir).applyQuaternion(this.invQuat);
      caps.push({
        id: `+${d.axis}`,
        label: d.axis,
        positive: true,
        preset: d.posPreset,
        color: d.color,
        sx: cx + this.tmpVec.x * len,
        sy: cy - this.tmpVec.y * len,
        sz: this.tmpVec.z,
        radius: 6.8,
        tip: d.posTip
      });
      caps.push({
        id: `-${d.axis}`,
        label: `-${d.axis}`,
        positive: false,
        preset: d.negPreset,
        color: d.color,
        sx: cx - this.tmpVec.x * (len * 0.86),
        sy: cy + this.tmpVec.y * (len * 0.86),
        sz: -this.tmpVec.z,
        radius: 4.6,
        tip: d.negTip
      });
    }

    // Depth sort back-to-front
    caps.sort((a, b) => a.sz - b.sz);
    this.projectedCaps = caps;

    ctx.font = '700 9.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (const cap of caps) {
      const isHovered = this.hoveredId === cap.id;

      ctx.strokeStyle = cap.positive ? cap.color : 'rgba(137, 146, 158, 0.35)';
      ctx.lineWidth = cap.positive ? 1.7 : 1.0;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cap.sx, cap.sy);
      ctx.stroke();

      if (cap.positive) {
        ctx.fillStyle = cap.color;
        ctx.beginPath();
        ctx.arc(cap.sx, cap.sy, isHovered ? cap.radius + 1.5 : cap.radius, 0, Math.PI * 2);
        ctx.fill();
        if (isHovered) {
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
        ctx.fillStyle = '#080A0C';
        ctx.fillText(cap.label, cap.sx, cap.sy + 0.4);
      } else {
        ctx.fillStyle = isHovered ? cap.color : 'rgba(16, 20, 26, 0.92)';
        ctx.strokeStyle = cap.color;
        ctx.lineWidth = isHovered ? 1.6 : 1.15;
        ctx.beginPath();
        ctx.arc(cap.sx, cap.sy, isHovered ? cap.radius + 1.4 : cap.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Center pivot dot
    ctx.fillStyle = this.hoveredId === 'CENTER' ? '#DFA84C' : '#E8E9EB';
    ctx.beginPath();
    ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
}
