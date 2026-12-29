// DNF-style equipment drop rolls, collection tracking, and duplicate-to-gold conversion.
import { CLASSES } from "./data/classes.js";
import { EQUIP_SLOTS, RARITY } from "./data/items.js";

const DUP_GOLD = { common: 120, rare: 260, epic: 600 };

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

// source: "mob" | "elite" | "chest" | "boss"
export function rollLoot(source, classId, p) {
  const owned = new Set(p?.unlocked || starterItems(classId));
  if (source === "boss") return classEpicWeapon(classId, owned);

  if (source === "elite") {
    const pity = p?.lootPity || 0;
    const hit = pity >= 2 || Math.random() < 0.5;
    if (p) p.lootPity = hit ? 0 : pity + 1;
    if (!hit) return null;
    const pool = allClassItems(classId).filter((x) => (x.slot === "relic" || x.slot === "ring") && x.item.rarity !== "epic");
    const fresh = pool.filter((x) => !owned.has(x.id));
    return pick(fresh.length ? fresh : pool);
  }

  if (source === "chest") {
    const pool = allClassItems(classId).filter((x) => x.item.rarity !== "epic");
    const fresh = pool.filter((x) => !owned.has(x.id));
    return pick(fresh.length ? fresh : pool);
  }

  // Regular mob: 14% drop chance, prefers uncollected non-epic items
  if (Math.random() >= 0.14) return null;
  const pool = allClassItems(classId).filter((x) => x.item.rarity !== "epic");
  const fresh = pool.filter((x) => !owned.has(x.id));
  return pick(fresh.length ? fresh : pool);
}

export function findLootItem(id) {
  for (const [slot, def] of Object.entries(EQUIP_SLOTS)) {
    if (Object.hasOwn(def.items, id)) return { slot, id, item: def.items[id] };
  }
  return null;
}

export function collectLoot(p, itemId) {
  const found = findLootItem(itemId);
  if (!found || !p) return null;
  if (!Array.isArray(p.unlocked)) p.unlocked = [];
  const isNew = !p.unlocked.includes(itemId);
  if (isNew) {
    p.unlocked.push(itemId);
    return { isNew: true, ...found, bonusGold: 0, rarity: RARITY[found.item.rarity] };
  }
  const bonusGold = DUP_GOLD[found.item.rarity] || 120;
  p.gold += bonusGold;
  return { isNew: false, ...found, bonusGold, rarity: RARITY[found.item.rarity] };
}
