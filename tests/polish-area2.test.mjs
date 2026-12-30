import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { buffer, cast, down, env, fresh, game, render, roomIndex, step, tap, up, world } from "./harness.mjs";
import { IMG } from "../public/js/assets.js";
import { bonusMul, strikeEnemy } from "../public/js/combat.js";
import { SKILL_ICON_ATLASES, skillIconCss, skillIconSpec } from "../public/js/data/icons.js";
import { WEAPONS } from "../public/js/data/items.js";
import { PLATE_LIGHTING } from "../public/js/data/lighting.js";
import { ROOMS } from "../public/js/data/rooms.js";
import { SKILLS } from "../public/js/data/skills.js";
import { SPRITES } from "../public/js/data/sprites.js";
import { settings } from "../public/js/settings.js";
import { MAX_DEBRIS, spawnPropDebris } from "../public/js/debris.js";
import { MAX_PARTICLES, burstParticles } from "../public/js/fx.js";
import { collectDynamicLights, sampleLightAt } from "../public/js/lighting.js";
import { enemyFrame, heroFrame } from "../public/js/render.js";
import { buildStageReliefLights, getStageLightStatus, renderStagePlateRelit } from "../public/js/stageLight.js";
import { forgeTierStyle, getWeaponHiBitSprite, renderWeaponStageFrame, setWeaponStageLook, triggerWeaponStageSurge, unmountWeaponStage } from "../public/js/weaponStage.js";
import { importSave, loadSave } from "../public/js/save.js";
import { drawVfx } from "../public/js/vfx.js";

test("输入缓冲：普攻保持 0.14s，技能/觉醒放宽至 0.26~0.30s", () => {
  fresh();
  tap("KeyJ");
  assert.equal(buffer.attack, 0.14);
  tap("KeyU");
  assert.ok(buffer.weapon >= 0.26, `weapon buffer ${buffer.weapon}`);
  tap("KeyO");
  assert.ok(buffer.awaken >= 0.28, `awaken buffer ${buffer.awaken}`);
});

test("粒子数量上限：大量爆发时严格不超过 MAX_PARTICLES 且渲染正常", () => {
  fresh();
  game.particles = [];
  for (let i = 0; i < 40; i++) burstParticles(200, 200, 20, 30, "#ffd347", 120);
  assert.ok(game.particles.length <= MAX_PARTICLES, `particles ${game.particles.length}`);
  const b = env.randCount;
  render();
  assert.equal(env.randCount, b);
});

test("存档读写校验：合法存档保留等级、金币与凯丽强化进度", () => {
  fresh();
  const v1 = JSON.stringify({
    version: 1,
    current: "swordsman",
    chars: {
      swordsman: { gold: 888, level: 5, exp: 40, forged: { rusty_greatsword: 4 } },
    },
  });
  importSave(v1);
  assert.equal(game.progress.gold, 888);
  assert.equal(game.progress.level, 5);
  assert.equal(game.progress.forged.rusty_greatsword, 4);
  game.progress = null;
  loadSave();
  assert.equal(game.progress.gold, 888);
});

test("多怪软分离与攻击令牌上限：同点 5 怪会自动分散且同时出招不超过 2 只", () => {
  const h = fresh({ dx: 26 });
  game.enemies = Array.from({ length: 5 }, () => {
    const e = world.spawnEnemy({ type: "goblin", x: h.x + 28, z: h.z });
    e.aiCd = 0;
    return e;
  });
  let maxAttackers = 0;
  step(45, () => {
    const attacking = game.enemies.filter((e) => e.hp > 0 && (e.state === "windup" || e.state === "attack")).length;
    if (attacking > maxAttackers) maxAttackers = attacking;
  });
  const xs = game.enemies.map((e) => e.x);
  const spread = Math.max(...xs) - Math.min(...xs);
  assert.ok(spread > 8, `stacked enemies should separate, spread=${spread}`);
  assert.ok(maxAttackers <= 2, `simultaneous mob attackers ${maxAttackers} > 2`);
});

test("营地训练木桩可反复练招、不死亡，且 ?hitbox=1 调试绘制不消耗随机数", () => {
  fresh();
  world.loadRoom(roomIndex("camp"));
  const dum = game.props.find((p) => p.kind === "dummy");
  assert.ok(dum && dum.alive, "营地应存在训练木桩");
  game.hero.x = dum.x - 32;
  game.hero.z = dum.z;
  game.hero.facing = 1;
  game.hero.mp = 40;
  game.debugHitbox = true;
  tap("KeyJ");
  step(12, () => {
    const b = env.randCount;
    render();
    assert.equal(env.randCount, b);
  });
  game.debugHitbox = false;
  assert.equal(dum.alive, true, "训练木桩不应被击毁");
  assert.ok(game.combo >= 1, "打木桩应累计连击");
  assert.ok(game.hero.mp > 40, "打木桩应触发普攻回蓝");
});

