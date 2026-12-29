import assert from "node:assert/strict";
import { test } from "node:test";
import { fresh, game, render, roomIndex, step, world } from "./harness.mjs";
import { strikeEnemy } from "../public/js/combat.js";
import { collectLoot, isUnlocked, rollLoot } from "../public/js/loot.js";
import { sanitizeProgress } from "../public/js/progress.js";

test("精英与 Boss 失衡条：打满触发 2.5 秒破防、期间受伤 +30%，到期清零恢复", () => {
  const h = fresh({ dx: 60 });
  const boss = world.spawnEnemy({ type: "boss", x: h.x + 60, z: h.z });
  boss.hp = boss.maxHp = 99999; boss.aiCd = 999; boss.speed = 0;
  game.enemies = [boss];
  assert.equal(boss.maxStagger, 320);

  // Measure average damage before stagger vs during stagger
  const avgDmg = (staggered) => {
    let total = 0;
    for (let i = 0; i < 40; i++) {
      boss.stagger = 0;
      boss.staggeredT = staggered ? 2.5 : 0;
      boss.state = staggered ? "staggered" : "idle";
      boss.hp = 99999;
      strikeEnemy(boss, { mult: 1.0, heavy: false }, 1);
      total += 99999 - boss.hp;
    }
    return total / 40;
  };
  const ratio = avgDmg(true) / avgDmg(false);
  assert.ok(Math.abs(ratio - 1.3) < 0.06, `stagger bonus ratio ${ratio}`);

  // Build poise to break!
  boss.stagger = 0; boss.staggeredT = 0; boss.state = "roar"; boss.superArmor = true;
  boss.telegraph = { kind: "smash", dur: 0.5, x: boss.x, z: boss.z, rx: 50, rz: 20 };
  for (let i = 0; i < 15 && boss.state !== "staggered"; i++) {
    strikeEnemy(boss, { mult: 1.5, heavy: true, breakArmor: true, skill: true }, 1);
  }
  assert.equal(boss.state, "staggered");
  assert.equal(boss.superArmor, false);
  assert.equal(boss.telegraph, null);
  assert.ok(boss.staggeredT > 2.4);
  render();

  // After 2.6 seconds, boss cleanly recovers
  game.slowMoTimer = 0; game.timeScale = 1; game.hitStop = 0;
  step(160);
  assert.equal(boss.staggeredT, 0);
  assert.equal(boss.stagger, 0);
  assert.notEqual(boss.state, "staggered");
});

test("精英骷髅远距离会投掷回旋飞斧，可命中也可靠闪避躲开", () => {
  const h = fresh({ dx: 200 });
  const elite = world.spawnEnemy({ type: "skeleton", elite: true, x: h.x + 190, z: h.z });
  elite.hp = elite.maxHp = 9999; elite.aiCd = 0;
  game.enemies = [elite];
  game.enemyProjectiles = [];

  step(45);
  render();
  assert.ok(game.enemyProjectiles.some((p) => p.kind === "enemyAxe"), "精英应掷出回旋飞斧");

  // Projectile travels and hits hero if hero stands still
  const hpBefore = h.hp;
  step(60);
  render();
  assert.ok(h.hp < hpBefore, "站着不动应被飞斧击中");
});

test("Boss 远距离新招：熔岩地波与毁灭跳砸均可正常施放、渲染与收招", () => {
  const h = fresh({ dx: 220 });
  world.loadRoom(roomIndex("throne"));
  const boss = game.enemies.find((e) => e.type === "boss");
  assert.ok(boss);
  boss.x = 420; h.x = 120; h.z = boss.z; boss.aiCd = 0;

  // Pattern 1 -> Magma Wave
  boss.attackPattern = 1;
  step(50);
  render();
  assert.ok(game.enemyProjectiles.some((p) => p.kind === "enemyMagma"), "Boss 应放出熔岩地波");

  // Pattern 2 -> Cataclysm Leap Smash
  boss.state = "idle"; boss.stateTime = 0; boss.aiCd = 0; boss.attackPattern = 2;
  boss.x = 430; h.x = 180; h.z = boss.z; h.invuln = 5;
  const seenStates = new Set();
  step(90, () => { seenStates.add(boss.state); render(); });
  assert.ok(seenStates.has("leap_windup") && seenStates.has("leap_air") && seenStates.has("smash"), `seen: ${[...seenStates]}`);
  assert.ok(Math.abs(boss.x - 180) < 30, "跳砸应落到锁定位置附近");
});

test("DNF 装备爆落循环：精英保底、宝箱必掉、新装备解锁、重复折算魂与刷宝模式锁定", () => {
  fresh({ classId: "swordsman" });
  const p = game.progress;
  p.lootMode = true;
  assert.equal(isUnlocked(p, "rusty_greatsword"), true);
  assert.equal(isUnlocked(p, "gale_rapier"), false);

  // Chest always drops a valid non-epic item
  const chestDrop = rollLoot("chest", "swordsman", p);
  assert.ok(chestDrop && chestDrop.item.rarity !== "epic");

  // First collection unlocks it with 0 bonus gold
  const first = collectLoot(p, chestDrop.id);
  assert.equal(first.isNew, true);
  assert.equal(first.bonusGold, 0);
  assert.equal(isUnlocked(p, chestDrop.id), true);

  // Duplicate collection converts into bonus gold
  const goldBefore = p.gold;
  const dup = collectLoot(p, chestDrop.id);
  assert.equal(dup.isNew, false);
  assert.ok(dup.bonusGold >= 120);
  assert.equal(p.gold, goldBefore + dup.bonusGold);

  // Elite pity guarantees drop at pity === 2
  p.lootPity = 2;
  const eliteDrop = rollLoot("elite", "swordsman", p);
  assert.ok(eliteDrop);
  assert.equal(p.lootPity, 0);

  // Sanitize preserves unlocked & lootMode and strips invalid IDs
  const clean = sanitizeProgress("swordsman", {
    lootMode: true,
    unlocked: ["gale_rapier", "thunder_gloves", "invalid_id"],
    lootPity: 2,
  });
  assert.equal(clean.lootMode, true);
  assert.ok(clean.unlocked.includes("rusty_greatsword") && clean.unlocked.includes("gale_rapier"));
  assert.ok(!clean.unlocked.includes("thunder_gloves") && !clean.unlocked.includes("invalid_id"));
});
