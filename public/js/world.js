import { updateAllies } from "./allies.js";
import { sfx } from "./audio.js";
import { awardExp, bonusMul, damageHero, onDamageDealt, onEnemyKilled } from "./combat.js";
import { FLOOR_BOT, FLOOR_TOP, W } from "./config.js";
import { CLASSES } from "./data/classes.js";
import { currentDifficulty } from "./data/difficulty.js";
import { EQUIP_SLOTS, RARITY } from "./data/items.js";
import { ROOMS } from "./data/rooms.js";
import { updateDebris } from "./debris.js";
import { updateEnemies } from "./enemies.js";
import { applyLoadout } from "./equipment.js";
import { addCallout, addPopup, addShake, burstParticles, registerCombo, spawnImpact, spawnShock, updateFx } from "./fx.js";
import { updateHero } from "./hero.js";
import { updateHints } from "./hints.js";
import { tickBuffers } from "./input.js";
import { mountLabyrinthRooms } from "./labyrinth.js";
import { resetMist, updateMist } from "./lighting.js";
import { classEpicWeapon, collectLoot, rollBossClearDrop, rollLoot } from "./loot.js";
import { resetPostFx, triggerWorldShock } from "./postfx.js";
import { MAX_FORGE, MAX_POTS, MAX_TOKENS, START_POTS, START_TOKENS } from "./progress.js";
import { updateProjectiles } from "./projectiles.js";
import { currentClassId, hasProgress, switchClass, writeSave } from "./save.js";
import { game } from "./state.js";

export function createHero(classId = currentClassId()) {
  const cls = CLASSES[classId];
  const p = game.progress;
  const h = {
    classId,
    loadout: p.loadout,
    x: 92, z: 210, h: 0,
    vx: 0, vz: 0, vh: 0,
    facing: 1,
    hp: cls.hp, maxHp: cls.hp, lagHp: cls.hp,
    mp: cls.mp, maxMp: cls.mp,
    hpPots: START_POTS, mpPots: START_POTS,
    dodgeCd: 0, grabCd: 0, grabTarget: null, grabPhase: 0,
    setCd: 0, setHitCount: 0,
    willKnockdown: false, downT: 0,
    critNext: 0, dodge: null,
    buffs: { lifesteal: 0, stone: 0, haste: 0 },
    state: "idle",
    stateTime: 0,
    animTimer: 0,
    invuln: 0,
    flash: 0,
    superArmor: false,
    sprinting: false,
    eventsFired: 0, landed: false,
    comboNext: 0, comboGrace: 0,
    airSpeed: cls.airWalk, airSwings: 0,
    landT: 0, ghostTimer: 0,
    hitIds: new Set(),
    cds: {},
    links: {},
  };
  applyLoadout(h);
  refill(h);
  return h;
}

export function refill(h) {
  h.hp = h.lagHp = h.maxHp;
  h.mp = h.maxMp;
  h.dodgeCd = 0;
  h.hpPots = Math.max(h.hpPots, START_POTS);
  h.mpPots = Math.max(h.mpPots, START_POTS);
}

let nextEntityId = 1;

export function spawnEnemy(spec) {
  const e = _spawnEnemyBase(spec);
  const diff = currentDifficulty(game.progress);
  const hpMul = diff.hpMul * (spec.hpMul || 1);
  const atkMul = diff.atkMul * (spec.atkMul || 1);
  if (hpMul !== 1) {
    e.hp = Math.round(e.hp * hpMul);
    e.maxHp = e.hp;
    if (Array.isArray(e.parts)) {
      for (const pt of e.parts) {
        pt.hp = Math.max(40, Math.round(pt.hp * hpMul));
        pt.maxHp = pt.hp;
      }
    }
  }
  if (atkMul !== 1) e.atk = Math.round(e.atk * atkMul);
  if (spec.spdMul && spec.spdMul !== 1) e.speed = Math.round(e.speed * spec.spdMul);
  if (spec.customName) e.name = spec.customName;
  if (spec.elite && !e.elite) {
    e.elite = true;
    e.bars = Math.max(e.bars || 1, 2);
    e.maxStagger = Math.max(e.maxStagger || 0, 100);
    e.stagger = 0; e.staggeredT = 0; e.staggerDelay = 0;
  }
  if (spec.hellFoe) { e.hellFoe = true; e.foe = true; e.elite = true; }
  e.airHits = 0;
  e.downT = 0;
  e.juggleWarned = false;
  return e;
}

