// Hand-painted 4x4 DNF Skill Icon Atlas mapping covering 100% of all 4 classes'
// core, grab, basic attack, weapon, and relic skills (5 x 512x512 atlases = 80 bespoke tiles).
export const ICON_ASSET_VER = "20261229f1";

export const SKILL_ICON_ATLASES = [
  "skills_swordsman",
  "skills_striker",
  "skills_ranger",
  "skills_mage",
  "skills_relic",
];

// skillId -> [atlasName, col (0..3), row (0..3)]
export const SKILL_ICON_MAP = {
  // ---- 狂战士 (swordsman)
  upper:             ["skills_swordsman", 0, 0],
  swd_rush:          ["skills_swordsman", 1, 0],
  slam:              ["skills_swordsman", 2, 0],
  swd_sweep:         ["skills_swordsman", 3, 0],
  whirl:             ["skills_swordsman", 0, 1],
  awaken:            ["skills_swordsman", 1, 1],
  grab_swordsman:    ["skills_swordsman", 2, 1],
  swd_phantom:       ["skills_swordsman", 2, 1],
  atk_swordsman:     ["skills_swordsman", 3, 1],
  swd_stabs:         ["skills_swordsman", 0, 2],
  dash3:             ["skills_swordsman", 1, 2],
  fire_wave:         ["skills_swordsman", 2, 2],
  swd_blaze:         ["skills_swordsman", 3, 2],
  swd_icicle:        ["skills_swordsman", 0, 3],
  swd_frost:         ["skills_swordsman", 1, 3],
  swd_bloodmoon:     ["skills_swordsman", 2, 3],
  blood_oath:        ["skills_swordsman", 3, 3],

  // ---- 雷鸣拳皇 (striker)
  str_upper:         ["skills_striker", 0, 0],
  str_dive:          ["skills_striker", 1, 0],
  str_inch:          ["skills_striker", 2, 0],
  str_ram:           ["skills_striker", 3, 0],
  str_quake:         ["skills_striker", 0, 1],
  str_awaken:        ["skills_striker", 1, 1],
  grab_striker:      ["skills_striker", 2, 1],
  atk_striker:       ["skills_striker", 3, 1],
  str_kick:          ["skills_striker", 0, 2],
  str_moon:          ["skills_striker", 1, 2],
  str_bolt:          ["skills_striker", 2, 2],
  str_orb:           ["skills_striker", 3, 2],
  str_rend:          ["skills_striker", 0, 3],
  str_claws:         ["skills_striker", 1, 3],
  str_burst:         ["skills_striker", 2, 3],
  str_vein:          ["skills_striker", 3, 3],

  // ---- 绯影枪侠 (ranger)
  rng_lift:          ["skills_ranger", 0, 0],
  rng_rapid:         ["skills_ranger", 1, 0],
  rng_pierce:        ["skills_ranger", 2, 0],
  rng_backstep:      ["skills_ranger", 3, 0],
  rng_retreat:       ["skills_ranger", 0, 1],
  rng_awaken:        ["skills_ranger", 1, 1],
  grab_ranger:       ["skills_ranger", 2, 1],
  atk_ranger:        ["skills_ranger", 3, 1],
  rng_wild:          ["skills_ranger", 0, 2],
  rng_ring:          ["skills_ranger", 1, 2],
  rng_fan:           ["skills_ranger", 2, 2],
  rng_molotov:       ["skills_ranger", 3, 2],
  rng_shotgun:       ["skills_ranger", 0, 3],
  rng_slug:          ["skills_ranger", 1, 3],
  rng_mortar:        ["skills_ranger", 2, 3],
  rng_cannon:        ["skills_ranger", 3, 3],

  // ---- 星辉魔女 (mage)
  mag_ice_spike:     ["skills_mage", 0, 0],
  mag_missiles:      ["skills_mage", 1, 0],
  mag_fireball:      ["skills_mage", 2, 0],
  mag_ray:           ["skills_mage", 3, 0],
  mag_blink:         ["skills_mage", 0, 1],
  mag_meteor:        ["skills_mage", 1, 1],
  grab_mage:         ["skills_mage", 2, 1],
  atk_mage:          ["skills_mage", 3, 1],
  mag_frost_ring:    ["skills_mage", 0, 2],
  mag_blizzard:      ["skills_mage", 1, 2],
  mag_tornado:       ["skills_mage", 2, 2],
  mag_flame_pillars: ["skills_mage", 3, 2],
  mag_chain_lightning: ["skills_mage", 0, 3],
  mag_lance:         ["skills_mage", 1, 3],
  mag_singularity:   ["skills_mage", 2, 3],
  mag_twin_stars:    ["skills_mage", 3, 3],

  // ---- 全职业遗物技能 (relic)
  summon_bones:      ["skills_relic", 0, 0],
  thorn_burst:       ["skills_relic", 1, 0],
  shadow_step:       ["skills_relic", 2, 0],
  stone_skin:        ["skills_relic", 3, 0],
  str_roar:          ["skills_relic", 0, 1],
  str_fissure:       ["skills_relic", 1, 1],
  str_flash:         ["skills_relic", 2, 1],
  str_guard:         ["skills_relic", 3, 1],
  rng_scatter:       ["skills_relic", 0, 2],
  rng_petrify:       ["skills_relic", 1, 2],
  rng_bones:         ["skills_relic", 2, 2],
  mag_bones:         ["skills_relic", 2, 2],
  rng_thorns:        ["skills_relic", 3, 2],
  mag_thorns:        ["skills_relic", 3, 2],
  mag_orbit:         ["skills_relic", 0, 3],
  mag_ward:          ["skills_relic", 1, 3],
  mag_drain:         ["skills_relic", 2, 3],
  rng_drain:         ["skills_relic", 2, 3],
  str_drain:         ["skills_relic", 3, 3],
};

export function skillIconSpec(skillId, classId = "swordsman", slotKind = null) {
  let key = skillId;
  if (!key || !SKILL_ICON_MAP[key]) {
    if (slotKind === "grab") key = `grab_${classId}`;
    else if (slotKind === "attack") key = `atk_${classId}`;
  }
  const hit = SKILL_ICON_MAP[key];
  if (!hit) return null;
  const [sheet, col, row] = hit;
  return { sheet, col, row };
}

export function skillIconCss(skillId, classId = "swordsman", slotKind = null) {
  const spec = skillIconSpec(skillId, classId, slotKind);
  if (!spec) return "";
  const px = (spec.col * 100 / 3).toFixed(4);
  const py = (spec.row * 100 / 3).toFixed(4);
  return `background-image:url('assets/icons/${spec.sheet}.png?v=${ICON_ASSET_VER}');background-size:400% 400%;background-position:${px}% ${py}%;`;
}
