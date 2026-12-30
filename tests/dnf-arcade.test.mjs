import assert from "node:assert/strict";
import { test } from "node:test";
import { down, dummy, env, fresh, game, render, roomIndex, step, tap, up, world } from "./harness.mjs";
import { damageHero, strikeEnemy } from "../public/js/combat.js";
import { applyLoadout } from "../public/js/equipment.js";
import { FORGE_ATK, MAX_FORGE, START_TOKENS, buyForge, expNeeded, forgeCost, gainExp } from "../public/js/progress.js";
import { exportSave, importSave, loadSave, writeSave } from "../public/js/save.js";

test("纯 DNF 经验升级：击杀怪自动获经验，满级经验自动升级并全属性提升与回满血蓝", () => {
  const h = fresh();
  const baseHp = h.maxHp, baseAtk = h.atk;
  const need = expNeeded(1);
  const res = gainExp(game.progress, need + 20);
  assert.equal(res.leveledUp, true);
  assert.equal(game.progress.level, 2);
  applyLoadout(h);
  assert.ok(h.maxHp > baseHp && h.atk > baseAtk, "升级后血量与攻击力应自动提升");
});

test("纯 DNF 金币与凯丽强化：打怪掉金币、最高可强化至 +12 且每级 +2 攻击", () => {
  const h = fresh();
  const e = game.enemies[0];
  e.hp = 1;
  strikeEnemy(e, { mult: 1 }, 1);
  assert.ok(game.pickups.some((p) => p.kind === "coin"), "击杀敌人应掉落金币");

  game.progress.gold = 999999;
  const baseAtk = h.atk;
  for (let lv = 1; lv <= MAX_FORGE; lv++) {
    const cost = forgeCost(game.progress, "rusty_greatsword");
    const before = game.progress.gold;
    assert.equal(buyForge("swordsman", game.progress, "rusty_greatsword"), true);
    assert.equal(game.progress.gold, before - cost);
  }
  assert.equal(buyForge("swordsman", game.progress, "rusty_greatsword"), false, "满 +12 后不可继续强化");
  applyLoadout(h);
  assert.equal(h.atk, baseAtk + MAX_FORGE * FORGE_ATK);
});

test("纯 DNF 复活币系统：血量为 0 时进入复活币界面，原地满血复活震飞敌人且永不掉金币与经验", () => {
  const h = fresh({ dx: 35 });
  game.progress.gold = 555;
  game.progress.exp = 77;
  assert.equal(game.tokens, START_TOKENS);

  damageHero(9999, h.x + 20);
  assert.equal(game.mode, "revive");
  assert.equal(game.progress.gold, 555, "倒下绝不掉金币");
  assert.equal(game.progress.exp, 77, "倒下绝不掉经验");
  render();

  const ok = world.reviveHero();
  assert.equal(ok, true);
  assert.equal(game.mode, "play");
  assert.equal(game.tokens, START_TOKENS - 1);
  assert.equal(h.hp, h.maxHp);
  assert.equal(h.mp, h.maxMp);
  assert.ok(h.invuln >= 1.9);

  // Exhaust remaining tokens -> gameover still keeps all gold & exp
  game.tokens = 0;
  h.invuln = 0;
  damageHero(9999, h.x + 20);
  assert.equal(game.mode, "gameover");
  assert.equal(game.progress.gold, 555);
  assert.equal(game.progress.exp, 77);
  render();
});

test("无体力条畅爽战斗：冲刺无消耗，后跳撤步保持朝向且支持 ↓+跳 与空中后跳反击", () => {
  const h = fresh({ dx: 200 });
  down("ShiftLeft"); down("KeyD");
  step(120);
  assert.equal(h.sprinting, true, "长时间冲刺绝不喘气");
  up("ShiftLeft"); up("KeyD");

  // Backstep always leaps backward without flipping facing, even while holding forward!
  h.x = 220; h.facing = 1;
  down("KeyD");
  tap("KeyL");
  step(4);
  up("KeyD");
  assert.equal(h.state, "dodge");
  assert.equal(h.facing, 1, "后跳时保持面向前方敌人");
  assert.ok(h.x < 218, "按住前方向后跳依然向后跃退");
  assert.ok(h.h > 0, "后跳应离地形成低弧线");
  assert.ok(h.dodgeCd > 0);

  // Perfect backstep resets CD immediately and grants guaranteed crit
  damageHero(50, h.x + 30); // inside [0.04, 0.12] perfect window!
  assert.equal(h.hp, h.maxHp, "完美后跳无伤");
  assert.equal(h.dodgeCd, 0, "完美后跳立刻重置后跳冷却");
  assert.ok(h.critNext > 0, "完美后跳下一击必暴击");

  // Mid-backstep attack cancels into Backstep Counter (后跳斩)
  tap("KeyJ");
  step(1);
  assert.equal(h.state, "air_atk", "后跳空中按 J 触发后跳反击");

  // Wait to land, then verify classic DNF ↓+Space triggers Backstep
  step(40);
  h.dodgeCd = 0; h.x = 220; h.facing = 1;
  down("KeyS"); tap("Space"); step(3); up("KeyS");
  assert.equal(h.state, "dodge", "↓ + 跳跃键触发经典 DNF 后跳");
  assert.ok(h.x < 218 && h.h > 0);
});

