// Equipment. `mods` keys match NO_MODS in equipment.js; fractions are bonuses (0.15 = +15%).

export const RARITY = {
  common: { name: "普通", color: "#c9c2d6" },
  rare: { name: "稀有", color: "#58b8ff" },
  epic: { name: "史诗", color: "#ffcf40" },
};

// Authentic DNF Equipment Sets (2pc transformative combat proc + 3pc synergy)
export const SETS = {
  blood_demon: {
    id: "blood_demon",
    name: "血狱魔神套",
    color: "#ff4757",
    bonus2: "2件：暴击触发【血狱爆裂】范围灼烧爆伤 (CD 1.8s)",
    bonus3: "3件：全伤害 +12%，暴击额外回复 3% 生命",
  },
  thunder_sky: {
    id: "thunder_sky",
    name: "天雷逐空套",
    color: "#ffd347",
    bonus2: "2件：每第 5 次命中降下【天雷追击】范围落雷",
    bonus3: "3件：移速 +10%，浮空与背击伤害额外 +15%",
  },
  astral_arcane: {
    id: "astral_arcane",
    name: "星辉奥术套",
    color: "#7ee8ff",
    bonus2: "2件：完美后跳或施放遗物技触发【奥术超载】(重置一技CD +15MP)",
    bonus3: "3件：全技能冷却 -12%，技能伤害额外 +12%",
  },
};

// `skill` is the first U press, `skill2` is the second U press within the chain window
export const WEAPONS = {
  // 绯刃剑豪 (瞬影连斩流)
  rusty_greatsword: { name: "锈铁阔剑", rarity: "common", classId: "swordsman", atk: 0, vfxColor: "#ff3864", skill: "slam", skill2: "swd_sweep", desc: "剑豪标配大剑：陨月跃斩突进接绯刃乱舞，两招均可破霸体且无缝连招" },
  gale_rapier: { name: "疾风细剑", rarity: "rare", set: "thunder_sky", classId: "swordsman", atk: -2, vfxColor: "#7ef0a6", skill: "swd_stabs", skill2: "dash3", desc: "嗜血狂斩起手接瞬影三连斩残影突进" },
  crimson_sword: { name: "赤炎魔剑", rarity: "epic", set: "blood_demon", classId: "swordsman", atk: 5, vfxColor: "#ff2450", skill: "fire_wave", skill2: "swd_blaze", extraPillars: 2, desc: "绯刃剑气接鲜血暴掠，终焉·绯月剑域额外召出 2 道剑柱" },
  frost_greatsword: { name: "霜寒巨剑", rarity: "rare", set: "astral_arcane", classId: "swordsman", atk: -1, vfxColor: "#58d5ff", skill: "swd_icicle", skill2: "swd_frost", desc: "寒血地裂接极冰血斩，附带减速 4 秒" },
  blood_katana: { name: "噬血妖刀", rarity: "epic", set: "blood_demon", classId: "swordsman", atk: 5, vfxColor: "#ff2e63", skill: "swd_bloodmoon", skill2: "swd_phantom", mods: { killMp: 4 }, desc: "血之狂暴接嗜魂之手，击杀回复 4 点蓝" },
  // 雷鸣拳皇
  brass_gauntlets: { name: "黄铜重拳套", rarity: "common", classId: "striker", atk: 0, vfxColor: "#ffb84d", skill: "str_inch", skill2: "str_ram", desc: "刚猛破防的霸体寸拳与撼山撞" },
  cyclone_greaves: { name: "疾风战胫", rarity: "rare", set: "thunder_sky", classId: "striker", atk: -1, vfxColor: "#5eead4", skill: "str_kick", skill2: "str_moon", desc: "高速腾空连环飞踢穿怪" },
  thunder_gloves: { name: "雷帝破极拳套", rarity: "epic", set: "thunder_sky", classId: "striker", atk: 5, vfxColor: "#ffe047", skill: "str_bolt", skill2: "str_orb", extraPillars: 2, desc: "觉醒额外召出 2 道雷柱" },
  gale_claws: { name: "裂风铁爪", rarity: "rare", set: "thunder_sky", classId: "striker", atk: -1, vfxColor: "#a7f3d0", skill: "str_rend", skill2: "str_claws", mods: { back: 0.1 }, desc: "背击伤害 +10%" },
  dragon_gauntlets: { name: "龙骨拳套", rarity: "epic", set: "blood_demon", classId: "striker", atk: 5, vfxColor: "#ff7836", skill: "str_burst", skill2: "str_vein", mods: { air: 0.1 }, desc: "对浮空敌人伤害 +10%" },
  // 绯影枪侠
  twin_revolvers: { name: "银管双轮", rarity: "common", classId: "ranger", atk: 0, vfxColor: "#ffd347", skill: "rng_pierce", skill2: "rng_backstep", desc: "穿甲狙击接后撤连射" },
  wild_pistols: { name: "绯影连发枪", rarity: "rare", set: "thunder_sky", classId: "ranger", atk: -1, vfxColor: "#ff6b9e", skill: "rng_wild", skill2: "rng_ring", desc: "霸体移动同时前后倾泻弹幕" },
  crimson_revolver: { name: "死亡左轮", rarity: "epic", set: "blood_demon", classId: "ranger", atk: 5, vfxColor: "#ff4757", skill: "rng_fan", skill2: "rng_molotov", haste: { move: 0.25, fire: 0.35 }, desc: "炽炎灼烧弹幕，觉醒后的加速更强" },
  sawn_shotgun: { name: "短管霰弹枪", rarity: "rare", set: "astral_arcane", classId: "ranger", atk: -1, vfxColor: "#ff9b42", skill: "rng_shotgun", skill2: "rng_slug", desc: "离得越近越疼，专门轰退逼近的敌人" },
  thunder_cannon: { name: "雷鸣重炮", rarity: "epic", set: "thunder_sky", classId: "ranger", atk: 5, vfxColor: "#64d8ff", skill: "rng_mortar", skill2: "rng_cannon", desc: "两个技能都是范围爆炸" },
  // 星辉魔女
  apprentice_staff: { name: "学徒法杖", rarity: "common", classId: "mage", atk: 0, vfxColor: "#b48cff", skill: "mag_fireball", skill2: "mag_ray", desc: "一招打一群，一招打一线，攻守均衡" },
  frost_staff: { name: "霜晶法杖", rarity: "rare", set: "astral_arcane", classId: "mage", atk: -1, vfxColor: "#7ee8ff", skill: "mag_frost_ring", skill2: "mag_blizzard", desc: "冻结贴身的敌人，用暴风雪封住去路" },
  ember_wand: { name: "焰心魔杖", rarity: "rare", set: "blood_demon", classId: "mage", atk: -1, vfxColor: "#ff7836", skill: "mag_tornado", skill2: "mag_flame_pillars", desc: "两个技能都附带灼烧" },
  thunder_grimoire: { name: "雷枢魔典", rarity: "epic", set: "thunder_sky", classId: "mage", atk: 5, vfxColor: "#ffe275", skill: "mag_chain_lightning", skill2: "mag_lance", extraPillars: 2, desc: "觉醒多召 2 颗陨星" },
  void_orb: { name: "虚空星核", rarity: "epic", set: "astral_arcane", classId: "mage", atk: 5, vfxColor: "#d66bff", skill: "mag_singularity", skill2: "mag_twin_stars", mods: { mpCost: 0.1 }, desc: "技能蓝耗 -10%" },
};

