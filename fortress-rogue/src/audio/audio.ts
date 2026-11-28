import { settings } from '../ui/settings';

/**
 * WebAudio で合成する効果音とBGM（外部音源ファイル不要）。
 * ユーザー操作後に resume() を呼んで AudioContext を有効化する。
 */
class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private bgmBus: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private bgmNext = 0;
  private bgmTrack: 'title' | 'battle' | null = null;
  private hum: { osc: OscillatorNode; gain: GainNode } | null = null;

  resume(): void {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.8;
      this.master.connect(this.ctx.destination);
      this.sfxBus = this.ctx.createGain();
      this.sfxBus.connect(this.master);
      this.bgmBus = this.ctx.createGain();
      this.bgmBus.gain.value = 0.32;
      this.bgmBus.connect(this.master);
      const len = this.ctx.sampleRate * 1.5;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    this.applySettings();
  }

  applySettings(): void {
    if (this.sfxBus) this.sfxBus.gain.value = settings.sfx ? 1 : 0;
    if (this.bgmBus) this.bgmBus.gain.value = settings.bgm ? 0.32 : 0;
  }

  private get ok() {
    return !!this.ctx && settings.sfx;
  }

  private noise(dur: number, filterFreq: number, gain: number, q = 0.7, sweepTo?: number, type: BiquadFilterType = 'lowpass', when = 0) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + when;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(filterFreq, t);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(this.sfxBus!);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  private tone(type: OscillatorType, f0: number, f1: number, dur: number, gain: number, when = 0, bus?: GainNode) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus ?? this.sfxBus!);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  click() {
    if (!this.ok) return;
    this.tone('square', 880, 1320, 0.05, 0.08);
  }
  select() {
    if (!this.ok) return;
    this.tone('square', 660, 660, 0.05, 0.07);
    this.tone('square', 990, 990, 0.08, 0.07, 0.05);
  }
  tick() {
    if (!this.ok) return;
    this.tone('square', 1200, 1200, 0.015, 0.025);
  }
  shot(heavy: number) {
    if (!this.ok) return;
    this.noise(0.25 + heavy * 0.1, 2600, 0.5, 0.8, 200);
    this.tone('sine', 160 - heavy * 30, 40, 0.3, 0.55);
    this.tone('square', 420, 90, 0.12, 0.12);
  }
  split() {
    if (!this.ok) return;
    this.tone('square', 1400, 500, 0.12, 0.1);
    this.noise(0.12, 5000, 0.2, 2, 1500, 'bandpass');
  }
  explosion(size: number) {
    if (!this.ok) return;
    this.noise(0.6 + size * 0.5, 1800, 0.7, 0.5, 60);
    this.tone('sine', 90, 28, 0.5 + size * 0.3, 0.8);
    this.noise(0.15, 6000, 0.25, 0.7, 2000, 'highpass');
  }
  hit() {
    if (!this.ok) return;
    this.tone('square', 300, 120, 0.15, 0.15);
  }
  perfect() {
    if (!this.ok) return;
    const notes = [880, 1108.7, 1318.5, 1760];
    notes.forEach((f, i) => this.tone('square', f, f, 0.16, 0.1, i * 0.06));
    this.tone('triangle', 1760, 1760, 0.6, 0.12, 0.24);
    this.noise(0.4, 8000, 0.2, 1, 3000, 'highpass', 0.02);
  }
  /** ガチャ演出：カプセル落下 */
  capsule() {
    if (!this.ok) return;
    this.tone('triangle', 1400, 300, 0.5, 0.12);
    this.noise(0.5, 3000, 0.15, 1, 600, 'bandpass');
  }
  /** ガチャ演出：カード公開（レア度で音を変える） */
  reveal(rarity: 'R' | 'SR' | 'SSR') {
    if (!this.ok) return;
    if (rarity === 'R') this.tone('square', 660, 880, 0.08, 0.06);
    else if (rarity === 'SR') {
      [784, 988, 1175].forEach((f, i) => this.tone('square', f, f, 0.12, 0.08, i * 0.05));
    } else {
      [1046, 1318, 1568, 2093].forEach((f, i) => this.tone('square', f, f, 0.18, 0.09, i * 0.07));
      this.tone('triangle', 523, 523, 1.0, 0.15, 0.28);
      this.noise(0.8, 9000, 0.25, 1, 4000, 'highpass', 0.05);
    }
  }
  destroyed() {
    if (!this.ok) return;
    this.noise(1.4, 1200, 0.8, 0.4, 40);
    this.tone('sawtooth', 220, 30, 1.0, 0.25);
  }
  fall() {
    if (!this.ok) return;
    this.tone('square', 900, 80, 0.9, 0.12);
  }
  turn(mine: boolean) {
    if (!this.ok) return;
    if (mine) {
      this.tone('square', 523, 523, 0.07, 0.08);
      this.tone('square', 784, 784, 0.12, 0.08, 0.07);
    } else this.tone('triangle', 330, 330, 0.12, 0.1);
  }
  jingle(victory: boolean) {
    if (!this.ok) return;
    const seq = victory ? [523, 659, 784, 1046, 784, 1046] : [392, 349, 311, 262];
    seq.forEach((f, i) => this.tone(victory ? 'square' : 'triangle', f, f, 0.22, 0.1, i * 0.14));
  }
  private chargeOsc: { osc: OscillatorNode; gain: GainNode } | null = null;
  /** 溜め撃ち：パワーに応じて上昇する音 */
  charge(power: number | null) {
    if (!this.ctx) return;
    if (power === null) {
      if (this.chargeOsc) {
        const c = this.chargeOsc;
        c.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
        c.osc.stop(this.ctx.currentTime + 0.1);
        this.chargeOsc = null;
      }
      return;
    }
    if (!settings.sfx) return;
    if (!this.chargeOsc) {
      const osc = this.ctx.createOscillator();
      osc.type = 'square';
      const gain = this.ctx.createGain();
      gain.gain.value = 0.035;
      osc.connect(gain).connect(this.sfxBus!);
      osc.start();
      this.chargeOsc = { osc, gain };
    }
    this.chargeOsc.osc.frequency.setTargetAtTime(180 + power * 9, this.ctx.currentTime, 0.01);
  }
  moveHum(on: boolean) {
    if (!this.ctx) return;
    if (on && !this.hum && settings.sfx) {
      const o = this.ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = 52;
      const g = this.ctx.createGain();
      g.gain.value = 0.05;
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 300;
      o.connect(f).connect(g).connect(this.sfxBus!);
      o.start();
      this.hum = { osc: o, gain: g };
    } else if (!on && this.hum) {
      const h = this.hum;
      h.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03);
      h.osc.stop(this.ctx.currentTime + 0.2);
      this.hum = null;
    }
  }

  // ---------- BGM（簡易チップチューン・シーケンサ） ----------
  playBgm(track: 'title' | 'battle') {
    if (!this.ctx) return;
    if (this.bgmTrack === track) return;
    this.stopBgm();
    this.bgmTrack = track;
    this.bgmStep = 0;
    this.bgmNext = this.ctx.currentTime + 0.1;
    this.bgmTimer = window.setInterval(() => this.scheduleBgm(), 50);
  }
  stopBgm() {
    if (this.bgmTimer !== null) window.clearInterval(this.bgmTimer);
    this.bgmTimer = null;
    this.bgmTrack = null;
  }
  private scheduleBgm() {
    const ctx = this.ctx!;
    const battle = this.bgmTrack === 'battle';
    const bpm = battle ? 132 : 96;
    const stepDur = 60 / bpm / 4;
    // Am - F - C - G / Am - F - G - E
    const roots = battle ? [57, 53, 48, 55, 57, 53, 55, 52] : [57, 53, 48, 55];
    const arp = [0, 7, 12, 7, 3, 7, 12, 15];
    while (this.bgmNext < ctx.currentTime + 0.2) {
      const s = this.bgmStep;
      const bar = Math.floor(s / 16) % roots.length;
      const root = roots[bar];
      const minor = root === 57 || root === 52 ? 3 : 4;
      const when = this.bgmNext - ctx.currentTime;
      const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
      if (s % 4 === 0 || (battle && s % 8 === 6)) this.tone('triangle', midi(root - 12), midi(root - 12), stepDur * 1.8, 0.35, when, this.bgmBus!);
      const a = arp[s % 8];
      const n = root + (a === 3 ? minor : a === 15 ? 12 + minor : a);
      if (battle || s % 2 === 0) this.tone('square', midi(n + 12), midi(n + 12), stepDur * 0.8, 0.06, when, this.bgmBus!);
      if (battle && s % 4 === 2) {
        const t = ctx.currentTime + when;
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const f = ctx.createBiquadFilter();
        f.type = 'highpass';
        f.frequency.value = 7000;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.12, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
        src.connect(f).connect(g).connect(this.bgmBus!);
        src.start(t);
        src.stop(t + 0.08);
      }
      if (battle && s % 16 === 0) this.tone('sine', 110, 40, 0.15, 0.4, when, this.bgmBus!);
      this.bgmStep++;
      this.bgmNext += stepDur;
    }
  }
}

export const audio = new AudioEngine();