test("全职业自然回蓝 + 整局刷图通关保留所有金币与等级", () => {
  for (const classId of ["swordsman", "striker", "ranger", "mage"]) {
    const h = fresh({ classId, dx: 300 });
    h.mp = 20;
    step(60);
    assert.ok(h.mp > 22, `${classId} 应持续自然回蓝`);
  }

  // Full Area 1 clear from town to Boss victory
  fresh();
  world.startRun();
  const visited = [];
  for (let i = 0; i < 6000 && game.mode === "play"; i++) {
    const h = game.hero;
    if (visited.at(-1) !== game.roomIdx) visited.push(game.roomIdx);
    h.hp = h.maxHp;
    for (const e of game.enemies) if (e.hp > 1) e.hp = 1;
    const foe = game.enemies.find((e) => e.hp > 0);
    const epic = game.pickups.find((p) => p.kind === "epic");
    if (foe) { h.x = foe.x - 30; h.z = foe.z; h.facing = 1; if (i % 20 === 0) tap("KeyJ"); }
    else if (epic) { h.x = epic.x; h.z = epic.z; }
    else if (game.roomCleared) h.x += 4;
    step(1);
    if (i % 10 === 0) render();
  }
  assert.deepEqual(visited, [0, 1, 2, 3, 4]);
  assert.equal(game.mode, "victory");
  assert.ok(game.progress.gold > 0 && game.progress.level >= 2, `gold=${game.progress.gold} lv=${game.progress.level}`);
  render();

  // Save export/import roundtrip
  const text = exportSave();
  game.progress.gold = 1;
  importSave(text);
  assert.ok(game.progress.gold > 100);
  writeSave();
  game.progress = null;
  loadSave();
  assert.ok(game.progress.gold > 100);
});

test("正统 DNF 玩法闭环：4档难度倍率、冒险任务领奖、赛丽亚商店与通关4选1翻牌", async () => {
  const { activeQuest, claimQuest } = await import("../public/js/quests.js");
  const { flipVictoryCard } = await import("../public/js/world.js");

  // 1. 4-tier difficulty scales enemy HP/ATK
  fresh();
  game.progress.difficulty = "normal";
  const eNorm = world.spawnEnemy({ type: "goblin", x: 300, z: 200 });
  game.progress.difficulty = "abyss";
  const eAbyss = world.spawnEnemy({ type: "goblin", x: 300, z: 200 });
  assert.ok(eAbyss.maxHp > eNorm.maxHp * 2, "深渊难度怪物血量应超过普通难度2倍");
  assert.ok(eAbyss.atk > eNorm.atk * 1.5, "深渊难度怪物攻击应显著提升");
  game.progress.difficulty = "normal";

  // 2. Adventure Quest progression & claiming
  game.progress.stats.kills = 5;
  const aq = activeQuest(game.progress);
  assert.equal(aq.q.id, "q_first_blood");
  assert.equal(aq.ready, true);
  const g0 = game.progress.gold;
  const claimed = claimQuest(aq.q.id, game.progress);
  assert.ok(claimed && game.progress.gold === g0 + aq.q.gold);

  // 3. Seria NPC interaction in town opens shop & +12 weapon aura renders deterministically
  world.loadRoom(roomIndex("camp"));
  game.progress.forged[game.hero.loadout.weapon] = 12;
  game.hero.x = 138; game.hero.z = 186;
  const rb = env.randCount;
  render();
  assert.equal(env.randCount, rb, "+12 强化光环与赛丽亚 NPC 渲染不得消耗随机数");
  tap("KeyF"); step(2);
  assert.equal(game.mode, "menu");
  assert.match(document.getElementById("menu").innerHTML, /土罐/);
  tap("KeyB");

  // 4. Victory 4-Card Flip: free card + 300G golden bonus card
  world.loadRoom(roomIndex("throne"));
  game.progress.gold = 500;
  game.pickups.push({ kind: "epic", x: game.hero.x, z: game.hero.z, h: 0, vx: 0, vz: 0, vh: 0, age: 1, label: "史诗" });
  step(2);
  assert.equal(game.mode, "victory");
  assert.equal(game.victoryCards?.cards.length, 4);
  assert.equal(flipVictoryCard(0), true, "第一张免费翻牌成功");
  assert.equal(game.victoryCards.cards[0].flipped, true);
  assert.equal(flipVictoryCard(1), true, "第二张300金币黄金加翻成功");
  assert.equal(flipVictoryCard(2), false, "两次翻牌后不可再翻第三张");
  step(20);
  render();
});

