// Pure DNF character progression: automatic EXP leveling, Gold currency, and Kiri-style +12 weapon reinforcement.
import { CLASSES } from "./data/classes.js";
import { DIFFICULTIES } from "./data/difficulty.js";
import { EQUIP_SLOTS } from "./data/items.js";
import { allClassItems, starterItems } from "./loot.js";

export const MAX_LEVEL = 60;
export const MAX_FORGE = 12;
export const FORGE_ATK = 2;
export const START_TOKENS = 3;
export const MAX_TOKENS = 5;
export const MAX_POTS = 5;
export const START_POTS = 3;

export function newProgress(classId) {
  return {
    gold: 0,
    exp: 0,
    level: 1,
    forged: {}, // weapon id -> reinforcement level (+1..+12)
    loadout: { ...CLASSES[classId].loadout },
    clears: 0,
    difficulty: "normal",
    unlocked: starterItems(classId),
    lootMode: false, // false = all gear open for free play; true = DNF drop-to-unlock mode
    lootPity: 0,
    hints: [],
    claimedQuests: [],
    stats: { kills: 0, bestCombo: 0, boss1Kills: 0, boss2Kills: 0, masterClears: 0 },
  };
}

export const level = (p) => Math.max(1, Math.min(MAX_LEVEL, p?.level || 1));
export const expNeeded = (lv) => Math.round(120 * Math.pow(1.22, Math.max(0, lv - 1)));

export function gainExp(p, amount) {
  if (!p || amount <= 0) return { leveledUp: false, gained: 0, level: level(p) };
  p.exp += Math.round(amount);
  let gained = 0;
  while (p.level < MAX_LEVEL && p.exp >= expNeeded(p.level)) {
    p.exp -= expNeeded(p.level);
    p.level += 1;
    gained += 1;
  }
  if (p.level >= MAX_LEVEL) p.exp = 0;
  return { leveledUp: gained > 0, gained, level: p.level };
}

export const forgeCost = (p, id) => Math.round(300 * Math.pow(1.38, p.forged[id] || 0));

export function buyForge(classId, p, id) {
  if (id === null || !canEquip(classId, "weapon", id)) return false;
  const cost = forgeCost(p, id), now = p.forged[id] || 0;
  if (now >= MAX_FORGE || p.gold < cost) return false;
  p.gold -= cost;
  p.forged[id] = now + 1;
  return true;
}

export function canEquip(classId, slot, id) {
  if (id === null) return slot === "armor" || slot === "ring";
  const items = EQUIP_SLOTS[slot].items;
  return Object.hasOwn(items, id) && (!items[id].classId || items[id].classId === classId);
}

export function sanitizeProgress(classId, raw) {
  const p = newProgress(classId);
  if (!raw || typeof raw !== "object") return p;
  const int = (v, max, min = 0) => (Number.isFinite(v) ? Math.max(min, Math.min(max, Math.floor(v))) : min);
  p.gold = int(raw.gold, 1e9);
  p.level = int(raw.level, MAX_LEVEL, 1);
  p.exp = int(raw.exp, expNeeded(p.level) - 1);
  p.clears = int(raw.clears, 1e6);
  for (const id in raw.forged) {
    const n = canEquip(classId, "weapon", id) ? int(raw.forged[id], MAX_FORGE) : 0;
    if (n) p.forged[id] = n;
  }
  for (const slot in p.loadout) {
    const id = raw.loadout?.[slot];
    if (id !== undefined && canEquip(classId, slot, id)) p.loadout[slot] = id;
  }
  const validIds = new Set(allClassItems(classId).map((x) => x.id));
  const rawUnlocked = Array.isArray(raw.unlocked) ? raw.unlocked.filter((id) => typeof id === "string" && validIds.has(id)) : [];
  p.unlocked = [...new Set([...starterItems(classId), ...rawUnlocked])];
  p.lootMode = !!raw.lootMode;
  p.lootPity = int(raw.lootPity, 10);
  if (typeof raw.difficulty === "string" && Object.hasOwn(DIFFICULTIES, raw.difficulty)) p.difficulty = raw.difficulty;
  if (Array.isArray(raw.hints)) p.hints = [...new Set(raw.hints.filter((x) => typeof x === "string"))];
  if (Array.isArray(raw.claimedQuests)) p.claimedQuests = [...new Set(raw.claimedQuests.filter((x) => typeof x === "string"))];
  if (raw.stats && typeof raw.stats === "object") {
    p.stats = {
      kills: int(raw.stats.kills, 1e7),
      bestCombo: int(raw.stats.bestCombo, 9999),
      boss1Kills: int(raw.stats.boss1Kills, 1e5),
      boss2Kills: int(raw.stats.boss2Kills, 1e5),
      masterClears: int(raw.stats.masterClears, 1e5),
    };
  }
  return p;
}
