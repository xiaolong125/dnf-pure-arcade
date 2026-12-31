import { bgm } from "./bgm.js";
import { W } from "./config.js";
import { settings } from "./settings.js";
import { game } from "./state.js";
import { voice } from "./voice.js";

// Compute stereo pan [-0.82, 0.82] from a world X coordinate relative to the current camera center
export function worldPan(wx) {
  if (typeof wx !== "number" || !Number.isFinite(wx)) return 0;
  const visW = W / Math.max(0.75, game.camZoom || 0.86);
  const center = (game.camX || 0) + visW * 0.5;
  return Math.max(-0.82, Math.min(0.82, (wx - center) / (visW * 0.55)));
}

// Pre-decoded studio-mastered stereo SFX bank (public/assets/sfx/*.mp3).
// Automatically falls back to synthesized WebAudio tones in headless Node tests or while decoding.
const SFX_IDS = [
  "swing", "slash", "heavy_slash", "cross_slash", "punch", "gunshot", "gunshot_heavy",
  "cast", "zap", "hit_light", "hit_heavy", "crit", "launch", "slam", "explosion", "charge",
  "awaken", "jump", "hurt", "break_prop", "coin", "loot_drop", "potion", "epic_beam",
  "boss_roar", "portal", "card_flip", "forge_tick", "forge_success", "quest_clear",
  "shop_buy", "footstep", "mob_hurt", "mob_die", "ui_click", "grab",
];
const SFX_VER = typeof location !== "undefined" && location?.protocol?.startsWith("http") ? "?v=20261229p02" : "";
const JITTER_STEPS = [-0.055, 0.035, -0.025, 0.06, -0.04, 0.02, 0.0];

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.out = null;
    this.muffleFilter = null;
    this.muffleTimer = 0;
    this.muted = false;
    this.buffers = new Map();
    this.preloaded = false;
    this.lastPlayed = new Map();
    this._jitterIdx = 0;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        this.ctx = new AC();
        let dest = this.ctx.destination;
        if (typeof this.ctx.createDynamicsCompressor === "function") {
          const comp = this.ctx.createDynamicsCompressor();
          comp.threshold.value = -14;
          comp.knee.value = 18;
          comp.ratio.value = 6;
          comp.attack.value = 0.004;
          comp.release.value = 0.14;
          comp.connect(dest);
          dest = comp;
        }
        if (typeof this.ctx.createBiquadFilter === "function" && typeof location !== "undefined" && location?.protocol?.startsWith("http")) {
          const lp = this.ctx.createBiquadFilter();
          lp.type = "lowpass";
          lp.frequency.value = 22000;
          lp.Q.value = 0.7;
          lp.connect(dest);
          this.muffleFilter = lp;
          dest = lp;
        }
        this.out = dest;
      }
    }
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
      if (!this.preloaded && typeof fetch === "function" && typeof location !== "undefined" && location?.protocol?.startsWith("http")) {
        this._preloadBank();
      }
      bgm.attach(this.ctx, this.out);
      voice.attach(this.ctx, this.out);
    }
    bgm.onUserGesture();
    voice.unlock(this.ctx, this.out);
  }

  _preloadBank() {
    this.preloaded = true;
    for (const id of SFX_IDS) {
      fetch(`assets/sfx/${id}.mp3${SFX_VER}`)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .then((ab) => (ab && this.ctx ? this.ctx.decodeAudioData(ab) : null))
        .then((buf) => { if (buf) this.buffers.set(id, buf); })
        .catch(() => {});
    }
  }

  setMuffle(targetHz = 22000, rampSec = 0.14) {
    if (!this.muffleFilter || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const hz = Math.max(240, Math.min(22000, targetHz));
      this.muffleFilter.frequency.cancelScheduledValues?.(now);
      this.muffleFilter.frequency.setTargetAtTime?.(hz, now, Math.max(0.02, rampSec * 0.45));
    } catch {}
  }

  pulseMuffle(dur = 0.24, hz = 760) {
    this.muffleTimer = Math.max(this.muffleTimer, dur);
    this.setMuffle(hz, 0.04);
  }

  updateMuffle(dt) {
    if (!this.muffleFilter) return;
    if (this.muffleTimer > 0) {
      this.muffleTimer = Math.max(0, this.muffleTimer - dt);
      if (this.muffleTimer <= 0) this.setMuffle(22000, 0.22);
      return;
    }
    const lowHp = game.mode === "play" && game.hero && game.hero.hp > 0 && game.hero.hp <= game.hero.maxHp * 0.2;
    const paused = game.mode === "pause" || game.mode === "menu";
    const want = paused ? 1400 : lowHp ? 3200 : 22000;
    this.setMuffle(want, 0.2);
  }

  _playSample(id, { vol = 0.8, rate = 1.0, jitter = 1.0, minGapMs = 24, pan = 0 } = {}) {
    if (this.muted || !this.ctx || settings.sfxVol <= 0) return true;
    const buf = this.buffers.get(id);
    if (!buf) return false;
    const now = performance.now ? performance.now() : Date.now();
    const prev = this.lastPlayed.get(id) || 0;
    if (minGapMs > 0 && now - prev < minGapMs) return true;
    this.lastPlayed.set(id, now);
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const j = jitter > 0 ? JITTER_STEPS[(this._jitterIdx++) % JITTER_STEPS.length] * jitter : 0;
      src.playbackRate.value = Math.max(0.65, Math.min(1.65, rate + j));
      const g = this.ctx.createGain();
      g.gain.value = Math.min(1.3, vol * settings.sfxVol);
      src.connect(g);
      const dst = this.out || this.ctx.destination;
      if (Math.abs(pan) > 0.04 && typeof this.ctx.createStereoPanner === "function") {
        const p = this.ctx.createStereoPanner();
        p.pan.value = Math.max(-0.85, Math.min(0.85, pan));
        g.connect(p);
        p.connect(dst);
      } else {
        g.connect(dst);
      }
      src.start(0);
      return true;
    } catch {
      return false;
    }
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
    const id = pitch < 0.9 ? "heavy_slash" : (this.buffers.has("slash") ? "slash" : "swing");
    if (this._playSample(id, { vol: 0.62, rate: pitch })) return;
    this._noise(0.09, 0.11, 900 * pitch, 3400 * pitch);
    this._tone("triangle", 340 * pitch, 110 * pitch, 0.08, 0.08);
  }

  heavySlash(pitch = 1) {
    if (this._playSample("heavy_slash", { vol: 0.78, rate: pitch })) return;
    this._noise(0.14, 0.18, 600 * pitch, 2800 * pitch);
    this._tone("sawtooth", 240 * pitch, 70 * pitch, 0.14, 0.14);
  }

  crossSlash(pitch = 1) {
    if (this._playSample("cross_slash", { vol: 0.76, rate: pitch })) return;
    this._noise(0.12, 0.16, 800 * pitch, 3600 * pitch);
    this._tone("sawtooth", 310 * pitch, 95 * pitch, 0.12, 0.12);
  }

  bloodBoom(pitch = 1) {
    if (this._playSample("explosion", { vol: 0.88, rate: pitch })) return;
    this._noise(0.28, 0.28, 80, 1200);
    this._tone("sawtooth", 130 * pitch, 28, 0.30, 0.24);
  }

  punch(pitch = 1) {
    if (this._playSample("punch", { vol: 0.72, rate: pitch })) return;
    this._noise(0.07, 0.14, 1200 * pitch, 4800);
    this._tone("sine", 240 * pitch, 70, 0.07, 0.14);
  }

  gunshot(heavy = false) {
    if (this._playSample(heavy ? "gunshot_heavy" : "gunshot", { vol: heavy ? 0.78 : 0.64 })) return;
    this._noise(heavy ? 0.14 : 0.07, heavy ? 0.22 : 0.15, heavy ? 420 : 950, 5200);
    this._tone("sawtooth", heavy ? 320 : 520, heavy ? 55 : 110, heavy ? 0.12 : 0.06, heavy ? 0.18 : 0.11);
  }

  cast(pitch = 1) {
    if (this._playSample("cast", { vol: 0.56, rate: pitch })) return;
    this._tone("sine", 540 * pitch, 1180 * pitch, 0.12, 0.11);
    this._tone("triangle", 820 * pitch, 460 * pitch, 0.10, 0.07, 0.03);
  }

  zap() {
    if (this._playSample("zap", { vol: 0.68 })) return;
    this._noise(0.11, 0.18, 2200, 6000);
    this._tone("sawtooth", 980, 260, 0.12, 0.14);
    this._tone("square", 1420, 480, 0.09, 0.08, 0.04);
  }

  hit(heavy = false, crit = false, worldX = null) {
    const sampleId = crit ? "crit" : heavy ? "hit_heavy" : "hit_light";
    // Subtle arcade combo pitch ramp (up to +14% at 30+ combo) + spatial stereo panning
    const comboBoost = Math.min(0.14, Math.max(0, ((game.combo || 0) - 3) * 0.005));
    const pan = worldX !== null ? worldPan(worldX) : 0;
    if (this._playSample(sampleId, { vol: crit ? 0.86 : heavy ? 0.82 : 0.68, rate: 1 + comboBoost, jitter: 1.2, pan })) return;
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

  launch(worldX = null) {
    if (this._playSample("launch", { vol: 0.66, pan: worldX !== null ? worldPan(worldX) : 0 })) return;
    this._tone("sawtooth", 210, 680, 0.14, 0.13);
    this._noise(0.10, 0.14, 800, 4800);
  }

  slam(worldX = null) {
    if (this._playSample("slam", { vol: 0.88, pan: worldX !== null ? worldPan(worldX) : 0 })) return;
    this._noise(0.28, 0.30, 80, 1100);
    this._tone("sawtooth", 120, 26, 0.32, 0.28);
    this._tone("triangle", 190, 45, 0.24, 0.18, 0.03);
  }

  awaken() {
    if (this._playSample("awaken", { vol: 0.92, jitter: 0 })) return;
    this._tone("sawtooth", 140, 420, 0.35, 0.16);
    this._tone("square", 220, 660, 0.28, 0.10, 0.08);
    this._noise(0.35, 0.22, 160, 2400);
  }

  jump() {
    if (this._playSample("jump", { vol: 0.45 })) return;
    this._tone("triangle", 180, 380, 0.09, 0.09);
  }

  hurt() {
    if (this._playSample("hurt", { vol: 0.72 })) return;
    this._tone("sawtooth", 170, 65, 0.16, 0.18);
    this._noise(0.11, 0.16, 200, 1500);
  }

  breakProp() {
    if (this._playSample("break_prop", { vol: 0.70 })) return;
    this._noise(0.14, 0.20, 260, 2600);
    this._tone("square", 190, 60, 0.11, 0.14);
  }

  coin() {
    if (this._playSample("coin", { vol: 0.56, minGapMs: 42 })) return;
    this._tone("sine", 988, 1318, 0.08, 0.11);
    this._tone("sine", 1318, 1760, 0.10, 0.09, 0.055);
  }

  lootDrop(isEpic = false) {
    if (isEpic) { this.epicBeam(); return; }
    if (this._playSample("loot_drop", { vol: 0.68, minGapMs: 60 })) return;
    this._tone("triangle", 1240, 1680, 0.12, 0.10);
  }

  potion() {
    if (this._playSample("potion", { vol: 0.64 })) return;
    this._tone("sine", 420, 840, 0.14, 0.12);
    this._tone("triangle", 620, 1080, 0.16, 0.09, 0.08);
  }

  epicBeam() {
    if (this._playSample("epic_beam", { vol: 0.92, jitter: 0, minGapMs: 120 })) return;
    [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98].forEach((f, i) => {
      this._tone("sine", f, f * 1.01, 0.48, 0.11, i * 0.06);
      this._tone("triangle", f * 2, f * 2, 0.32, 0.04, i * 0.06);
    });
  }

  bossRoar(worldX = null) {
    if (this._playSample("boss_roar", { vol: 0.85, jitter: 0.5, minGapMs: 180, pan: worldX !== null ? worldPan(worldX) : 0 })) return;
    this._tone("sawtooth", 92, 42, 0.45, 0.22);
    this._noise(0.42, 0.18, 90, 900);
  }

  portal() {
    if (this._playSample("portal", { vol: 0.66, jitter: 0 })) return;
    this._tone("sine", 330, 660, 0.22, 0.12);
    this._tone("triangle", 495, 990, 0.26, 0.10, 0.07);
  }

  cardFlip() {
    if (this._playSample("card_flip", { vol: 0.66 })) return;
    this._noise(0.06, 0.10, 1800, 5600);
    this._tone("triangle", 660, 1320, 0.12, 0.11);
    this._tone("sine", 990, 1480, 0.16, 0.09, 0.06);
  }

  forgeTick(step = 0) {
    if (this._playSample("forge_tick", { vol: 0.58, rate: 0.92 + step * 0.07, jitter: 0, minGapMs: 50 })) return;
    this._tone("triangle", 760 + step * 90, 960 + step * 90, 0.08, 0.09);
  }

  forgeSuccess() {
    if (this._playSample("forge_success", { vol: 0.86, jitter: 0 })) return;
    this._tone("triangle", 523.25, 1046.5, 0.14, 0.13);
    this._tone("sine", 783.99, 1567.98, 0.24, 0.12, 0.08);
    this._tone("sine", 1046.5, 2093, 0.34, 0.09, 0.16);
  }

  questClear() {
    if (this._playSample("quest_clear", { vol: 0.78, jitter: 0 })) return;
    [587.33, 739.99, 880, 1174.66].forEach((f, i) => {
      this._tone("triangle", f, f, 0.26, 0.10, i * 0.07);
    });
  }

  shopBuy() {
    if (this._playSample("shop_buy", { vol: 0.62 })) return;
    this._tone("sine", 880, 1174.66, 0.09, 0.10);
    this._tone("sine", 1174.66, 1567.98, 0.12, 0.09, 0.06);
  }

  footstep(sprint = false) {
    if (this._playSample("footstep", { vol: sprint ? 0.34 : 0.24, rate: sprint ? 1.12 : 0.98, minGapMs: 140 })) return;
  }

  mobHurt() {
    if (this._playSample("mob_hurt", { vol: 0.42, minGapMs: 110 })) return;
  }

  mobDie() {
    if (this._playSample("mob_die", { vol: 0.56, minGapMs: 90 })) return;
  }

  uiClick() {
    if (this._playSample("ui_click", { vol: 0.42, jitter: 0.3, minGapMs: 40 })) return;
  }

  grab() {
    if (this._playSample("grab", { vol: 0.78 })) return;
    this._tone("sawtooth", 200, 60, 0.12, 0.15);
  }
}

export const sfx = new SoundEngine();