test("第一批升级：过门转场黑幕、Boss 台词与狂暴演出、Z轴吸附及跨设备存档码", async () => {
  const { exportSaveCode, importSaveCode } = await import("../public/js/save.js");
  const { settings } = await import("../public/js/settings.js");

  // 1. Room transition curtain fade + Boss entrance dialogue + Phase-2 enrage drama
  fresh();
  world.loadRoom(roomIndex("throne"));
  assert.equal(game.roomFade, 1, "过图瞬间启动黑幕淡入");
  assert.ok(game.bossSpeech?.text, "Boss 进房应触发开场台词");
  step(25);
  assert.equal(game.roomFade, 0, "淡入应在 ~0.3s 内自然结束");
  const boss = game.enemies.find((e) => e.type === "boss");
  boss.hp = Math.round(boss.maxHp * 0.3);
  game.bossSpeech = null;
  step(2);
  assert.equal(boss.enraged, true);
  assert.ok(game.bossSpeech?.text.includes("怒火"), "Boss 狂暴应触发二阶段专属台词");
  render();

  // 2. Z-axis assist pulls hero slightly toward slightly off-lane enemy when enabled
  const h = fresh({ dx: 60 });
  const e = game.enemies[0];
  e.z = h.z + 24;
  settings.zAssist = "on";
  const zBefore = h.z;
  tap("KeyJ"); step(1);
  assert.ok(h.z > zBefore, "开启 Z 轴吸附后普攻应微调对齐敌人");
  settings.zAssist = "auto";

  // 3. Cross-device DNF1 save code export & import roundtrip
  game.progress.gold = 4321;
  game.progress.difficulty = "master";
  const code = exportSaveCode();
  assert.ok(code.startsWith("DNF1:"));
  game.progress.gold = 0;
  game.progress.difficulty = "normal";
  importSaveCode(code);
  assert.equal(game.progress.gold, 4321);
  assert.equal(game.progress.difficulty, "master");
});

test("第二批长线养成：SP 技能树加点/洗点、头顶发光称号与 Boss 附魔卡", async () => {
  const { applyEnchant, equipTitle, freeSp, grantCard, resetSp, totalSp, upgradeSp } = await import("../public/js/progress.js");
  const { skillCooldown, skillCost } = await import("../public/js/equipment.js");
  const { exportSaveCode, importSaveCode } = await import("../public/js/save.js");

  const h = fresh({ dx: 60 });
  const baseCd = skillCooldown(h, "weapon");
  const baseAwakenMp = skillCost(h, h.slots.awaken);

  // Level up to LV.4 -> 6 SP
  game.progress.level = 4;
  assert.equal(totalSp(game.progress), 6);
  assert.equal(freeSp(game.progress), 6);
  assert.equal(upgradeSp(game.progress, "crit_mastery"), true);
  assert.equal(upgradeSp(game.progress, "haste_mastery"), true);
  assert.equal(upgradeSp(game.progress, "awaken_mastery"), true);
  assert.equal(freeSp(game.progress), 3);
  applyLoadout(h);
  assert.ok(h.mods.crit > 0, "暴击精通应提高暴击率");
  assert.ok(skillCooldown(h, "weapon") < baseCd, "迅捷步法应缩短技能 CD");
  assert.ok(skillCost(h, h.slots.awaken) < baseAwakenMp, "觉醒强化应降低觉醒蓝耗");

  // Title unlock & equip
  assert.equal(equipTitle(game.progress, "shadow_slayer"), false, "未击败 Boss 前不可佩戴暗影终结者称号");
  game.progress.stats.boss1Kills = 1;
  assert.equal(equipTitle(game.progress, "shadow_slayer"), true);
  const atkBeforeTitle = h.atk;
  applyLoadout(h);
  assert.ok(h.atk >= atkBeforeTitle + 4, "佩戴称号应提升面板攻击");

  // Boss Enchantment Card drop & weapon enchant
  assert.equal(grantCard(game.progress, "fire_boss", 1), true);
  const wid = h.loadout.weapon;
  assert.equal(applyEnchant(h.classId, game.progress, wid, "fire_boss"), true);
  applyLoadout(h);
  assert.equal(h.enchant?.id, "fire_boss");
  const e = game.enemies[0];
  e.hp = 500;
  strikeEnemy(e, { mult: 1 }, 1);
  assert.ok(e.status.burn > 0, "火属性附魔命中应附加灼烧效果");

  // Render with overhead title & enchant wisps must NOT call Math.random()
  const origRand = Math.random;
  let randCalls = 0;
  Math.random = () => { randCalls++; return 0.5; };
  try { render(); } finally { Math.random = origRand; }
  assert.equal(randCalls, 0, "称号与附魔光效渲染绝不能消耗随机数");

  // Save code roundtrip preserves SP, title, cards & enchants
  const code = exportSaveCode();
  assert.equal(resetSp(game.progress), true);
  assert.equal(freeSp(game.progress), 6);
  importSaveCode(code);
  assert.equal(game.progress.sp.crit_mastery, 1);
  assert.equal(game.progress.title, "shadow_slayer");
  assert.equal(game.progress.enchants[wid], "fire_boss");
});

