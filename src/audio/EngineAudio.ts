import { RAD2DEG } from '../engine/constants';
import { MagnetoSelectMode } from '../engine/EngineeringOverlays';

const FIRE_ORDER_0 = [0, 2, 4, 6, 8, 1, 3, 5, 7];

/**
 * Procedural Multi-Layered Radial Aircraft Engine Audio Synthesizer (Chapter 13)
 * ------------------------------------------------------------------------------
 * Muted by default until user enables sound.
 * Synthesizes authentic radial engine acoustics via Web Audio API:
 *   1. Discrete crank-angle-triggered cylinder combustion & collector-ring exhaust thumps
 *      every 80° of crank rotation (9 cylinders / 720°), with slight cylinder-to-cylinder timbre character!
 *   2. Mechanical valvetrain tappet/rocker metallic micro-clicks.
 *   3. Continuous low-end crankcase rumble & airflow harmonic drone above 180 RPM.
 *   4. Geared inertia starter motor whine during engine spin-up.
 *   5. Tactile precision mechanical clinks for explosion, assembly, and hand-crank detents.
 */

export class EngineAudioSystem {
  public enabled = false;
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  // Continuous engine rumble & starter layers
  private droneOscA: OscillatorNode | null = null;
  private droneOscB: OscillatorNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private droneGain: GainNode | null = null;

  private starterOsc: OscillatorNode | null = null;
  private starterGain: GainNode | null = null;
  private starterTimeout = 0;

  private lastFireBucket: number | null = null;

  public toggle(): boolean {
    this.setEnabled(!this.enabled);
    return this.enabled;
  }