test("动作补帧：怪物走路/受击帧齐全，剑士与拳皇普攻经历 起手→判定→收招 三阶段", () => {
  for (const grp of ["goblin", "skeleton", "wraith", "frost_knight"]) {
    assert.ok(SPRITES[grp].walk && SPRITES[grp].hurt, `${grp} 缺少 walk/hurt 帧`);
  }
  const h = fresh({ classId: "swordsman", dx: 200 });
  const frames = new Set();
  tap("KeyJ");
  step(18, () => { frames.add(heroFrame(h)); render(); });
  assert.ok(frames.has("prep1") && frames.has("atk1") && frames.has("rec1"), `swordsman atk1 frames: ${[...frames]}`);

  const h2 = fresh({ classId: "striker", dx: 200 });
  const sFrames = new Set();
  tap("KeyJ");
  step(14, () => { sFrames.add(heroFrame(h2)); render(); });
  assert.ok(sFrames.has("prep1") && sFrames.has("atk1") && sFrames.has("rec1"), `striker atk1 frames: ${[...sFrames]}`);
});

test("第二区域「寒霜古墓」：左传进出、霜魂射手冰箭、冰铠猎手冲锋与永冻霜骸领主 Boss 均正常运行", () => {
  // Camp left portal enters frost_camp
  fresh();
  world.loadRoom(roomIndex("camp"));
  game.hero.x = 28;
  down("KeyA");
  step(3);
  up("KeyA");
  assert.equal(ROOMS[game.roomIdx].key, "frost_camp");

  // Frost Crypt Hall & Vault wave variants + new enemies render cleanly
  world.loadRoom(roomIndex("frost_hall"));
  assert.ok(game.enemies.some((e) => e.type === "wraith" || e.type === "frost_knight"));
  step(40, () => {
    const b = env.randCount;
    render();
    assert.equal(env.randCount, b);
  });

  // Frost Wraith Archer fires enemyIceArrow
  fresh({ dx: 300 });
  const w = world.spawnEnemy({ type: "wraith", x: game.hero.x + 150, z: game.hero.z });
  w.aiCd = 0; w.facing = -1;
  game.enemies = [w];
  let sawIceArrow = false;
  step(55, () => {
    if (game.enemyProjectiles.some((p) => p.kind === "enemyIceArrow")) sawIceArrow = true;
    render();
  });
  assert.ok(sawIceArrow, "霜魂射手应射出冰晶箭");

  // Frost Knight performs lance_dash
  fresh({ dx: 300 });
  const fk = world.spawnEnemy({ type: "frost_knight", x: game.hero.x + 145, z: game.hero.z });
  fk.aiCd = 0; fk.facing = -1;
  game.enemies = [fk];
  let sawLance = false;
  step(55, () => {
    if (fk.state === "lance_dash") sawLance = true;
    render();
  });
  assert.ok(sawLance, "冰铠猎手应发动冰枪突刺冲锋");

  // Frost Overlord Boss (Area 2 Boss) casts Frost Wave & Ice Pillar Rain
  world.loadRoom(roomIndex("frost_throne"));
  const boss = game.enemies.find((e) => e.type === "frost_boss");
  assert.ok(boss && boss.maxStagger > 0);
  game.hero.x = 120; game.hero.z = boss.z;
  boss.x = 340; boss.facing = -1; boss.aiCd = 0; boss.attackPattern = 1;
  let sawWave = false, sawRain = false;
  step(190, () => {
    game.hero.hp = game.hero.maxHp;
    if (boss.state === "frost_wave_windup") sawWave = true;
    if (boss.state === "frost_cast") sawRain = true;
    if (boss.state === "idle" && boss.aiCd > 0) { boss.aiCd = 0; boss.x = 340; }
    const b = env.randCount;
    render();
    assert.equal(env.randCount, b);
  });
  assert.ok(sawWave, "永冻霜骸领主应施放寒霜剑气");
  assert.ok(sawRain, "永冻霜骸领主应施放永冻冰阵");
});