test("第三批终局玩法：地下城选图、深渊派对恶魔柱必掉史诗与绝望之塔爬塔", () => {
  fresh();
  // 1. Hell Mode launch consumes 1 ticket, spawns Hell Pillar in Stage 2 -> Shadow APCs -> Guaranteed Epic
  game.progress.hellTickets = 2;
  assert.equal(world.launchDungeon(1, true), true);
  assert.equal(game.progress.hellTickets, 1);
  assert.equal(game.hellMode, true);

  world.loadRoom(roomIndex("sanctum"));
  game.waveIdx = (game.activeWaves || []).length;
  game.enemies = [];
  step(2);
  const pillar = game.props.find((p) => p.kind === "hell_pillar" && p.alive);
  assert.ok(pillar, "深渊派对第2图清怪后应降临深渊恶魔柱");
  render(); // verify Hell Pillar renders cleanly

  // Smash the Hell Pillar
  game.hero.x = pillar.x - 24;
  game.hero.z = pillar.z;
  game.hero.facing = 1;
  pillar.hp = 1;
  tap("KeyJ"); step(8);
  assert.equal(game.hellPillarBroken, true, "攻击应击碎深渊恶魔柱");
  step(2);
  const hellFoes = game.enemies.filter((e) => e.hellFoe);
  assert.equal(hellFoes.length, 3, "击碎深渊柱后应召唤 3 名深渊暗影 APC");

  // Defeat all 3 Shadow APCs -> guaranteed Epic beam pickup!
  for (const f of hellFoes) { f.hp = 1; strikeEnemy(f, { mult: 1 }, 1); }
  assert.equal(game.hellCleared, true);
  assert.ok(game.pickups.some((p) => p.kind === "loot" && p.rarity === "epic"), "通关深渊派对必须闪光掉落史诗");

  // 2. Endless Tower (绝望之塔): floor clear awards gold, records bestTowerFloor, advances to floor 2
  assert.equal(world.startTower(1), true);
  assert.equal(game.tower.floor, 1);
  assert.ok(game.enemies.length >= 3, "绝望之塔第1层应刷怪");
  const goldBefore = game.progress.gold;
  game.enemies = [];
  step(2);
  assert.equal(game.progress.bestTowerFloor, 1, "突破第1层应写入爬塔最高纪录");
  assert.ok(game.progress.gold > goldBefore, "突破楼层应发放金币奖励");
  step(100); // > 1.45s countdown
  assert.equal(game.tower.floor, 2, "倒计时结束后应自动进入第2层");
  render();
});

test("绯刃剑豪技能重制与角色技能语音引擎", async () => {
  const { CLASSES } = await import("../public/js/data/classes.js");
  const { SKILLS } = await import("../public/js/data/skills.js");
  const { voice } = await import("../public/js/voice.js");

  assert.equal(CLASSES.swordsman.name, "绯刃剑豪");
  assert.equal(SKILLS.upper.name, "升龙破空斩");
  assert.equal(SKILLS.swd_rush.name, "瞬影拔刀斩");
  assert.equal(SKILLS.slam.name, "陨月跃斩");
  assert.equal(SKILLS.swd_sweep.name, "绯刃乱舞");
  assert.equal(SKILLS.dash3.name, "瞬影三连斩");
  assert.equal(SKILLS.whirl.name, "剑风聚阵");
  assert.equal(SKILLS.blood_oath.name, "暴走");
  assert.equal(SKILLS.awaken.name, "终焉·绯月剑域");

  voice.lastSkillAt = 0;
  const clip = voice.playSkill("swordsman", "slam");
  assert.equal(clip, "swordsman_heavy", "陨月跃斩应触发剑士重击战吼音频");
  voice.lastSkillAt = 0;
  const rageClip = voice.playSkill("swordsman", "swd_sweep");
  assert.equal(rageClip, "swordsman_rage", "绯刃乱舞应触发剑士狂暴咆哮音频");
  const awkClip = voice.playSkill("swordsman", "awaken", { isAwaken: true });
  assert.equal(awkClip, "swordsman_awaken", "终焉·绯月剑域应触发觉醒奥义音频");
});

test("正统 DNF 电脑键位：方向键移动，X 普攻、C 跳跃、Space 后跳，ASDFGH / QWERTY 释放全部技能", async () => {
  const { settings } = await import("../public/js/settings.js");
  const prevScheme = settings.keyScheme;
  settings.keyScheme = "dnf";
  try {
    const h = fresh({ dx: 60 });
    const x0 = h.x;
    down("ArrowRight"); step(8); up("ArrowRight");
    assert.ok(h.x > x0 + 5, "方向键右应控制人物向右移动");

    // W/A/S/D should cast skills instead of walking!
    const h2 = fresh({ dx: 60 });
    h2.mp = 200;
    tap("KeyA"); step(2);
    assert.equal(h2.state, h2.slots.launcher, "A 键应释放职业一技（上挑）");

    const h3 = fresh({ dx: 60 });
    h3.mp = 200;
    tap("KeyS"); step(2);
    assert.equal(h3.state, h3.slots.talent, "S 键应直接释放职业二技（十字斩）");

    const h4 = fresh({ dx: 60 });
    h4.mp = 200;
    tap("KeyD"); step(2);
    assert.equal(h4.state, h4.slots.weapon, "D 键应释放武器一技（崩山击）");

    const h5 = fresh({ dx: 60 });
    h5.mp = 200;
    tap("KeyF"); step(2);
    assert.equal(h5.state, h5.slots.weapon2, "F 键在战斗区应直接释放武器二技（怒气爆发）");

    const h6 = fresh({ dx: 60 });
    h6.mp = 200;
    tap("KeyG"); step(2);
    assert.equal(h6.state, h6.slots.relic, "G 键应释放遗物技（嗜魂封魔斩）");

    const h7 = fresh({ dx: 60 });
    h7.mp = 200;
    tap("KeyH"); step(2);
    assert.equal(h7.state, h7.slots.awaken, "H 键应释放觉醒大招（魔狱血刹）");

    // Top row QWERTY mirrors all 6 skills cleanly
    const h8 = fresh({ dx: 60 });
    h8.mp = 200;
    tap("KeyQ"); step(2); assert.equal(h8.state, h8.slots.launcher, "Q 键应释放职业一技");
    const h9 = fresh({ dx: 60 });
    h9.mp = 200;
    tap("KeyW"); step(2); assert.equal(h9.state, h9.slots.talent, "W 键应释放职业二技");
    const h10 = fresh({ dx: 60 });
    h10.mp = 200;
    tap("KeyE"); step(2); assert.equal(h10.state, h10.slots.weapon, "E 键应释放武器一技");
    const h11 = fresh({ dx: 60 });
    h11.mp = 200;
    tap("KeyR"); step(2); assert.equal(h11.state, h11.slots.weapon2, "R 键应释放武器二技");
    const h12 = fresh({ dx: 60 });
    h12.mp = 200;
    tap("KeyT"); step(2); assert.equal(h12.state, h12.slots.relic, "T 键应释放遗物技");
    const h13 = fresh({ dx: 60 });
    h13.mp = 200;
    tap("KeyY"); step(2); assert.equal(h13.state, h13.slots.awaken, "Y 键应释放觉醒大招");

    // X attacks, C jumps, Space backsteps
    const h14 = fresh({ dx: 60 });
    tap("KeyX"); step(2); assert.equal(h14.state, "atk1", "X 键应普通攻击");
    const h15 = fresh({ dx: 60 });
    tap("KeyC"); step(2); assert.equal(h15.state, "jump", "C 键应跳跃");
    const h16 = fresh({ dx: 60 });
    tap("Space"); step(2); assert.equal(h16.state, "dodge", "Space 键应后跳");
    render(); // verifies DNF 6-slot bottom HUD renders cleanly
  } finally {
    settings.keyScheme = prevScheme;
  }
});

