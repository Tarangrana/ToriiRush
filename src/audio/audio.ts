// All sound is synthesized with the Web Audio API: no sample files, nothing licensed.
import { Rng } from '../core/rng';
import type { LaunchVoice } from '../render/launchers';

type Sfx =
  | 'fire'
  | 'gate'
  | 'gateAdd'
  | 'curse'
  | 'pop'
  | 'bonk'
  | 'bruteDown'
  | 'hit'
  | 'boom'
  | 'gong'
  | 'breach'
  | 'win'
  | 'lose'
  | 'click'
  | 'coin'
  | 'rush'
  | 'spent'
  | 'arrow'
  | 'blast'
  | 'rivalFire'
  | 'warlord'
  | 'gateEnemy'
  | 'burn'
  | 'ice'
  | 'zap'
  | 'seal'
  | 'unlock'
  | 'equip';

/** Minimum seconds between two plays of the same sound, so big battles don't turn into noise. */
const GAP: Partial<Record<Sfx, number>> = {
  fire: 0.05,
  gate: 0.045,
  gateAdd: 0.06,
  curse: 0.08,
  pop: 0.035,
  bonk: 0.04,
  hit: 0.07,
  coin: 0.05,
  arrow: 0.08,
  blast: 0.1,
  rivalFire: 0.09,
  gateEnemy: 0.07,
  burn: 0.07,
  ice: 0.09,
  zap: 0.06,
  seal: 0.08,
};

// "In" scale (miyako-bushi) in semitones from the root.
const IN_SCALE = [0, 1, 5, 7, 8, 12, 13, 17, 19, 20, 24];

