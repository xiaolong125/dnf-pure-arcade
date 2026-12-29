import { CHAINS, CLASSES } from "./data/classes.js";
import { EQUIP_SLOTS, WEAPONS } from "./data/items.js";
import { ENCHANT_CARDS, TITLE_MAP } from "./data/progression.js";
import { ACTIONS } from "./data/skills.js";
import { FORGE_ATK, canEquip, level } from "./progress.js";
import { game } from "./state.js";

const NO_MODS = {
  hp: 0, back: 0, air: 0, lowHp: 0, killMp: 0, thorns: 0, mpCost: 0, weaponCd: 0, dodgeCd: 0, gold: 0, skillDmg: 0,
  crit: 0, dmgReduce: 0, awakenDmg: 0, awakenMpSave: 0, allCd: 0, moveSpd: 0, mpRegen: 0,
};

// The skill an item gives this class
export const itemSkill = (item, classId) => item.skills?.[classId] || item.skill;

export function computeStats(classId, loadout, p) {
  const forged = p?.forged || {};
  const sp = p?.sp || {};
  const lv = level(p) - 1;
  const cls = CLASSES[classId], mods = { ...NO_MODS };
  for (const slot in EQUIP_SLOTS) {
    const item = EQUIP_SLOTS[slot].items[loadout[slot]];
    for (const k in item?.mods) mods[k] += item.mods[k];
  }
  mods.skillDmg += lv * 0.025;

  // SP Skill Tree EX passives
  mods.crit += (sp.crit_mastery || 0) * 0.03;
  mods.skillDmg += (sp.skill_mastery || 0) * 0.06;
  mods.awakenDmg += (sp.awaken_mastery || 0) * 0.10;
  mods.awakenMpSave += (sp.awaken_mastery || 0) * 0.04;
  mods.allCd += (sp.haste_mastery || 0) * 0.03;
  mods.moveSpd += (sp.haste_mastery || 0) * 0.02;
  mods.hp += (sp.vitality || 0) * 0.06;
  mods.dmgReduce += (sp.vitality || 0) * 0.03;
  mods.mpRegen += (sp.mana_flow || 0) * 0.15;

  // Equipped Overhead Title bonuses
  const title = p?.title ? TITLE_MAP[p.title] : null;
  let titleAtk = 0, titleHpFlat = 0;
  if (title?.mods) {
    titleAtk = title.mods.atk || 0;
    titleHpFlat = title.mods.hpFlat || 0;
    for (const k of ["crit", "skillDmg", "dmgReduce", "gold"]) {
      if (title.mods[k]) mods[k] += title.mods[k];
    }
  }

  const weapon = WEAPONS[loadout.weapon];
  const enchant = ENCHANT_CARDS[p?.enchants?.[loadout.weapon]] || null;
  return {
    mods,
    enchant,
    vfxColor: weapon.vfxColor || null,
    maxHp: Math.round((cls.hp + lv * 14 + titleHpFlat) * (1 + mods.hp)),
    maxMp: cls.mp + lv * 6 + (sp.mana_flow || 0) * 12,
    atk: cls.atk + weapon.atk + FORGE_ATK * (forged[loadout.weapon] || 0) + lv + titleAtk,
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
  const isAwaken = h.slots?.awaken === id;
  const save = (h.mods.mpCost || 0) + (isAwaken ? (h.mods.awakenMpSave || 0) : 0);
  return Math.round(ACTIONS[id].mp * Math.max(0.35, 1 - save));
}
export function skillCooldown(h, slot) {
  const gear = slot === "weapon2" ? "weapon" : slot;
  const cdRed = (gear === "weapon" ? (h.mods.weaponCd || 0) : 0) + (h.mods.allCd || 0);
  return ACTIONS[h.slots[slot]].cd * Math.max(0.45, 1 - cdRed);
}