test("装备爆率重平衡与诺顿分解机：普通通关不再必出史诗、多余装备入包分解得晶块与史诗灵魂", async () => {
  const { BOSS_EPIC_PITY, collectLoot, rollBossClearDrop } = await import("../public/js/loot.js");
  const { dismantleBagIndex, dismantleByRarities } = await import("../public/js/progress.js");
  const { exportSaveCode, importSaveCode } = await import("../public/js/save.js");

  fresh({ classId: "swordsman" });
  const p = game.progress;
  p.difficulty = "normal";
  p.epicPity = 0;

  // Normal boss clear with roll=0.5 (> 0.12) does NOT drop Epic, increments pity
  const nonEpic = rollBossClearDrop("swordsman", p, { roll: 0.5 });
  assert.equal(nonEpic.isEpic, false, "普通难度高 roll 不应必出史诗");
  assert.equal(p.epicPity, 1);

  // Pity guarantees Epic after BOSS_EPIC_PITY misses
  p.epicPity = BOSS_EPIC_PITY;
  const pityHit = rollBossClearDrop("swordsman", p, { roll: 0.99 });
  assert.equal(pityHit.isEpic, true, "达到保底次数后领主必闪史诗");
  assert.equal(p.epicPity, 0);

  // Extra/duplicate loot stored in p.bag when toBag: true
  const r1 = collectLoot(p, "rusty_greatsword", { toBag: true });
  assert.equal(r1.storedInBag, true);
  collectLoot(p, "gale_rapier", { toBag: true }); // first unlock
  const r2 = collectLoot(p, "gale_rapier", { toBag: true }); // duplicate into bag
  assert.equal(r2.storedInBag, true);
  collectLoot(p, "crimson_sword", { toBag: true });
  collectLoot(p, "crimson_sword", { toBag: true }); // duplicate epic into bag
  assert.equal(p.bag.length, 3);

  // Single dismantle (non-crit) yields exact materials
  const d1 = dismantleBagIndex(p, 0, { critRoll: 0.9 });
  assert.equal(d1.cubes, 8);
  assert.equal(d1.gold, 65);
  assert.equal(p.bag.length, 2);

  // Batch dismantle remaining rare + epic
  const batch = dismantleByRarities(p, ["rare", "epic"]);
  assert.equal(batch.count, 2);
  assert.ok(p.mats.cubes >= 8 + 22 + 65, "分解应产出无色小晶块");
  assert.ok(p.mats.souls >= 1 + 5, "分解蓝/史诗应产出史诗灵魂");
  assert.equal(p.bag.length, 0);

  // Save code roundtrip preserves bag, mats & epicPity
  collectLoot(p, "rusty_greatsword", { toBag: true });
  p.epicPity = 3;
  const code = exportSaveCode();
  p.mats = { cubes: 0, souls: 0 };
  p.bag = [];
  importSaveCode(code);
  assert.ok(game.progress.mats.cubes >= 95);
  assert.ok(game.progress.mats.souls >= 6);
  assert.equal(game.progress.bag.length, 1);
  assert.equal(game.progress.epicPity, 3);
});

