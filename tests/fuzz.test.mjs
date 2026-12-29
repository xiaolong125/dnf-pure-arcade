import assert from "node:assert/strict";
import { test } from "node:test";
import { EQUIP_SLOTS } from "../public/js/data/items.js";
import { ACTIONS } from "../public/js/data/skills.js";
import { ROOMS } from "../public/js/data/rooms.js";
import { equip } from "../public/js/equipment.js";
import { canEquip } from "../public/js/progress.js";
import { cast, down, fresh, game, render, step, up, world } from "./harness.mjs";

test("每个动作都能自行结束回到待机", async () => {
  for (const id of Object.keys(ACTIONS)) {
    const h = fresh({ dx: 300 });
    const slot = Object.keys(h.slots).find((s) => h.slots[s] === id);
    if (!slot) continue; // normal attacks are covered by feel.test.mjs
    cast({ launcher: "KeyK", talent: "KeyH", weapon: "KeyU", weapon2: "KeyY", relic: "KeyI", awaken: "KeyO" }[slot]);
    step(1); assert.equal(h.state, id);
    step(90); assert.equal(h.state, "idle", id);
  }
});

test("随机输入 5 分钟、随机换装：不报错、无非法数值、列表不泄漏", () => {
  const K = ["KeyJ", "KeyK", "KeyU", "KeyY", "KeyH", "KeyI", "KeyO", "Space", "KeyA", "KeyD", "KeyW", "KeyS", "ShiftLeft", "Digit1", "KeyL", "KeyL", "KeyF"];
  let s = 99;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const modes = new Set();
  fresh();
  for (let i = 0; i < 18000; i++) {
    if (rnd() < 0.3) { const k = K[Math.floor(rnd() * K.length)]; (rnd() < 0.5 ? down : up)(k); }
    if (i % 2400 === 2399) { world.startRun(); world.loadRoom(Math.floor(i / 2400) % ROOMS.length); }
    if (i % 120 === 0) {
      const slots = Object.keys(EQUIP_SLOTS), slot = slots[Math.floor(rnd() * slots.length)];
      const ids = Object.keys(EQUIP_SLOTS[slot].items).filter((id) => canEquip(game.hero.classId, slot, id));
      equip(game.hero, slot, ids[Math.floor(rnd() * ids.length)]);
      game.hero.mp = game.hero.maxMp;
    }
    // Kept alive for the opening of each room, then fragile while enemies are still active so deaths are exercised
    game.hero.hp = i % 2400 < 900 ? Math.max(game.hero.hp, 70) : Math.min(game.hero.hp, 20);
    step(1);
    if (i % 3 === 0) render(); // the canvas stub throws on NaN/Infinity
    if (game.mode === "menu") { if (rnd() < 0.1) down("KeyB"); }
    else if (game.mode === "revive") { modes.add("revive"); world.reviveHero(); }
    else if (game.mode !== "play") { modes.add(game.mode); world.startRun(); }
    for (const k of ["x", "z", "h", "vx", "vh", "hp", "mp"]) assert.ok(Number.isFinite(game.hero[k]), `${k} @${i}`);
    assert.ok(game.particles.length < 600 && game.slashes.length < 60 && game.projectiles.length < 20 && game.enemyProjectiles.length < 20 && game.allies.length < 2, `leak @${i}`);
    assert.ok(game.hero.dodgeCd >= 0 && Number.isInteger(game.progress.gold), `progress @${i}`);
  }
  assert.ok(modes.has("revive") || modes.has("gameover"), "长跑应当包含倒地复活流程");
});

test("雷鸣拳皇、绯影枪侠与星辉魔女随机输入压力测试：不报错、无非法数值、无泄漏", () => {
  const K = ["KeyJ", "KeyK", "KeyU", "KeyY", "KeyH", "KeyI", "KeyO", "Space", "KeyA", "KeyD", "KeyW", "KeyS", "ShiftLeft", "Digit1", "KeyL"];
  for (const classId of ["striker", "ranger", "mage"]) {
    let s = classId === "striker" ? 131 : classId === "ranger" ? 277 : 419;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    fresh({ classId });
    for (let i = 0; i < 4500; i++) {
      if (rnd() < 0.32) { const k = K[Math.floor(rnd() * K.length)]; (rnd() < 0.5 ? down : up)(k); }
      if (i % 1500 === 1499) { world.startRun(); world.loadRoom(Math.floor(i / 1500) % ROOMS.length); }
      if (i % 120 === 0) {
        const slots = Object.keys(EQUIP_SLOTS), slot = slots[Math.floor(rnd() * slots.length)];
        const ids = Object.keys(EQUIP_SLOTS[slot].items).filter((id) => canEquip(classId, slot, id));
        equip(game.hero, slot, ids[Math.floor(rnd() * ids.length)]);
        game.hero.mp = game.hero.maxMp;
      }
      game.hero.hp = Math.max(game.hero.hp, 70);
      step(1);
      if (i % 5 === 0) render();
      for (const k of ["x", "z", "h", "vx", "vh", "hp", "mp"]) assert.ok(Number.isFinite(game.hero[k]), `${classId}:${k}@${i}`);
      assert.ok(game.particles.length < 600 && game.slashes.length < 60 && game.projectiles.length < 28 && game.allies.length < 2, `${classId} leak @${i}`);
    }
  }
});
