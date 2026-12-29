// Real-Human Combat Voice Engine (WebAudio pre-decoded CC0 battle cries + Custom DNF Voice Pack importer).
// Safe no-op in headless Node test environments; unlocks cleanly on first user gesture.
import { settings } from "./settings.js";

export const VOICE_CLIPS = [
  "swordsman_light", "swordsman_heavy", "swordsman_rage", "swordsman_awaken",
  "striker_light", "striker_heavy", "striker_awaken",
  "ranger_light", "ranger_heavy", "ranger_awaken",
  "mage_light", "mage_heavy", "mage_awaken",
];

export const VOICE_META = {
  swordsman_light:  { cls: "swordsman", name: "狂战士 · 轻击 / 上挑 / 十字斩", hint: "对应 DNF 鬼剑士 sm_atk / sm_upper.ogg" },
  swordsman_heavy:  { cls: "swordsman", name: "狂战士 · 崩山击 / 血气之刃 / 大吸", hint: "对应 DNF 狂战士 sm_gorecross / sm_mountain.ogg" },
  swordsman_rage:   { cls: "swordsman", name: "狂战士 · 怒气爆发 / 暴走 / 大崩", hint: "对应 DNF 狂战士 sm_frenzy / sm_outrage.ogg" },
  swordsman_awaken: { cls: "swordsman", name: "狂战士 · 觉醒「魔狱血刹」", hint: "对应 DNF 狱血魔神 sm_extreme_overkill.ogg" },
  striker_light:    { cls: "striker",   name: "雷鸣拳皇 · 轻击 / 上勾 / 旋风踢", hint: "对应 DNF 格斗家 ft_atk / ft_upper.ogg" },
  striker_heavy:    { cls: "striker",   name: "雷鸣拳皇 · 寸拳 / 霸体冲撞 / 闪电之舞", hint: "对应 DNF 散打 ft_oneinch / ft_lightning.ogg" },
  striker_awaken:   { cls: "striker",   name: "雷鸣拳皇 · 觉醒「雷鸣极意」", hint: "对应 DNF 武神/武极 觉醒大招语音" },
  ranger_light:     { cls: "ranger",    name: "绯影枪侠 · 浮空弹 / 乱射起手", hint: "对应 DNF 神枪手 gn_atk / gn_jackspike.ogg" },
  ranger_heavy:     { cls: "ranger",    name: "绯影枪侠 · 疯狂屠戮 / 移动射击", hint: "对应 DNF 漫游枪手 gn_wildshot / gn_deathhawk.ogg" },
  ranger_awaken:    { cls: "ranger",    name: "绯影枪侠 · 觉醒「绝命狂澜」", hint: "对应 DNF 枪神 觉醒大招语音" },
  mage_light:       { cls: "mage",      name: "星辉魔女 · 冰刺 / 魔弹 / 闪现", hint: "对应 DNF 魔法师 mg_atk / mg_cast.ogg" },
  mage_heavy:       { cls: "mage",      name: "星辉魔女 · 杰克爆弹 / 暴风雪 / 黑洞", hint: "对应 DNF 元素师 mg_fire / mg_ice.ogg" },
  mage_awaken:      { cls: "mage",      name: "星辉魔女 · 觉醒「星陨天灾」", hint: "对应 DNF 大魔导师 觉醒大招语音" },
};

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

const ASSET_VER = typeof location !== "undefined" && location?.protocol?.startsWith("http") ? "?v=20261229b17" : "";
const ALT_CLIPS = {
  swordsman_heavy: ["swordsman_heavy", "swordsman_heavy2"],
  swordsman_rage: ["swordsman_rage", "swordsman_rage2"],
};
const IDB_NAME = "dnf-pure-custom-voice";
const IDB_STORE = "clips";

