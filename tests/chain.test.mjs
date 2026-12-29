import assert from "node:assert/strict";
import { test } from "node:test";
import { cast, down, dummy, env, fresh, game, render, step, tap, up, world } from "./harness.mjs";
import { WEAPONS } from "../public/js/data/items.js";
import { SKILLS } from "../public/js/data/skills.js";
import { LINK_WINDOW, activeSlot, equip } from "../public/js/equipment.js";

const KEYS = [["KeyK", "launcher", "talent"], ["KeyU", "weapon", "weapon2"]];
const wield = (weapon, dx) => { const { classId } = WEAPONS[weapon], h = fresh({ classId, dx }); equip(h, "weapon", weapon); return h; };
const until = (done, max = 200) => { let n = 0; while (!done() && n < max) { step(1); n++; } return n; };

test("变招：K、U 第一下出第一招，再按一次接第二招，之后变回来", () => {
  for (const weapon in WEAPONS) for (const [key, a, b] of KEYS) {
    const h = wield(weapon); assert.equal(activeSlot(h, a), a);
    tap(key); step(1); assert.equal(h.state, h.slots[a]); assert.equal(activeSlot(h, a), b); render();
    until(() => h.state === "idle"); tap(key); step(1); assert.equal(h.state, h.slots[b], weapon);
    assert.equal(activeSlot(h, a), a); assert.ok(h.cds[h.slots[a]] > 0 && h.cds[h.slots[b]] > 0);
  }
});

test("变招：第二招能打断第一招的收尾，但不早于最后一段伤害", () => {
  for (const weapon in WEAPONS) for (const [key, a, b] of KEYS) {
    const h = wield(weapon); const first = SKILLS[h.slots[a]];
    tap(key); step(1); let t = 0;
    until(() => { if (h.state === h.slots[a]) t = h.stateTime; tap(key); return h.state !== h.slots[a]; });
    assert.equal(h.state, h.slots[b], weapon);
    assert.ok(t < first.end, `${first.name} 没有省掉收尾 ${t}`);
    for (const hit of [...(first.hits || []).map((w) => w.from), ...(first.events || []).map((e) => e.at)]) assert.ok(t >= hit, `${first.name} ${t} 早于 ${hit}`);
    if (first.land) assert.ok(h.h === 0);
  }
});

test("变招：长按、超时、第二招冷却中或蓝不够，都不会出第二招", () => {
  let h = fresh(); down("KeyU"); step(2); for (let i = 0; i < 80; i++) { env.fire("keydown", { code: "KeyU", repeat: true }); step(1); assert.notEqual(h.state, h.slots.weapon2); } up("KeyU");
  h = fresh(); tap("KeyU"); until(() => h.links.weapon <= 0, 400); assert.equal(activeSlot(h, "weapon"), "weapon"); tap("KeyU"); step(2); assert.equal(h.state, "idle");
  h = fresh(); h.cds[h.slots.weapon2] = 5; tap("KeyU"); step(2); assert.equal(activeSlot(h, "weapon"), "weapon");
  h = fresh(); tap("KeyU"); step(2); h.mp = 1; assert.equal(activeSlot(h, "weapon"), "weapon");
  assert.ok(LINK_WINDOW > 1);
});

test("变招：两条线互不打断，中间可以闪避或普攻", () => {
  const h = fresh(); dummy(40); tap("KeyK"); step(1); until(() => h.state === "idle"); tap("KeyL"); step(1); assert.equal(h.state, "dodge");
  until(() => h.state === "idle"); tap("KeyK"); step(1); assert.equal(h.state, h.slots.talent);
  const g = fresh(); g.x = 300; tap("KeyK"); step(1); until(() => g.state === "idle"); tap("KeyU"); step(1); assert.equal(g.state, g.slots.weapon);
  assert.equal(activeSlot(g, "launcher"), "talent"); assert.equal(activeSlot(g, "weapon"), "weapon2");
});

test("变招：冲过敌人后接第二招会自动转身；按着方向就听玩家的", () => {
  for (const [hold, facing] of [[null, -1], ["KeyD", 1]]) {
    const h = fresh(); game.props = []; h.x = 300; const e = dummy(-40); h.facing = 1; h.links.weapon = 1; equip(h, "weapon", "gale_rapier");
    if (hold) down(hold); tap("KeyU"); step(1); if (hold) up(hold);
    assert.equal(h.state, "dash3"); assert.equal(h.facing, facing); assert.ok(e);
  }
});

test("变招：第一招刚出手就快速连按两下，也能接上第二招；被打断则作废", () => {
  for (const weapon in WEAPONS) for (const [key, , slot] of KEYS) {
    const h = wield(weapon); tap(key); step(4); tap(key);
    until(() => h.state === h.slots[slot], 90); assert.equal(h.state, h.slots[slot], `${weapon} ${key}`);
  }
  const h = fresh(); tap("KeyU"); step(4); tap("KeyU"); step(4); h.state = "hurt"; h.stateTime = 0; step(60); assert.equal(h.state, "idle");
});

// Three enemies that get knocked about freely, nobody pinned: what the first skill does to them must not make the second miss.
// 0.8 of its damage on its own, not 1: thrown about, they stand less close together, so fewer shots catch two at once
test("变招：每一套接上后，第二招不会打空", () => {
  const damage = (weapon, play) => {
    let sum = 0;
    for (let i = 0; i < 16; i++) {
      const h = wield(weapon), dx = ["ranger", "mage"].includes(h.classId) ? 120 : 42;
      Object.assign(h, { x: 330, z: 207, mp: 999, maxMp: 999 }); game.props = [];
      game.enemies = [0, 1, 2].map((k) => {
        const e = world.spawnEnemy({ type: k === 1 ? "skeleton" : "goblin", x: h.x + dx + k * 22, z: h.z + (k - 1) * 12 });
        return Object.assign(e, { hp: 1e6, maxHp: 1e6, aiCd: 99 });
      });
      for (let k = 0; k < i; k++) Math.random();
      play(); step(220, () => { for (const e of game.enemies) e.status.burn = 0; }); // burning only refreshes, so two of them would look like a miss
      sum += game.enemies.reduce((a, e) => a + 1e6 - e.hp, 0);
    }
    return sum;
  };
  const weak = [];
  for (const weapon in WEAPONS) for (const [key, , b] of KEYS) {
    const first = damage(weapon, () => tap(key)), second = damage(weapon, () => cast(key === "KeyK" ? "KeyH" : "KeyY"));
    const both = damage(weapon, () => { tap(key); step(4); tap(key); }), share = (both - first) / second;
    if (share < 0.8) weak.push(`${WEAPONS[weapon].name} ${key} ${b} ${share.toFixed(2)}`);
  }
  assert.deepEqual(weak, []);
});
