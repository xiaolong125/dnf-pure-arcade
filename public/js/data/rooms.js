// Pure DNF Dungeon & Town Rooms. Safe rooms feature Kiri's Anvil & automatic full HP/MP recovery.
export const ROOMS = [
  {
    key: "camp", label: "城", title: "城镇", safe: true, area: 1, plate: "town_plate",
    grid: { gx: 0, gy: 1, exits: { E: "corridor" } },
    leftPortal: "frost_camp", leftLabel: "← 寒霜古墓",
    name: "赛丽亚旅馆",
    sub: "赛丽亚商店 · 凯丽强化 · 诺顿分解 · 右入暗影地牢 / 左入寒霜古墓",
    width: 580,
    tint: "rgba(60, 28, 8, 0.05)",
    torchColor: ["#ff9a3c", "#ffd666", "#fff8d6"],
    npc: { kind: "seria", name: "赛丽亚", x: 122, z: 186 },
    kiri: { x: 214, z: 188 },
    anvil: { x: 256, z: 198 },
    norton: { x: 358, z: 190 },
    props: [
      { kind: "dummy", x: 458, z: 214 },
    ],
    waves: [],
  },
  {
    key: "corridor", label: "1", title: "STAGE 1-1", area: 1,
    grid: { gx: 1, gy: 1, exits: { N: "shadow_treasury", E: "sanctum" } },
    northLabel: "↑ 宝藏密室",
    name: "幽暗石廊",
    sub: "STAGE 1-1 · SHADOW CORRIDOR",
    width: 760,
    tint: null,
    torchColor: ["#ff7a24", "#ffc84a", "#fff4b8"],
    props: [
      { kind: "barrel", x: 185, z: 180 },
      { kind: "shrine_fairy", x: 262, z: 172 },
      { kind: "crate", x: 375, z: 236 },
      { kind: "barrel", x: 560, z: 184 },
      { kind: "crate", x: 645, z: 230 },
    ],
    waves: [
      [
        { type: "goblin", x: 360, z: 188 },
        { type: "goblin", x: 430, z: 226 },
        { type: "goblin", x: 470, z: 196 },
      ],
      [
        { type: "goblin", x: 640, z: 186 },
        { type: "skeleton", x: 685, z: 215 },
        { type: "goblin", x: 250, z: 232 },
        { type: "skeleton", x: 710, z: 238 },
      ],
    ],
  },
  {
    key: "sanctum", label: "2", title: "STAGE 1-2", area: 1,
    grid: { gx: 2, gy: 1, exits: { N: "shadow_altar_elite", E: "altar" } },
    northLabel: "↑ 血祭精英房",
    name: "祭坛前厅",
    sub: "STAGE 1-2 · SANCTUM ANTECHAMBER",
    width: 760,
    tint: "rgba(18, 36, 92, 0.15)",
    torchColor: ["#3694ff", "#7ee0ff", "#e8fbff"],
    hazards: [
      { kind: "lava_vent", x: 320, z: 204, phase: 0.4 },
      { kind: "lava_vent", x: 545, z: 218, phase: 2.3 },
    ],
    props: [
      { kind: "crate", x: 210, z: 184 },
      { kind: "chest", x: 410, z: 182 },
      { kind: "barrel", x: 590, z: 234 },
    ],
    waves: [
      [
        { type: "skeleton", x: 390, z: 190 },
        { type: "goblin", x: 440, z: 232 },
        { type: "goblin", x: 485, z: 202 },
        { type: "skeleton", x: 520, z: 228 },
      ],
      [
        { type: "skeleton", x: 650, z: 192, elite: true },
        { type: "skeleton", x: 690, z: 234 },
        { type: "goblin", x: 280, z: 212 },
        { type: "goblin", x: 610, z: 220 },
      ],
    ],
  },
  {
    key: "altar", label: "补", title: "补给室", safe: true, area: 1, plate: "town_plate",
    grid: { gx: 3, gy: 1, exits: { E: "throne" } },
    name: "领主前补给室",
    sub: "状态已自动补满 · 按 F 整备装备，向右挑战领主",
    width: 480,
    tint: "rgba(22, 34, 78, 0.22)",
    torchColor: ["#3694ff", "#7ee0ff", "#e8fbff"],
    anvil: { x: 236, z: 206 },
    props: [],
    waves: [],
  },
  {
    key: "throne", label: "B", title: "STAGE 1-3", boss: true, area: 1, plate: "throne_plate",
    grid: { gx: 4, gy: 1, exits: {} },
    name: "深渊领主殿",
    sub: "STAGE 1-3 · OBSIDIAN THRONE",
    width: 560,
    tint: "rgba(64, 8, 16, 0.08)",
    torchColor: ["#ff3828", "#ff9b3d", "#fff4b8"],
    hazards: [
      { kind: "lava_vent", x: 280, z: 216, phase: 1.2 },
    ],
    props: [
      { kind: "barrel", x: 110, z: 178 },
      { kind: "barrel", x: 465, z: 178 },
    ],
    waves: [
      [
        { type: "boss", x: 425, z: 210 },
      ],
    ],
  },

  // ========================
  // AREA 2: 寒霜古墓 (FROST CRYPT)
  // ========================
  {
    key: "frost_camp", label: "霜", title: "雪域", safe: true, area: 2, plate: "frost_plate",
    grid: { gx: 0, gy: 1, exits: { E: "frost_hall" } },
    leftPortal: "camp", leftLabel: "← 赫顿玛尔",
    name: "极寒前哨",
    sub: "第二区域 · 寒霜古墓（左回城镇 · 右入冰封长廊）",
    width: 580,
    tint: "rgba(10, 28, 62, 0.06)",
    torchColor: ["#3694ff", "#7ee0ff", "#e8fbff"],
    npc: { kind: "seria", name: "赛丽亚", x: 122, z: 186 },
    kiri: { x: 214, z: 188 },
    anvil: { x: 256, z: 198 },
    norton: { x: 358, z: 190 },
    props: [
      { kind: "dummy", x: 458, z: 214 },
    ],
    waves: [],
  },
  {
    key: "frost_hall", label: "1", title: "STAGE 2-1", area: 2, plate: "frost_plate",
    grid: { gx: 1, gy: 1, exits: { N: "frost_treasury", E: "frost_vault" } },
    northLabel: "↑ 寒冰秘库",
    name: "冰封长廊",
    sub: "STAGE 2-1 · FROZEN GALLERY",
    width: 780,
    tint: "rgba(10, 30, 68, 0.05)",
    torchColor: ["#3694ff", "#7ee0ff", "#e8fbff"],
    hazards: [
      { kind: "ice_geyser", x: 350, z: 214, phase: 0.6 },
      { kind: "ice_geyser", x: 575, z: 196, phase: 2.8 },
    ],
    props: [
      { kind: "barrel", x: 190, z: 182 },
      { kind: "shrine_fairy", x: 268, z: 182 },
      { kind: "crate", x: 400, z: 236 },
      { kind: "barrel", x: 610, z: 184 },
    ],
    waves: [
      [
        { type: "frost_knight", x: 380, z: 196 },
        { type: "wraith", x: 495, z: 226 },
        { type: "wraith", x: 520, z: 186 },
      ],
      [
        { type: "frost_knight", x: 640, z: 218 },
        { type: "frost_knight", x: 270, z: 192 },
        { type: "wraith", x: 700, z: 188 },
        { type: "goblin", x: 670, z: 236 },
      ],
    ],
    waveVariants: [
      [
        [
          { type: "frost_knight", x: 380, z: 196 },
          { type: "wraith", x: 495, z: 226 },
          { type: "wraith", x: 520, z: 186 },
        ],
        [
          { type: "frost_knight", x: 640, z: 218 },
          { type: "frost_knight", x: 270, z: 192 },
          { type: "wraith", x: 700, z: 188 },
          { type: "goblin", x: 670, z: 236 },
        ],
      ],
      [
        [
          { type: "wraith", x: 440, z: 184 },
          { type: "frost_knight", x: 410, z: 228 },
          { type: "goblin", x: 470, z: 204 },
        ],
        [
          { type: "frost_knight", x: 660, z: 192 },
          { type: "wraith", x: 260, z: 226 },
          { type: "wraith", x: 710, z: 234 },
          { type: "skeleton", x: 620, z: 214 },
        ],
      ],
    ],
  },
  {
    key: "frost_vault", label: "2", title: "STAGE 2-2", area: 2, plate: "frost_plate",
    grid: { gx: 2, gy: 1, exits: { E: "frost_altar" } },
    name: "霜骨密室",
    sub: "STAGE 2-2 · GLACIAL VAULT",
    width: 780,
    tint: "rgba(18, 22, 72, 0.10)",
    torchColor: ["#58b8ff", "#a4e8ff", "#ffffff"],
    hazards: [
      { kind: "ice_geyser", x: 330, z: 208, phase: 1.0 },
      { kind: "ice_geyser", x: 550, z: 218, phase: 3.1 },
    ],
    props: [
      { kind: "crate", x: 205, z: 184 },
      { kind: "chest", x: 420, z: 182 },
      { kind: "barrel", x: 620, z: 234 },
    ],
    waves: [
      [
        { type: "frost_knight", x: 390, z: 192 },
        { type: "frost_knight", x: 465, z: 232 },
        { type: "wraith", x: 535, z: 196 },
        { type: "wraith", x: 560, z: 228 },
      ],
      [
        { type: "frost_knight", x: 655, z: 208, elite: true },
        { type: "wraith", x: 710, z: 184 },
        { type: "wraith", x: 260, z: 228 },
        { type: "frost_knight", x: 615, z: 234 },
      ],
    ],
    waveVariants: [
      [
        [
          { type: "frost_knight", x: 390, z: 192 },
          { type: "frost_knight", x: 465, z: 232 },
          { type: "wraith", x: 535, z: 196 },
          { type: "wraith", x: 560, z: 228 },
        ],
        [
          { type: "frost_knight", x: 655, z: 208, elite: true },
          { type: "wraith", x: 710, z: 184 },
          { type: "wraith", x: 260, z: 228 },
          { type: "frost_knight", x: 615, z: 234 },
        ],
      ],
      [
        [
          { type: "skeleton", x: 395, z: 200 },
          { type: "wraith", x: 485, z: 184 },
          { type: "wraith", x: 510, z: 234 },
          { type: "frost_knight", x: 540, z: 210 },
        ],
        [
          { type: "frost_knight", x: 660, z: 204, elite: true },
          { type: "skeleton", x: 615, z: 184 },
          { type: "wraith", x: 715, z: 232 },
          { type: "frost_knight", x: 265, z: 216 },
        ],
      ],
    ],
  },
  {
    key: "frost_altar", label: "补", title: "寒渊补给", safe: true, area: 2, plate: "frost_plate",
    grid: { gx: 3, gy: 1, exits: { E: "frost_throne" } },
    name: "寒渊补给室",
    sub: "状态已自动补满 · 前方是永冻霜骸领主的冰封王座",
    width: 480,
    tint: "rgba(12, 34, 82, 0.12)",
    torchColor: ["#3694ff", "#7ee0ff", "#e8fbff"],
    anvil: { x: 236, z: 206 },
    props: [],
    waves: [],
  },
  {
    key: "frost_throne", label: "B", title: "STAGE 2-3", boss: true, area: 2, plate: "frost_plate",
    grid: { gx: 4, gy: 1, exits: {} },
    name: "霜龙王座",
    sub: "STAGE 2-3 · THRONE OF PERMAFROST",
    width: 580,
    tint: "rgba(14, 20, 64, 0.10)",
    torchColor: ["#4aa3ff", "#b8f4ff", "#ffffff"],
    props: [
      { kind: "barrel", x: 110, z: 178 },
      { kind: "barrel", x: 480, z: 178 },
    ],
    waves: [
      [
        { type: "frost_boss", x: 440, z: 210 },
      ],
    ],
  },

  // ========================
  // AREA 3: 亡者峡谷 · 绝望之塔 (ENDLESS TOWER)
  // ========================
  {
    key: "tower", label: "塔", title: "绝望之塔", area: 3, plate: "throne_plate", tower: true,
    name: "亡者峡谷 · 绝望之塔",
    sub: "无尽爬塔挑战 · 每层递进强化，每 5 层领主镇守",
    width: 580,
    tint: "rgba(38, 12, 66, 0.14)",
    torchColor: ["#a855f7", "#e879f9", "#fff4ff"],
    props: [
      { kind: "barrel", x: 110, z: 180 },
      { kind: "barrel", x: 470, z: 180 },
    ],
    waves: [],
  },

  // ========================
  // PROLOGUE: 幽暗密林 · 营救赛丽亚 (NEW ADVENTURER OPENING)
  // ========================
  {
    key: "prologue", label: "序", title: "PROLOGUE", area: 0, plate: "forest_plate", prologue: true,
    nextRoomKey: "camp", nextLabel: "赛丽亚旅馆 →",
    name: "幽暗密林",
    sub: "方向键移动 · X 普攻连招 · A/D 放技能 · 击退哥布林救出赛丽亚！",
    width: 720,
    tint: "rgba(8, 22, 16, 0.06)",
    torchColor: ["#ffaa3c", "#ffe078", "#fffbe0"],
    seriaCage: { x: 525, z: 202 },
    props: [
      { kind: "barrel", x: 195, z: 184 },
      { kind: "crate", x: 375, z: 234 },
    ],
    waves: [
      [
        { type: "goblin", x: 315, z: 192, hpMul: 0.72, atkMul: 0.65 },
        { type: "goblin", x: 380, z: 224, hpMul: 0.72, atkMul: 0.65 },
        { type: "goblin", x: 430, z: 198, hpMul: 0.72, atkMul: 0.65 },
      ],
      [
        { type: "goblin", x: 495, z: 206, elite: true, hpMul: 1.55, atkMul: 0.82, customName: "【首领】哥布林酋长 · 卡兹" },
        { type: "goblin", x: 260, z: 222, hpMul: 0.75, atkMul: 0.65 },
        { type: "goblin", x: 540, z: 184, hpMul: 0.75, atkMul: 0.65 },
      ],
    ],
  },

  // ========================
  // BRANCHING GRID SIDE ROOMS (APPENDED AFTER INDEX 11 TO PRESERVE EXISTING LINEAR INDICES)
  // ========================
  {
    key: "shadow_treasury", label: "宝", title: "支线 · 秘库", area: 1, sideRoom: "treasure",
    grid: { gx: 1, gy: 0, exits: { S: "corridor" } },
    southLabel: "↓ 返回幽暗石廊",
    name: "暗影宝藏密室",
    sub: "支线隐藏房间 · 开启双宝箱与精灵圣泉祝福，向南返回主路",
    width: 580,
    tint: "rgba(48, 30, 8, 0.10)",
    torchColor: ["#ffaa2c", "#ffe066", "#fffbe6"],
    props: [
      { kind: "chest", x: 230, z: 192 },
      { kind: "shrine_fairy", x: 300, z: 182 },
      { kind: "chest", x: 375, z: 196 },
    ],
    waves: [
      [
        { type: "goblin", x: 265, z: 214 },
        { type: "goblin", x: 350, z: 210 },
        { type: "skeleton", x: 430, z: 206 },
      ],
    ],
  },
  {
    key: "shadow_altar_elite", label: "精", title: "支线 · 血祭", area: 1, sideRoom: "elite",
    grid: { gx: 2, gy: 0, exits: { S: "sanctum" } },
    southLabel: "↓ 返回祭坛前厅",
    name: "血祭精英祭坛",
    sub: "高掉率支线精英房 · 规避熔岩喷口，击败强敌必掉装备！",
    width: 580,
    tint: "rgba(56, 10, 26, 0.14)",
    torchColor: ["#ff3c5c", "#ff944d", "#fff2cc"],
    hazards: [
      { kind: "lava_vent", x: 245, z: 208, phase: 0.2 },
      { kind: "lava_vent", x: 385, z: 214, phase: 2.4 },
    ],
    props: [
      { kind: "chest", x: 470, z: 188 },
    ],
    waves: [
      [
        { type: "skeleton", elite: true, x: 340, z: 206, customName: "【秘境精英】暗血督军" },
        { type: "goblin", x: 240, z: 222 },
        { type: "goblin", x: 420, z: 194 },
      ],
    ],
  },
  {
    key: "frost_treasury", label: "宝", title: "支线 · 冰库", area: 2, plate: "frost_plate", sideRoom: "treasure",
    grid: { gx: 1, gy: 0, exits: { S: "frost_hall" } },
    southLabel: "↓ 返回冰封长廊",
    name: "寒冰圣泉秘库",
    sub: "支线隐藏房间 · 躲避冰刺喷发，获取秘库宝箱与精灵祝福",
    width: 580,
    tint: "rgba(12, 34, 78, 0.10)",
    torchColor: ["#4cc3ff", "#a4f0ff", "#ffffff"],
    hazards: [
      { kind: "ice_geyser", x: 300, z: 218, phase: 0.8 },
    ],
    props: [
      { kind: "chest", x: 225, z: 190 },
      { kind: "shrine_fairy", x: 305, z: 180 },
      { kind: "chest", x: 390, z: 192 },
    ],
    waves: [
      [
        { type: "frost_knight", x: 340, z: 206 },
        { type: "wraith", x: 430, z: 220 },
      ],
    ],
  },
];
