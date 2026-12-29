// Persistence for DNF Pure Arcade. Independent localStorage key per-class progress.
import { CLASSES } from "./data/classes.js";
import { newProgress, sanitizeProgress } from "./progress.js";
import { game } from "./state.js";

const KEY = "dnf-pure-arcade-save";
export const SAVE_VERSION = 1;
let save = null; // { version, current, chars: { classId: progress } }

const MIGRATIONS = {};

function migrate(raw) {
  let v = raw.version;
  if (!Number.isInteger(v) || v < 1 || v > SAVE_VERSION) throw new Error(`存档版本 ${v} 无法识别`);
  let data = raw;
  while (v < SAVE_VERSION) {
    const step = MIGRATIONS[v];
    if (!step) throw new Error(`存档版本 ${v} 无法迁移`);
    data = step(data);
    v = data.version;
  }
  return data;
}

function parse(text) {
  const raw = JSON.parse(text);
  if (!raw || typeof raw !== "object" || !raw.chars || typeof raw.chars !== "object") throw new Error("不是本游戏的存档");
  const migrated = migrate(raw);
  const chars = {};
  for (const id in CLASSES) if (Object.hasOwn(migrated.chars, id)) chars[id] = sanitizeProgress(id, migrated.chars[id]);
  const current = Object.hasOwn(chars, migrated.current) ? migrated.current : Object.keys(chars)[0];
  if (!current) throw new Error("存档里没有可用角色");
  return { version: SAVE_VERSION, current, chars };
}

function use(next) {
  save = next;
  game.progress = save.chars[save.current];
}
const blank = () => ({ version: SAVE_VERSION, current: "swordsman", chars: { swordsman: newProgress("swordsman") } });

export function loadSave() {
  let text = null;
  try {
    text = localStorage.getItem(KEY);
    use(text ? parse(text) : blank());
  } catch (err) {
    use(blank());
    game.saveNotice = text === null ? "浏览器禁止存储，进度不会保存" : "存档无法读取，已另存备份并重新开始";
    if (text !== null) {
      try { localStorage.setItem(`${KEY}-backup-${Date.now()}`, text); } catch { game.saveBlocked = true; }
    }
    console.warn("Save not loaded:", err);
  }
}

export function writeSave() {
  if (!save) return false;
  if (game.saveBlocked) return false;
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
    return true;
  } catch (err) {
    if (!game.saveNotice) console.warn("Save failed:", err);
    game.saveNotice = "存档失败，进度可能丢失，请导出备份";
    return false;
  }
}

const started = (p) => p.gold > 0 || p.exp > 0 || p.level > 1 || p.clears > 0 || Object.values(p.forged).some((n) => n > 0);
export const currentClassId = () => save?.current || "swordsman";
export const charProgress = (classId) => save?.chars?.[classId] || null;
export const hasCharProgress = (classId) => {
  const p = charProgress(classId);
  return !!p && started(p);
};

export function switchClass(classId) {
  if (!save || !Object.hasOwn(CLASSES, classId)) return false;
  if (!save.chars[classId]) save.chars[classId] = newProgress(classId);
  save.current = classId;
  use(save);
  writeSave();
  return true;
}

export const hasProgress = () => started(game.progress);
export const exportSave = () => JSON.stringify(save, null, 2);

export function exportSaveCode() {
  const json = JSON.stringify(save);
  const bytes = new TextEncoder().encode(json);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return "DNF1:" + btoa(bin);
}

export function importSaveCode(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) throw new Error("存档码为空");
  if (trimmed.startsWith("{")) return importSave(trimmed);
  const payload = trimmed.startsWith("DNF1:") ? trimmed.slice(5) : trimmed;
  const bin = atob(payload);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const json = new TextDecoder().decode(bytes);
  return importSave(json);
}

export function importSave(text) {
  use(parse(text));
  game.saveBlocked = false;
  return writeSave();
}

export function resetCurrent() {
  save.chars[save.current] = newProgress(save.current);
  use(save);
  return writeSave();
}