test("角色语音引擎与自定义 DNF 语音包：13 条真人战斗呐喊音频完整、支持导入与重置", async () => {
  const fs = await import("node:fs");
  const { VOICE_CLIPS, VOICE_META, voice } = await import("../public/js/voice.js");

  assert.equal(VOICE_CLIPS.length, 13);
  for (const id of VOICE_CLIPS) {
    assert.ok(VOICE_META[id]?.name, `语音槽位 ${id} 应有中文说明`);
    const p = new URL(`../public/assets/voice/${id}.mp3`, import.meta.url);
    const stat = fs.statSync(p);
    assert.ok(stat.size > 3000, `真人语音文件 ${id}.mp3 不应为空或静音 (${stat.size} bytes)`);
    assert.equal(voice.clipSource(id).kind, "builtin");
  }

  // Custom voice pack import & reset works cleanly in headless mode
  const fakeBlob = new Blob([new Uint8Array([1, 2, 3, 4])], { type: "audio/ogg" });
  const ok = await voice.setCustomClip("swordsman_rage", fakeBlob, "sm_frenzy.ogg");
  assert.equal(ok, true);
  assert.equal(voice.clipSource("swordsman_rage").kind, "custom");
  assert.equal(voice.clipSource("swordsman_rage").name, "sm_frenzy.ogg");
  await voice.clearAllCustomClips();
  assert.equal(voice.clipSource("swordsman_rage").kind, "builtin");
});

test("全模块 importmap 缓存刷新：index.html 覆盖 public/js 下全部 JS 模块，防止浏览器复用旧 render.js", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const html = fs.readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
  const m = /<script type="importmap">\s*([\s\S]*?)\s*<\/script>/.exec(html);
  assert.ok(m, "index.html 应包含 <script type=\"importmap\">");
  const map = JSON.parse(m[1]).imports || {};
  const walk = (dir, rel = "") => {
    const out = [];
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const nextRel = rel ? `${rel}/${ent.name}` : ent.name;
      if (ent.isDirectory()) out.push(...walk(path.join(dir, ent.name), nextRel));
      else if (ent.name.endsWith(".js")) out.push(`./js/${nextRel}`);
    }
    return out;
  };
  const allJs = walk(new URL("../public/js", import.meta.url).pathname);
  for (const key of allJs) {
    assert.ok(map[key] && map[key].includes("?v="), `importmap 缺少模块版本映射: ${key}`);
  }
});

test("P0 成长钩子：新角色默认开启刷宝解锁模式并进入「幽暗密林 · 营救赛丽亚」序章", () => {
  fresh({ classId: "swordsman" });
  assert.equal(game.progress.lootMode, true, "新角色默认开启刷宝解锁模式");
  assert.equal(game.progress.prologueDone, false);

  world.openCharacterSelect();
  world.continueFromOverlay();
  assert.equal(game.mode, "play");
  assert.equal(game.roomIdx, roomIndex("prologue"), "首次开局应进入幽暗密林序章");
  assert.ok(game.bossSpeech?.name.includes("赛丽亚"), "进序章应弹出赛丽亚求救台词");
  render();

  // Clear Wave 1 & Wave 2 in prologue -> rescue Seria & receive Rare weapon gift!
  game.enemies = [];
  step(2); // triggers wave 2 (Goblin Chief)
  assert.ok(game.enemies.some((e) => e.elite), "序章第二波应出现哥布林酋长首领");
  render();
  game.enemies = [];
  step(2); // rescues Seria!
  assert.equal(game.prologueRescued, true, "清怪后赛丽亚应获救");
  assert.equal(game.progress.prologueDone, true);
  assert.equal(game.roomCleared, true);
  assert.ok(game.pickups.some((p) => p.kind === "loot" && p.rarity === "rare"), "救出赛丽亚应赠送稀有武器");
  render();

  // Stepping into the right portal enters Town (camp)
  game.hero.x = 700;
  step(2);
  assert.equal(game.roomIdx, roomIndex("camp"), "走出序章传送门应进入赛丽亚旅馆");
});

test("P2-1 核心动作机制：抓取破霸体、倒地受身蹲伏无敌、扫地追击与浮空重力保护", async () => {
  const { settings } = await import("../public/js/settings.js");
  const prevScheme = settings.keyScheme;
  settings.keyScheme = "dnf";
  try {
    // 1. Invincible Grab breaks Super Armor elite & heals Swordsman
    const h = fresh({ classId: "swordsman", dx: 42 });
    const foe = game.enemies[0];
    foe.hp = 600; foe.maxHp = 600;
    foe.superArmor = true;
    h.hp = 120; h.mp = 100;
    tap("KeyZ");
    step(2);
    assert.equal(h.state, "grab", "按 Z 应触发无敌抓取（嗜魂之手）");
    assert.ok(h.invuln > 0.3, "抓取期间应拥有无敌帧");
    assert.equal(foe.superArmor, false, "抓取应直接破除精英霸体");
    assert.equal(foe.state, "grabbed", "被抓取敌人应进入受控状态");
    render();
    step(42);
    assert.ok(foe.hp < 600, "抓取砸地应造成伤害");
    assert.ok(h.hp > 120, "狂战士嗜魂之手应吸血回血");
    assert.equal(h.state, "idle", "抓取结束应正常回到待机");

    // 2. Heavy hit -> Knockdown -> Jump triggers Quick Rebound (受身蹲伏) with 0.85s invuln
    const h2 = fresh({ classId: "swordsman" });
    h2.hp = 260; h2.invuln = 0;
    damageHero(50, h2.x + 20, 90, 140);
    assert.equal(h2.willKnockdown, true, "重击浮空应标记击倒");
    step(40);
    assert.equal(h2.state, "knockdown", "重击落地后应进入倒地状态");
    render();
    tap("KeyC");
    step(2);
    assert.equal(h2.state, "rebound", "倒地按跳应触发受身蹲伏");
    assert.ok(h2.invuln >= 0.8, "受身蹲伏应赋予 0.8s+ 无敌");
    render();
    step(45);
    assert.equal(h2.state, "idle", "受身蹲伏结束应恢复待机");

    // 3. OTG ground-sweep (扫地!) & Air Juggle Gravity Protection (浮空保护)
    const h3 = fresh({ classId: "swordsman", dx: 36 });
    const e3 = game.enemies[0];
    e3.hp = 2000; e3.maxHp = 2000;
    // Launch and hit >8 times in air to trigger gravity protection
    for (let k = 0; k < 10; k++) {
      e3.h = 30;
      strikeEnemy(e3, { mult: 0.4, launch: 200 }, 1);
    }
    assert.ok(e3.airHits >= 9, "空中连击计数应累积");
    assert.equal(e3.juggleWarned, true, "超过 8 次浮空受击应触发浮空保护");
    // Now land enemy into downed state and hit OTG sweep
    e3.h = 0; e3.vh = 0; e3.state = "hurt"; e3.downT = 0.55;
    game.callouts = [];
    strikeEnemy(e3, { mult: 0.6 }, 1);
    assert.ok(game.callouts.some((c) => c.title.includes("OTG")), "击中倒地敌人应触发扫地追击提示");
    render();
  } finally {
    settings.keyScheme = prevScheme;
  }
});

