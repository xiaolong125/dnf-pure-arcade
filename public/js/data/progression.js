// DNF Long-Term Progression: SP Skill Tree (EX Passives), Overhead Glowing Titles & Boss Enchantment Cards.

export const SP_NODES = [
  {
    id: "crit_mastery",
    name: "物理/魔法暴击 EX",
    tag: "暴击",
    maxLv: 5,
    color: "#ffd347",
    perLv: "+3% 暴击率",
    evoLv: 3,
    evoName: "护石 · 暴击斩杀",
    evoDesc: "暴击对 35% 血以下敌人额外造成 +18% 处决伤害并迸发烈焰火花",
    desc: "永久提升普攻与全技能的暴击触发概率",
  },
  {
    id: "skill_mastery",
    name: "战技精通 EX",
    tag: "增伤",
    maxLv: 5,
    color: "#ff785a",
    perLv: "+6% 技能伤害",
    evoLv: 3,
    evoName: "护石 · 裂地余震",
    evoDesc: "释放武器战技时，脚下额外引爆一道 65% 攻击的范围裂地余震波",
    desc: "永久提升所有主动技能、武器变招与遗物技的伤害倍率",
  },
  {
    id: "awaken_mastery",
    name: "觉醒强化 EX",
    tag: "觉醒",
    maxLv: 5,
    color: "#d66bff",
    perLv: "+10% 觉醒伤 · -4% 蓝耗",
    evoLv: 3,
    evoName: "护石 · 终极觉醒",
    evoDesc: "觉醒额外召出 +2 道血柱/雷柱/陨星，并在释放后获得 2.5 秒急速",
    desc: "大幅强化觉醒必杀威力并降低施放魔力消耗",
  },
  {
    id: "haste_mastery",
    name: "迅捷步法 EX",
    tag: "急速",
    maxLv: 5,
    color: "#58d5ff",
    perLv: "-3% 全技能CD · +2% 移速",
    evoLv: 3,
    evoName: "护石 · 残影连闪",
    evoDesc: "后跳与抓取冷却再减 20%，抓取砸地冲击波范围扩大 35%",
    desc: "缩短全部技能冷却并提升行走与冲刺机动性",
  },
  {
    id: "vitality",
    name: "铁壁体魄 EX",
    tag: "生存",
    maxLv: 5,
    color: "#7ef0a6",
    perLv: "+6% 最大生命 · -3% 受伤",
    evoLv: 3,
    evoName: "护石 · 钢铁反震",
    evoDesc: "倒地触发「受身蹲伏」时释放黄金冲击波，震飞周围所有敌人",
    desc: "提升生命上限并直接减免怪物造成的伤害",
  },
  {
    id: "mana_flow",
    name: "冥想涌流 EX",
    tag: "续航",
    maxLv: 5,
    color: "#7ca8ff",
    perLv: "+12 魔力上限 · +15% 回蓝",
    evoLv: 3,
    evoName: "护石 · 魔泉涌动",
    evoDesc: "每次成功抓取或施放遗物技时，立刻额外回复 18 点魔力",
    desc: "扩张魔力池并显著加快战斗中的自然回蓝速度",
  },
];

export const SP_NODE_MAP = Object.fromEntries(SP_NODES.map((n) => [n.id, n]));

function maxForgeOf(p) {
  let m = 0;
  for (const k in p?.forged) m = Math.max(m, p.forged[k] || 0);
  return m;
}

export const TITLES = [
  {
    id: "novice",
    name: "阿拉德冒险家",
    color: "#8fe4ff",
    glow: "#3b82f6",
    unlockText: "初始赠送",
    check: () => true,
    bonusText: "攻击 +1 · 生命 +10",
    mods: { atk: 1, hpFlat: 10 },
  },
  {
    id: "combo_king",
    name: "连招之王",
    color: "#ffd347",
    glow: "#f59e0b",
    unlockText: "单次战斗达成 15 连击",
    check: (p) => (p?.stats?.bestCombo || 0) >= 15,
    bonusText: "攻击 +2 · 暴击 +4%",
    mods: { atk: 2, crit: 0.04 },
  },
  {
    id: "shadow_slayer",
    name: "暗影终结者",
    color: "#ff6b7a",
    glow: "#dc2626",
    unlockText: "击败「暗影牛头巨兽 · 巴尔萨泽」",
    check: (p) => (p?.stats?.boss1Kills || 0) >= 1,
    bonusText: "攻击 +4 · 技能伤 +5%",
    mods: { atk: 4, skillDmg: 0.05 },
  },
  {
    id: "frost_conqueror",
    name: "极寒征服者",
    color: "#7ee8ff",
    glow: "#06b6d4",
    unlockText: "击败「永冻霜骸领主 · 弗罗斯特」",
    check: (p) => (p?.stats?.boss2Kills || 0) >= 1,
    bonusText: "攻击 +5 · 减伤 +5%",
    mods: { atk: 5, dmgReduce: 0.05 },
  },
  {
    id: "forge_master",
    name: "+8 强化大师",
    color: "#e288ff",
    glow: "#a855f7",
    unlockText: "任意武器强化至 +8",
    check: (p) => maxForgeOf(p) >= 8,
    bonusText: "攻击 +6 · 金币/经验 +10%",
    mods: { atk: 6, gold: 0.1 },
  },
  {
    id: "abyss_lord",
    name: "深渊征服者",
    color: "#ffe47a",
    glow: "#ff9524",
    unlockText: "在「王者」或「深渊」难度通关",
    check: (p) => (p?.stats?.masterClears || 0) >= 1,
    bonusText: "攻击 +8 · 暴击 +6% · 技能伤 +8%",
    mods: { atk: 8, crit: 0.06, skillDmg: 0.08 },
  },
];

export const TITLE_MAP = Object.fromEntries(TITLES.map((t) => [t.id, t]));

export const ENCHANT_CARDS = {
  fire_boss: {
    id: "fire_boss",
    name: "烈焰牛头领主宝珠",
    element: "火属性",
    tag: "火",
    color: "#ff6b35",
    glow: "#ff9b42",
    source: "暗影牛头巨兽 · 巴尔萨泽 掉落",
    dmgBonus: 0.12,
    status: { burn: 3.0 },
    desc: "赋予武器火属性攻击：伤害 +12%，命中附带烈焰灼烧",
  },
  ice_boss: {
    id: "ice_boss",
    name: "永冻霜骸领主宝珠",
    element: "冰属性",
    tag: "冰",
    color: "#5ce1ff",
    glow: "#a6f2ff",
    source: "永冻霜骸领主 · 弗罗斯特 掉落",
    dmgBonus: 0.12,
    status: { slow: 2.4 },
    desc: "赋予武器冰属性攻击：伤害 +12%，命中附带寒冰减速",
  },
  shadow_card: {
    id: "shadow_card",
    name: "暗影魔能宝珠",
    element: "暗属性",
    tag: "暗",
    color: "#c57cff",
    glow: "#9b51e0",
    source: "精英怪掉落 / 赛丽亚商店 800 金币",
    dmgBonus: 0.08,
    mpHit: 1,
    desc: "赋予武器暗属性攻击：伤害 +8%，每次命中回复 1 MP",
  },
};

export const ENCHANT_CARD_IDS = Object.keys(ENCHANT_CARDS);

export const isTitleUnlocked = (p, id) => {
  const t = TITLE_MAP[id];
  return !!t && t.check(p);
};