test("阶段 A 呼吸待机与真 4 帧跑动：四职业与双 Boss 均具备独立 4 帧待机/跑动资产且零重复", () => {
  const assetsRoot = new URL("../public/assets", import.meta.url).pathname;
  const hashFile = (grp, name) => crypto.createHash("md5").update(fs.readFileSync(path.join(assetsRoot, grp, `${name}.png`))).digest("hex");

  for (const cls of ["swordsman", "striker", "ranger", "mage"]) {
    const idleHashes = new Set();
    const runHashes = new Set();
    for (let i = 0; i < 4; i++) {
      assert.ok(SPRITES[cls][`idle${i}`], `${cls} 缺少 idle${i}`);
      assert.ok(SPRITES[cls][`run${i}`], `${cls} 缺少 run${i}`);
      idleHashes.add(hashFile(cls, `idle${i}`));
      runHashes.add(hashFile(cls, `run${i}`));
    }
    assert.equal(idleHashes.size, 4, `${cls} 的 idle0..idle3 存在重复帧`);
    assert.equal(runHashes.size, 4, `${cls} 的 run0..run3 存在重复帧`);

    // Runtime heroFrame cycles through all 4 idle frames & all 4 walk/run frames without consuming RNG
    const h = fresh({ classId: cls, dx: 220 });
    const seenIdle = new Set();
    step(150, () => {
      seenIdle.add(heroFrame(h));
      const b = env.randCount; render(); assert.equal(env.randCount, b);
    });
    for (let i = 0; i < 4; i++) assert.ok(seenIdle.has(`idle${i}`), `${cls} 待机未播到 idle${i}: ${[...seenIdle]}`);

    const seenRun = new Set();
    down("KeyD");
    step(40, () => {
      seenRun.add(heroFrame(h));
      const b = env.randCount; render(); assert.equal(env.randCount, b);
    });
    up("KeyD");
    for (let i = 0; i < 4; i++) assert.ok(seenRun.has(`run${i}`), `${cls} 移动未播到 run${i}: ${[...seenRun]}`);
  }

  for (const bGrp of ["boss", "frost_boss"]) {
    const names = ["idle", "idle1", "idle2", "idle3"];
    const hashes = new Set();
    for (const n of names) {
      assert.ok(SPRITES[bGrp][n], `${bGrp} 缺少 ${n}`);
      hashes.add(hashFile(bGrp, n));
    }
    assert.equal(hashes.size, 4, `${bGrp} 的 4 帧呼吸待机存在重复帧`);
  }
});

test("阶段 B 四职业 4 帧手绘技能特效：17 套横向 4 帧条带资产齐全、切片无异常且全职业施放零 RNG 消耗", () => {
  const expectedVfx = [
    // 狂战士 (6: 正十字斩 / 怒气血柱 / 嗜魂血手 / 崩山血浪 / 大吸漩涡 / 血气魔剑)
    "gore_cross", "outrage_break", "blood_hand", "blood_mountain", "blood_vortex", "blood_sword",
    // 雷鸣拳皇 (4)
    "thunder_dragon", "inch_blast", "cyclone_kick", "sky_bolt",
    // 绯影枪侠 (3)
    "gun_pierce", "gun_blast", "death_revolver",
    // 星辉魔女 (4)
    "ice_spikes", "arcane_fire", "void_singularity", "meteor_blast",
  ];
  const vfxDir = new URL("../public/assets/vfx", import.meta.url).pathname;

  for (const name of expectedVfx) {
    const meta = SPRITES.vfx[name];
    assert.ok(meta, `SPRITES.vfx 缺少 ${name}`);
    assert.equal(meta.frames, 4, `${name} 必须为 4 帧条带`);
    assert.equal(meta.hd, true, `${name} 必须标记 hd: true`);

    const pngPath = path.join(vfxDir, `${name}.png`);
    assert.ok(fs.existsSync(pngPath), `缺少文件 ${pngPath}`);
    const buf = fs.readFileSync(pngPath);
    const w = buf.readUInt32BE(16);
    const h = buf.readUInt32BE(20);
    assert.equal(w % 4, 0, `${name}.png 宽度 ${w} 必须能被 4 整除`);
    assert.ok(w >= 400 && h >= 100, `${name}.png 尺寸过小: ${w}x${h}`);

    const loaded = IMG.vfx?.[name];
    assert.ok(loaded?.img, `IMG.vfx.${name} 未加载`);
    assert.equal(loaded.frames, 4, `IMG.vfx.${name}.frames 应为 4`);

    // Exercise drawVfx across all 4 frames without consuming Math.random
    const b = env.randCount;
    for (const t of [0, 0.28, 0.56, 0.92]) {
      assert.equal(drawVfx(name, 200, 140, { t, sx: 1, sy: 1, alpha: 0.9, bloom: 0.5 }), true);
    }
    assert.equal(drawVfx(name, 200, 140, { t: 2.35, loop: true, alpha: 0.85, additiveOnly: true }), true);
    assert.equal(env.randCount, b, `drawVfx(${name}) 不应消耗 Math.random`);
  }

  // Exercise real skill casts for all 4 classes and verify rendering consumes zero RNG
  const classSkills = [
    ["swordsman", ["KeyK", "KeyH", "KeyU", "KeyY", "KeyI", "KeyO"]],
    ["striker",   ["KeyK", "KeyH", "KeyU", "KeyY", "KeyI", "KeyO"]],
    ["ranger",    ["KeyK", "KeyH", "KeyU", "KeyY", "KeyI", "KeyO"]],
    ["mage",      ["KeyK", "KeyH", "KeyU", "KeyY", "KeyI", "KeyO"]],
  ];
  for (const [cls, keysToCast] of classSkills) {
    const h = fresh({ classId: cls, dx: 70 });
    for (const k of keysToCast) {
      h.mp = h.maxMp;
      h.hp = h.maxHp;
      for (const s in h.cd) h.cd[s] = 0;
      cast(k);
      step(36, () => {
        const b = env.randCount;
        render();
        assert.equal(env.randCount, b, `${cls} 施放 ${k} 后 render() 消耗了 Math.random`);
      });
    }
  }
});