  public setEnabled(on: boolean): void {
    this.enabled = on;
    if (on) {
      this.ensureContext();
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(0.55, this.ctx.currentTime, 0.08);
      }
    } else if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.06);
    }
  }

  private ensureContext(): void {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.enabled ? 0.55 : 0.0;

    // Soft limiter / warm saturation curve
    const compressor = this.ctx.createDynamicsCompressor();
    compressor.threshold.value = -10;
    compressor.knee.value = 12;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.12;

    this.masterGain.connect(compressor);
    compressor.connect(this.ctx.destination);

    // Pre-build 2-second filtered combustion gas burst noise buffer
    const sr = this.ctx.sampleRate;
    const len = sr * 2;
    this.noiseBuffer = this.ctx.createBuffer(1, len, sr);
    const data = this.noiseBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      // Pink/brownish weighted gas turbulence noise
      lastOut = (lastOut + 0.08 * white) / 1.08;
      data[i] = lastOut * 2.6;
    }

    // Continuous harmonic crankcase + collector ring resonance layer
    this.droneOscA = this.ctx.createOscillator();
    this.droneOscA.type = 'sawtooth';
    this.droneOscA.frequency.value = 32;

    this.droneOscB = this.ctx.createOscillator();
    this.droneOscB.type = 'triangle';
    this.droneOscB.frequency.value = 48;

    this.droneFilter = this.ctx.createBiquadFilter();
    this.droneFilter.type = 'lowpass';
    this.droneFilter.frequency.value = 140;
    this.droneFilter.Q.value = 2.4;

    this.droneGain = this.ctx.createGain();
    this.droneGain.gain.value = 0.0;

    this.droneOscA.connect(this.droneFilter);
    this.droneOscB.connect(this.droneFilter);
    this.droneFilter.connect(this.droneGain);
    this.droneGain.connect(this.masterGain);

    this.droneOscA.start();
    this.droneOscB.start();

    // Geared electric inertia starter layer
    this.starterOsc = this.ctx.createOscillator();
    this.starterOsc.type = 'sine';
    this.starterOsc.frequency.value = 220;
    this.starterGain = this.ctx.createGain();
    this.starterGain.gain.value = 0.0;
    this.starterOsc.connect(this.starterGain);
    this.starterGain.connect(this.masterGain);
    this.starterOsc.start();
  }

  /**
   * Trigger geared starter motor sound on cold start
   */
  public playStarterEngage(): void {
    if (!this.enabled) return;
    this.ensureContext();
    if (!this.ctx || !this.starterOsc || !this.starterGain) return;

    const now = this.ctx.currentTime;
    this.starterOsc.frequency.cancelScheduledValues(now);
    this.starterGain.gain.cancelScheduledValues(now);

    this.starterOsc.frequency.setValueAtTime(195, now);
    this.starterOsc.frequency.exponentialRampToValueAtTime(490, now + 0.65);
    this.starterOsc.frequency.exponentialRampToValueAtTime(340, now + 1.15);

    this.starterGain.gain.setValueAtTime(0.001, now);
    this.starterGain.gain.linearRampToValueAtTime(0.11, now + 0.12);
    this.starterGain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);

    window.clearTimeout(this.starterTimeout);
    this.starterTimeout = window.setTimeout(() => {
      if (this.starterGain && this.ctx) {
        this.starterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      }
    }, 1250);
  }

  /**
   * Precision mechanical assembly / explosion servo clink
   */
  public playMechanicalClink(pitchFactor = 1.0): void {
    if (!this.enabled) return;
    this.ensureContext();
    if (!this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(820 * pitchFactor, now);
    osc.frequency.exponentialRampToValueAtTime(240 * pitchFactor, now + 0.055);

    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  /**
   * Update continuous audio & crank-angle-synchronized 80° cylinder firing pulses every frame.
   */
  public update(
    crankAngleRad: number,
    effectiveVisualRpm: number,
    trueRpm: number,
    magnetoMode: MagnetoSelectMode = 'both',
    misfireCylinders?: ReadonlySet<number>
  ): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;
    const deg = crankAngleRad * RAD2DEG;
    const bucket = Math.floor(deg / 80); // One bucket per 80° radial cylinder ignition!
    const isIgnOff = magnetoMode === 'off';
    const magFactor = magnetoMode === 'left' || magnetoMode === 'right' ? 0.86 : 1.0;
    const misfireCount = misfireCylinders?.size ?? 0;

    if (this.lastFireBucket === null) {
      this.lastFireBucket = bucket;
    }

    // Fire discrete cylinder exhaust pulse & tappet click when crossing 80° boundaries
    const visualPulsesPerSec = (Math.abs(effectiveVisualRpm) * 4.5) / 60;
    if (bucket !== this.lastFireBucket) {
      const diff = Math.abs(bucket - this.lastFireBucket);
      this.lastFireBucket = bucket;

      if (visualPulsesPerSec < 34 && diff <= 3) {
        const fireSlot = ((bucket % 9) + 9) % 9;
        const firingCylIdx = FIRE_ORDER_0[fireSlot];
        const isCylMisfiring = !isIgnOff && (misfireCylinders?.has(firingCylIdx) ?? false);
        const intensity = Math.min(1.0, 0.45 + trueRpm / 1400);
        this.triggerCylinderExhaustPulse(
          firingCylIdx,
          intensity,
          visualPulsesPerSec,
          isIgnOff,
          isCylMisfiring,
          magFactor
        );
      }
    }

    // Continuous radial harmonic roar (4.5 firings per revolution = fundamental firing frequency!)
    if (this.droneOscA && this.droneOscB && this.droneFilter && this.droneGain) {
      const activeRpm = Math.abs(effectiveVisualRpm);
      const firingFreq = Math.max(18, Math.min(220, (activeRpm * 4.5) / 60));
      this.droneOscA.frequency.setTargetAtTime(firingFreq, now, 0.05);
      this.droneOscB.frequency.setTargetAtTime(firingFreq * 0.5, now, 0.05);
      this.droneFilter.frequency.setTargetAtTime(110 + Math.min(580, activeRpm * 0.32), now, 0.06);

      // Blend continuous roar in smoothly above 110 visual RPM; cut combustion roar when ignition OFF and roughen when misfiring!
      let roarLevel =
        activeRpm < 15
          ? 0
          : Math.min(0.30, Math.max(0, (activeRpm - 65) / 900) * 0.30);

      if (isIgnOff) {
        roarLevel *= 0.08;
      } else {
        const healthScale = Math.max(0.22, 1.0 - misfireCount * 0.09) * magFactor;
        const roughness =
          misfireCount > 0 ? 1.0 - Math.min(0.38, misfireCount * 0.11) * (0.5 + 0.5 * Math.sin(crankAngleRad)) : 1.0;
        roarLevel *= healthScale * roughness;
      }
      this.droneGain.gain.setTargetAtTime(roarLevel, now, 0.05);
    }
  }

  private triggerCylinderExhaustPulse(
    cylIdx: number,
    intensity: number,
    pulsesPerSec: number,
    isIgnOff = false,
    isMisfiring = false,
    magFactor = 1.0
  ): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const cylCharacter = 1.0 + Math.sin(cylIdx * 1.7) * 0.075;
    const pulseDur = pulsesPerSec > 14 ? 0.065 : 0.125;

    // 1. Deep chesty combustion pressure thump inside toroidal collector ring (silenced on dead/unlit cylinder!)
    if (!isIgnOff && !isMisfiring) {
      const thumpOsc = this.ctx.createOscillator();
      const thumpGain = this.ctx.createGain();
      thumpOsc.type = 'sine';
      thumpOsc.frequency.setValueAtTime(108 * cylCharacter * (0.94 + 0.06 * magFactor), now);
      thumpOsc.frequency.exponentialRampToValueAtTime(42 * cylCharacter, now + pulseDur);

      thumpGain.gain.setValueAtTime(0.34 * intensity * magFactor, now);
      thumpGain.gain.exponentialRampToValueAtTime(0.001, now + pulseDur);

      thumpOsc.connect(thumpGain);
      thumpGain.connect(this.masterGain);
      thumpOsc.start(now);
      thumpOsc.stop(now + pulseDur + 0.01);
    } else if (isMisfiring && pulsesPerSec > 2.5 && Math.random() < 0.34) {
      // Occasional muffled collector-ring unburned fuel afterfire pop on misfiring cylinder!
      const popOsc = this.ctx.createOscillator();
      const popGain = this.ctx.createGain();
      popOsc.type = 'triangle';
      popOsc.frequency.setValueAtTime(175 * cylCharacter, now + 0.018);
      popOsc.frequency.exponentialRampToValueAtTime(58, now + 0.062);
      popGain.gain.setValueAtTime(0.18 * intensity, now + 0.018);
      popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      popOsc.connect(popGain);
      popGain.connect(this.masterGain);
      popOsc.start(now + 0.018);
      popOsc.stop(now + 0.07);
    }

    // 2. Breathy exhaust port gas chuff (reduced to dry pumping puff when unlit/misfiring)
    const chuffScale = isIgnOff ? 0.16 : isMisfiring ? 0.24 : magFactor;
    const noiseSrc = this.ctx.createBufferSource();
    noiseSrc.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = (isMisfiring || isIgnOff ? 420 : 285) * cylCharacter;
    bp.Q.value = 1.8;

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.24 * intensity * chuffScale, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + pulseDur * 1.15);

    noiseSrc.connect(bp);
    bp.connect(nGain);
    nGain.connect(this.masterGain);
    const randOffset = Math.random() * 1.4;
    noiseSrc.start(now, randOffset, pulseDur * 1.2);

    // 3. Crisp overhead valve rocker / tappet metallic micro-tick (always active with mechanical rotation!)
    const clickOsc = this.ctx.createOscillator();
    const clickGain = this.ctx.createGain();
    clickOsc.type = 'square';
    clickOsc.frequency.setValueAtTime(1950 * cylCharacter, now);
    clickOsc.frequency.exponentialRampToValueAtTime(760, now + 0.012);
    clickGain.gain.setValueAtTime(0.028 * intensity, now);
    clickGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.014);
    clickOsc.connect(clickGain);
    clickGain.connect(this.masterGain);
    clickOsc.start(now);
    clickOsc.stop(now + 0.016);
  }
}
