// Character Skill Voiceover Engine (Web Speech API zh-CN + zero-latency WebAudio formant accent).
// Safe no-op in headless Node test environments; unlocks cleanly on first user gesture for iOS/Android.
import { SKILLS } from "./data/skills.js";
import { settings } from "./settings.js";

const VOICE_PROFILE = {
  swordsman: { pitch: 0.72, rate: 1.28, female: false, f0: 112, f1: 580, f2: 1180 },
  striker:   { pitch: 1.02, rate: 1.32, female: false, f0: 162, f1: 680, f2: 1380 },
  ranger:    { pitch: 0.88, rate: 1.22, female: false, f0: 136, f1: 620, f2: 1290 },
  mage:      { pitch: 1.38, rate: 1.22, female: true,  f0: 285, f1: 820, f2: 1940 },
};

const SKILL_LINES = {
  // 狂战士 (狱血魔神)
  upper:         ["上挑！", "挑飞！"],
  swd_rush:      ["十字斩！", "血气十字！"],
  slam:          ["崩山击！", "给我碎吧，崩山击！"],
  swd_sweep:     ["怒气爆发！", "感受怒火吧！"],
  swd_stabs:     ["嗜血狂斩！", "双刀连斩！"],
  dash3:         ["崩山裂地斩！", "碾碎他们！"],
  fire_wave:     ["血气之刃！", "血刃斩！"],
  swd_blaze:     ["鲜血暴掠！", "血焰爆裂！"],
  swd_icicle:    ["寒血地裂！"],
  swd_frost:     ["极冰血斩！"],
  swd_bloodmoon: ["血之狂暴！", "鲜血沸腾吧！"],
  swd_phantom:   ["嗜魂之手！", "抓碎你！"],
  whirl:         ["嗜魂封魔斩！", "全都过来吧！"],
  blood_oath:    ["暴走！", "鲜血燃烧吧，暴走！"],
  stone_skin:    ["血气唤醒！"],
  thorn_burst:   ["怒气地刺！"],
  shadow_step:   ["血影瞬袭！"],
  summon_bones:  ["血魔降临！"],
  awaken:        ["血气沸腾，魔狱血刹！", "感受狱血魔神的怒火，魔狱血刹！"],
  // 雷鸣拳皇
  str_upper:     ["升龙！", "升龙勾拳！"],
  str_dive:      ["天雷坠！"],
  str_inch:      ["崩雷寸拳！", "破！"],
  str_ram:       ["撼山撞！"],
  str_kick:      ["旋风飞踢！"],
  str_bolt:      ["雷光波动拳！"],
  str_awaken:    ["雷霆万钧，雷鸣极意！"],
  // 绯影枪侠
  rng_lift:      ["挑空弹！"],
  rng_rapid:     ["连珠速射！"],
  rng_pierce:    ["穿甲连射！", "锁定目标！"],
  rng_wild:      ["移动乱射！", "弹雨倾泻！"],
  rng_fan:       ["炽炎弹幕！"],
  rng_awaken:    ["死亡左轮，全弹发射！"],
  // 星辉魔女
  mag_ice_spike: ["冰刺突起！", "冻结吧！"],
  mag_missiles:  ["追星弹！"],
  mag_fireball:  ["烈焰火球！"],
  mag_frost_ring:["极寒冰环！"],
  mag_blizzard:  ["暴风雪降临！"],
  mag_singularity:["虚空奇点！"],
  mag_meteor:    ["星辰陨落，毁灭吧！"],
};

const COMBO_KIAI = {
  swordsman: ["斩！", "哈！", "喝！"],
  striker:   ["喝！", "哈！", "破！"],
  ranger:    ["哼！", "中！", "收尾！"],
  mage:      ["去吧！", "星光！", "绽放吧！"],
};

const FEMALE_HINTS = /ting|mei|sinji|xiaoxiao|xiaoyi|huihui|yaoyao|female|女|美|婷/i;
const MALE_HINTS = /yunjian|yunxi|yunyang|kangkang|male|男|刚|建/i;

class VoiceEngine {
  constructor() {
    this.unlocked = false;
    this.muted = false;
    this.lastSkillAt = 0;
    this.lastKiaiAt = 0;
    this.lineIdx = 0;
    this.cachedVoices = [];
  }

  unlock() {
    if (this.unlocked) return;
    this.unlocked = true;
    const ss = typeof window !== "undefined" ? window.speechSynthesis : null;
    if (!ss) return;
    try {
      this.cachedVoices = ss.getVoices?.() || [];
      if (typeof ss.addEventListener === "function") {
        ss.addEventListener("voiceschanged", () => {
          try { this.cachedVoices = ss.getVoices?.() || []; } catch {}
        });
      }
      // Silent primer utterance unlocks iOS/Android Safari speechSynthesis inside user gesture
      if (typeof SpeechSynthesisUtterance === "function") {
        const u = new SpeechSynthesisUtterance("");
        u.volume = 0;
        ss.speak(u);
      }
    } catch {}
  }