test("阶段 C 多层视差、2.5D 动态光影、Boss 部位破坏与场景残骸：资产齐全、物理落地与零 RNG 渲染", () => {
  const assetsRoot = new URL("../public/assets", import.meta.url).pathname;

  // 1. Hand-painted foreground parallax strips & curated plate lighting
  for (const fg of ["fg_dungeon", "fg_frost", "fg_forest", "fg_town"]) {
    assert.ok(SPRITES.scene[fg], `SPRITES.scene 缺少 ${fg}`);
    assert.ok(IMG.scene?.[fg]?.img, `IMG.scene.${fg} 未加载`);
    assert.ok(fs.existsSync(path.join(assetsRoot, "scene", `${fg}.png`)), `缺少 scene/${fg}.png`);
  }
  for (const pk of ["town_plate", "forest_plate", "plate", "throne_plate", "frost_plate"]) {
    const cfg = PLATE_LIGHTING[pk];
    assert.ok(cfg && cfg.lights.length >= 4, `${pk} 缺少光源配置`);
    for (const l of cfg.lights) {
      assert.ok(l.hz > 0 && l.hz <= 1.0, `${pk} 闪烁频率超标: ${l.hz}`);
      assert.ok(l.depth >= 0 && l.depth <= 0.3, `${pk} 闪烁深度超标: ${l.depth}`);
    }
  }

  // 2. All 9 debris & Boss breakable-part sprites + battle-damaged Boss sprite(s)
  const expectedDebris = [
    "boss_horn", "boss_pauldron", "frost_crown", "frost_pauldron",
    "wood_plank", "barrel_hoop", "chest_lid", "obsidian_shard", "ice_shard",
  ];
  for (const dName of expectedDebris) {
    assert.ok(SPRITES.debris[dName], `SPRITES.debris 缺少 ${dName}`);
    assert.ok(IMG.debris?.[dName]?.img, `IMG.debris.${dName} 未加载`);
    assert.ok(fs.existsSync(path.join(assetsRoot, "debris", `${dName}.png`)), `缺少 debris/${dName}.png`);
  }
  assert.ok(SPRITES.boss.idle_broken && IMG.boss?.idle_broken?.img, "Minotaur Boss 缺少破损待机 idle_broken");
  assert.ok(SPRITES.frost_boss.idle_broken && IMG.frost_boss?.idle_broken?.img, "Frost Boss 缺少破损待机 idle_broken");

  // 3. Prop shatter debris spawns, bounces, settles inside floor lane, respects MAX_DEBRIS, and renders without RNG
  fresh();
  world.loadRoom(roomIndex("corridor"));
  const barrel = game.props.find((p) => p.kind === "barrel" && p.alive);
  assert.ok(barrel, "corridor 应包含木桶道具");
  game.hero.x = barrel.x - 24;
  game.hero.z = barrel.z;
  game.hero.facing = 1;
  tap("KeyJ");
  step(12);
  assert.equal(barrel.alive, false, "攻击应击碎木桶");
  assert.ok(game.debris.length >= 3, `击碎木桶应生成残骸，当前=${game.debris.length}`);
  assert.ok(game.debris.some((d) => d.sprite === "wood_plank" || d.sprite === "barrel_hoop"));
  step(110, () => {
    const b = env.randCount;
    render();
    assert.equal(env.randCount, b, "残骸物理渲染不应消耗 Math.random");
  });
  assert.ok(game.debris.every((d) => d.resting), "残骸经弹跳后应稳定落定在地面");

  // Cap check at MAX_DEBRIS
  for (let i = 0; i < 20; i++) spawnPropDebris("barrel", 220, 210, 1);
  assert.ok(game.debris.length <= MAX_DEBRIS, `残骸总数 ${game.debris.length} 不得超过 MAX_DEBRIS`);

  // Dynamic light sampling stays finite & zero-RNG across biomes
  const dyn = collectDynamicLights();
  const b0 = env.randCount;
  const sample = sampleLightAt(200, 210, ROOMS[game.roomIdx], dyn);
  assert.equal(env.randCount, b0, "sampleLightAt 不应消耗 Math.random");
  assert.ok(Number.isFinite(sample.intensity) && sample.intensity >= 0 && sample.intensity <= 1);
  assert.ok(Number.isFinite(sample.dirX) && sample.dirX >= -1 && sample.dirX <= 1);

  // 4. Both Bosses support 2 breakable parts -> physical debris drop, damage vulnerability bonus, zero-RNG render
  for (const [roomKey, bossType, expectedSprites] of [
    ["throne", "boss", ["boss_horn", "boss_pauldron"]],
    ["frost_throne", "frost_boss", ["frost_crown", "frost_pauldron"]],
  ]) {
    fresh();
    world.loadRoom(roomIndex(roomKey));
    const b = game.enemies.find((e) => e.type === bossType);
    assert.ok(b && Array.isArray(b.parts) && b.parts.length === 2, `${bossType} 应具备 2 个可破坏部位`);
    const mulBefore = bonusMul(b, false, {});
    game.hero.atk = 180;
    // Strike repeatedly until both parts break (keeping Boss alive to observe both breaks)
    for (let i = 0; i < 12; i++) {
      b.hp = Math.max(b.hp, 600);
      strikeEnemy(b, { mult: 1.4, heavy: true, skill: true }, 1);
      if (b.parts.every((pt) => pt.broken)) break;
    }
    assert.ok(b.parts.every((pt) => pt.broken), `${bossType} 的两个部位应全部破坏`);
    const mulAfter = bonusMul(b, false, {});
    assert.ok(mulAfter > mulBefore, `${bossType} 部位破坏后应触发弱点易伤: ${mulBefore} -> ${mulAfter}`);
    for (const spKey of expectedSprites) {
      assert.ok(game.debris.some((d) => d.sprite === spKey && d.trophy), `${bossType} 破坏部位应飞出残件 ${spKey}`);
    }
    step(45, () => {
      const r0 = env.randCount;
      render();
      assert.equal(env.randCount, r0, `${bossType} 破损形态与残骸渲染不应消耗 Math.random`);
    });
  }
});

