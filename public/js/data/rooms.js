// Pure DNF Dungeon & Town Rooms. Safe rooms feature Kiri's Anvil & automatic full HP/MP recovery.
export const ROOMS = [
  {
    key: "camp", label: "城", title: "城镇", safe: true, area: 1, plate: "town_plate",
    leftPortal: "frost_camp", leftLabel: "← 寒霜古墓",
    name: "赛丽亚旅馆",
    sub: "按 F 强化武器与换装 · 右入「暗影地牢」· 左入「寒霜古墓」",
    width: 480,
    tint: "rgba(60, 28, 8, 0.05)",
    torchColor: ["#ff9a3c", "#ffd666", "#fff8d6"],
    anvil: { x: 236, z: 206 },
    npc: { kind: "seria", name: "赛丽亚", x: 138, z: 186 },
    props: [
      { kind: "dummy", x: 356, z: 212 },
    ],
    waves: [],
  },
  {
    key: "corridor", label: "1", title: "STAGE 1-1", area: 1,
    name: "幽暗石廊",
    sub: "STAGE 1-1 · SHADOW CORRIDOR",
    width: 760,
    tint: null,
    torchColor: ["#ff7a24", "#ffc84a", "#fff4b8"],
    props: [
      { kind: "barrel", x: 185, z: 180 },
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
    name: "祭坛前厅",
    sub: "STAGE 1-2 · SANCTUM ANTECHAMBER",
    width: 760,
    tint: "rgba(18, 36, 92, 0.15)",
    torchColor: ["#3694ff", "#7ee0ff", "#e8fbff"],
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
    name: "深渊领主殿",
    sub: "STAGE 1-3 · OBSIDIAN THRONE",
    width: 560,
    tint: "rgba(64, 8, 16, 0.08)",
    torchColor: ["#ff3828", "#ff9b3d", "#fff4b8"],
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
    leftPortal: "camp", leftLabel: "← 赫顿玛尔",
    name: "极寒前哨",
    sub: "第二区域 · 寒霜古墓（左回城镇 · 右入冰封长廊）",
    width: 480,
    tint: "rgba(10, 28, 62, 0.06)",
    torchColor: ["#3694ff", "#7ee0ff", "#e8fbff"],
    anvil: { x: 236, z: 206 },
    npc: { kind: "seria", name: "赛丽亚", x: 138, z: 186 },
    props: [
      { kind: "dummy", x: 356, z: 212 },
    ],
    waves: [],
  },
  {
    key: "frost_hall", label: "1", title: "STAGE 2-1", area: 2, plate: "frost_plate",
    name: "冰封长廊",
    sub: "STAGE 2-1 · FROZEN GALLERY",
    width: 780,
    tint: "rgba(10, 30, 68, 0.05)",
    torchColor: ["#3694ff", "#7ee0ff", "#e8fbff"],
    props: [
      { kind: "barrel", x: 190, z: 182 },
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
    name: "霜骨密室",
    sub: "STAGE 2-2 · GLACIAL VAULT",
    width: 780,
    tint: "rgba(18, 22, 72, 0.10)",
    torchColor: ["#58b8ff", "#a4e8ff", "#ffffff"],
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
];
