// Pure DNF 4-Tier Dungeon Difficulty (普通 / 冒险 / 王者 / 深渊)
export const DIFFICULTY_ORDER = ["normal", "expert", "master", "abyss"];

export const DIFFICULTIES = {
  normal: {
    id: "normal", name: "普通", tag: "NORMAL", color: "#c8d0e8",
    hpMul: 1.0, atkMul: 1.0, rewardMul: 1.0, lootBonus: 0,
    recLv: 1, desc: "标准怪物强度与掉落，适合熟悉职业连招与刷图节奏",
  },
  expert: {
    id: "expert", name: "冒险", tag: "EXPERT", color: "#58c4ff",
    hpMul: 1.35, atkMul: 1.25, rewardMul: 1.4, lootBonus: 0.12,
    recLv: 4, desc: "怪物血量 +35%、攻击 +25% · 金币与经验 +40%，稀有爆率提升",
  },
  master: {
    id: "master", name: "王者", tag: "MASTER", color: "#d66bff",
    hpMul: 1.75, atkMul: 1.5, rewardMul: 1.9, lootBonus: 0.24,
    recLv: 8, desc: "怪物血量 +75%、攻击 +50% · 金币与经验 +90%，高阶装备爆率大增",
  },
  abyss: {
    id: "abyss", name: "深渊", tag: "ABYSS", color: "#ffcf40",
    hpMul: 2.3, atkMul: 1.8, rewardMul: 2.6, lootBonus: 0.4,
    recLv: 12, desc: "终局深渊挑战：怪物血量 +130%、攻击 +80% · 2.6 倍收益，极限考验 +12 神装",
  },
};

export const currentDifficulty = (p) => DIFFICULTIES[p?.difficulty] || DIFFICULTIES.normal;