test("绯刃剑豪 60fps 连贯技能体系：全技能流畅衔接 聚阵→升龙→普攻→瞬影拔刀→陨月跃斩→绯刃乱舞→跳斩→空取消→锁刃瞬斩", () => {
  // 1. Tight combo-friendly hitboxes (never blows enemies off-screen)
  assert.ok(SKILLS.slam.land.hit.reach <= 82 && SKILLS.slam.land.hit.zTol <= 34, "陨月跃斩判定应紧凑");
  assert.ok(SKILLS.swd_sweep.hits[3].reach <= 74 && SKILLS.swd_sweep.hits[3].kbX <= 50, "绯刃乱舞应紧凑且垂直浮空");

  // 2. Real-time continuous 7-stage Sword-Flow combo without dropping!
  const h = fresh({ classId: "swordsman", dx: 44 });
  const e = game.enemies[0];
  e.hp = e.maxHp = 8000;
  h.mp = h.maxMp = 400;
  game.combo = 0;

  // Stage 1: X -> X -> 升龙破空斩 (KeyK)
  tap("KeyJ"); step(8);
  tap("KeyJ"); step(9);
  tap("KeyK"); step(12);
  assert.equal(h.state, "upper");
  assert.ok(e.h > 8, `升龙破空斩应原地挑空，当前 h=${e.h}`);

  // Stage 2: Skill -> Normal Attack cancel (升龙秒接 X 浮空追斩!)
  tap("KeyJ"); step(4);
  assert.equal(h.state, "atk1", `升龙应支持 attackCancel 秒接普攻，当前 state=${h.state}`);
  step(7);

  // Stage 3: 瞬影拔刀斩 (KeyH) — dashes through, auto-turns (faceNear) & pops enemy cleanly!
  cast("KeyH"); step(15);
  assert.ok(Math.abs(e.x - h.x) < 110, `瞬影拔刀斩应紧贴目标不吹远，dx=${Math.abs(e.x - h.x)}`);

  // Stage 4: 陨月跃斩 (KeyU) -> 落地秒接 绯刃乱舞 (KeyY) -> 跳起(KeyC)接空斩 -> 空中取消接剑风聚阵(KeyI)!
  tap("KeyU"); step(26);
  cast("KeyY");
  for (let i = 0; i < 60 && !(h.state === "swd_sweep" && h.stateTime >= 0.34); i++) step(1);
  assert.equal(h.state, "swd_sweep");
  assert.ok(e.h > 6, `绯刃乱舞应把目标维持在空中，h=${e.h}`);
  tap("KeyC"); step(6);
  assert.equal(h.state, "jump", `绯刃乱舞末段应支持 jumpCancel 追击，当前 state=${h.state}`);
  tap("KeyJ"); step(9);
  assert.equal(h.state, "air_atk", "跳跃后应能立刻衔接空中斩");
  // Air-attack cancel directly into Air 瞬影拔刀斩 (airOk: true)!
  h.cds.swd_rush = 0;
  cast("KeyH"); step(3);
  assert.equal(h.state, "swd_rush", `空中斩应支持取消衔接空中瞬影拔刀斩，当前 state=${h.state}`);
  step(18);

  assert.ok(game.combo >= 12, `完整绯刃连招应流畅不断连，当前 combo=${game.combo}`);
  const r0 = env.randCount;
  render();
  assert.equal(env.randCount, r0);

  // 3. 锁刃瞬斩 (KeyG in WASD harness / KeyZ in DNF): 触发 bladeLock 60fps 锁刃牢笼+居合斩且零 RNG 渲染
  const h2 = fresh({ classId: "swordsman", dx: 36 });
  h2.mp = h2.maxMp;
  tap("KeyG");
  step(2);
  assert.equal(h2.state, "grab", `锁刃瞬斩应进入 grab 状态，当前=${h2.state}`);
  assert.ok(game.slashes.some((sl) => sl.kind === "bladeLock"), "锁刃瞬斩应生成 bladeLock 剑气特效");
  step(32, () => {
    const rb = env.randCount;
    render();
    assert.equal(env.randCount, rb, "bladeLock 渲染不应消耗 Math.random");
  });
});