function _spawnEnemyBase(spec) {
  const id = nextEntityId++;
  if (spec.type === "goblin") {
    return {
      id, type: "goblin", name: "哥布林刀兵",
      x: spec.x, z: spec.z, h: 0, vx: 0, vz: 0, vh: 0,
      facing: -1,
      hp: 88, maxHp: 88, atk: 16, speed: 74,
      rangeX: 40, rangeZ: 18,
      state: "idle", stateTime: 0, aiCd: 0.4 + Math.random() * 0.6,
      flash: 0, shakeT: 0, superArmor: false,
      bars: 1, didHit: false, deadTimer: 0, status: {},
    };
  }
  if (spec.type === "skeleton") {
    const elite = !!spec.elite;
    return {
      id, type: "skeleton",
      name: elite ? "【精英】骸骨重斧将" : "骸骨重斧兵",
      elite,
      x: spec.x, z: spec.z, h: 0, vx: 0, vz: 0, vh: 0,
      facing: -1,
      hp: elite ? 245 : 155, maxHp: elite ? 245 : 155,
      atk: elite ? 32 : 24, speed: elite ? 56 : 48,
      rangeX: 48, rangeZ: 22,
      state: "idle", stateTime: 0, aiCd: 0.5 + Math.random() * 0.6,
      flash: 0, shakeT: 0, superArmor: false,
      bars: elite ? 2 : 1, didHit: false, deadTimer: 0, status: {},
      stagger: 0, maxStagger: elite ? 120 : 0, staggeredT: 0, staggerDelay: 0,
    };
  }
  if (spec.type === "wraith") {
    return {
      id, type: "wraith", name: "霜魂射手",
      x: spec.x, z: spec.z, h: 0, vx: 0, vz: 0, vh: 0,
      facing: -1,
      hp: 118, maxHp: 118, atk: 22, speed: 68,
      rangeX: 215, rangeZ: 24,
      state: "idle", stateTime: 0, aiCd: 0.6 + Math.random() * 0.5,
      flash: 0, shakeT: 0, superArmor: false,
      bars: 1, didHit: false, deadTimer: 0, status: {},
    };
  }
  if (spec.type === "frost_knight") {
    const elite = !!spec.elite;
    return {
      id, type: "frost_knight",
      name: elite ? "【精英】永冻枪卫" : "冰铠猎手",
      elite,
      x: spec.x, z: spec.z, h: 0, vx: 0, vz: 0, vh: 0,
      facing: -1,
      hp: elite ? 310 : 190, maxHp: elite ? 310 : 190,
      atk: elite ? 38 : 28, speed: elite ? 76 : 66,
      rangeX: 62, rangeZ: 22,
      state: "idle", stateTime: 0, aiCd: 0.5 + Math.random() * 0.5,
      flash: 0, shakeT: 0, superArmor: false,
      bars: elite ? 2 : 1, didHit: false, deadTimer: 0, status: {},
      stagger: 0, maxStagger: elite ? 150 : 0, staggeredT: 0, staggerDelay: 0,
    };
  }
  if (spec.type === "apc_berserker" || spec.type === "apc_striker" || spec.type === "apc_ranger" || spec.type === "apc_mage") {
    const APC_CFG = {
      apc_berserker: { name: "深渊狂战 · 巴恩幻影", sprite: "swordsman", hp: 310, atk: 34, speed: 78, rangeX: 56, rangeZ: 24, stagger: 140, color: "#ff3858" },
      apc_striker:   { name: "深渊拳皇 · 凯撒幻影", sprite: "striker", hp: 290, atk: 36, speed: 88, rangeX: 52, rangeZ: 22, stagger: 130, color: "#ffd347" },
      apc_ranger:    { name: "深渊枪侠 · 凯丽幻影", sprite: "ranger", hp: 255, atk: 28, speed: 76, rangeX: 220, rangeZ: 24, stagger: 110, color: "#ff7847" },
      apc_mage:      { name: "深渊魔导 · 赫尔德影", sprite: "mage", hp: 265, atk: 30, speed: 72, rangeX: 225, rangeZ: 26, stagger: 110, color: "#c084fc" },
    }[spec.type];
    return {
      id, type: spec.type, apc: true, apcSprite: APC_CFG.sprite, apcColor: APC_CFG.color,
      name: spec.customName || APC_CFG.name,
      elite: true,
      x: spec.x, z: spec.z, h: 0, vx: 0, vz: 0, vh: 0,
      facing: -1,
      hp: APC_CFG.hp, maxHp: APC_CFG.hp, atk: APC_CFG.atk, speed: APC_CFG.speed,
      rangeX: APC_CFG.rangeX, rangeZ: APC_CFG.rangeZ,
      state: "idle", stateTime: 0, aiCd: 0.45 + Math.random() * 0.4,
      flash: 0, shakeT: 0, superArmor: false,
      bars: 2, didHit: false, deadTimer: 0, status: {},
      stagger: 0, maxStagger: APC_CFG.stagger, staggeredT: 0, staggerDelay: 0,
    };
  }
  if (spec.type === "frost_boss") {
    return {
      id, type: "frost_boss", name: "永冻霜骸领主 · 弗罗斯特",
      x: spec.x, z: spec.z, h: 0, vx: 0, vz: 0, vh: 0,
      facing: -1,
      hp: 1550, maxHp: 1550, atk: 48, speed: 66,
      rangeX: 82, rangeZ: 28,
      state: "idle", stateTime: 0, aiCd: 0.85,
      flash: 0, shakeT: 0, superArmor: false,
      bars: 6, didHit: false, deadTimer: 0,
      enraged: false, summonedAdds: false,
      attackPattern: 0, rushDir: -1,
      frostTargets: null,
      telegraph: null, status: {},
      stagger: 0, maxStagger: 380, staggeredT: 0, staggerDelay: 0,
      parts: [
        { key: "crown", label: "永冻冰冠", short: "冠", hp: 400, maxHp: 400, broken: false, sprite: "frost_crown", glow: "#7ce8ff", offX: 2, offY: 100, dmgBonus: 0.08, frostWeaken: 0.16 },
        { key: "ice_pauldron", label: "寒晶肩铠", short: "甲", hp: 680, maxHp: 680, broken: false, sprite: "frost_pauldron", glow: "#58d5ff", offX: -22, offY: 74, staggerBonus: 0.18 },
      ],
    };
  }
  // Area 1 Boss: Obsidian Minotaur Lord
  return {
    id, type: "boss", name: "暗影牛头巨兽 · 巴尔萨泽",
    x: spec.x, z: spec.z, h: 0, vx: 0, vz: 0, vh: 0,
    facing: -1,
    hp: 1200, maxHp: 1200, atk: 42, speed: 58,
    rangeX: 74, rangeZ: 28,
    state: "idle", stateTime: 0, aiCd: 0.9,
    flash: 0, shakeT: 0, superArmor: false,
    bars: 5, didHit: false, deadTimer: 0,
    enraged: false, summonedAdds: false,
    attackPattern: 0, rushDir: -1,
    leapTarget: null,
    telegraph: null, status: {},
    stagger: 0, maxStagger: 320, staggeredT: 0, staggerDelay: 0,
    parts: [
      { key: "horns", label: "熔岩巨角", short: "角", hp: 310, maxHp: 310, broken: false, sprite: "boss_horn", glow: "#ff6b2b", offX: 10, offY: 96, dmgBonus: 0.08, rushSlow: 0.18 },
      { key: "pauldron", label: "铁棘护肩", short: "甲", hp: 540, maxHp: 540, broken: false, sprite: "boss_pauldron", glow: "#ff9b42", offX: -22, offY: 72, staggerBonus: 0.18 },
    ],
  };
}