test("P2-2 深度养成与深渊强敌：人形四职业深渊APC、三套2/3件装备套装特效与SP护石形态进化", async () => {
  const { applyLoadout, computeStats } = await import("../public/js/equipment.js");
  const { settings } = await import("../public/js/settings.js");
  const prevScheme = settings.keyScheme;
  settings.keyScheme = "dnf";
  try {
    // 1. Humanoid Abyss APCs in Hell Mode
    fresh({ classId: "swordsman" });
    game.progress.hellTickets = 3;
    world.launchDungeon(1, true);
    world.loadRoom(roomIndex("sanctum"));
    game.enemies = [];
    game.waveIdx = (game.activeWaves || ROOMS[game.roomIdx].waves).length;
    step(2); // spawns Hell Pillar
    const pillar = game.props.find((p) => p.kind === "hell_pillar");
    assert.ok(pillar, "深渊派对第 2 房应召唤恶魔柱");
    game.hellPillarBroken = true;
    pillar.alive = false;
    step(2); // spawns 3 Humanoid Abyss APCs!
    assert.equal(game.enemies.length, 3, "击碎深渊柱应召唤 3 名人形深渊 APC");
    assert.ok(game.enemies.every((e) => e.apc && e.apcSprite), "深渊强敌应全部为人形职业 APC");
    step(40); // tick APC AI & projectiles
    render();

    // 2. Equipment Sets (2pc / 3pc) procs & stats
    const h = fresh({ classId: "swordsman", dx: 45 });
    h.loadout = { weapon: "crimson_sword", relic: "blood_grail", armor: "thorn_mail", ring: "desperate_ring" };
    applyLoadout(h);
    assert.ok((h.sets.blood_demon || 0) >= 3, "血狱魔神套应正确识别 3+ 件");
    assert.ok(h.mods.allDmg >= 0.12, "血狱魔神 3 件应赋予 +12% 全伤害");
    h.critNext = 3; h.setCd = 0; h.hp = 150;
    const foe = game.enemies[0];
    foe.hp = 800; foe.maxHp = 800;
    strikeEnemy(foe, { mult: 1.0 }, 1);
    assert.ok(game.callouts.some((c) => c.title.includes("BLOOD NOVA")), "血狱魔神 2 件暴击应触发血狱爆裂");
    assert.ok(h.hp > 150, "血狱魔神 3 件暴击应触发吸血回复");

    // 天雷逐空套 2pc: 5th hit drops Sky Thunder
    h.loadout = { weapon: "gale_rapier", relic: "bone_horn", armor: "leather_vest", ring: "sky_ring" };
    applyLoadout(h);
    assert.ok((h.sets.thunder_sky || 0) >= 3);
    h.setHitCount = 4;
    game.callouts = [];
    strikeEnemy(foe, { mult: 0.5 }, 1);
    assert.ok(game.callouts.some((c) => c.title.includes("SKY THUNDER")), "天雷逐空 2 件第 5 击应降下落雷追击");

    // 3. SP Skill Tree LV.3 Rune/TP Skill Evolutions
    game.progress.sp = { skill_mastery: 3, awaken_mastery: 3, haste_mastery: 3, vitality: 3, mana_flow: 3, crit_mastery: 3 };
    const st = computeStats("swordsman", h.loadout, game.progress);
    assert.equal(st.runes.aftershock, true, "战技精通 LV.3 应激活裂地余震护石");
    assert.equal(st.runes.megaAwaken, true, "觉醒强化 LV.3 应激活终极觉醒护石");
    assert.ok(st.pillars >= 7, "终极觉醒护石应额外增加 +2 道觉醒柱");
    applyLoadout(h);
    h.mp = 150;
    const shocksBefore = game.shocks.length;
    tap("KeyD");
    step(2);
    assert.ok(game.shocks.length > shocksBefore, "裂地余震护石施放武器战技应产生额外余震冲击波");
    render();
  } finally {
    settings.keyScheme = prevScheme;
  }
});

