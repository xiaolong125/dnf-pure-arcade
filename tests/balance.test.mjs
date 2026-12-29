// Measured, not computed: plays every class against a pinned target, so a change to any number, timing or hitbox shows up.
import assert from "node:assert/strict";
import { test } from "node:test";
import { cast, down, fresh, game, step, tap, up } from "./harness.mjs";
import { CLASSES } from "../public/js/data/classes.js";
import { WEAPONS } from "../public/js/data/items.js";
import { ACTIONS } from "../public/js/data/skills.js";
import { equip } from "../public/js/equipment.js";

const GOBLIN_HP = 88, BIG = 1e7;
// Average damage of `run` on one target standing dx in front, plus how long the hero was busy with a skill
function measure(classId, weapon, dx, run, { rounds = 8, setup } = {}) {
  let dmg = 0, busy = 0;
  for (let r = 0; r < rounds; r++) {
    const h = fresh({ classId, dx }), e = game.enemies[0];
    equip(h, "weapon", weapon); h.x = 400; game.props = []; h.mp = h.maxMp; e.hp = e.maxHp = BIG; setup?.(h);
    for (let i = 0; i < r; i++) Math.random(); // fresh() reseeds, this gives each round its own crits
    run((n) => step(n, () => {
      if (!["idle", "run"].includes(h.state)) busy++;
      // In front of the hero even after a skill has teleported behind it
      Object.assign(e, { x: h.x + dx * h.facing, z: h.z, h: 0, vh: 0, vx: 0, facing: -h.facing, state: "idle", aiCd: 999 });
    }));
    dmg += BIG - e.hp;
  }
  return { dmg: dmg / rounds, busy: busy / rounds / 60 };
}
const basic = (c, w, dx, opts) => measure(c, w, dx, (go) => { down("KeyJ"); go(300); up("KeyJ"); }, opts).dmg / 5;
const skill = (c, w, key, dx, opts) => measure(c, w, dx, (go) => { cast(key); go(130); }, { rounds: 30, ...opts });
const start = (c) => CLASSES[c].loadout.weapon;

test("数值：远程输出低于近战，枪手贴身也不超过拳手，史诗武器强 10%~35%", () => {
  const sword = basic("swordsman", start("swordsman"), 40), fist = basic("striker", start("striker"), 40);
  const near = basic("ranger", start("ranger"), 40), far = basic("ranger", start("ranger"), 150);
  assert.ok(far < sword * 0.95 && far > sword * 0.7, `远程 ${far} 刃客 ${sword}`);
  assert.ok(near < fist && near < sword * 1.1, `贴身 ${near} 拳手 ${fist} 刃客 ${sword}`);
  for (const [id, w] of Object.entries(WEAPONS)) if (w.rarity === "epic") {
    const ratio = basic(w.classId, id, 40) / basic(w.classId, start(w.classId), 40);
    assert.ok(ratio > 1.1 && ratio < 1.35, `${w.name} ${ratio}`);
  }
});

test("数值：放战技和觉醒不亏，但一发打不死满血哥布林", () => {
  for (const [id, w] of Object.entries(WEAPONS)) {
    const c = w.classId, dx = c === "ranger" ? 150 : 40, rate = basic(c, id, dx), a = skill(c, id, "KeyO", 60);
    for (const key of ["KeyU", "KeyY", "KeyH"]) {
      const s = skill(c, id, key, dx);
      assert.ok(s.dmg / s.busy > rate, `${w.name} ${key} ${s.dmg / s.busy} 普攻 ${rate}`);
      assert.ok(s.dmg / s.busy < rate * 2, `${w.name} ${key} 过强 ${s.dmg / s.busy} 普攻 ${rate}`);
    }
    for (const [key, second] of [["KeyK", "talent"], ["KeyU", "weapon2"]]) { // pressed twice at once: the cut recovery must not make it too strong
      const both = measure(c, id, dx, (go) => { tap(key); go(4); tap(key); go(170); }, { rounds: 30 }), ratio = both.dmg / both.busy / rate;
      assert.ok(game.hero.cds[game.hero.slots[second]] > 0 && ratio < 2, `${w.name} ${key} 连招 ${ratio}`);
    }
    assert.ok(a.dmg / a.busy > rate, `${w.name} 觉醒 ${a.dmg / a.busy} 普攻 ${rate}`);
  }
  for (const c of ["swordsman", "striker"]) { // the two starters that land a single heavy blow; 1.07 is the highest roll without a crit
    const mult = { swordsman: ACTIONS.slam.land.hit, striker: ACTIONS.str_inch.hits[0] }[c].mult;
    assert.ok(CLASSES[c].atk * mult * 1.07 < GOBLIN_HP, c);
  }
});

test("数值：专注和奥术加成对觉醒的剑柱、雷柱、陨星也有效", () => {
  for (const c of ["swordsman", "striker", "mage"]) {
    const plain = skill(c, start(c), "KeyO", 50), focused = skill(c, start(c), "KeyO", 50, { setup: (h) => { h.mods.skillDmg = 0.4; } });
    assert.ok(Math.abs(focused.dmg / plain.dmg - 1.4) < 0.03, `${c} ${focused.dmg / plain.dmg}`);
  }
});