export function loadRoom(idx) {
  game.roomIdx = idx;
  game.waveIdx = 0;
  const r = ROOMS[idx];
  if (!(game.visitedRooms instanceof Set)) game.visitedRooms = new Set();
  if (!(game.clearedRooms instanceof Set)) game.clearedRooms = new Set();
  game.visitedRooms.add(r.key);
  const alreadyCleared = !!r.safe || game.clearedRooms.has(r.key);
  game.activeWaves = r.waveVariants?.length ? r.waveVariants[Math.floor(Math.random() * r.waveVariants.length)] : r.waves;
  game.roomCleared = alreadyCleared;
  game.enemies = [];
  game.enemyProjectiles = [];
  game.hazards = (r.hazards || []).map((hz, i) => ({
    id: 5000 + i,
    kind: hz.kind,
    x: hz.x, z: hz.z,
    rx: hz.rx || 34, rz: hz.rz || 16,
    timer: hz.phase || 0,
    cycle: hz.kind === "ice_geyser" ? 4.8 : 4.6,
    hitCd: 0,
  }));
  game.props = r.props.map((p, i) => ({
    id: 10000 + idx * 100 + i,
    kind: p.kind,
    x: p.x, z: p.z,
    hp: p.kind === "chest" ? 2 : 1,
    flash: 0, shakeT: 0, alive: !(alreadyCleared && (p.kind === "chest" || p.kind === "shrine_fairy")),
  }));
  game.allies = [];
  game.debris = [];
  game.projectiles = [];
  game.pickups = [];
  game.slashes = [];
  game.shocks = [];
  game.impacts = [];
  game.ghosts = [];
  game.pillars = [];
  game.cutIn = null;
  game.epicShine = null;
  game.roomFade = 1;
  game.hellPillarSpawned = false;
  game.hellPillarBroken = false;
  game.hellSquadSpawned = false;
  game.prologueRescued = false;
  if (!r.tower) game.tower = null;
  game.bossSpeech = r.boss ? {
    bossType: r.area === 2 ? "frost_boss" : "boss",
    name: r.area === 2 ? "永冻霜骸领主 · 弗罗斯特" : "暗影牛头巨兽 · 巴尔萨泽",
    text: r.area === 2 ? "「踏入永冻王座者，唯有化作永恒的冰雕！」" : "「蝼蚁，在深渊熔核的烈焰前颤抖吧！」",
    color: r.area === 2 ? "#7ee8ff" : "#ff5263",
    age: 0, dur: 2.8,
  } : r.prologue ? {
    bossType: "seria",
    name: "赛丽亚 · 克鲁敏",
    text: "「冒险家，救救我！哥布林群突然围住了幽暗密林！」",
    color: "#ffe275",
    age: 0, dur: 3.6,
  } : null;
  game.victoryCards = null;
  game.callouts = [];
  game.hero.x = 76;
  game.hero.z = 212;
  game.hero.h = 0;
  game.hero.vx = game.hero.vz = game.hero.vh = 0;
  game.hero.facing = 1;
  game.hero.state = "idle";
  game.hero.stateTime = 0;
  game.camX = 0;
  game.camLead = 0;
  game.camZoom = roomBaseZoom(r);
  game.camZoomPunch = 0;
  game.camFocus = null;
  resetMist();
  resetPostFx();
  game.hitboxFlashes = [];
  // Entering any safe room automatically restores HP/MP like a DNF town / fairy room
  if (r.safe) refill(game.hero);
  game.bannerText = r.boss ? "WARNING · 领主降临" : r.name;
  game.bannerSub = r.sub;
  game.bannerTimer = 2.4;
  if (!alreadyCleared) spawnWave(0);
  if (r.boss) {
    const boss = game.enemies.find((e) => e.type === "boss" || e.type === "frost_boss");
    sfx.bossRoar(boss?.x ?? null);
    if (boss && !alreadyCleared) {
      game.camFocus = { x: boss.x, zoom: 0.96, timer: 1.25, dur: 1.25 };
      triggerWorldShock(boss.x, boss.z - 36, 0.95, 0.46, 0.44);
    }
  }
}

export function spawnWave(wIdx) {
  const r = ROOMS[game.roomIdx];
  const waves = game.activeWaves || r.waves;
  game.waveIdx = wIdx;
  const wave = waves[wIdx] || [];
  for (const s of wave) {
    const e = spawnEnemy(s);
    game.enemies.push(e);
    burstParticles(e.x, e.z, 18, 12, (e.type === "boss" || e.type === "frost_boss") ? "#ff4757" : "#a074ff", 70);
  }
}

export function selectClass(classId) {
  if (!switchClass(classId)) return false;
  if (game.mode === "title") {
    game.hero = createHero(classId);
    game.hero.x = 76;
    game.hero.z = 212;
  }
  return true;
}

export function roomBaseZoom(r) {
  if (!r) return 0.88;
  const desired = r.safe ? 0.88 : r.boss ? 0.86 : 0.83;
  return Math.min(1, Math.max(W / Math.max(W, r.width || W), desired));
}

export function openCharacterSelect() {
  game.mode = "title";
  game.hero = createHero(currentClassId());
  game.roomIdx = 0;
  game.camX = 0;
  game.camZoom = 0.88;
  game.enemies = [];
  game.enemyProjectiles = [];
  game.projectiles = [];
  game.allies = [];
  game.slashes = [];
  game.shocks = [];
  game.impacts = [];
  game.ghosts = [];
  game.pillars = [];
  game.cutIn = null;
  game.roomFade = 0;
  game.bossSpeech = null;
  game.victoryCards = null;
  game.callouts = [];
}

