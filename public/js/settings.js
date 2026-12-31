// Lightweight persistent user preferences (volumes, screen shake, mobile Z-axis combat assist).
const SETTINGS_KEY = "dnf-pure-arcade-settings";

const DEFAULT_SCHEME = typeof location !== "undefined" && location?.protocol?.startsWith("http") ? "dnf" : "wasd";

const DEFAULTS = {
  bgmVol: 1,
  sfxVol: 1,
  voiceVol: 1,
  shake: true,
  postFx: true,
  zAssist: "auto", // "auto" (enabled on touch) | "on" | "off"
  keyScheme: DEFAULT_SCHEME, // "dnf" (Arrow keys + X/C/Space + ASDFGH/QWERTY) | "wasd" (WASD + JKUIOL)
};

function loadSettings() {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "null");
    if (!raw || typeof raw !== "object") return { ...DEFAULTS };
    return {
      bgmVol: typeof raw.bgmVol === "number" && Number.isFinite(raw.bgmVol) ? Math.max(0, Math.min(1, raw.bgmVol)) : 1,
      sfxVol: typeof raw.sfxVol === "number" && Number.isFinite(raw.sfxVol) ? Math.max(0, Math.min(1, raw.sfxVol)) : 1,
      voiceVol: typeof raw.voiceVol === "number" && Number.isFinite(raw.voiceVol) ? Math.max(0, Math.min(1, raw.voiceVol)) : 1,
      shake: raw.shake !== false,
      postFx: raw.postFx !== false,
      zAssist: ["auto", "on", "off"].includes(raw.zAssist) ? raw.zAssist : "auto",
      keyScheme: ["dnf", "wasd"].includes(raw.keyScheme) ? raw.keyScheme : DEFAULT_SCHEME,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export const settings = loadSettings();

export function saveSettings() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch {}
}