test("全职业手绘 DNF 技能图标图集：5 套 4×4 图集齐全、100% 覆盖全部技能与抓取且零 RNG 渲染", () => {
  const iconsDir = new URL("../public/assets/icons", import.meta.url).pathname;

  for (const name of SKILL_ICON_ATLASES) {
    assert.ok(SPRITES.icons[name], `SPRITES.icons 缺少 ${name}`);
    assert.ok(IMG.icons?.[name]?.img, `IMG.icons.${name} 未加载`);
    const pngPath = path.join(iconsDir, `${name}.png`);
    assert.ok(fs.existsSync(pngPath), `缺少图标图集 ${pngPath}`);
    const buf = fs.readFileSync(pngPath);
    const w = buf.readUInt32BE(16);
    const h = buf.readUInt32BE(20);
    assert.equal(w, 512, `${name}.png 宽度应为 512，当前=${w}`);
    assert.equal(h, 512, `${name}.png 高度应为 512，当前=${h}`);
  }

  // 100% coverage across every skill in SKILLS + all 4 class grabs + all 4 basic attacks
  for (const id of Object.keys(SKILLS)) {
    const spec = skillIconSpec(id);
    assert.ok(spec, `SKILLS.${id} 缺少图标映射`);
    assert.ok(SKILL_ICON_ATLASES.includes(spec.sheet), `无效图集 ${spec.sheet}`);
    assert.ok(spec.col >= 0 && spec.col <= 3 && spec.row >= 0 && spec.row <= 3, `越界坐标 ${id}`);
    assert.ok(skillIconCss(id).includes(`assets/icons/${spec.sheet}.png`), `skillIconCss(${id}) 应生成有效背景图`);
  }
  for (const cls of ["swordsman", "striker", "ranger", "mage"]) {
    assert.ok(skillIconSpec(`grab_${cls}`, cls, "grab"), `${cls} 缺少 grab 图标`);
    assert.ok(skillIconSpec(`atk_${cls}`, cls, "attack"), `${cls} 缺少 attack 图标`);
  }

  // Render HUD across all 4 classes in both DNF and WASD schemes (ready + CD) without consuming Math.random
  const origScheme = settings.keyScheme;
  try {
    for (const scheme of ["dnf", "wasd"]) {
      settings.keyScheme = scheme;
      for (const cls of ["swordsman", "striker", "ranger", "mage"]) {
        const h = fresh({ classId: cls, dx: 60 });
        h.cds[h.slots.weapon] = 2.4; // verify cooldown pie overlay over painted icon
        const r0 = env.randCount;
        render();
        assert.equal(env.randCount, r0, `${cls} (${scheme}) 技能图标 HUD 渲染不应消耗 Math.random`);
      }
    }
  } finally {
    settings.keyScheme = origScheme;
  }
});