export function startRun(roomKey = "camp") {
  game.mode = "play";
  Object.assign(game, {
    timeScale: 1, slowMoTimer: 0, hitStop: 0, shake: 0, kickX: 0, dimAlpha: 0, screenFlash: 0, hurtVig: 0,
    combo: 0, comboTimer: 0, lastTarget: null, lastTargetTimer: 0, epicBuffTimer: 0,
    runTime: 0, score: 0, hitsTaken: 0, kills: 0, maxCombo: 0, deaths: 0, epicCollected: false,
    tokens: START_TOKENS,
    blessing: false,
    hellMode: false,
    hellCleared: false,
    hellPillarSpawned: false,
    hellPillarBroken: false,
    hellSquadSpawned: false,
    visitedRooms: new Set(),
    clearedRooms: new Set(),
    hazards: [],
    tower: null,
    victoryCards: null,
    callouts: [],
    particles: [], popups: [],
  });
  game.hero = createHero();
  const idx = Math.max(0, ROOMS.findIndex((r) => r.key === roomKey));
  loadRoom(idx);
  if (ROOMS[idx].anvil) {
    game.hero.x = ROOMS[idx].anvil.x - 32;
    game.hero.z = ROOMS[idx].anvil.z + 6;
  }
}

// DNF Resurrection Token: revive right where you fell with full HP/MP + shockwave knockback!
export function reviveHero() {
  if (game.mode !== "revive" || game.tokens <= 0 || !game.hero) return false;
  const h = game.hero;
  game.tokens -= 1;
  game.mode = "play";
  h.hp = h.lagHp = h.maxHp;
  h.mp = h.maxMp;
  h.invuln = 2.0;
  h.state = "idle";
  h.stateTime = 0;
  h.vx = h.vz = h.vh = 0;
  h.h = 0;
  game.screenFlash = 0.45;
  addShake(8);
  sfx.epicBeam();
  spawnShock(h.x, h.z, 92, ["#ffffff", "#ffd347", "#ffaa2b", "#fff5c2"]);
  burstParticles(h.x, h.z, 30, 32, "#ffd347", 150, -120);
  addPopup(h.x, h.z - 68, `复活成功! (剩余 ${game.tokens} 币)`, "#ffd347", 1.25);
  // Push nearby enemies back safely so player never gets spawn-trapped
  for (const e of game.enemies) {
    if (e.hp <= 0) continue;
    const dx = e.x - h.x;
    if (Math.abs(dx) < 120) {
      e.vx = (dx >= 0 ? 1 : -1) * 220;
      if (e.type !== "boss" && e.type !== "frost_boss") {
        e.state = "hurt";
        e.stateTime = 0;
        e.vh = -140;
        e.h = Math.max(e.h, 2);
      }
    }
  }
  return true;
}

export function continueFromOverlay() {
  if (game.mode === "title") {
    const needPrologue = !game.progress?.prologueDone && !hasProgress();
    startRun(needPrologue ? "prologue" : "camp");
  }
  else if (game.mode === "revive" && game.time - game.overlayAt > 0.35) reviveHero();
  else if ((game.mode === "victory" || game.mode === "gameover") && game.time - game.overlayAt > 0.6) startRun();
}

export function nearAnvil() {
  const r = ROOMS[game.roomIdx], h = game.hero;
  const pt = r.anvil || r.kiri;
  if (!pt || h.h > 0) return false;
  const atAnvil = r.anvil && Math.abs(h.x - r.anvil.x) <= 46 && Math.abs(h.z - r.anvil.z) <= 34;
  const atKiri = r.kiri && Math.abs(h.x - r.kiri.x) <= 44 && Math.abs(h.z - r.kiri.z) <= 34;
  return !!(atAnvil || atKiri);
}

export function nearSeria() {
  const npc = ROOMS[game.roomIdx].npc, h = game.hero;
  return !!npc && h.h <= 0 && Math.abs(h.x - npc.x) <= 44 && Math.abs(h.z - npc.z) <= 34;
}

export function nearNorton() {
  const n = ROOMS[game.roomIdx].norton, h = game.hero;
  return !!n && h.h <= 0 && Math.abs(h.x - n.x) <= 46 && Math.abs(h.z - n.z) <= 34;
}

function buildVictoryCards(area) {
  const diff = currentDifficulty(game.progress);
  const goldAmt = Math.round((area === 2 ? 950 : 650) * diff.rewardMul);
  const drop = rollLoot("chest", game.hero.classId, game.progress);
  const cards = [
    { kind: "gold", title: "巨额金币袋", sub: `+${goldAmt} 金币`, color: "#ffd347", value: goldAmt, flipped: false, flipT: 0 },
    {
      kind: "loot",
      title: drop ? `[${RARITY[drop.item.rarity].name}] ${drop.item.name}` : "史诗碎片礼袋",
      sub: drop ? "随机稀有/史诗装备" : "+500 金币",
      color: drop ? RARITY[drop.item.rarity].color : "#ffd347",
      itemId: drop?.id || null,
      value: 500,
      flipped: false, flipT: 0,
    },
    { kind: "forge", title: "凯丽强化券", sub: "当前武器免费 +1", color: "#d66bff", flipped: false, flipT: 0 },
    { kind: "supply", title: "冒险补给箱", sub: "复活币+1 & 满药水", color: "#58d5ff", flipped: false, flipT: 0 },
  ];
  // Rotate card order cleanly based on run score so positions vary every clear
  const shift = Math.abs(Math.floor(game.score)) % cards.length;
  const ordered = cards.slice(shift).concat(cards.slice(0, shift));
  return { cards: ordered, freeLeft: 1, paidUsed: false, notice: "点击或按 1-4 免费翻开 1 张通关奖励牌！" };
}

