// WFC (Wave Function Collapse) & Grid-Constraint Procedural Abyssal Labyrinth Generator.
// Generates deterministic, guaranteed-reachable 2D grid dungeons (4x3) with bidirectional N/S/E/W portals,
// guaranteed Start -> Boss main path, Treasure/Shrine side branches, Elite chambers, and dynamic affixes.
// 100% deterministic for any given integer seed (never calls Math.random).

import { FLOOR_BOT, FLOOR_TOP } from "./config.js";

export const LAB_AREA = 4;

export const LAB_THEMES = [
  {
    id: "abyss_obsidian",
    name: "异界黑曜迷宫",
    plate: "plate",
    bossPlate: "throne_plate",
    bossType: "boss",
    tint: "rgba(32, 10, 48, 0.14)",
    torchColor: ["#a855f7", "#e879f9", "#fff4ff"],
    hazardKind: "lava_vent",
    mobs: ["goblin", "skeleton", "wraith"],
  },
  {
    id: "abyss_permafrost",
    name: "异界永冻回廊",
    plate: "frost_plate",
    bossPlate: "frost_plate",
    bossType: "frost_boss",
    tint: "rgba(12, 34, 78, 0.14)",
    torchColor: ["#4cc3ff", "#a4f0ff", "#ffffff"],
    hazardKind: "ice_geyser",
    mobs: ["frost_knight", "wraith", "skeleton"],
  },
];

export const LAB_AFFIXES = [
  { id: "rift_surge", name: "裂隙增幅", desc: "敌血+15% · 经验+35%", hpMul: 1.15, atkMul: 1.05, rewardMul: 1.35 },
  { id: "gold_rush",  name: "财宝秘境", desc: "敌攻+12% · 金币×1.8", hpMul: 1.08, atkMul: 1.12, rewardMul: 1.80 },
  { id: "elite_tide", name: "精英狂潮", desc: "敌血+20% · 精英必掉装", hpMul: 1.20, atkMul: 1.10, rewardMul: 1.50 },
  { id: "chaos_rift", name: "混沌裂隙", desc: "全属性+15% · 史诗概率↑", hpMul: 1.15, atkMul: 1.15, rewardMul: 1.65 },
];