function openVoiceDb() {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE, { keyPath: "id" });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbLoadAll() {
  const db = await openVoiceDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

async function idbPut(entry) {
  const db = await openVoiceDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put(entry);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

async function idbClear() {
  const db = await openVoiceDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).clear();
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

class VoiceEngine {
  constructor() {
    this.ctx = null;
    this.out = null;
    this.muted = false;
    this.loading = false;
    this.customLoaded = false;
    this.buffers = new Map();
    this.customClips = new Map();   // id -> { name, blob, buffer? }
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
    if (!this.customLoaded) {
      this.initCustomPack();
    } else if (this.ctx) {
      this._decodePendingCustom();
    }
  }

  unlock(ctx = null, out = null) {
    this.attach(ctx, out);
  }

  async initCustomPack() {
    if (this.customLoaded) return;
    this.customLoaded = true;
    try {
      const rows = await idbLoadAll();
      for (const row of rows) {
        if (row?.id && VOICE_META[row.id] && row.blob) {
          this.customClips.set(row.id, { name: row.name || `${row.id}.ogg`, blob: row.blob, buffer: null });
        }
      }
      if (this.ctx) await this._decodePendingCustom();
    } catch {}
  }

  async _decodePendingCustom() {
    if (!this.ctx || typeof this.ctx.decodeAudioData !== "function") return;
    for (const entry of this.customClips.values()) {
      if (entry.buffer || !entry.blob?.arrayBuffer) continue;
      try {
        const ab = await entry.blob.arrayBuffer();
        entry.buffer = await this.ctx.decodeAudioData(ab);
      } catch {}
    }
  }

  _preloadAll() {
    this.loading = true;
    const allIds = [...new Set([...VOICE_CLIPS, ...Object.values(ALT_CLIPS).flat()])];
    for (const id of allIds) {
      fetch(`assets/voice/${id}.mp3${ASSET_VER}`)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .then((ab) => (ab && this.ctx ? this.ctx.decodeAudioData(ab) : null))
        .then((buf) => { if (buf) this.buffers.set(id, buf); })
        .catch(() => {});
    }
  }

  clipSource(id) {
    const custom = this.customClips.get(id);
    if (custom) return { kind: "custom", name: custom.name };
    return { kind: "builtin", name: "暗黑日系声优 (ユーフルカ)" };
  }

  async setCustomClip(id, blobOrFile, filename) {
    if (!VOICE_META[id] || !blobOrFile) return false;
    const name = filename || blobOrFile.name || `${id}.ogg`;
    let buffer = null;
    if (this.ctx && typeof this.ctx.decodeAudioData === "function" && typeof blobOrFile.arrayBuffer === "function") {
      try {
        const ab = await blobOrFile.arrayBuffer();
        buffer = await this.ctx.decodeAudioData(ab);
      } catch {
        return false;
      }
    }
    this.customClips.set(id, { name, blob: blobOrFile, buffer });
    await idbPut({ id, name, blob: blobOrFile });
    return true;
  }

  async clearAllCustomClips() {
    this.customClips.clear();
    await idbClear();
  }

  clipForSkill(classId, skillId, isAwaken = false) {
    const cls = ["swordsman", "striker", "ranger", "mage"].includes(classId) ? classId : "swordsman";
    if (isAwaken) return `${cls}_awaken`;
    let tier = SKILL_TIER[skillId] || "heavy";
    if (tier === "rage" && cls !== "swordsman") tier = "heavy";
    return `${cls}_${tier}`;
  }

  playClip(clipId, { urgent = false, gain = 1.0, rateJitter = 0.045 } = {}) {
    if (!clipId || this.muted || (settings.voiceVol ?? 1) <= 0) return false;
    if (!this.ctx) return false;
    const custom = this.customClips.get(clipId);
    let buf = custom?.buffer || null;
    if (!buf) {
      const alts = ALT_CLIPS[clipId];
      if (alts) {
        this._altIdx = ((this._altIdx || 0) + 1) % alts.length;
        buf = this.buffers.get(alts[this._altIdx]) || this.buffers.get(clipId);
      } else {
        buf = this.buffers.get(clipId);
      }
    }
    if (!buf) return false;
    try {
      if (this.activeSrc) {
        try { this.activeSrc.stop(); } catch {}
        this.activeSrc = null;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const jitter = urgent ? 0 : (Math.random() * 2 - 1) * rateJitter;
      src.playbackRate.value = Math.max(0.88, Math.min(1.14, 1 + jitter));
      const g = this.ctx.createGain();
      g.gain.value = Math.min(1.45, gain * (settings.voiceVol ?? 1) * (urgent ? 1.05 : 0.88));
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
    this.playClip(clipId, { urgent: isAwaken, gain: isAwaken ? 1.12 : 0.96, rateJitter: isAwaken ? 0 : 0.02 });
    return clipId;
  }

  playComboFinisher(classId, audioCtx = null, audioOut = null) {
    this.attach(audioCtx, audioOut);
    const now = performance.now ? performance.now() : Date.now();
    if (now - this.lastKiaiAt < 2400 || now - this.lastSkillAt < 850) return null;
    this.lastKiaiAt = now;
    const cls = ["swordsman", "striker", "ranger", "mage"].includes(classId) ? classId : "swordsman";
    const clipId = `${cls}_light`;
    this.playClip(clipId, { urgent: false, gain: 0.78, rateJitter: 0.025 });
    return clipId;
  }

  playPerfectBackstep(classId, audioCtx = null, audioOut = null) {
    this.attach(audioCtx, audioOut);
    const now = performance.now ? performance.now() : Date.now();
    if (now - this.lastKiaiAt < 1400) return null;
    this.lastKiaiAt = now;
    const cls = ["swordsman", "striker", "ranger", "mage"].includes(classId) ? classId : "swordsman";
    const clipId = `${cls}_light`;
    this.playClip(clipId, { urgent: false, gain: 0.68, rateJitter: 0.025 });
    return clipId;
  }
}

export const voice = new VoiceEngine();