export function flipVictoryCard(idx) {
  const vc = game.victoryCards;
  if (game.mode !== "victory" || !vc || idx < 0 || idx >= vc.cards.length) return false;
  const c = vc.cards[idx];
  if (c.flipped) return false;
  if (vc.freeLeft > 0) {
    vc.freeLeft -= 1;
  } else if (!vc.paidUsed) {
    if (game.progress.gold < 300) {
      vc.notice = "金币不足 300，无法加翻黄金牌";
      return false;
    }
    game.progress.gold -= 300;
    vc.paidUsed = true;
  } else {
    vc.notice = "本次通关翻牌次数已用完，按 ENTER 返回城镇";
    return false;
  }

  c.flipped = true;
  c.flipT = 0.01;
  const h = game.hero;
  if (c.kind === "gold") {
    game.progress.gold += c.value;
    vc.notice = `翻牌获得 ${c.value} 金币！`;
    sfx.coin();
  } else if (c.kind === "loot") {
    if (c.itemId) {
      const res = collectLoot(game.progress, c.itemId, { toBag: true });
      vc.notice = res?.isNew
        ? `★ 解锁装备 [${res.rarity.name}] ${res.item.name}！`
        : res?.storedInBag
          ? `获得 [${res.rarity.name}] ${res.item.name}（已放入待分解背包）`
          : `重复装备折算 +${res?.bonusGold || 260} 金币！`;
    } else {
      game.progress.gold += c.value;
      vc.notice = `获得 ${c.value} 金币！`;
    }
    sfx.epicBeam();
  } else if (c.kind === "forge") {
    const wid = h.loadout.weapon;
    const cur = game.progress.forged[wid] || 0;
    if (cur < MAX_FORGE) {
      game.progress.forged[wid] = cur + 1;
      applyLoadout(h);
      const wName = EQUIP_SLOTS.weapon.items[wid]?.name || "武器";
      vc.notice = `★ ${wName} 免费强化至 +${cur + 1}！`;
      sfx.forgeSuccess();
    } else {
      game.progress.gold += 600;
      vc.notice = "当前武器已满级，折算 +600 金币！";
      sfx.coin();
    }
  } else if (c.kind === "supply") {
    game.tokens = Math.min(MAX_TOKENS, game.tokens + 1);
    h.hpPots = MAX_POTS;
    h.mpPots = MAX_POTS;
    vc.notice = "获得复活币 +1 且红蓝药水补满！";
    sfx.cardFlip();
  }
  if (vc.freeLeft === 0 && !vc.paidUsed) {
    vc.notice += "（可再花 300 金币加翻 1 张黄金牌）";
  }
  writeSave();
  return true;
}

export function restAtTown() {
  const room = ROOMS[game.roomIdx];
  refill(game.hero);
  game.tokens = START_TOKENS;
  sfx.potion();
  if (room.anvil) burstParticles(room.anvil.x, room.anvil.z, 20, 20, "#ffd347", 90, -90);
  writeSave();
}

export function travelTo(key) {
  const idx = ROOMS.findIndex((r) => r.key === key && r.safe);
  if (idx < 0) return;
  game.hellMode = false;
  game.tower = null;
  game.labyrinth = null;
  loadRoom(idx);
  if (ROOMS[idx].anvil) {
    game.hero.x = ROOMS[idx].anvil.x - 32;
    game.hero.z = ROOMS[idx].anvil.z + 6;
  }
  game.tokens = START_TOKENS;
  sfx.portal();
  writeSave();
}

export const TOWER_AFFIXES = [
  { name: "魔能增幅", desc: "敌血 +15%", hp: 1.15, atk: 1.0, spd: 1.0, gold: 1.15 },
  { name: "嗜血狂怒", desc: "敌攻 +18%", hp: 1.0, atk: 1.18, spd: 1.05, gold: 1.25 },
  { name: "迅捷幻影", desc: "敌速 +20%", hp: 1.05, atk: 1.08, spd: 1.2, gold: 1.3 },
  { name: "黄金狂潮", desc: "金币翻倍!", hp: 1.1, atk: 1.1, spd: 1.0, gold: 2.0 },
];

export function launchDungeon(area = 1, hell = false) {
  const p = game.progress;
  if (hell) {
    if ((p.hellTickets || 0) < 1) return false;
    p.hellTickets -= 1;
  }
  game.mode = "play";
  game.hellMode = !!hell;
  game.hellCleared = false;
  game.tower = null;
  game.labyrinth = null;
  game.tokens = START_TOKENS;
  refill(game.hero);
  const startKey = area === 2 ? "frost_hall" : "corridor";
  const idx = Math.max(0, ROOMS.findIndex((r) => r.key === startKey));
  loadRoom(idx);
  if (hell) {
    addCallout("HELL MODE!", "第2房间将降临深渊派对柱", "#e879f9");
  }
  sfx.portal();
  writeSave();
  return true;
}

export function spawnTowerFloor(floor) {
  const affix = TOWER_AFFIXES[(floor - 1) % TOWER_AFFIXES.length];
  const isBossFloor = floor % 5 === 0;
  const hpScale = (1 + (floor - 1) * 0.16) * affix.hp;
  const atkScale = (1 + (floor - 1) * 0.09) * affix.atk;
  game.tower = { active: true, floor, affix, nextTimer: 0 };
  game.enemies = [];
  game.enemyProjectiles = [];
  game.roomCleared = false;
  if (isBossFloor) {
    const bType = floor % 10 === 0 ? "frost_boss" : "boss";
    const boss = spawnEnemy({ type: bType, x: 430, z: 206, hpMul: 0.78 * hpScale, atkMul: atkScale, spdMul: affix.spd });
    boss.name = `绝望第${floor}层 · ${boss.name}`;
    game.enemies.push(boss);
    sfx.bossRoar();
    game.bannerText = `绝望之塔 · 第 ${floor} 层 [领主]`;
    game.bannerSub = `词缀：${affix.name}（${affix.desc}）· 击破必掉宝珠与深渊票`;
  } else {
    const types = ["goblin", "skeleton", "wraith", "frost_knight"];
    const count = 3 + Math.min(4, Math.floor(floor / 2));
    for (let i = 0; i < count; i++) {
      const t = types[(floor + i) % types.length];
      const elite = i === 0 && floor >= 2;
      const e = spawnEnemy({
        type: t, elite,
        x: 310 + (i % 4) * 58,
        z: 184 + (i % 3) * 24,
        hpMul: hpScale, atkMul: atkScale, spdMul: affix.spd,
      });
      game.enemies.push(e);
    }
    game.bannerText = `绝望之塔 · 第 ${floor} 层`;
    game.bannerSub = `词缀：${affix.name}（${affix.desc}）`;
  }
  game.bannerTimer = 2.2;
}

