import { bgm } from "./bgm.js";
import { settings } from "./settings.js";
import { voice } from "./voice.js";

const SFX_SAMPLES = ["slash", "heavy_slash", "cross_slash", "explosion", "charge"];
const SFX_VER = typeof location !== "undefined" && location?.protocol?.startsWith("http") ? "?v=20261229b17" : "";

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.out = null;
    this.muted = false;
    this.samples = new Map();
    this.samplesLoading = false;
  }
  _preloadSamples() {
    if (this.samplesLoading || !this.ctx || typeof fetch !== "function" || typeof location === "undefined" || !location?.protocol?.startsWith("http")) return;
    this.samplesLoading = true;
    for (const id of SFX_SAMPLES) {
      fetch(`assets/sfx/${id}.mp3${SFX_VER}`)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .then((ab) => (ab && this.ctx && typeof this.ctx.decodeAudioData === "function" ? this.ctx.decodeAudioData(ab) : null))
        .then((buf) => { if (buf) this.samples.set(id, buf); })
        .catch(() => {});
    }
  }
  _playSample(id, vol = 0.72, rate = 1.0) {
    if (this.muted || !this.ctx || settings.sfxVol <= 0) return false;
    const buf = this.samples.get(id);
    if (!buf) return false;
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = Math.max(0.75, Math.min(1.35, rate));
      const g = this.ctx.createGain();
      g.gain.value = Math.min(1.2, vol * settings.sfxVol);
      src.connect(g);
      g.connect(this.out || this.ctx.destination);
      src.start(0);
      return true;
    } catch {
      return false;
    }
  }
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        this.ctx = new AC();
        if (typeof this.ctx.createDynamicsCompressor === "function") {
          const comp = this.ctx.createDynamicsCompressor();
          comp.threshold.value = -14;
          comp.knee.value = 18;
          comp.ratio.value = 6;
          comp.attack.value = 0.004;
          comp.release.value = 0.14;
          comp.connect(this.ctx.destination);
          this.out = comp;
        } else {
          this.out = this.ctx.destination;
        }
      }
    }
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
      this._preloadSamples();
      bgm.attach(this.ctx, this.out);
      voice.attach(this.ctx, this.out);
    }
    bgm.onUserGesture();
    voice.unlock(this.ctx, this.out);
  }
  _noise(dur, vol = 0.14, hp = 600, lp = 4200) {
    if (this.muted || !this.ctx || settings.sfxVol <= 0) return;
    vol *= settings.sfxVol;
    const t = this.ctx.currentTime;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f1 = this.ctx.createBiquadFilter(); f1.type = "highpass"; f1.frequency.value = hp;
    const f2 = this.ctx.createBiquadFilter(); f2.type = "lowpass"; f2.frequency.value = lp;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f1); f1.connect(f2); f2.connect(g); g.connect(this.out || this.ctx.destination);
    src.start(t);
  }
  _tone(type, f0, f1, dur, vol = 0.14, delay = 0) {
    if (this.muted || !this.ctx || settings.sfxVol <= 0) return;
    vol *= settings.sfxVol;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g); g.connect(this.out || this.ctx.destination);
    osc.start(t); osc.stop(t + dur + 0.01);
  }
  swing(pitch = 1) {
    if (!this._playSample("slash", 0.54, 0.92 + (pitch - 1) * 0.45)) {
      this._noise(0.09, 0.11, 900 * pitch, 3400 * pitch);
      this._tone("triangle", 340 * pitch, 110 * pitch, 0.08, 0.08);
    }
  }
  crossSlash() {
    this._playSample("cross_slash", 0.68, 1.0);
    this._noise(0.09, 0.11, 1400, 4800);
  }
  heavySlash() {
    this._playSample("heavy_slash", 0.78, 0.98);
    this._tone("sawtooth", 145, 38, 0.20, 0.18);
  }
  bloodBoom() {
    this._playSample("explosion", 0.76, 1.06);
    this._noise(0.24, 0.22, 80, 1000);
    this._tone("sawtooth", 110, 24, 0.30, 0.24);
  }
  punch(pitch = 1) {
    this._noise(0.07, 0.14, 1200 * pitch, 4800);
    this._tone("sine", 240 * pitch, 70, 0.07, 0.14);
  }
  gunshot(heavy = false) {
    this._noise(heavy ? 0.14 : 0.07, heavy ? 0.22 : 0.15, heavy ? 420 : 950, 5200);
    this._tone("sawtooth", heavy ? 320 : 520, heavy ? 55 : 110, heavy ? 0.12 : 0.06, heavy ? 0.18 : 0.11);
  }
  cast(pitch = 1) {
    this._tone("sine", 540 * pitch, 1180 * pitch, 0.12, 0.11);
    this._tone("triangle", 820 * pitch, 460 * pitch, 0.10, 0.07, 0.03);
  }
  zap() {
    this._noise(0.11, 0.18, 2200, 6000);
    this._tone("sawtooth", 980, 260, 0.12, 0.14);
    this._tone("square", 1420, 480, 0.09, 0.08, 0.04);
  }
  hit(heavy = false, crit = false) {
    // Slight random detune so rapid multi-hits don't sound like one looped sample
    const p = 0.92 + Math.random() * 0.16;
    if (crit) this._tone("square", 1500 * p, 620, 0.07, 0.06);
    if (heavy) {
      this._noise(0.16, 0.24, 140, 1800);
      this._tone("sawtooth", 155 * p, 38, 0.18, 0.22);
      this._tone("square", 260 * p, 72, 0.10, 0.12);
    } else {
      this._noise(0.08, 0.16, 400, 3200);
      this._tone("square", 240 * p, 75, 0.09, 0.13);
    }
  }
  launch() {
    this._tone("sawtooth", 210, 680, 0.14, 0.13);
    this._noise(0.10, 0.14, 800, 4800);
  }
  slam() {
    this._playSample("heavy_slash", 0.58, 0.88);
    this._noise(0.28, 0.26, 80, 1100);
    this._tone("sawtooth", 120, 26, 0.32, 0.24);
    this._tone("triangle", 190, 45, 0.24, 0.16, 0.03);
  }
  awaken() {
    this._playSample("charge", 0.72, 1.0);
    this._tone("sawtooth", 140, 420, 0.35, 0.14);
    this._tone("square", 220, 660, 0.28, 0.09, 0.08);
  }
  jump() { this._tone("triangle", 180, 380, 0.09, 0.09); }
  hurt() {
    this._tone("sawtooth", 170, 65, 0.16, 0.18);
    this._noise(0.11, 0.16, 200, 1500);
  }
  breakProp() {
    this._noise(0.14, 0.20, 260, 2600);
    this._tone("square", 190, 60, 0.11, 0.14);
  }
  coin() {
    this._tone("sine", 988, 1318, 0.08, 0.11);
    this._tone("sine", 1318, 1760, 0.10, 0.09, 0.055);
  }
  potion() {
    this._tone("sine", 420, 840, 0.14, 0.12);
    this._tone("triangle", 620, 1080, 0.16, 0.09, 0.08);
  }
  epicBeam() {
    // Epic drop chime
    [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98].forEach((f, i) => {
      this._tone("sine", f, f * 1.01, 0.48, 0.11, i * 0.06);
      this._tone("triangle", f * 2, f * 2, 0.32, 0.04, i * 0.06);
    });
  }
  bossRoar() {
    this._tone("sawtooth", 92, 42, 0.45, 0.22);
    this._noise(0.42, 0.18, 90, 900);
  }
  portal() {
    this._tone("sine", 330, 660, 0.22, 0.12);
    this._tone("triangle", 495, 990, 0.26, 0.10, 0.07);
  }
  cardFlip() {
    this._noise(0.06, 0.10, 1800, 5600);
    this._tone("triangle", 660, 1320, 0.12, 0.11);
    this._tone("sine", 990, 1480, 0.16, 0.09, 0.06);
  }
  forgeSuccess() {
    this._tone("triangle", 523.25, 1046.5, 0.14, 0.13);
    this._tone("sine", 783.99, 1567.98, 0.24, 0.12, 0.08);
    this._tone("sine", 1046.5, 2093, 0.34, 0.09, 0.16);
  }
  questClear() {
    [587.33, 739.99, 880, 1174.66].forEach((f, i) => {
      this._tone("triangle", f, f, 0.26, 0.10, i * 0.07);
    });
  }
  shopBuy() {
    this._tone("sine", 880, 1174.66, 0.09, 0.10);
    this._tone("sine", 1174.66, 1567.98, 0.12, 0.09, 0.06);
  }
}

export const sfx = new SoundEngine();
