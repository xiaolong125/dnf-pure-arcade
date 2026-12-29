// Pure DNF Adventure Quests (冒险主线与挑战任务) — deterministic, persisted in progress.
export const QUESTS = [
  {
    id: "q_first_blood",
    title: "初试锋芒",
    desc: "在地下城中累计击杀 5 只怪物",
    target: 5,
    metric: (p) => p.stats?.kills || 0,
    gold: 300, exp: 120,
  },
  {
    id: "q_combo_15",
    title: "街头连招大师",
    desc: "单次战斗中达成 15 HIT 连击",
    target: 15,
    metric: (p) => p.stats?.bestCombo || 0,
    gold: 380, exp: 150,
  },
  {
    id: "q_forge_3",
    title: "凯丽的认可",
    desc: "将任意一把武器强化至 +3",
    target: 3,
    metric: (p) => maxForgeLevel(p),
    gold: 500, exp: 200,
  },
  {
    id: "q_clear_boss1",
    title: "暗影终结者",
    desc: "击败「暗影牛头巨兽 · 巴尔萨泽」",
    target: 1,
    metric: (p) => p.stats?.boss1Kills || 0,
    gold: 850, exp: 360,
  },
  {
    id: "q_clear_frost",
    title: "极寒征服者",
    desc: "击败「永冻霜骸领主 · 弗罗斯特」",
    target: 1,
    metric: (p) => p.stats?.boss2Kills || 0,
    gold: 1300, exp: 520,
  },
  {
    id: "q_master_clear",
    title: "王者之证",
    desc: "在「王者」或「深渊」难度通关任意地下城",
    target: 1,
    metric: (p) => p.stats?.masterClears || 0,
    gold: 1800, exp: 720,
  },
  {
    id: "q_forge_8",
    title: "闪耀的强化光环",
    desc: "将任意一把武器强化至 +8（解锁炫彩强化光环）",
    target: 8,
    metric: (p) => maxForgeLevel(p),
    gold: 2200, exp: 900,
  },
];

export function maxForgeLevel(p) {
  let m = 0;
  for (const k in p?.forged) m = Math.max(m, p.forged[k] || 0);
  return m;
}

export function questState(q, p) {
  const claimed = Array.isArray(p?.claimedQuests) && p.claimedQuests.includes(q.id);
  const cur = Math.min(q.target, q.metric(p || {}));
  const ready = !claimed && cur >= q.target;
  return { cur, target: q.target, ready, claimed };
}

// Returns the highest-priority quest for the HUD tracker (ready-to-claim first, else next active)
export function activeQuest(p) {
  if (!p) return null;
  for (const q of QUESTS) {
    const st = questState(q, p);
    if (st.ready) return { q, ...st };
  }
  for (const q of QUESTS) {
    const st = questState(q, p);
    if (!st.claimed) return { q, ...st };
  }
  return null;
}

export function claimQuest(qId, p) {
  const q = QUESTS.find((x) => x.id === qId);
  if (!q || !p) return null;
  const st = questState(q, p);
  if (!st.ready) return null;
  if (!Array.isArray(p.claimedQuests)) p.claimedQuests = [];
  p.claimedQuests.push(q.id);
  p.gold += q.gold;
  return { q, gold: q.gold, exp: q.exp };
}
