// DNF-style equipment drop rolls, collection tracking, extra-bag storage & Boss rarity curve.
import { CLASSES } from "./data/classes.js";
import { EQUIP_SLOTS, RARITY } from "./data/items.js";
import { addToBag } from "./progress.js";

const DUP_GOLD = { common: 120, rare: 260, epic: 600 };

// Authentic DNF Boss Epic drop rates by difficulty (Normal is genuinely rare; Hell Mode stays high-value!)
export const BOSS_EPIC_CHANCE = {
  normal: 0.12,
  expert: 0.22,
  master: 0.38,
  abyss: 0.58,
};
export const BOSS_EPIC_PITY = 5;

export function starterItems(classId) {
  const lo = CLASSES[classId].loadout;
  return [lo.weapon, lo.relic].filter(Boolean);
}

export function allClassItems(classId) {
  const out = [];
  for (const [slot, def] of Object.entries(EQUIP_SLOTS)) {
    for (const [id, item] of Object.entries(def.items)) {
      if (!item.classId || item.classId === classId) out.push({ slot, id, item });
    }
  }
  return out;
}

export function classEpicWeapon(classId, owned = null) {
  const epics = allClassItems(classId).filter((x) => x.slot === "weapon" && x.item.rarity === "epic");
  if (owned) {
    const fresh = epics.find((x) => !owned.has(x.id));
    if (fresh) return fresh;
  }
  return epics[0] || null;
}

export function isUnlocked(p, id) {
  if (!id || !p?.lootMode) return true;
  return Array.isArray(p.unlocked) && p.unlocked.includes(id);
}

export function collectionStats(classId, p) {
  const all = allClassItems(classId);
  const owned = new Set(p?.unlocked || starterItems(classId));
  const count = all.filter((x) => owned.has(x.id)).length;
  return { count, total: all.length };
}

function pick(list) {
  return list.length ? list[Math.floor(Math.random() * list.length)] : null;
}

function pickWeightedNonEpic(pool, commonWeight = 0.68) {
  const commons = pool.filter((x) => x.item.rarity === "common");
  const rares = pool.filter((x) => x.item.rarity === "rare");
  if (commons.length && rares.length) {
    return pick(Math.random() < commonWeight ? commons : rares);
  }
  return pick(pool);
}

// source: "mob" | "elite" | "chest" | "boss"
export function rollLoot(source, classId, p) {
  const owned = new Set(p?.unlocked || starterItems(classId));
  if (source === "boss") return classEpicWeapon(classId, owned);

  if (source === "elite") {
    const pity = p?.lootPity || 0;
    const hit = pity >= 2 || Math.random() < 0.25;
    if (p) p.lootPity = hit ? 0 : pity + 1;
    if (!hit) return null;
    const pool = allClassItems(classId).filter((x) => (x.slot === "relic" || x.slot === "ring") && x.item.rarity !== "epic");
    return pickWeightedNonEpic(pool, 0.55);
  }

  if (source === "chest") {
    const pool = allClassItems(classId).filter((x) => x.item.rarity !== "epic");
    return pickWeightedNonEpic(pool, 0.6);
  }

  // Regular mob: 5% drop chance (authentic white/blue drops for collecting & disassembling)
  if (Math.random() >= 0.05) return null;
  const pool = allClassItems(classId).filter((x) => x.item.rarity !== "epic");
  return pickWeightedNonEpic(pool, 0.72);
}

// Boss Clear drop roll: difficulty-scaled Epic rate (12% Normal -> 58% Abyss) with 5-clear soft pity
export function rollBossClearDrop(classId, p, { roll = Math.random() } = {}) {
  const owned = new Set(p?.unlocked || starterItems(classId));
  const diffId = p?.difficulty || "normal";
  const chance = BOSS_EPIC_CHANCE[diffId] ?? BOSS_EPIC_CHANCE.normal;
  const pity = p?.epicPity || 0;
  const hitEpic = pity >= BOSS_EPIC_PITY || roll < chance;
  if (hitEpic) {
    if (p) p.epicPity = 0;
    const epics = allClassItems(classId).filter((x) => x.item.rarity === "epic");
    const fresh = epics.filter((x) => !owned.has(x.id));
    return { isEpic: true, drop: pick(fresh.length ? fresh : epics) };
  }
  if (p) p.epicPity = pity + 1;
  const pool = allClassItems(classId).filter((x) => x.item.rarity !== "epic");
  return { isEpic: false, drop: pickWeightedNonEpic(pool, 0.5) };
}

export function findLootItem(id) {
  for (const [slot, def] of Object.entries(EQUIP_SLOTS)) {
    if (Object.hasOwn(def.items, id)) return { slot, id, item: def.items[id] };
  }
  return null;
}

export function collectLoot(p, itemId, { toBag = false } = {}) {
  const found = findLootItem(itemId);
  if (!found || !p) return null;
  if (!Array.isArray(p.unlocked)) p.unlocked = [];
  const isNew = !p.unlocked.includes(itemId);
  if (isNew) {
    p.unlocked.push(itemId);
    return { isNew: true, storedInBag: false, ...found, bonusGold: 0, rarity: RARITY[found.item.rarity] };
  }
  if (toBag && addToBag(p, itemId)) {
    return { isNew: false, storedInBag: true, ...found, bonusGold: 0, rarity: RARITY[found.item.rarity] };
  }
  const bonusGold = DUP_GOLD[found.item.rarity] || 120;
  p.gold += bonusGold;
  return { isNew: false, storedInBag: false, ...found, bonusGold, rarity: RARITY[found.item.rarity] };
}