test("阶段 D ASF 多帧动作升级：四类小怪全员 4 帧行军 + 三阶段攻击、双 Boss 4 帧行军 + 多帧攻防、四职业全员三阶段普攻过渡且零 RNG", () => {
  const assetsRoot = new URL("../public/assets", import.meta.url).pathname;
  const hashFile = (grp, name) => crypto.createHash("md5").update(fs.readFileSync(path.join(assetsRoot, grp, `${name}.png`))).digest("hex");

  // 1. All 4 mobs have distinct windup / atk / rec / idle2 + 4-frame walk0..walk3 HD frames
  for (const mob of ["goblin", "skeleton", "wraith", "frost_knight"]) {
    const combatHashes = new Set();
    for (const f of ["idle", "idle2", "windup", "atk", "rec"]) {
      assert.ok(SPRITES[mob][f]?.hd, `${mob} 缺少 HD 帧 ${f}`);
      assert.ok(IMG[mob]?.[f]?.img, `IMG.${mob}.${f} 未加载`);
      combatHashes.add(hashFile(mob, f));
    }
    assert.equal(combatHashes.size, 5, `${mob} 的 idle/idle2/windup/atk/rec 存在重复帧`);

    const walkHashes = new Set();
    for (let i = 0; i < 4; i++) {
      const f = `walk${i}`;
      assert.ok(SPRITES[mob][f]?.hd, `${mob} 缺少 HD 帧 ${f}`);
      assert.ok(IMG[mob]?.[f]?.img, `IMG.${mob}.${f} 未加载`);
      walkHashes.add(hashFile(mob, f));
    }
    assert.equal(walkHashes.size, 4, `${mob} 的 walk0..walk3 存在重复帧`);
  }

  // 2. Both Bosses have distinct 4-frame walk0..walk3 + multi-frame combat (smash_prep/smash/smash_rec + rush_prep/rush/rush2)
  for (const bGrp of ["boss", "frost_boss"]) {
    const walkHashes = new Set();
    for (let i = 0; i < 4; i++) {
      const f = `walk${i}`;
      assert.ok(SPRITES[bGrp][f]?.hd, `${bGrp} 缺少 HD 帧 ${f}`);
      assert.ok(IMG[bGrp]?.[f]?.img, `IMG.${bGrp}.${f} 未加载`);
      walkHashes.add(hashFile(bGrp, f));
    }
    assert.equal(walkHashes.size, 4, `${bGrp} 的 walk0..walk3 存在重复帧`);

    const atkHashes = new Set();
    for (const f of ["smash_prep", "smash", "smash_rec", "rush_prep", "rush", "rush2"]) {
      assert.ok(SPRITES[bGrp][f]?.hd, `${bGrp} 缺少 Boss 攻击帧 ${f}`);
      assert.ok(IMG[bGrp]?.[f]?.img, `IMG.${bGrp}.${f} 未加载`);
      atkHashes.add(hashFile(bGrp, f));
    }
    assert.equal(atkHashes.size, 6, `${bGrp} 的多帧攻击存在重复帧`);
  }

  // 3. All 4 playable heroes (including ranger & mage) have 3-phase prep -> atk -> rec combo transitions
  for (const cls of ["swordsman", "striker", "ranger", "mage"]) {
    for (const f of ["prep1", "rec1", "prep2", "rec2"]) {
      assert.ok(SPRITES[cls][f]?.hd, `${cls} 缺少连招过渡帧 ${f}`);
      assert.ok(IMG[cls]?.[f]?.img, `IMG.${cls}.${f} 未加载`);
    }
    const h = fresh({ classId: cls, dx: 240 });
    const frames = new Set();
    tap("KeyJ");
    step(20, () => {
      frames.add(heroFrame(h));
      const b = env.randCount;
      render();
      assert.equal(env.randCount, b, `${cls} 普攻三阶段渲染不应消耗 Math.random`);
    });
    assert.ok(frames.has("prep1") && frames.has("atk1") && frames.has("rec1"), `${cls} atk1 应经历 prep1→atk1→rec1，实测: ${[...frames]}`);
  }

  // 4. Runtime enemyFrame transitions cleanly through windup -> atk -> rec for all 4 mobs without RNG
  const mobSpecs = [
    ["goblin", 36],
    ["skeleton", 44],
    ["wraith", 145],
    ["frost_knight", 48],
  ];
  for (const [mobType, dist] of mobSpecs) {
    fresh({ dx: 300 });
    const e = world.spawnEnemy({ type: mobType, x: game.hero.x + dist, z: game.hero.z });
    e.aiCd = 0;
    e.facing = -1;
    game.enemies = [e];
    const seen = new Set();
    step(75, () => {
      game.hero.hp = game.hero.maxHp;
      seen.add(enemyFrame(e));
      const b = env.randCount;
      render();
      assert.equal(env.randCount, b, `${mobType} 多帧渲染不应消耗 Math.random`);
    });
    assert.ok(seen.has("windup") && seen.has("atk") && seen.has("rec"), `${mobType} 攻击应经历 windup→atk→rec，实测: ${[...seen]}`);
  }

  // 5. All 4 mobs & both Bosses cycle walk0..walk3 during chase
  for (const chaseType of ["goblin", "skeleton", "wraith", "frost_knight", "boss", "frost_boss"]) {
    fresh({ dx: 360 });
    const e = world.spawnEnemy({ type: chaseType, x: game.hero.x + 280, z: game.hero.z });
    e.state = "chase";
    e.aiCd = 99;
    game.enemies = [e];
    const seenWalk = new Set();
    step(55, () => {
      e.state = "chase";
      seenWalk.add(enemyFrame(e));
      const b = env.randCount;
      render();
      assert.equal(env.randCount, b, `${chaseType} 行军多帧渲染不应消耗 Math.random`);
    });
    for (let i = 0; i < 4; i++) {
      assert.ok(seenWalk.has(`walk${i}`), `${chaseType} 追击应播到 walk${i}，实测: ${[...seenWalk]}`);
    }
  }

  // 6. Both Bosses cycle roar -> smash_prep -> smash -> smash_rec and rush_prep -> rush <-> rush2
  for (const bType of ["boss", "frost_boss"]) {
    fresh({ dx: 320 });
    const b = world.spawnEnemy({ type: bType, x: game.hero.x + 120, z: game.hero.z });
    game.enemies = [b];
    b.state = "roar"; b.stateTime = 0.05; assert.equal(enemyFrame(b), "roar");
    b.stateTime = 0.30; assert.equal(enemyFrame(b), "smash_prep");
    b.state = "smash"; b.stateTime = 0.08; assert.equal(enemyFrame(b), "smash");
    b.stateTime = 0.28; assert.equal(enemyFrame(b), "smash_rec");
    b.state = "rush_windup"; b.stateTime = 0.15; assert.equal(enemyFrame(b), "rush_prep");
    b.state = "rush"; b.stateTime = 0.02; assert.equal(enemyFrame(b), "rush");
    b.stateTime = 0.14; assert.equal(enemyFrame(b), "rush2");
    const r0 = env.randCount;
    render();
    assert.equal(env.randCount, r0);
  }
});

