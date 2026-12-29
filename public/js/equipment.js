import { CHAINS, CLASSES } from "./data/classes.js";
import { EQUIP_SLOTS, WEAPONS } from "./data/items.js";
import { ACTIONS } from "./data/skills.js";
import { FORGE_ATK, canEquip, level } from "./progress.js";
import { game } from "./state.js";

const NO_MODS = { hp: 0, back: 0, air: 0, lowHp: 0, killMp: 0, thorns: 0, mpCost: 0, weaponCd: 0, dodgeCd: 0, gold: 0, skillDmg: 0 };

// The skill an item gives this class
export const itemSkill = (item, classId) => item.skills?.[classId] || item.skill;

export function computeStats(classId, loadout, p) {
  const forged = p?.forged || {};
  const lv = level(p) - 1;
  const cls = CLASSES[classId], mods = { ...NO_MODS };
  for (const slot in EQUIP_SLOTS) {
    const item = EQUIP_SLOTS[slot].items[loadout[slot]];
    for (const k in item?.mods) mods[k] += item.mods[k];
  }
  mods.skillDmg += lv * 0.025;
  const weapon = WEAPONS[loadout.weapon];
  return {
    mods,
    maxHp: Math.round((cls.hp + lv * 14) * (1 + mods.hp)),
    maxMp: cls.mp + lv * 6,
    atk: cls.atk + weapon.atk + FORGE_ATK * (forged[loadout.weapon] || 0) + lv,
    pillars: 5 + (weapon.extraPillars || 0),
    slots: { ...cls.slots, weapon: weapon.skill, weapon2: weapon.skill2, relic: itemSkill(EQUIP_SLOTS.relic.items[loadout.relic], classId) },
  };
}

export function applyLoadout(h) {
  const ratio = h.maxHp > 0 ? h.hp / h.maxHp : 1;
  Object.assign(h, computeStats(h.classId, h.loadout, game.progress));
  h.hp = Math.min(h.maxHp, h.maxHp * ratio);
  h.lagHp = h.hp;
  h.mp = Math.min(h.maxMp, h.mp);
  for (const id of Object.values(h.slots)) h.cds[id] ??= 0;
}

export function equip(h, slot, id) {
  if (!canEquip(h.classId, slot, id)) return false;
  h.loadout[slot] = id;
  applyLoadout(h);
  return true;
}

const NO_HASTE = { move: 0, fire: 0 }, HASTE = { move: 0.15, fire: 0.2 };
export const hasteOf = (h) => (h.buffs.haste > 0 ? WEAPONS[h.loadout.weapon].haste || HASTE : NO_HASTE);

export const LINK_WINDOW = 1.5;
export function activeSlot(h, slot) {
  const next = CHAINS[slot], id = h.slots[next];
  return next && h.links[slot] > 0 && h.cds[id] <= 0 && h.mp >= skillCost(h, id) ? next : slot;
}

export function skillCost(h, id) {
  return Math.round(ACTIONS[id].mp * (1 - h.mods.mpCost));
}
export function skillCooldown(h, slot) {
  const gear = slot === "weapon2" ? "weapon" : slot;
  return ACTIONS[h.slots[slot]].cd * (gear === "weapon" ? 1 - h.mods.weaponCd : 1);
}