export function startTower(startFloor = 1) {
  const idx = ROOMS.findIndex((r) => r.key === "tower");
  if (idx < 0) return false;
  game.mode = "play";
  game.hellMode = false;
  game.labyrinth = null;
  game.tokens = START_TOKENS;
  refill(game.hero);
  loadRoom(idx);
  spawnTowerFloor(Math.max(1, startFloor));
  sfx.portal();
  writeSave();
  return true;
}

export function startLabyrinth(seed = null) {
  const useSeed = seed !== null && Number.isFinite(Number(seed))
    ? Math.max(1, Math.floor(Math.abs(Number(seed))))
    : Math.floor(1000 + Math.random() * 89999);
  const plan = mountLabyrinthRooms(ROOMS, useSeed);
  game.mode = "play";
  game.hellMode = false;
  game.tower = null;
  game.labyrinth = { seed: plan.seed, theme: plan.theme, affix: plan.affix, count: plan.rooms.length };
  game.visitedRooms = new Set();
  game.clearedRooms = new Set();
  game.tokens = START_TOKENS;
  refill(game.hero);
  loadRoom(plan.startIdx);
  addCallout("WFC!", `${plan.theme.name} · ${plan.affix.name} (${plan.rooms.length}房)`, "#f59e0b");
  sfx.portal();
  writeSave();
  return plan;
}

