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

test("无体力条畅爽战斗：冲刺无消耗，闪避采用短冷却且完美闪避立刻重置冷却并必暴击", () => {
  const h = fresh({ dx: 200 });
  down("ShiftLeft"); down("KeyD");
  step(120);
  assert.equal(h.sprinting, true, "长时间冲刺绝不喘气");
  up("ShiftLeft"); up("KeyD");

  // Dodge triggers short CD; perfect dodge resets CD immediately and grants guaranteed crit
  tap("KeyL");
  step(4);
  assert.equal(h.state, "dodge");
  assert.ok(h.dodgeCd > 0);
  damageHero(50, h.x + 30); // inside [0.04, 0.12] perfect window!
  assert.equal(h.hp, h.maxHp, "完美闪避无伤");
  assert.equal(h.dodgeCd, 0, "完美闪避立刻重置闪避冷却");
  assert.ok(h.critNext > 0, "完美闪避下一击必暴击");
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