  _pickVoice(female) {
    const ss = typeof window !== "undefined" ? window.speechSynthesis : null;
    if (!ss) return null;
    const list = this.cachedVoices.length ? this.cachedVoices : (ss.getVoices?.() || []);
    const zh = list.filter((v) => /^zh/i.test(v.lang || ""));
    if (!zh.length) return null;
    const zhCN = zh.filter((v) => /zh[-_]?cn/i.test(v.lang || ""));
    const pool = zhCN.length ? zhCN : zh;
    const match = pool.find((v) => (female ? FEMALE_HINTS.test(v.name) : MALE_HINTS.test(v.name)));
    return match || pool[0];
  }

  _formantShout(ctx, out, classId, urgent) {
    if (!ctx || settings.voiceVol <= 0 || this.muted) return;
    const prof = VOICE_PROFILE[classId] || VOICE_PROFILE.swordsman;
    const vol = (urgent ? 0.14 : 0.08) * settings.voiceVol;
    const dur = urgent ? 0.28 : 0.14;
    const t = ctx.currentTime;
    try {
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(prof.f0 * (urgent ? 1.18 : 1.05), t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(55, prof.f0 * (urgent ? 0.78 : 0.9)), t + dur);

      const f1 = ctx.createBiquadFilter();
      f1.type = "bandpass";
      f1.frequency.setValueAtTime(prof.f1, t);
      f1.Q.value = 4.2;

      const f2 = ctx.createBiquadFilter();
      f2.type = "bandpass";
      f2.frequency.setValueAtTime(prof.f2, t);
      f2.Q.value = 5.0;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);

      osc.connect(f1); osc.connect(f2);
      f1.connect(g); f2.connect(g);
      g.connect(out || ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch {}
  }

  speakLine(text, classId, { urgent = false, audioCtx = null, audioOut = null } = {}) {
    if (!text || this.muted || (settings.voiceVol ?? 1) <= 0) return false;
    const prof = VOICE_PROFILE[classId] || VOICE_PROFILE.swordsman;
    if (audioCtx && urgent) this._formantShout(audioCtx, audioOut, classId, true);

    const ss = typeof window !== "undefined" ? window.speechSynthesis : null;
    if (!ss || typeof SpeechSynthesisUtterance !== "function") return false;
    try {
      if (urgent || ss.speaking || ss.pending) ss.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "zh-CN";
      const v = this._pickVoice(prof.female);
      if (v) u.voice = v;
      u.pitch = Math.max(0.4, Math.min(2, prof.pitch + (urgent ? 0.06 : 0)));
      u.rate = Math.max(0.7, Math.min(2, prof.rate * (urgent ? 0.94 : 1)));
      u.volume = Math.max(0, Math.min(1, settings.voiceVol ?? 1));
      ss.speak(u);
      return true;
    } catch {
      return false;
    }
  }

  playSkill(classId, skillId, { isAwaken = false, audioCtx = null, audioOut = null } = {}) {
    const now = performance.now ? performance.now() : Date.now();
    if (!isAwaken && now - this.lastSkillAt < 340) return null;
    this.lastSkillAt = now;
    const lines = SKILL_LINES[skillId];
    const line = lines?.length
      ? lines[(this.lineIdx++) % lines.length]
      : SKILLS[skillId]?.name ? `${SKILLS[skillId].name}！` : null;
    if (!line) return null;
    this.speakLine(line, classId, { urgent: isAwaken, audioCtx, audioOut });
    return line;
  }

  playComboFinisher(classId) {
    const now = performance.now ? performance.now() : Date.now();
    if (now - this.lastKiaiAt < 3200 || now - this.lastSkillAt < 1100) return null;
    this.lastKiaiAt = now;
    const lines = COMBO_KIAI[classId] || COMBO_KIAI.swordsman;
    const line = lines[(this.lineIdx++) % lines.length];
    this.speakLine(line, classId, { urgent: false });
    return line;
  }

  playPerfectBackstep(classId) {
    const now = performance.now ? performance.now() : Date.now();
    if (now - this.lastKiaiAt < 1800) return null;
    this.lastKiaiAt = now;
    const line = classId === "swordsman" ? "太慢了！" : classId === "mage" ? "星辉闪烁！" : "看穿了！";
    this.speakLine(line, classId, { urgent: false });
    return line;
  }
}

export const voice = new VoiceEngine();