function updateWorldEffects(dt) {
  const h = game.hero;
  const r = ROOMS[game.roomIdx];

  if (game.dimAlpha > 0) game.dimAlpha = Math.max(0, game.dimAlpha - 1.2 * dt);
  if (game.bannerTimer > 0) game.bannerTimer = Math.max(0, game.bannerTimer - dt);
  if (game.epicBuffTimer > 0) game.epicBuffTimer = Math.max(0, game.epicBuffTimer - dt);
  if (game.lastTargetTimer > 0) game.lastTargetTimer = Math.max(0, game.lastTargetTimer - dt);
  if (game.comboTimer > 0) {
    game.comboTimer -= dt;
    if (game.comboTimer <= 0) game.combo = 0;
  }

  for (let i = game.pillars.length - 1; i >= 0; i--) {
    const p = game.pillars[i];
    if (p.delay > 0) { p.delay -= dt; continue; }
    if (p.age === 0) {
      const pPal = CLASSES[h.classId]?.pillarPal;
      sfx.hit(true);
      addShake(4.5);
      burstParticles(p.x, p.z, 14, 16, pPal ? pPal[2] : "#ff3c5c", 130, 220);
    }
    p.age += dt;
    if (p.age <= 0.25) {
      for (const e of game.enemies) {
        if (e.hp <= 0 || p.hitIds.has(e.id)) continue;
        if (Math.abs(e.x - p.x) <= 36 && Math.abs(e.z - p.z) <= 32) {
          p.hitIds.add(e.id);
          const dmg = Math.round(h.atk * 4.5 * bonusMul(e, false, { skill: true, awaken: true }));
          e.hp = Math.max(0, e.hp - dmg);
          onDamageDealt(dmg);
          e.flash = 0.14; e.shakeT = 0.16;
          game.lastTarget = e; game.lastTargetTimer = 4.5;
          game.score += dmg * 3;
          registerCombo(1);
          if (e.type !== "boss" && e.type !== "frost_boss") { e.state = "hurt"; e.stateTime = 0; e.vh = -215; e.h = Math.max(e.h, 2); }
          const spark = CLASSES[h.classId].look?.spark || "#ff66ff";
          addPopup(e.x, e.z - e.h - 56, `CRIT ${dmg}!`, spark, 1.3);
          burstParticles(e.x, e.z, e.h + 28, 8, spark, 135);
          spawnImpact(e.x, e.z, e.h + 30, h.facing, spark, true);
          game.hitStop = Math.max(game.hitStop, 0.045);
          if (e.hp <= 0) onEnemyKilled(e);
        }
      }
      for (const pr of game.props) {
        if (!pr.alive || pr.kind !== "dummy" || p.hitIds.has(pr.id)) continue;
        if (Math.abs(pr.x - p.x) <= 38 && Math.abs(pr.z - p.z) <= 34) {
          p.hitIds.add(pr.id);
          const dmg = Math.round(h.atk * 4.5);
          pr.flash = 0.12; pr.shakeT = 0.24; pr.wobbleDir = h.facing;
          registerCombo(1);
          addPopup(pr.x, pr.z - 56, `CRIT ${dmg}!`, CLASSES[h.classId].look?.spark || "#ffd347", 1.2);
          burstParticles(pr.x, pr.z, 28, 8, "#ffd347", 120);
        }
      }
    }
    if (p.age >= p.dur) game.pillars.splice(i, 1);
  }

  for (const p of game.props) {
    if (p.flash > 0) p.flash = Math.max(0, p.flash - dt);
    if (p.shakeT > 0) p.shakeT = Math.max(0, p.shakeT - dt);
    if (p.alive && p.kind === "shrine_fairy" && Math.abs(h.x - p.x) <= 34 && Math.abs(h.z - p.z) <= 24) {
      p.alive = false;
      const healHp = Math.round(h.maxHp * 0.35);
      const healMp = Math.round(h.maxMp * 0.45);
      h.hp = Math.min(h.maxHp, h.hp + healHp);
      h.lagHp = h.hp;
      h.mp = Math.min(h.maxMp, h.mp + healMp);
      h.buffs.haste = Math.max(h.buffs.haste || 0, 8.0);
      sfx.questClear();
      spawnShock(p.x, p.z, 54, ["#ffffff", "#7ef0a6", "#58d5ff", "#fff8c2"]);
      burstParticles(p.x, p.z, 26, 24, "#7ef0a6", 125, -80);
      addPopup(p.x, p.z - 58, `精灵圣泉祝福! +${healHp}HP +${healMp}MP`, "#7ef0a6", 1.12);
      addCallout("FAIRY SHRINE!", "恢复血蓝 · 急速 8.0s", "#7ef0a6");
    }
  }

  for (const hz of (game.hazards || [])) {
    hz.timer = (hz.timer + dt) % hz.cycle;
    if (hz.hitCd > 0) hz.hitCd = Math.max(0, hz.hitCd - dt);
    const activeStart = hz.cycle - 1.15;
    if (hz.timer >= activeStart && hz.hitCd <= 0) {
      const isLava = hz.kind === "lava_vent";
      if (Math.abs(h.x - hz.x) <= hz.rx && Math.abs(h.z - hz.z) <= hz.rz && h.h < 28 && h.invuln <= 0) {
        hz.hitCd = 0.7;
        damageHero(isLava ? 16 : 18, hz.x, 75, 105);
        addPopup(hz.x, hz.z - 42, isLava ? "熔岩灼伤!" : "寒冰刺伤!", isLava ? "#ff7836" : "#7ee8ff", 0.96);
      }
      for (const e of game.enemies) {
        if (e.hp <= 0 || e.type === "boss" || e.type === "frost_boss") continue;
        if (Math.abs(e.x - hz.x) <= hz.rx && Math.abs(e.z - hz.z) <= hz.rz && e.h < 24) {
          hz.hitCd = Math.max(hz.hitCd, 0.55);
          const hd = isLava ? 18 : 16;
          e.hp = Math.max(0, e.hp - hd);
          e.flash = 0.06;
          addPopup(e.x, e.z - 36, `${hd}`, isLava ? "#ff9b42" : "#7ee8ff", 0.85);
          if (e.hp <= 0) onEnemyKilled(e);
        }
      }
    }
  }

  for (let i = game.pickups.length - 1; i >= 0; i--) {
    const pk = game.pickups[i];
    pk.age += dt;
    if (pk.h > 0 || pk.vh < 0) {
      pk.vh += 560 * dt;
      pk.h -= pk.vh * dt;
      pk.x += pk.vx * dt;
      pk.z += pk.vz * dt;
      if (pk.h <= 0) {
        pk.h = 0;
        if (pk.vh > 90) { pk.vh = -pk.vh * 0.42; pk.vx *= 0.6; pk.vz *= 0.6; }
        else { pk.vh = 0; pk.vx = 0; pk.vz = 0; }
      }
      pk.x = Math.max(24, Math.min(r.width - 24, pk.x));
      pk.z = Math.max(FLOOR_TOP + 6, Math.min(FLOOR_BOT - 4, pk.z));
    }

    if (pk.age > 0.28 && Math.abs(h.x - pk.x) <= 28 && Math.abs(h.z - pk.z) <= 24) {
      if (pk.kind === "coin") {
        game.progress.gold += pk.value;
        sfx.coin();
        addPopup(pk.x, pk.z - 22, `+${pk.value} 金币`, "#ffd347", 0.85);
      } else if (pk.kind === "hp") {
        if (h.hp < h.maxHp * 0.82) {
          const heal = Math.round(h.maxHp * 0.35);
          h.hp = Math.min(h.maxHp, h.hp + heal);
          addPopup(pk.x, pk.z - 24, `+${heal} HP`, "#ff5e6c", 1.0);
        } else if (h.hpPots < MAX_POTS) {
          h.hpPots += 1;
          addPopup(pk.x, pk.z - 24, "红药 +1", "#ff5e6c", 0.95);
        } else {
          h.hp = h.maxHp;
          addPopup(pk.x, pk.z - 24, "HP 全满", "#ff5e6c", 0.95);
        }
        sfx.potion();
      } else if (pk.kind === "mp") {
        if (h.mp < h.maxMp * 0.78) {
          const rec = Math.round(h.maxMp * 0.45);
          h.mp = Math.min(h.maxMp, h.mp + rec);
          addPopup(pk.x, pk.z - 24, `+${rec} MP`, "#58b8ff", 1.0);
        } else if (h.mpPots < MAX_POTS) {
          h.mpPots += 1;
          addPopup(pk.x, pk.z - 24, "蓝药 +1", "#58b8ff", 0.95);
        } else {
          h.mp = h.maxMp;
          addPopup(pk.x, pk.z - 24, "MP 全满", "#58b8ff", 0.95);
        }
        sfx.potion();
      } else if (pk.kind === "loot") {
        const res = collectLoot(game.progress, pk.itemId, { toBag: true });
        if (res) {
          sfx.potion();
          burstParticles(pk.x, pk.z, 18, 20, res.rarity.color, 95, -100);
          if (res.isNew) {
            addPopup(pk.x, pk.z - 42, `★ 解锁 [${res.rarity.name}] ${res.item.name}`, res.rarity.color, 1.15);
          } else if (res.storedInBag) {
            addPopup(pk.x, pk.z - 42, `收入分解包: [${res.rarity.name}] ${res.item.name}`, res.rarity.color, 1.0);
          } else {
            addPopup(pk.x, pk.z - 42, `${res.item.name} 折算 +${res.bonusGold} 金币`, "#ffd347", 1.05);
          }
          writeSave();
        }
      } else if (pk.kind === "epic") {
        const { isEpic, drop } = rollBossClearDrop(h.classId, game.progress);
        const dropRes = drop ? collectLoot(game.progress, drop.id, { toBag: true }) : null;
        game.progress.gold += r.area === 2 ? 1200 : 800;
        if (!game.progress.mats) game.progress.mats = { cubes: 0, souls: 0 };
        game.progress.mats.cubes += r.area === 2 ? 12 : 8;
        awardExp(r.area === 2 ? 420 : 280);
        game.epicCollected = true;
        game.score += isEpic ? 10000 : 6500;
        if (isEpic && dropRes) {
          sfx.epicBeam();
          addPopup(pk.x, pk.z - 44, `★ 闪光！[史诗] ${dropRes.item.name} !! ★`, "#ffd347", 1.35);
          addCallout("EPIC SHINE!!", `领主闪光掉落 ${dropRes.item.name}!`, "#ffd347");
        } else {
          sfx.questClear();
          const label = dropRes ? `通关获得 [${dropRes.rarity.name}] ${dropRes.item.name} + 无色晶块` : "领主击破 · 通关奖励!";
          addPopup(pk.x, pk.z - 40, label, dropRes?.rarity?.color || "#8fe4ff", 1.15);
        }
        game.mode = "victory";
        game.overlayAt = game.time;
        game.progress.clears += 1;
        if (game.progress.stats && (game.progress.difficulty === "master" || game.progress.difficulty === "abyss")) {
          game.progress.stats.masterClears = (game.progress.stats.masterClears || 0) + 1;
        }
        game.victoryCards = buildVictoryCards(r.area || 1);
        writeSave();
      }
      game.pickups.splice(i, 1);
    }
  }

  for (let i = game.slashes.length - 1; i >= 0; i--) {
    game.slashes[i].life -= dt;
    if (game.slashes[i].life <= 0) game.slashes.splice(i, 1);
  }
  for (let i = game.shocks.length - 1; i >= 0; i--) {
    game.shocks[i].age += dt;
    if (game.shocks[i].age >= game.shocks[i].dur) game.shocks.splice(i, 1);
  }
  for (let i = game.hitboxFlashes.length - 1; i >= 0; i--) {
    game.hitboxFlashes[i].life -= dt;
    if (game.hitboxFlashes[i].life <= 0) game.hitboxFlashes.splice(i, 1);
  }

  const baseZoom = roomBaseZoom(r);
  if (game.camZoomPunch > 0) game.camZoomPunch = Math.max(0, game.camZoomPunch - dt * 0.28);
  // Boss intro / dramatic camera focus yields immediately once player moves or acts
  if (game.camFocus) {
    game.camFocus.timer -= dt;
    if (game.camFocus.timer <= 0 || (h.state !== "idle" && game.camFocus.timer < game.camFocus.dur - 0.18)) {
      game.camFocus = null;
    }
  }
  const punchZoom = (game.dimAlpha > 0.1 ? 0.085 : 0) + (game.slowMoTimer > 0 ? 0.055 : 0) + (game.camZoomPunch || 0);
  const focusZoom = game.camFocus ? game.camFocus.zoom : 0;
  const targetZoom = Math.min(1.12, Math.max(focusZoom, baseZoom + punchZoom));
  const curZoom = game.camZoom || baseZoom;
  const zoomRate = targetZoom > curZoom ? 7.2 : 4.4;
  game.camZoom = curZoom + (targetZoom - curZoom) * Math.min(1, dt * zoomRate);
  const visW = W / Math.max(0.7, game.camZoom || 1);

  const wantLead = h.facing * (h.sprinting ? 52 : 28);
  game.camLead += (wantLead - game.camLead) * Math.min(1, dt * 4.8);
  const maxCam = Math.max(0, r.width - visW);
  const anchorX = game.camFocus ? game.camFocus.x : (h.x + game.camLead);
  const targetCam = Math.max(0, Math.min(maxCam, anchorX - visW * 0.48));
  const camRate = game.camFocus ? 5.2 : 8.5;
  if (Math.abs(targetCam - game.camX) > 2.5 || targetCam === 0 || targetCam === maxCam) {
    game.camX += (targetCam - game.camX) * Math.min(1, dt * camRate);
  }
}