test("P2-3 关卡与Boss机制：3x3分支网格地牢、精灵圣泉与地形陷阱、熔核水晶破防与冰柱掩体躲避", async () => {
  const { ROOMS } = await import("../public/js/data/rooms.js");
  // 1. 3x3 Branching Grid Dungeon (N/S side room detour + return preserving cleared state)
  fresh({ classId: "swordsman" });
  world.loadRoom(roomIndex("corridor"));
  assert.ok(ROOMS[game.roomIdx].grid?.exits?.N === "shadow_treasury", "幽暗石廊应存在北向宝藏密室入口");
  // Activate Fairy Sanctuary Shrine by walking close
  const shrine = game.props.find((p) => p.kind === "shrine_fairy");
  assert.ok(shrine, "幽暗石廊应存在精灵圣泉");
  game.hero.hp = 100; game.hero.mp = 20;
  game.hero.x = shrine.x; game.hero.z = shrine.z;
  step(2);
  assert.equal(shrine.alive, false, "靠近精灵圣泉应自动激活祝福");
  assert.ok(game.hero.hp > 100 && game.hero.mp > 20 && game.hero.buffs.haste > 5, "精灵圣泉应恢复血蓝并赋予急速");

  // Clear corridor and step through North door into shadow_treasury
  game.enemies = []; game.waveIdx = 99;
  step(2);
  assert.equal(game.roomCleared, true);
  assert.ok(game.clearedRooms.has("corridor"));
  game.hero.x = Math.round(ROOMS[game.roomIdx].width * 0.5);
  game.hero.z = 166;
  down("ArrowUp"); step(2); up("ArrowUp");
  assert.equal(ROOMS[game.roomIdx].key, "shadow_treasury", "从北门进入应到达暗影宝藏密室");
  render();

  // Clear side room & walk South back to corridor (remains cleared!)
  game.enemies = []; game.waveIdx = 99;
  step(2);
  game.hero.x = Math.round(ROOMS[game.roomIdx].width * 0.5);
  game.hero.z = 248;
  down("ArrowDown"); step(2); up("ArrowDown");
  assert.equal(ROOMS[game.roomIdx].key, "corridor", "从南门应返回幽暗石廊");
  assert.equal(game.roomCleared, true, "返回已清空主房应保持清空状态");

  // 2. Room Terrain Hazards (Lava Vents in sanctum)
  world.loadRoom(roomIndex("sanctum"));
  assert.ok(game.hazards.length >= 2, "祭坛前厅应刷新熔岩喷口陷阱");
  game.hazards[0].timer = game.hazards[0].cycle - 0.5;
  render();

  // 3. Area 1 Boss Balthazar: Core Ritual -> smash 2 boss_core crystals -> instant MECHANIC BREAK!
  world.loadRoom(roomIndex("throne"));
  const boss1 = game.enemies.find((e) => e.type === "boss");
  boss1.hp = Math.round(boss1.maxHp * 0.58);
  step(3);
  assert.equal(boss1.state, "core_ritual", "巴尔萨泽血量 <=62% 应启动熔核仪式");
  const cores = game.props.filter((p) => p.kind === "boss_core" && p.alive);
  assert.equal(cores.length, 2, "熔核仪式应召唤 2 颗熔核水晶");
  render();
  // Smash both cores
  for (const c of cores) {
    game.hero.x = c.x - 16; game.hero.z = c.z; game.hero.facing = 1;
    for (let k = 0; k < 4 && c.alive; k++) {
      game.hero.hitIds.clear();
      c.hp = 1;
      tap("KeyJ"); step(8);
    }
  }
  assert.equal(boss1.state, "staggered", "击碎两颗熔核水晶应立刻触发机制强制破防");
  assert.ok(boss1.staggeredT >= 3.0, "机制破防应给予 3~4s 长时间易伤破防");

  // 4. Area 2 Frost Boss: Zero Blizzard -> stand behind Ice Shelter -> MECHANIC BREAK!
  world.loadRoom(roomIndex("frost_throne"));
  const boss2 = game.enemies.find((e) => e.type === "frost_boss");
  boss2.hp = Math.round(boss2.maxHp * 0.50);
  step(3);
  assert.equal(boss2.state, "zero_blizzard", "霜骸领主血量 <=55% 应触发绝对零度暴风雪");
  const shelters = game.props.filter((p) => p.kind === "ice_shelter" && p.alive);
  assert.equal(shelters.length, 2, "绝对零度应升起 2 根寒冰掩体柱");
  render();
  // Stand safely next to Shelter #1 until Blizzard resolves
  const hpBefore = game.hero.hp;
  game.hero.x = shelters[0].x; game.hero.z = shelters[0].z;
  boss2.stateTime = 4.18;
  step(4);
  assert.equal(game.hero.hp, hpBefore, "躲在寒冰掩体柱旁应无伤规避全屏暴风雪");
  assert.equal(boss2.state, "staggered", "成功规避绝对零度后领主应陷入虚弱破防");
  render();
});
