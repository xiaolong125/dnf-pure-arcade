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

test("狂战士技能重制与角色技能语音引擎", async () => {
  const { CLASSES } = await import("../public/js/data/classes.js");
  const { SKILLS } = await import("../public/js/data/skills.js");
  const { voice } = await import("../public/js/voice.js");

  assert.equal(CLASSES.swordsman.name, "狂战士");
  assert.equal(SKILLS.upper.name, "上挑");
  assert.equal(SKILLS.swd_rush.name, "十字斩");
  assert.equal(SKILLS.slam.name, "崩山击");
  assert.equal(SKILLS.swd_sweep.name, "怒气爆发");
  assert.equal(SKILLS.dash3.name, "崩山裂地斩");
  assert.equal(SKILLS.whirl.name, "嗜魂封魔斩");
  assert.equal(SKILLS.blood_oath.name, "暴走");
  assert.equal(SKILLS.awaken.name, "魔狱血刹");

  voice.lastSkillAt = 0;
  const clip = voice.playSkill("swordsman", "slam");
  assert.equal(clip, "swordsman_heavy", "崩山击应触发狂战士重击战吼音频");
  voice.lastSkillAt = 0;
  const rageClip = voice.playSkill("swordsman", "swd_sweep");
  assert.equal(rageClip, "swordsman_rage", "怒气爆发应触发狂战士狂暴咆哮音频");
  const awkClip = voice.playSkill("swordsman", "awaken", { isAwaken: true });
  assert.equal(awkClip, "swordsman_awaken", "魔狱血刹应触发觉醒魔神咆哮音频");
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