test("阶段 E 场景法线实时浮雕光照：5 张法线/光泽贴图齐全、动态光源确定性打包且无 WebGL2 时平滑回退", () => {
  const sceneDir = new URL("../public/assets/scene", import.meta.url).pathname;
  const plates = ["town_plate", "forest_plate", "plate", "throne_plate", "frost_plate"];

  for (const pk of plates) {
    const nk = `${pk}_normal`;
    assert.ok(SPRITES.scene[nk], `SPRITES.scene 缺少 ${nk}`);
    assert.ok(IMG.scene?.[nk]?.img, `IMG.scene.${nk} 未加载`);
    const p = path.join(sceneDir, `${nk}.png`);
    assert.ok(fs.existsSync(p), `缺少法线贴图 ${p}`);
    const buf = fs.readFileSync(p);
    const w = buf.readUInt32BE(16);
    const h = buf.readUInt32BE(20);
    assert.equal(w, 640, `${nk}.png 宽度应为 640，当前=${w}`);
    assert.equal(h, 360, `${nk}.png 高度应为 360，当前=${h}`);
  }

  // Verify buildStageReliefLights across tiled & singleSpan rooms + active combat lights, zero RNG
  fresh({ classId: "swordsman", dx: 80 });
  for (const roomKey of ["camp", "corridor", "throne", "frost_hall", "frost_throne"]) {
    world.loadRoom(roomIndex(roomKey));
    const room = ROOMS[game.roomIdx];
    const pk = room.plate || "plate";
    const dyn = [{ x: game.hero.x + 30, z: game.hero.z, r: 96, strength: 0.9, color: "#ff3c54" }];
    const b0 = env.randCount;
    const lights = buildStageReliefLights(room, pk, 540, dyn);
    assert.equal(env.randCount, b0, `buildStageReliefLights(${roomKey}) 不应消耗 Math.random`);
    assert.ok(lights.length >= 2 && lights.length <= 20, `${roomKey} 场景光源数异常: ${lights.length}`);
    for (const l of lights) {
      assert.ok(Number.isFinite(l.sx) && Number.isFinite(l.sy) && l.r > 0 && l.strength > 0);
    }
  }

  // In headless Node (no WebGL2), renderStagePlateRelit cleanly returns false and render() succeeds
  const status = getStageLightStatus();
  assert.equal(status.active, false);
  const b1 = env.randCount;
  render();
  assert.equal(env.randCount, b1);
});

test("阶段 F Hi-bit 武器流光展示台：20 把全职业武器专属像素图 + 三档外观 + 强化光效零 RNG 渲染", () => {
  const allWeaponIds = Object.keys(WEAPONS);
  assert.equal(allWeaponIds.length, 20, `应覆盖全部 20 把武器，当前=${allWeaponIds.length}`);

  const stubCanvas = document.createElement("canvas");
  stubCanvas.width = 384;
  stubCanvas.height = 184;

  const r0 = env.randCount;
  for (const wid of allWeaponIds) {
    const sp = getWeaponHiBitSprite(wid);
    assert.ok(sp && sp.width === 96 && sp.height === 48, `武器 ${wid} 应生成 96x48 Hi-bit 精灵`);
    for (const look of ["pixel", "forge", "aura"]) {
      setWeaponStageLook(look);
      for (const lv of [0, 7, 10, 12]) {
        const tier = forgeTierStyle(lv, WEAPONS[wid]);
        assert.ok(tier.col && tier.shimmerSpeed > 0);
        const ok = renderWeaponStageFrame(stubCanvas, {
          weaponId: wid,
          forgeLv: lv,
          look,
          time: 1.25,
          tiltX: 0.35,
          tiltY: -0.2,
          surge: lv === 12 ? 0.8 : 0,
        });
        assert.equal(ok, true, `renderWeaponStageFrame(${wid}, +${lv}, ${look}) 应成功绘制`);
      }
    }
  }
  triggerWeaponStageSurge(1.0);
  unmountWeaponStage();
  assert.equal(env.randCount, r0, "Hi-bit 武器展示台渲染不应消耗 Math.random");
});