export class GameAudio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private noise!: AudioBuffer;
  private last: Partial<Record<Sfx, number>> = {};
  private musicTimer: number | null = null;
  private nextBeat = 0;
  private beat = 0;
  private melody: number[] = [];
  /** Launch sound of the equipped launcher. */
  private voice: LaunchVoice = 'dragon';
  sfxOn = true;
  musicOn = true;

  /** Must be called from a user gesture (tap/click) before any sound can play. */
  unlock(): void {
    try {
      if (!this.ctx) {
        const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.8;
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.ratio.value = 6;
        this.master.connect(comp).connect(this.ctx.destination);
        this.sfxBus = this.ctx.createGain();
        this.sfxBus.gain.value = this.sfxOn ? 1 : 0;
        this.sfxBus.connect(this.master);
        this.musicBus = this.ctx.createGain();
        this.musicBus.gain.value = this.musicOn ? 0.32 : 0;
        this.musicBus.connect(this.master);
        this.noise = this.makeNoise();
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch {
      this.ctx = null;
    }
  }

  setSfx(on: boolean): void {
    this.sfxOn = on;
    if (this.ctx) this.sfxBus.gain.value = on ? 1 : 0;
  }

  setMusic(on: boolean): void {
    this.musicOn = on;
    if (this.ctx) this.musicBus.gain.setTargetAtTime(on ? 0.32 : 0, this.ctx.currentTime, 0.1);
  }

  suspend(): void {
    if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend();
  }

  resume(): void {
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
  }

  private makeNoise(): AudioBuffer {
    const ctx = this.ctx!;
    const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  // -------------------------------------------------------------------------
  // building blocks

  private tone(type: OscillatorType, f0: number, f1: number, dur: number, gain: number, at = 0, bus = this.sfxBus): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime + at;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private burstNoise(dur: number, gain: number, filter: BiquadFilterType, f0: number, f1: number, at = 0, q = 1, bus = this.sfxBus): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime + at;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ctx.createBiquadFilter();
    f.type = filter;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(bus);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  /** Koto-like pluck. */
  private pluck(freq: number, gain: number, at = 0, bus = this.sfxBus, dur = 0.5): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime + at;
    const o = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    o.type = 'triangle';
    o2.type = 'sawtooth';
    o.frequency.value = freq;
    o2.frequency.value = freq * 1.003;
    f.type = 'lowpass';
    f.frequency.setValueAtTime(freq * 8, t);
    f.frequency.exponentialRampToValueAtTime(freq * 1.5, t + dur * 0.6);
    const g2 = ctx.createGain();
    g2.gain.value = 0.25;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f);
    o2.connect(g2).connect(f);
    f.connect(g).connect(bus);
    o.start(t);
    o2.start(t);
    o.stop(t + dur + 0.02);
    o2.stop(t + dur + 0.02);
  }

  private taiko(gain: number, at = 0, bus = this.sfxBus, pitch = 1): void {
    this.tone('sine', 140 * pitch, 48 * pitch, 0.35, gain, at, bus);
    this.burstNoise(0.08, gain * 0.35, 'lowpass', 900, 200, at, 1, bus);
  }

  setVoice(v: LaunchVoice): void {
    this.voice = v;
  }

  /** One launch in another launcher's voice (the Armory's test fire). */
  previewFire(v: LaunchVoice): void {
    const keep = this.voice;
    this.voice = v;
    this.play('fire');
    this.voice = keep;
  }

  /** One launch, in the equipped launcher's voice. */
  private fire(): void {
    switch (this.voice) {
      case 'drum':
        this.taiko(0.14, 0, this.sfxBus, 1.5);
        break;
      case 'splash':
        this.burstNoise(0.12, 0.1, 'bandpass', 1400, 2600, 0, 1.5);
        this.tone('sine', 520, 260, 0.06, 0.06);
        break;
      case 'rocket':
        this.burstNoise(0.16, 0.1, 'highpass', 1800, 5200, 0, 0.8);
        this.tone('sawtooth', 300, 900, 0.1, 0.025);
        break;
      case 'roar':
        this.tone('sawtooth', 110, 70, 0.1, 0.06);
        this.burstNoise(0.1, 0.1, 'lowpass', 1400, 400, 0, 1);
        break;
      case 'paper':
        this.burstNoise(0.07, 0.08, 'bandpass', 3800, 1800, 0, 3);
        this.tone('sine', 700, 420, 0.06, 0.05);
        break;
      case 'stone':
        this.tone('triangle', 130, 60, 0.09, 0.12);
        this.burstNoise(0.06, 0.08, 'lowpass', 900, 300, 0, 1);
        break;
      case 'thunder':
        this.burstNoise(0.12, 0.12, 'bandpass', 4200, 900, 0, 1.2);
        this.tone('square', 220, 55, 0.08, 0.04);
        break;
      case 'flame':
        this.burstNoise(0.15, 0.11, 'lowpass', 2400, 700, 0, 0.7);
        this.tone('sine', 240, 120, 0.09, 0.08);
        break;
      default:
        this.burstNoise(0.09, 0.12, 'bandpass', 2600, 700, 0, 2.5);
        this.tone('sine', 160, 70, 0.07, 0.12);
    }
  }

  // -------------------------------------------------------------------------

  /** Play a sound effect. `n` tweaks pitch for gates (multiplier) and similar. */
  play(name: Sfx, n = 0): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxOn || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const gap = GAP[name];
    if (gap !== undefined) {
      const prev = this.last[name] ?? -1;
      if (now - prev < gap) return;
      this.last[name] = now;
    }
    const root = 293.66; // D4
    const note = (i: number) => root * 2 ** (IN_SCALE[Math.max(0, Math.min(IN_SCALE.length - 1, i))] / 12);
    switch (name) {
      case 'fire':
        this.fire();
        break;
      case 'unlock':
        // a rising chime on the In scale, then a soft gong
        [0, 2, 4, 5, 7].forEach((k, i) => this.pluck(note(4 + k) * 2, 0.07, i * 0.07));
        this.tone('sine', note(2), note(2) * 0.98, 1.2, 0.08, 0.35);
        break;
      case 'equip':
        this.tone('triangle', note(5) * 2, note(7) * 2, 0.09, 0.05);
        this.burstNoise(0.05, 0.05, 'highpass', 5000, 3000);
        break;
      case 'gate':
        this.tone('sine', note(3 + n), note(3 + n), 0.16, 0.07);
        this.tone('triangle', note(5 + n) * 2, note(5 + n) * 2, 0.08, 0.025);
        break;
      case 'gateAdd':
        this.tone('sine', note(6), note(6), 0.1, 0.06);
        this.tone('sine', note(8), note(8), 0.12, 0.05, 0.05);
        break;
      case 'curse':
        this.tone('sawtooth', 220, 90, 0.2, 0.05);
        this.tone('sawtooth', 226, 92, 0.2, 0.04);
        break;
      case 'spent':
        this.burstNoise(0.35, 0.2, 'highpass', 3000, 1200, 0, 0.7);
        this.tone('triangle', note(7), note(2), 0.3, 0.1);
        break;
      case 'pop':
        this.tone('square', 900 + Math.random() * 300, 300, 0.04, 0.025);
        break;
      case 'bonk':
        this.tone('triangle', 420 + Math.random() * 80, 160, 0.07, 0.07);
        break;
      case 'bruteDown':
        this.taiko(0.35);
        this.burstNoise(0.25, 0.18, 'lowpass', 1200, 200);
        break;
      case 'hit':
        this.tone('sine', 190, 120, 0.09, 0.12);
        this.burstNoise(0.05, 0.08, 'bandpass', 1400, 700, 0, 3);
        break;
      case 'boom':
        this.burstNoise(1.2, 0.55, 'lowpass', 2400, 60, 0, 0.8);
        this.tone('sine', 110, 30, 0.9, 0.5);
        this.burstNoise(0.6, 0.25, 'bandpass', 600, 150, 0.08, 1.5);
        break;
      case 'gong': {
        const base = 98;
        for (const [ratio, g] of [
          [1, 0.22],
          [2.32, 0.1],
          [4.25, 0.06],
          [6.63, 0.03],
        ] as const) {
          this.tone('sine', base * ratio * 1.01, base * ratio, 2.2, g);
        }
        this.burstNoise(0.1, 0.15, 'lowpass', 2000, 400);
        break;
      }
      case 'breach':
        this.tone('sine', 120, 50, 0.4, 0.35);
        this.tone('square', 300, 140, 0.25, 0.06);
        break;
      case 'win':
        [0, 2, 3, 5, 7, 10].forEach((d, i) => this.pluck(note(d), 0.16, i * 0.09, this.sfxBus, 0.9));
        this.taiko(0.3, 0);
        this.taiko(0.3, 0.45);
        break;
      case 'lose':
        [7, 5, 3, 1, 0].forEach((d, i) => this.pluck(note(d) / 2, 0.16, i * 0.16, this.sfxBus, 0.8));
        break;
      case 'click':
        this.tone('triangle', 880, 660, 0.05, 0.06);
        break;
      case 'coin':
        this.tone('square', 1318, 1318, 0.05, 0.035);
        this.tone('square', 1760, 1760, 0.08, 0.03, 0.05);
        break;
      case 'arrow':
        // bowstring twang, then a whistle
        this.tone('triangle', 620, 180, 0.12, 0.08);
        this.burstNoise(0.18, 0.05, 'bandpass', 3200, 5200, 0.03, 6);
        break;
      case 'blast':
        this.burstNoise(0.6, 0.4, 'lowpass', 1800, 80, 0, 0.8);
        this.tone('sine', 90, 35, 0.5, 0.35);
        break;
      case 'rivalFire':
        this.burstNoise(0.08, 0.06, 'bandpass', 900, 300, 0, 2);
        this.tone('sine', 110, 55, 0.08, 0.07);
        break;
      case 'warlord':
        this.taiko(0.45, 0, this.sfxBus, 0.6);
        this.tone('sawtooth', 73, 55, 0.9, 0.08);
        this.tone('sawtooth', 110, 82, 0.9, 0.05);
        break;
      case 'burn':
        this.burstNoise(0.25, 0.09, 'lowpass', 400, 2400, 0, 1);
        break;
      case 'ice':
        this.tone('sine', 2093, 2637, 0.12, 0.04);
        this.burstNoise(0.12, 0.05, 'highpass', 6000, 9000, 0, 1);
        break;
      case 'zap':
        this.tone('square', 880, 1760, 0.05, 0.035);
        this.burstNoise(0.1, 0.07, 'bandpass', 4000, 2000, 0.01, 4);
        break;
      case 'seal':
        this.tone('sine', note(5), note(5), 0.2, 0.05);
        this.tone('sine', note(7), note(7), 0.22, 0.04, 0.04);
        break;
      case 'gateEnemy':
        this.tone('triangle', note(1), note(0), 0.12, 0.035);
        break;
      case 'rush':
        this.taiko(0.4, 0, this.sfxBus, 0.8);
        this.taiko(0.4, 0.18, this.sfxBus, 0.8);
        this.taiko(0.5, 0.36, this.sfxBus, 0.7);
        break;
    }
  }

  // -------------------------------------------------------------------------
  // Music: taiko groove with koto plucks on the "in" scale, generated from a seed.

  startMusic(seed: number): void {
    if (!this.ctx) return;
    this.stopMusic();
    const rng = new Rng(seed);
    this.melody = [];
    let idx = 4;
    for (let i = 0; i < 32; i++) {
      if (rng.chance(0.3)) {
        this.melody.push(-1);
        continue;
      }
      idx = Math.max(0, Math.min(IN_SCALE.length - 1, idx + rng.pick([-2, -1, -1, 0, 1, 1, 2])));
      this.melody.push(idx);
    }
    this.beat = 0;
    this.nextBeat = this.ctx.currentTime + 0.1;
    this.musicTimer = window.setInterval(() => this.schedule(), 60);
  }

  stopMusic(): void {
    if (this.musicTimer !== null) window.clearInterval(this.musicTimer);
    this.musicTimer = null;
  }

  private schedule(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const step = 60 / 112 / 2; // eighth notes at 112 BPM
    while (this.nextBeat < ctx.currentTime + 0.25) {
      const at = this.nextBeat - ctx.currentTime;
      const b = this.beat % 32;
      const bus = this.musicBus;
      if (b % 8 === 0) this.taiko(0.5, at, bus, 0.9);
      if (b % 8 === 3 || b % 8 === 6) this.taiko(0.28, at, bus, 1.25);
      if (b % 16 === 14) this.taiko(0.22, at, bus, 1.5);
      if (b % 2 === 1) this.burstNoise(0.04, 0.05, 'highpass', 7000, 5000, at, 0.7, bus);
      const m = this.melody[b];
      if (m >= 0) this.pluck(146.83 * 2 ** (IN_SCALE[m] / 12) * 2, 0.11, at, bus, 0.7);
      if (b % 16 === 0) this.pluck(73.42, 0.16, at, bus, 1.6);
      this.beat++;
      this.nextBeat += step;
    }
  }
}