export function tick(dt) {
  game.time += dt;
  if (game.motes.length < 24) {
    game.motes.push({
      x: Math.random() * W, y: 20 + Math.random() * 200,
      vx: -6 - Math.random() * 10, vy: -4 - Math.random() * 6,
      a: 0.25 + Math.random() * 0.45,
    });
  }
  for (const m of game.motes) {
    m.x += m.vx * dt; m.y += m.vy * dt;
    if (m.x < 0) m.x = W;
    if (m.y < 10) m.y = 220;
  }

  if (game.mode === "victory" && game.victoryCards) {
    for (const c of game.victoryCards.cards) {
      if (c.flipped && c.flipT < 1) c.flipT = Math.min(1, c.flipT + dt * 4.5);
    }
  }
  if (game.roomFade > 0) game.roomFade = Math.max(0, game.roomFade - dt * 3.5);
  if (game.bossSpeech) {
    game.bossSpeech.age += dt;
    if (game.bossSpeech.age >= game.bossSpeech.dur) game.bossSpeech = null;
  }
  if (game.mode !== "play") {
    sfx.updateMuffle(dt);
    return;
  }

  if (game.slowMoTimer > 0) {
    game.slowMoTimer -= dt;
    if (game.slowMoTimer <= 0) game.timeScale = 1;
  }
  const sdt = dt * game.timeScale;
  game.runTime += dt;
  game.screenFlash = Math.max(0, game.screenFlash - 2.2 * dt);
  game.hurtVig = Math.max(0, game.hurtVig - 2.4 * dt);
  if (game.cutIn) {
    game.cutIn.age += dt;
    if (game.cutIn.age >= game.cutIn.dur) game.cutIn = null;
  }
  if (game.epicShine) {
    game.epicShine.age += dt;
    if (game.epicShine.age >= game.epicShine.dur) game.epicShine = null;
  }
  if (game.tower?.active && game.tower.nextTimer > 0) {
    game.tower.nextTimer -= dt;
    if (game.tower.nextTimer <= 0) {
      game.tower.nextTimer = 0;
      spawnTowerFloor(game.tower.floor + 1);
    }
  }

  if (game.hitStop > 0) {
    game.hitStop -= dt;
    updateFx(dt);
    return;
  }

  tickBuffers(dt);
  updateHero(sdt);
  updateEnemies(sdt);
  updateAllies(sdt);
  updateProjectiles(sdt);
  updateDebris(sdt, ROOMS[game.roomIdx]);
  updateMist(sdt);
  updateWorldEffects(sdt);
  updateFx(sdt);
  sfx.updateMuffle(dt);
  updateHints();
}