// Deterministic Mulberry32 PRNG
function makeRng(seed) {
  let s = (Number(seed) || 1) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// WFC tile domain rules & adjacency compatibility
const TILE_RULES = {
  start:    { label: "入", title: "迷宫入口", width: 520, safe: true,  forbidNext: new Set(["boss"]) },
  combat:   { label: "战", title: "裂隙战厅", width: 700, safe: false, forbidNext: new Set() },
  trap:     { label: "险", title: "机关危廊", width: 680, safe: false, forbidNext: new Set(["trap"]) },
  shrine:   { label: "泉", title: "精灵圣坛", width: 560, safe: false, forbidNext: new Set(["shrine", "start"]) },
  treasure: { label: "宝", title: "异界秘库", width: 560, safe: false, forbidNext: new Set(["treasure", "start"]) },
  elite:    { label: "精", title: "深渊精英", width: 640, safe: false, forbidNext: new Set(["start", "elite"]) },
  boss:     { label: "领", title: "迷宫领主", width: 580, safe: false, forbidNext: new Set(["start"]) },
};

const DIRS = [
  { name: "E", opp: "W", dx: 1, dy: 0 },
  { name: "W", opp: "E", dx: -1, dy: 0 },
  { name: "N", opp: "S", dx: 0, dy: -1 },
  { name: "S", opp: "N", dx: 0, dy: 1 },
];

const cellKey = (gx, gy) => `${gx},${gy}`;

function buildRoomWaves(tileType, theme, affix, rng) {
  if (tileType === "start") return [];
  const pickMob = () => theme.mobs[Math.floor(rng() * theme.mobs.length)];
  const rz = () => Math.round(FLOOR_TOP + 16 + rng() * (FLOOR_BOT - FLOOR_TOP - 28));
  if (tileType === "boss") {
    return [[{
      type: theme.bossType,
      x: 430,
      z: 208,
      hpMul: 0.92 * affix.hpMul,
      atkMul: affix.atkMul,
      customName: `【异界迷宫领主】${theme.bossType === "frost_boss" ? "霜骸主宰" : "深渊魔牛"}`,
    }]];
  }
  if (tileType === "elite") {
    return [
      [
        { type: pickMob(), elite: true, x: 420, z: 204, hpMul: 1.08 * affix.hpMul, atkMul: affix.atkMul, customName: "【异界精英】裂隙守卫" },
        { type: pickMob(), x: 310, z: rz(), hpMul: affix.hpMul, atkMul: affix.atkMul },
        { type: pickMob(), x: 515, z: rz(), hpMul: affix.hpMul, atkMul: affix.atkMul },
      ],
    ];
  }
  if (tileType === "treasure") {
    return [[
      { type: pickMob(), x: 340, z: 196, hpMul: 0.85 * affix.hpMul, atkMul: affix.atkMul },
      { type: pickMob(), x: 430, z: 222, hpMul: 0.85 * affix.hpMul, atkMul: affix.atkMul },
    ]];
  }
  if (tileType === "shrine") {
    return [[
      { type: pickMob(), x: 380, z: 206, hpMul: 0.8 * affix.hpMul, atkMul: affix.atkMul },
      { type: pickMob(), x: 455, z: 220, hpMul: 0.8 * affix.hpMul, atkMul: affix.atkMul },
    ]];
  }
  // combat or trap: 2 waves
  return [
    [
      { type: pickMob(), x: 350, z: rz(), hpMul: affix.hpMul, atkMul: affix.atkMul },
      { type: pickMob(), x: 430, z: rz(), hpMul: affix.hpMul, atkMul: affix.atkMul },
      { type: pickMob(), x: 500, z: rz(), hpMul: affix.hpMul, atkMul: affix.atkMul },
    ],
    [
      { type: pickMob(), elite: tileType === "trap", x: 560, z: 204, hpMul: affix.hpMul, atkMul: affix.atkMul },
      { type: pickMob(), x: 280, z: rz(), hpMul: affix.hpMul, atkMul: affix.atkMul },
      { type: pickMob(), x: 605, z: rz(), hpMul: affix.hpMul, atkMul: affix.atkMul },
    ],
  ];
}

function buildRoomPropsAndHazards(tileType, theme, rng) {
  const props = [];
  const hazards = [];
  if (tileType === "start") {
    return { props: [{ kind: "barrel", x: 360, z: 190 }], hazards };
  }
  if (tileType === "treasure") {
    props.push(
      { kind: "chest", x: 230, z: 188 },
      { kind: "chest", x: 365, z: 194 },
      { kind: "barrel", x: 455, z: 228 },
    );
    return { props, hazards };
  }
  if (tileType === "shrine") {
    props.push(
      { kind: "shrine_fairy", x: 280, z: 184 },
      { kind: "chest", x: 420, z: 194 },
    );
    return { props, hazards };
  }
  if (tileType === "trap") {
    hazards.push(
      { kind: theme.hazardKind, x: 265, z: 204, phase: Number((rng() * 2).toFixed(2)) },
      { kind: theme.hazardKind, x: 475, z: 218, phase: Number((2 + rng() * 2).toFixed(2)) },
    );
    props.push({ kind: "chest", x: 560, z: 186 }, { kind: "crate", x: 185, z: 228 });
    return { props, hazards };
  }
  if (tileType === "elite") {
    hazards.push({ kind: theme.hazardKind, x: 350, z: 212, phase: 0.7 });
    props.push({ kind: "chest", x: 525, z: 188 }, { kind: "barrel", x: 160, z: 184 });
    return { props, hazards };
  }
  if (tileType === "boss") {
    props.push({ kind: "barrel", x: 115, z: 178 }, { kind: "barrel", x: 475, z: 178 });
    return { props, hazards };
  }
  // combat
  props.push(
    { kind: "barrel", x: 210, z: 182 },
    { kind: "crate", x: 420, z: 232 },
    { kind: rng() < 0.45 ? "chest" : "barrel", x: 590, z: 188 },
  );
  return { props, hazards };
}

// Generate a complete, WFC-collapsed, guaranteed-connected 4x3 procedural dungeon.
export function generateLabyrinth(seed = 2026) {
  const cleanSeed = Math.max(1, Math.floor(Math.abs(Number(seed) || 2026)) % 999999);
  const rng = makeRng(cleanSeed);
  const theme = LAB_THEMES[Math.floor(rng() * LAB_THEMES.length)];
  const affix = LAB_AFFIXES[Math.floor(rng() * LAB_AFFIXES.length)];

  // Step 1: Carve a guaranteed 4-cell main spine from Start (0,1) -> Boss (3, yBoss)
  const nodes = new Map(); // "gx,gy" -> { gx, gy, neighbors: Set<dir>, dist, isMain, tile }
  const addNode = (gx, gy, dist, isMain) => {
    const k = cellKey(gx, gy);
    if (!nodes.has(k)) nodes.set(k, { gx, gy, neighbors: new Map(), dist, isMain, tile: null });
    return nodes.get(k);
  };
  const connect = (a, b) => {
    const dx = b.gx - a.gx, dy = b.gy - a.gy;
    const d = DIRS.find((x) => x.dx === dx && x.dy === dy);
    if (!d) return;
    a.neighbors.set(d.name, cellKey(b.gx, b.gy));
    b.neighbors.set(d.opp, cellKey(a.gx, a.gy));
  };

  let cur = addNode(0, 1, 0, true);
  cur.tile = "start";
  let cy = 1;
  for (let gx = 1; gx <= 3; gx++) {
    // Optionally weave vertically before stepping East for organic non-linear grid variety
    if (gx === 2 && rng() < 0.72) {
      const ny = cy === 1 ? (rng() < 0.5 ? 0 : 2) : 1;
      const mid = addNode(gx - 1, ny, cur.dist + 1, true);
      connect(cur, mid);
      cur = mid;
      cy = ny;
    }
    const nxt = addNode(gx, cy, cur.dist + 1, true);
    connect(cur, nxt);
    cur = nxt;
  }
  const bossNode = cur;
  bossNode.tile = "boss";

  // Step 2: Attach 2–3 side branch chambers (N/S off interior spine cells, never off boss)
  const branchCandidates = [];
  for (const n of nodes.values()) {
    if (n.tile === "boss" || n.tile === "start") continue;
    for (const d of DIRS) {
      if (d.name !== "N" && d.name !== "S") continue;
      const nx = n.gx + d.dx, ny = n.gy + d.dy;
      if (nx < 0 || nx > 3 || ny < 0 || ny > 2) continue;
      if (!nodes.has(cellKey(nx, ny))) branchCandidates.push({ parent: n, nx, ny });
    }
  }
  // Deterministic Fisher-Yates shuffle
  for (let i = branchCandidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [branchCandidates[i], branchCandidates[j]] = [branchCandidates[j], branchCandidates[i]];
  }
  const wantBranches = Math.min(branchCandidates.length, 2 + (rng() < 0.55 ? 1 : 0));
  const usedBranchKeys = new Set();
  for (let i = 0; i < branchCandidates.length && usedBranchKeys.size < wantBranches; i++) {
    const cand = branchCandidates[i];
    const k = cellKey(cand.nx, cand.ny);
    if (usedBranchKeys.has(k) || nodes.has(k)) continue;
    usedBranchKeys.add(k);
    const bNode = addNode(cand.nx, cand.ny, cand.parent.dist + 1, false);
    connect(cand.parent, bNode);
  }

  // Step 3: Wave Function Collapse (entropy-ordered constraint solving) for all remaining tiles
  const domains = new Map();
  for (const [k, n] of nodes) {
    if (n.tile) {
      domains.set(k, [n.tile]);
    } else if (!n.isMain) {
      // Side branches prefer Treasure / Shrine / Elite rewards
      domains.set(k, ["treasure", "shrine", "elite"]);
    } else {
      domains.set(k, ["combat", "trap", "elite"]);
    }
  }

  const propagate = () => {
    let changed = true;
    while (changed) {
      changed = false;
      for (const [k, n] of nodes) {
        const dom = domains.get(k);
        if (dom.length !== 1) continue;
        const chosen = dom[0];
        const forbid = TILE_RULES[chosen]?.forbidNext;
        if (!forbid || forbid.size === 0) continue;
        for (const nk of n.neighbors.values()) {
          const nd = domains.get(nk);
          if (nd && nd.length > 1) {
            const filtered = nd.filter((t) => !forbid.has(t));
            if (filtered.length > 0 && filtered.length < nd.length) {
              domains.set(nk, filtered);
              changed = true;
            }
          }
        }
      }
    }
  };

  propagate();
  const counts = { treasure: 0, shrine: 0, elite: 0, trap: 0, combat: 0 };
  while (true) {
    // Pick lowest-entropy uncollapsed cell (minimum remaining domain size > 1)
    let pickKey = null;
    let bestLen = Infinity;
    for (const [k, dom] of domains) {
      if (dom.length > 1 && dom.length < bestLen) {
        bestLen = dom.length;
        pickKey = k;
      }
    }
    if (!pickKey) break;
    const dom = domains.get(pickKey);
    const n = nodes.get(pickKey);
    // Bias selection to guarantee >=1 treasure/shrine and >=1 elite
    let choice = null;
    if (!n.isMain && counts.treasure === 0 && dom.includes("treasure")) choice = "treasure";
    else if (counts.elite === 0 && dom.includes("elite") && n.dist >= 2) choice = "elite";
    else if (!n.isMain && counts.shrine === 0 && dom.includes("shrine")) choice = "shrine";
    else {
      // Weighted pick avoiding duplicates where possible
      const fresh = dom.filter((t) => (counts[t] || 0) === 0);
      const pool = fresh.length ? fresh : dom;
      choice = pool[Math.floor(rng() * pool.length)];
    }
    counts[choice] = (counts[choice] || 0) + 1;
    domains.set(pickKey, [choice]);
    n.tile = choice;
    propagate();
  }
  for (const [k, n] of nodes) {
    if (!n.tile) n.tile = domains.get(k)[0] || "combat";
  }

  // Step 4: Compile collapsed WFC nodes into standard DNF ROOMS entries
  const keyForNode = (gx, gy) => `lab_${cleanSeed}_${gx}_${gy}`;
  const rooms = [];
  const ordered = [...nodes.values()].sort((a, b) => (a.tile === "start" ? -1 : b.tile === "start" ? 1 : a.dist - b.dist || a.gx - b.gx || a.gy - b.gy));
  for (const n of ordered) {
    const rule = TILE_RULES[n.tile] || TILE_RULES.combat;
    const exits = {};
    let leftPortal = null;
    let leftLabel = null;
    let northLabel = null;
    let southLabel = null;
    let nextLabel = null;
    for (const [dirName, nk] of n.neighbors) {
      const target = nodes.get(nk);
      const tk = keyForNode(target.gx, target.gy);
      const tRule = TILE_RULES[target.tile] || TILE_RULES.combat;
      exits[dirName] = tk;
      if (dirName === "W") { leftPortal = tk; leftLabel = `← ${tRule.title}`; }
      if (dirName === "E") { nextLabel = `${tRule.title} →`; }
      if (dirName === "N") { northLabel = `↑ ${tRule.title}`; }
      if (dirName === "S") { southLabel = `↓ ${tRule.title}`; }
    }
    const { props, hazards } = buildRoomPropsAndHazards(n.tile, theme, rng);
    const waves = buildRoomWaves(n.tile, theme, affix, rng);
    rooms.push({
      key: keyForNode(n.gx, n.gy),
      label: rule.label,
      title: rule.title,
      safe: !!rule.safe,
      boss: n.tile === "boss",
      sideRoom: !n.isMain ? n.tile : null,
      area: LAB_AREA,
      labyrinth: true,
      tileType: n.tile,
      plate: n.tile === "boss" ? theme.bossPlate : theme.plate,
      grid: { gx: n.gx, gy: n.gy, exits },
      leftPortal,
      leftLabel,
      northLabel,
      southLabel,
      nextLabel,
      name: `${theme.name} · ${rule.title}`,
      sub: `SEED #${cleanSeed} · 词缀：${affix.name}（${affix.desc}）`,
      width: rule.width,
      tint: theme.tint,
      torchColor: theme.torchColor,
      anvil: n.tile === "start" ? { x: 230, z: 198 } : undefined,
      hazards,
      props,
      waves,
    });
  }

  return { seed: cleanSeed, theme, affix, rooms };
}

// Replace any previous Labyrinth rooms in ROOMS (preserving all static indices 0..baseLen-1)
export function mountLabyrinthRooms(roomsArray, seed) {
  for (let i = roomsArray.length - 1; i >= 0; i--) {
    if (roomsArray[i]?.labyrinth) roomsArray.splice(i, 1);
  }
  const plan = generateLabyrinth(seed);
  const startIdx = roomsArray.length;
  for (const r of plan.rooms) roomsArray.push(r);
  return { ...plan, startIdx };
}

// Pure topology validator used by unit tests (BFS reachability + Start->Boss path + side branches)
export function verifyLabyrinthTopology(rooms) {
  if (!Array.isArray(rooms) || rooms.length < 4) return { ok: false, reason: "too_few_rooms" };
  const byKey = new Map(rooms.map((r) => [r.key, r]));
  const start = rooms.find((r) => r.tileType === "start");
  const boss = rooms.find((r) => r.tileType === "boss");
  if (!start || !boss) return { ok: false, reason: "missing_start_or_boss" };

  const visited = new Set([start.key]);
  const dist = new Map([[start.key, 0]]);
  const queue = [start.key];
  while (queue.length) {
    const k = queue.shift();
    const rm = byKey.get(k);
    for (const nk of Object.values(rm.grid?.exits || {})) {
      if (!byKey.has(nk)) return { ok: false, reason: `dangling_exit:${nk}` };
      if (!visited.has(nk)) {
        visited.add(nk);
        dist.set(nk, dist.get(k) + 1);
        queue.push(nk);
      }
    }
  }
  if (visited.size !== rooms.length) return { ok: false, reason: "unreachable_rooms" };
  const bossDist = dist.get(boss.key) ?? -1;
  if (bossDist < 3) return { ok: false, reason: "boss_too_close" };
  const hasRewardBranch = rooms.some((r) => r.tileType === "treasure" || r.tileType === "shrine");
  const hasElite = rooms.some((r) => r.tileType === "elite");
  return { ok: true, count: rooms.length, bossDist, hasRewardBranch, hasElite };
}