export const RELICS = {
  whirl_axe: { name: "旋风斧印", rarity: "common", skill: "whirl", skills: { striker: "str_quake", ranger: "rng_scatter", mage: "mag_orbit" } },
  bone_horn: { name: "骸骨号角", rarity: "rare", set: "thunder_sky", skill: "summon_bones", skills: { striker: "str_roar", ranger: "rng_bones", mage: "mag_bones" } },
  thorn_seed: { name: "荆棘种子", rarity: "common", set: "blood_demon", skill: "thorn_burst", skills: { striker: "str_fissure", ranger: "rng_thorns", mage: "mag_thorns" } },
  blood_grail: { name: "血誓圣杯", rarity: "rare", set: "blood_demon", skill: "blood_oath", skills: { striker: "str_drain", ranger: "rng_drain", mage: "mag_drain" } },
  shadow_cloak: { name: "暗影披风", rarity: "rare", set: "astral_arcane", skill: "shadow_step", skills: { striker: "str_flash", ranger: "rng_retreat", mage: "mag_blink" } },
  stone_heart: { name: "石像之心", rarity: "common", set: "astral_arcane", skill: "stone_skin", skills: { striker: "str_guard", ranger: "rng_petrify", mage: "mag_ward" } },
};

export const ARMORS = {
  leather_vest: { name: "疾风轻甲", rarity: "common", set: "thunder_sky", mods: { dodgeCd: 0.25 }, desc: "后跳冷却 -25%" },
  knight_plate: { name: "重装骑士甲", rarity: "rare", set: "astral_arcane", mods: { hp: 0.25 }, desc: "生命上限 +25%" },
  mage_robe: { name: "星纹法袍", rarity: "common", set: "astral_arcane", mods: { mpCost: 0.15 }, desc: "技能蓝耗 -15%" },
  thorn_mail: { name: "荆棘重甲", rarity: "rare", set: "blood_demon", mods: { thorns: 1.5 }, desc: "受到近战伤害时，反弹 150%" },
};

export const RINGS = {
  greed_ring: { name: "黄金贪婪戒", rarity: "rare", set: "astral_arcane", mods: { gold: 0.25 }, desc: "获得的金币与经验 +25%" },
  assassin_ring: { name: "刺客之戒", rarity: "rare", set: "thunder_sky", mods: { back: 0.15 }, desc: "背击伤害 +15%" },
  sky_ring: { name: "逐空之戒", rarity: "rare", set: "thunder_sky", mods: { air: 0.2 }, desc: "对浮空敌人伤害 +20%" },
  soul_drinker: { name: "魔泉之戒", rarity: "common", set: "astral_arcane", mods: { killMp: 6 }, desc: "击杀回复 6 点蓝" },
  desperate_ring: { name: "狂战绝境戒", rarity: "epic", set: "blood_demon", mods: { lowHp: 0.25 }, desc: "生命低于 35% 时伤害 +25%" },
  haste_ring: { name: "疾咒之戒", rarity: "common", set: "astral_arcane", mods: { weaponCd: 0.15 }, desc: "武器的两个战技冷却 -15%" },
};

export const EQUIP_SLOTS = {
  weapon: { name: "武器", key: "U", items: WEAPONS },
  relic: { name: "遗物", key: "I", items: RELICS },
  armor: { name: "护甲", items: ARMORS },
  ring: { name: "戒指", items: RINGS },
};
