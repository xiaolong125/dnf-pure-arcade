import assert from "node:assert/strict";
import { test } from "node:test";
import { dummy, fresh, game, render, roomIndex, step, tap, world } from "./harness.mjs";
import { CLASSES } from "../public/js/data/classes.js";
import { WEAPONS } from "../public/js/data/items.js";
import { HINTS, currentHint } from "../public/js/hints.js";
import { equip } from "../public/js/equipment.js";

const id = () => currentHint()?.id;
const learn = (...ids) => { game.progress.hints.push(...ids); };

test("按键提示：用过一个才出下一个，没提示过就会用的不再提示", () => {
  fresh(); world.startRun(); step(1); assert.equal(id(), "move");
  world.loadRoom(roomIndex("corridor")); dummy(40); step(1); assert.equal(id(), "attack");
  tap("KeyU"); step(60); assert.equal(id(), "attack");
  game.combo = 3; step(1); assert.equal(id(), "dodge");
  tap("KeyL"); step(40); assert.equal(id(), "launcher"); render();
  dummy(40); tap("KeyK"); step(60); assert.equal(id(), undefined);
  world.loadRoom(roomIndex("sanctum")); step(1); assert.equal(id(), "relic");
});

test("按键提示：变招要等打倒第一个精英才提示，但一直可以用", () => {
  const h = fresh(); learn("move", "attack", "dodge", "launcher", "weapon", "relic", "awaken"); step(1); assert.equal(id(), undefined);
  tap("KeyK"); step(20); tap("KeyK"); step(1); assert.equal(h.state, h.slots.talent);
  fresh(); learn("move", "attack", "dodge", "launcher", "weapon", "relic", "awaken");
  const e = world.spawnEnemy({ type: "skeleton", elite: true, x: game.hero.x + 40, z: game.hero.z }); e.hp = 1; game.enemies = [e];
  tap("KeyJ"); step(20); assert.ok(game.progress.hints.includes("elite"));
  dummy(40); step(1); assert.equal(id(), "talent"); assert.match(currentHint().text(false), /^连按两下 K/);
  tap("KeyK"); step(20); tap("KeyK"); step(90); dummy(40); assert.equal(id(), "weapon2");
});

test("按键提示：残血时优先提示喝红瓶，且每把武器文字都放得下", () => {
  const h = fresh(); step(1); h.hp = h.maxHp * 0.4; assert.equal(id(), "flask");
  tap("Digit1"); step(2); h.hp = 10; assert.notEqual(id(), "flask");
  const width = (s) => [...s].reduce((n, c) => n + (c > "\u2e80" ? 2 : 1), 0);
  for (const classId of Object.keys(CLASSES)) for (const w of Object.keys(WEAPONS).filter((k) => WEAPONS[k].classId === classId)) {
    fresh({ classId }); equip(game.hero, "weapon", w);
    for (const hint of HINTS) if (hint.text) for (const touch of [false, true]) assert.ok(width(hint.text(touch)) <= 50, hint.text(touch));
  }
});
