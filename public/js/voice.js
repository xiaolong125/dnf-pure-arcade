// Studio Battle-Cry Voice Engine (WebAudio pre-decoded MP3 kiai & roars — zero robotic TTS).
// Safe no-op in headless Node test environments; unlocks cleanly on first user gesture.
import { settings } from "./settings.js";

export const VOICE_CLIPS = [
  "swordsman_light", "swordsman_heavy", "swordsman_rage", "swordsman_awaken",
  "striker_light", "striker_heavy", "striker_awaken",
  "ranger_light", "ranger_heavy", "ranger_awaken",
  "mage_light", "mage_heavy", "mage_awaken",
];

// Maps each skill to its vocal intensity tier (light / heavy / rage / awaken)
const SKILL_TIER = {
  // 狂战士 (狱血魔神)
  upper: "light", swd_rush: "light", shadow_step: "light",
  slam: "heavy", fire_wave: "heavy", swd_stabs: "heavy", swd_icicle: "heavy", swd_frost: "heavy",
  whirl: "heavy", thorn_burst: "heavy", summon_bones: "heavy", stone_skin: "heavy",
  swd_sweep: "rage", dash3: "rage", swd_blaze: "rage", swd_bloodmoon: "rage", swd_phantom: "rage", blood_oath: "rage",
  awaken: "awaken",
  // 雷鸣拳皇
  str_upper: "light", str_kick: "light", str_flash: "light",
  str_inch: "heavy", str_ram: "heavy", str_bolt: "heavy", str_dive: "heavy",
  str_quake: "heavy", str_roar: "heavy", str_fissure: "heavy", str_drain: "heavy", str_guard: "heavy",
  str_awaken: "awaken",
  // 绯影枪侠
  rng_lift: "light", rng_rapid: "light", rng_retreat: "light",
  rng_pierce: "heavy", rng_wild: "heavy", rng_fan: "heavy", rng_scatter: "heavy",
  rng_bones: "heavy", rng_thorns: "heavy", rng_drain: "heavy", rng_petrify: "heavy",
  rng_awaken: "awaken",
  // 星辉魔女
  mag_ice_spike: "light", mag_missiles: "light", mag_blink: "light", mag_ward: "light",
  mag_fireball: "heavy", mag_frost_ring: "heavy", mag_blizzard: "heavy", mag_singularity: "heavy",
  mag_thorns: "heavy", mag_drain: "heavy", mag_bones: "heavy",
  mag_meteor: "awaken",
};

const ASSET_VER = typeof location !== "undefined" && location?.protocol?.startsWith("http") ? "?v=20261229b9" : "";

class VoiceEngine {
  constructor() {
    this.ctx = null;
    this.out = null;
    this.muted = false;
    this.loading = false;
    this.buffers = new Map();
    this.activeSrc = null;
    this.lastSkillAt = 0;
    this.lastKiaiAt = 0;
  }

  attach(ctx, out) {
    if (ctx) this.ctx = ctx;
    if (out) this.out = out;
    if (this.ctx && !this.loading && typeof fetch === "function" && typeof location !== "undefined" && location?.protocol?.startsWith("http")) {
      this._preloadAll();
    }
  }

  unlock(ctx = null, out = null) {
    this.attach(ctx, out);
  }

  _preloadAll() {
    this.loading = true;
    for (const id of VOICE_CLIPS) {
      fetch(`assets/voice/${id}.mp3${ASSET_VER}`)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .then((ab) => (ab && this.ctx ? this.ctx.decodeAudioData(ab) : null))
        .then((buf) => { if (buf) this.buffers.set(id, buf); })
        .catch(() => {});
    }
  }

  clipForSkill(classId, skillId, isAwaken = false) {
    const cls = ["swordsman", "striker", "ranger", "mage"].includes(classId) ? classId : "swordsman";
    if (isAwaken) return `${cls}_awaken`;
    let tier = SKILL_TIER[skillId] || "heavy";
    if (tier === "rage" && cls !== "swordsman") tier = "heavy";
    return `${cls}_${tier}`;
  }

  playClip(clipId, { urgent = false, gain = 1.0, rateJitter = 0.05 } = {}) {
    if (!clipId || this.muted || (settings.voiceVol ?? 1) <= 0) return false;
    if (!this.ctx) return false;
    const buf = this.buffers.get(clipId);
    if (!buf) return false;
    try {
      if (this.activeSrc) {
        try { this.activeSrc.stop(); } catch {}
        this.activeSrc = null;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const jitter = urgent ? 0 : (Math.random() * 2 - 1) * rateJitter;
      src.playbackRate.value = Math.max(0.85, Math.min(1.18, 1 + jitter));
      const g = this.ctx.createGain();
      g.gain.value = Math.min(1.35, gain * (settings.voiceVol ?? 1) * (urgent ? 0.96 : 0.78));
      src.connect(g);
      g.connect(this.out || this.ctx.destination);
      src.onended = () => { if (this.activeSrc === src) this.activeSrc = null; };
      this.activeSrc = src;
      src.start(0);
      return true;
    } catch {
      return false;
    }
  }

  playSkill(classId, skillId, { isAwaken = false, audioCtx = null, audioOut = null } = {}) {
    this.attach(audioCtx, audioOut);
    const now = performance.now ? performance.now() : Date.now();
    if (!isAwaken && now - this.lastSkillAt < 260) return null;
    this.lastSkillAt = now;
    const clipId = this.clipForSkill(classId, skillId, isAwaken);
    this.playClip(clipId, { urgent: isAwaken, gain: isAwaken ? 1.1 : 0.92, rateJitter: isAwaken ? 0 : 0.055 });
    return clipId;
  }

  playComboFinisher(classId, audioCtx = null, audioOut = null) {
    this.attach(audioCtx, audioOut);
    const now = performance.now ? performance.now() : Date.now();
    if (now - this.lastKiaiAt < 2600 || now - this.lastSkillAt < 900) return null;
    this.lastKiaiAt = now;
    const cls = ["swordsman", "striker", "ranger", "mage"].includes(classId) ? classId : "swordsman";
    const clipId = `${cls}_light`;
    this.playClip(clipId, { urgent: false, gain: 0.72, rateJitter: 0.07 });
    return clipId;
  }

  playPerfectBackstep(classId, audioCtx = null, audioOut = null) {
    this.attach(audioCtx, audioOut);
    const now = performance.now ? performance.now() : Date.now();
    if (now - this.lastKiaiAt < 1400) return null;
    this.lastKiaiAt = now;
    const cls = ["swordsman", "striker", "ranger", "mage"].includes(classId) ? classId : "swordsman";
    const clipId = `${cls}_light`;
    this.playClip(clipId, { urgent: false, gain: 0.65, rateJitter: 0.08 });
    return clipId;
  }
}

export const voice = new VoiceEngine();
