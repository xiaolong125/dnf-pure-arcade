import assert from "node:assert/strict";
import { test } from "node:test";
import { EQUIP_SLOTS, RELICS, WEAPONS } from "../public/js/data/items.js";
import { SKILLS } from "../public/js/data/skills.js";
import { equip, itemSkill } from "../public/js/equipment.js";
import { CLASSES } from "../public/js/data/classes.js";
import { cast, down, dummy, fresh, game, render, roomIndex, step, tap, world } from "./harness.mjs"; // sets up the DOM stand-in that combat.js needs
import { damageHero } from "../public/js/combat.js";

const wear = (h, o) => { for (const s in o) assert.ok(equip(h, s, o[s]), `${s}:${o[s]}`); };
const dealt = (e) => 9999 - e.hp;
const SKILL_KEYS = [["weapon", "KeyU", WEAPONS], ["weapon", "KeyY", WEAPONS, true], ["relic", "KeyI", RELICS]];
const wearers = (item) => (item.classId ? [item.classId] : Object.keys(CLASSES));
// Average damage of one key press over many seeds-worth of rolls, to see through crit/variance
function average(setup, key, frames, n = 60) {
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const { h, e } = setup();
    h.mp = h.maxMp; for (const k in h.cds) h.cds[k] = 0;
    for (let r = 0; r < i; r++) Math.random();
    tap(key); step(frames); sum += dealt(e);
  }
  return sum / n;
}

test("换武器和遗物，U / Y / I 立刻变成对应技能", () => {
  for (const [slot, key, items, second] of SKILL_KEYS) {
    for (const id in items) for (const classId of wearers(items[id])) {
      const h = fresh({ classId }); wear(h, { [slot]: id }); cast(key); step(1);
      assert.equal(h.state, second ? items[id].skill2 : itemSkill(items[id], classId), `${classId} ${id} ${key}`);
    }
  }
});

test("所有技能都会结束，进攻类技能都能打到人", () => {
  const support = new Set(["blood_oath", "stone_skin", "mag_ward"]);
  for (const [slot, key, items] of SKILL_KEYS) {
    for (const id in items) for (const classId of wearers(items[id])) {
      const h = fresh({ classId }); wear(h, { [slot]: id }); const e = dummy(52);
      const mp = h.mp; cast(key); step(1); assert.ok(h.mp < mp);
      step(150); render();
      assert.equal(h.state, "idle", id);
      if (!support.has(itemSkill(items[id], classId))) assert.ok(dealt(e) > 0, `${classId} ${id} ${key} 没有造成伤害`);
    }
  }
});

test("每个职业 5 把武器、每把两个专属技能，除遗物外共 4 个小技能加 1 个大招", () => {
  const seen = new Set();
  for (const classId of Object.keys(CLASSES)) {
    const mine = Object.entries(WEAPONS).filter(([, w]) => w.classId === classId); assert.equal(mine.length, 5, classId);
    for (const [id, w] of mine) {
      for (const sk of [w.skill, w.skill2]) { assert.ok(!seen.has(sk), sk); seen.add(sk); }
      const h = fresh({ classId }); wear(h, { weapon: id }); assert.equal(new Set(Object.values(h.slots)).size, 6);
    }
    for (const key of ["KeyK", "KeyH"]) { const h = fresh({ classId }), e = dummy(45); cast(key); step(90); assert.equal(h.state, "idle"); assert.ok(dealt(e) > 0, `${classId} ${key}`); }
  }
});

test("疾咒之戒对武器的两个变招技能都有效", () => {
  const h = fresh({ dx: 300 }); wear(h, { weapon: "gale_rapier", ring: "haste_ring" });
  cast("KeyY"); step(1); const id = WEAPONS.gale_rapier.skill2;
  assert.ok(Math.abs(h.cds[id] - SKILLS[id].cd * 0.85) < 0.05, `${h.cds[id]}`);
});

test("雷球会连续电击，重炮炮弹命中后溅射到旁边的敌人", () => {
  let h = fresh({ classId: "striker" }); wear(h, { weapon: "thunder_gloves" }); let e = dummy(60), hits = 0, hp = e.hp;
  cast("KeyY"); step(110, () => { if (e.hp < hp) hits++; hp = e.hp; }); assert.ok(hits >= 2, `${hits}`);
  h = fresh({ classId: "ranger" }); wear(h, { weapon: "thunder_cannon" }); game.props = []; e = dummy(120);
  const beside = world.spawnEnemy({ type: "goblin", x: e.x + 45, z: e.z }); beside.hp = beside.maxHp = 9999; beside.speed = 0; beside.aiCd = 999; game.enemies.push(beside);
  cast("KeyY"); step(80); assert.ok(dealt(e) > 0 && dealt(beside) > 0);
});

const mage = (gear = {}) => { const h = fresh({ classId: "mage" }); wear(h, gear); game.props = []; h.x = 300; return h; };
const extra = (x, z) => { const e = world.spawnEnemy({ type: "goblin", x, z }); e.hp = e.maxHp = 9999; e.aiCd = 999; e.speed = 0; game.enemies.push(e); return e; };

test("魔女：除了护身的冰环、星环和护盾，所有技能在 150 外都能打到，且不会冲向敌人", () => {
  const staves = Object.keys(WEAPONS).filter((id) => WEAPONS[id].classId === "mage"), close = new Set(["mag_frost_ring", "mag_orbit", "mag_ward"]);
  const uses = [["KeyK", "launcher", {}], ["KeyH", "talent", {}], ["KeyO", "awaken", {}], ...Object.keys(RELICS).map((relic) => ["KeyI", "relic", { relic }]),
    ...staves.flatMap((weapon) => [["KeyU", "weapon", { weapon }], ["KeyY", "weapon2", { weapon }]])];
  for (const [key, slot, gear] of uses) {
    const h = mage(gear), e = dummy(150), { x } = e, skill = h.slots[slot]; let nearest = Infinity;
    cast(key); step(200, () => { render(); nearest = Math.min(nearest, x - h.x); });
    assert.equal(h.state, "idle", skill); assert.ok(nearest >= 149, `${skill} 靠近到 ${nearest}`);
    if (!["mag_orbit", "mag_bones"].includes(skill)) assert.equal(game.projectiles.length, 0, skill); // the stars still circle, the summoner still casts
    if (!close.has(skill)) assert.ok(dealt(e) > 0, `${skill} 远处打不到`);
  }
});

test("冰环冻住敌人、牢笼困住敌人，时间到了恢复行动；Boss 只会变慢", () => {
  for (const [gear, key, dx, name, secs] of [[{ weapon: "frost_staff" }, "KeyU", 60, "freeze", 1.2], [{ relic: "thorn_seed" }, "KeyI", 150, "root", 1.5]]) {
    const h = mage(gear), e = dummy(dx); tap(key); step(12); assert.ok(e.status[name] > secs - 0.2, name);
    step(30); e.speed = 74; e.aiCd = 0; const { x } = e; step(15, render); assert.ok(e.status[name] > 0); assert.equal(e.x, x, `${name} 期间不能动`);
    step(150); assert.notEqual(e.x, x, `${name} 结束后应当恢复`);
  }
  mage(); const b = dummy(200, "boss"); b.speed = 60; b.aiCd = 0; b.status.freeze = 3; const { x } = b; step(60); assert.notEqual(b.x, x);
});

test("虚空奇点把前后的敌人吸到中间，最后一起爆发", () => {
  const h = mage({ weapon: "void_orb" }), mid = dummy(150), far = extra(h.x + 175, h.z); mid.x = h.x + 110; const gap = far.x - mid.x;
  tap("KeyU"); step(80, render); assert.ok(Math.abs(far.x - mid.x) < gap * 0.6, `${gap} -> ${Math.abs(far.x - mid.x)}`);
  const before = dealt(far); step(60); assert.ok(dealt(far) - before > 30, "爆发伤害"); assert.equal(game.projectiles.length, 0);
});

test("贴着墙、前方没有敌人时，暴风雪和奇点仍落在房间里", () => {
  for (const [gear, wall] of [["frost_staff", 1], ["void_orb", 1], ["frost_staff", -1]]) {
    const h = mage({ weapon: gear }); game.enemies = []; extra(400, h.z); h.x = wall > 0 ? 730 : 30; h.facing = wall;
    cast(gear === "void_orb" ? "KeyU" : "KeyY"); step(30); assert.equal(game.projectiles.length, 1, `${gear} ${wall}`);
  }
});

test("魔女贴身跳打不比枪侠疼多少：法术弹才是主要伤害", () => {
  const air = (classId) => average(() => { const h = fresh({ classId }), e = dummy(30); tap("Space"); step(5); return { h, e }; }, "KeyJ", 20);
  assert.ok(air("mage") < air("ranger") * 1.15, `${air("mage")} ${air("ranger")}`);
});

test("追星弹会拐到别的路线上打人，双星轨扫过上下两侧", () => {
  for (const [gear, key, dz] of [[{}, "KeyH", 45], [{}, "KeyH", -45], [{ weapon: "void_orb" }, "KeyY", 34], [{ weapon: "void_orb" }, "KeyY", -34]]) {
    const h = mage(gear); h.z = 212; const e = dummy(170); e.z = h.z + dz; cast(key); step(90); assert.ok(dealt(e) > 0, `${key} ${dz}`);
  }
});

test("星环跟着人走，持续约 4 秒，期间能照常施法，重复施放不叠加", () => {
  const h = mage({ relic: "whirl_axe" }); dummy(400); tap("KeyI"); step(20); down("KeyD"); step(60, render);
  const [orbit] = game.projectiles; assert.ok(Math.abs(orbit.x - h.x) < 4);
  h.cds.mag_orbit = 0; h.mp = 100; tap("KeyI"); step(12); assert.equal(game.projectiles.filter((p) => p.kind === "starOrbit").length, 1);
});

test("星界跃迁：人退开，原地的星雷炸到追来的敌人", () => {
  const h = mage(), e = dummy(40); tap("KeyI"); step(12); assert.ok(e.x - h.x >= 120, `${e.x - h.x}`); assert.equal(h.facing, 1);
  const before = dealt(e); step(30, render); assert.ok(dealt(e) > before);
});

test("星辉护盾期间移动回蓝大幅加速；骸骨术士的冰弹会减速", () => {
  let h = mage({ relic: "stone_heart" }); dummy(400); tap("KeyI"); step(20); down("KeyA"); step(2); h.mp = 40; step(30, render);
  const wardGain = h.mp - 40;
  assert.equal(h.state, "run"); assert.ok(wardGain > 4);
  step(200); h.mp = 40; step(30);
  const normalGain = h.mp - 40;
  assert.ok(wardGain > normalGain * 2, `ward=${wardGain} normal=${normalGain}`);
  h = mage({ relic: "bone_horn" }); const e = dummy(190); tap("KeyI"); step(150, render); assert.ok(dealt(e) > 0 && e.status.slow > 0);
});

test("同一件遗物，四个职业的技能各不相同", () => {
  const all = Object.keys(CLASSES).flatMap((c) => Object.values(RELICS).map((it) => itemSkill(it, c)));
  assert.equal(new Set(all).size, 24);
  assert.equal(new Set(all.map((id) => SKILLS[id].name)).size, 24);
});

test("枪手的技能和普攻都不用近身：站在 150 外也能打到，而且不会冲向敌人", () => {
  const guns = Object.keys(WEAPONS).filter((id) => WEAPONS[id].classId === "ranger");
  const uses = [["KeyK", {}], ["KeyH", {}], ["KeyO", {}], ...Object.keys(RELICS).map((relic) => ["KeyI", { relic }]), ...guns.flatMap((weapon) => [["KeyU", { weapon }], ["KeyY", { weapon }]])];
  for (const [key, gear] of uses) {
    const h = fresh({ classId: "ranger" }), what = `${key} ${Object.values(gear)}`; wear(h, gear); game.props = []; h.x = 300; // crates stop bullets
    const e = dummy(150), x = e.x;
    let nearest = Infinity; cast(key); step(150, () => { nearest = Math.min(nearest, x - h.x); });
    assert.ok(dealt(e) > 0, `${what} 远处打不到`);
    if (h.slots.weapon !== "rng_wild" || key !== "KeyU") assert.ok(nearest >= 149, `${what} 靠近到 ${nearest}`); // 移动乱射 is a sliding skill by design
  }
  const h = fresh({ classId: "ranger" }); h.x = 300; const e = dummy(150), firedIn = new Map(), landed = new Set();
  down("KeyJ"); step(90, () => {
    e.x = h.x + 150; e.vx = 0;
    for (const p of game.projectiles) if (!firedIn.has(p)) firedIn.set(p, h.state);
    for (const [p, state] of firedIn) if (p.hitIds.has(e.id)) landed.add(state);
  });
  assert.ok(h.x <= 300, `普攻向前冲到 ${h.x}`); assert.deepEqual([...landed].sort(), CLASSES.ranger.combo);
});

test("影退射击拉开距离并面向敌人；背后是墙就换到另一边", () => {
  for (const [x, away] of [[400, 1], [60, 0]]) {
    const h = fresh({ classId: "ranger" }); h.x = x; const e = dummy(40);
    tap("KeyI"); step(12);
    assert.ok(Math.abs(e.x - h.x) >= 110, `x=${x} 只拉开 ${Math.abs(e.x - h.x)}`); assert.equal(h.facing, Math.sign(e.x - h.x));
    assert.equal(h.x < e.x, !!away, `x=${x}`);
    step(40); assert.ok(dealt(e) > 0);
  }
  const h = fresh({ classId: "ranger" }); h.x = 60; const e = dummy(300); tap("KeyI"); step(12);
  assert.ok(Math.abs(e.x - h.x) >= 300, "敌人本来就远，不能传到它旁边");
});

test("散射弹幕贴脸全中，离远了弹丸散开，伤害变低", () => {
  const shot = (dx) => average(() => { const h = fresh({ classId: "ranger" }); wear(h, { relic: "whirl_axe" }); h.x = 300; return { h, e: dummy(dx) }; }, "KeyI", 60);
  assert.ok(shot(40) > shot(200) * 1.5);
});

test("雷鸣战吼给拳皇加速并推开敌人，噬血连打和饮血狙击会回血", () => {
  let h = fresh({ classId: "striker" }); wear(h, { relic: "bone_horn" }); let e = dummy(40);
  tap("KeyI"); step(30); render(); assert.ok(h.buffs.haste > 5); assert.ok(e.x - h.x > 50);
  for (const [classId, dx] of [["striker", 40], ["ranger", 150]]) {
    h = fresh({ classId }); wear(h, { relic: "blood_grail" }); h.hp = 100; dummy(dx); tap("KeyI"); step(50); assert.ok(h.hp > 104, `${classId} ${h.hp}`);
  }
});

test("骸骨枪手会站在远处开枪，不会冲上去", () => {
  const h = fresh({ classId: "ranger" }); wear(h, { relic: "bone_horn" }); h.x = 200; const e = dummy(190);
  tap("KeyI"); step(150, render); const [a] = game.allies;
  assert.ok(dealt(e) > 0); assert.ok(Math.abs(e.x - a.x) > 120, `${e.x - a.x}`);
});

test("装备数据完整：技能、描述都存在", () => {
  for (const s in EQUIP_SLOTS) for (const [id, it] of Object.entries(EQUIP_SLOTS[s].items)) {
    if (it.skill) for (const sk of [it.skill, it.skill2, ...Object.values(it.skills || {})]) assert.ok(!sk || (SKILLS[sk]?.desc && SKILLS[sk].short), `${id} ${sk}`);
    else assert.ok(it.desc && it.mods, id);
  }
});

test("武器攻击力、骑士甲生命生效，且换甲按比例保留血量", () => {
  const h = fresh();
  assert.deepEqual([h.atk, h.maxHp], [26, 260]);
  wear(h, { weapon: "crimson_sword" }); assert.equal(h.atk, 31);
  h.hp = 130; wear(h, { armor: "knight_plate" });
  assert.deepEqual([h.maxHp, h.hp], [325, 162.5]);
  wear(h, { armor: null }); assert.deepEqual([h.maxHp, h.hp], [260, 130]);
});

test("武器和遗物不能卸空，不存在的装备会被拒绝", () => {
  const h = fresh();
  assert.equal(equip(h, "weapon", null), false); assert.equal(equip(h, "relic", null), false);
  assert.equal(equip(h, "weapon", "nope"), false); assert.equal(h.slots.weapon, "slam");
});

test("来回换装不能重置冷却", () => {
  const h = fresh({ dx: 300 });
  tap("KeyU"); step(60); const cd = h.cds.slam; assert.ok(cd > 0);
  wear(h, { weapon: "gale_rapier" }); wear(h, { weapon: "rusty_greatsword" });
  assert.equal(h.cds.slam, cd);
});

test("法袍减蓝耗、疾咒之戒减战技冷却", () => {
  const h = fresh({ dx: 300 }); wear(h, { armor: "mage_robe", ring: "haste_ring" });
  h.mp = 100; tap("KeyU"); step(1);
  assert.ok(Math.abs(h.mp - (100 - 15)) < 0.2, `mp ${h.mp}`); // 18 * 0.85 -> 15
  assert.ok(Math.abs(h.cds.slam - 4.5 * 0.85) < 0.05);
});

test("刺客、逐空、绝境戒指按条件增伤", () => {
  const cases = [
    ["assassin_ring", 0.15, (h, e) => { e.facing = 1; }],
    ["sky_ring", 0.20, (h, e) => { e.h = 40; e.vh = -50; }],
    ["desperate_ring", 0.25, (h) => { h.hp = h.maxHp * 0.3; }],
  ];
  for (const [ring, bonus, arrange] of cases) {
    const run = (r) => average(() => { const h = fresh(); wear(h, { ring: r }); const e = dummy(40); arrange(h, e); return { h, e }; }, "KeyJ", 12, 150);
    const ratio = run(ring) / run(null);
    assert.ok(Math.abs(ratio - 1 - bonus) < 0.04, `${ring} ${ratio}`);
  }
});

test("饮魔之戒击杀回蓝", () => {
  const h = fresh(); wear(h, { ring: "soul_drinker" });
  const e = dummy(40); e.hp = 1; h.mp = 50; tap("KeyJ"); step(8);
  assert.ok(h.mp >= 50 + 5 + 6, `mp ${h.mp}`);
});

test("荆棘甲反伤，并且反杀后敌人正常消失", () => {
  const h = fresh(); wear(h, { armor: "thorn_mail" });
  const e = dummy(40); damageHero(20, e.x, 85, 0, e); assert.equal(dealt(e), 30);
  // A boss killed by thorns while charging used to be at risk of being revived by its own state change
  fresh(); wear(game.hero, { armor: "thorn_mail" });
  const b = dummy(60, "boss"); b.hp = 1; b.state = "rush"; b.rushDir = -1; b.superArmor = true;
  step(200);
  assert.ok(!game.enemies.includes(b)); assert.equal(game.kills, 1);
});

test("血誓吸血、石像化减伤且不被打断", () => {
  let h = fresh(); wear(h, { relic: "blood_grail" }); h.hp = 100; dummy(40);
  tap("KeyI"); step(25); tap("KeyJ"); step(12); assert.ok(h.hp > 101, `hp ${h.hp}`);
  h = fresh(); wear(h, { relic: "stone_heart" }); tap("KeyI"); step(25);
  h.hp = 200; damageHero(20, 0); assert.equal(h.hp, 188); assert.notEqual(h.state, "hurt");
  step(200); h.invuln = 0; damageHero(20, 0); assert.equal(h.hp, 168);
});

test("灼烧持续掉血并会熄灭，减速让敌人变慢后恢复", () => {
  let h = fresh(); wear(h, { weapon: "crimson_sword" }); let e = dummy(80);
  tap("KeyU"); step(70); const mid = e.hp; assert.ok(e.status.burn > 0); step(60); assert.ok(e.hp < mid);
  step(240); const end = e.hp; step(60); assert.equal(e.hp, end);
  const walked = (slow) => { fresh({ dx: 300 }); e = game.enemies[0]; e.speed = 74; e.status.slow = slow; const x = e.x; step(30); return x - e.x; };
  assert.ok(Math.abs(walked(3) / walked(0) - 0.5) < 0.05);
});

test("剑气能贯穿多个敌人，飞到尽头会消失", () => {
  const h = fresh(); wear(h, { weapon: "crimson_sword" });
  const a = dummy(80), b = world.spawnEnemy({ type: "goblin", x: h.x + 200, z: h.z });
  b.hp = b.maxHp = 9999; b.speed = 0; b.aiCd = 999; game.enemies.push(b);
  tap("KeyU"); step(110);
  assert.ok(dealt(a) > 0 && dealt(b) > 0); assert.equal(game.projectiles.length, 0);
});

test("影袭闪到背后，连到墙边也面向敌人", () => {
  for (const x of [300, 30, 735]) {
    const h = fresh(); wear(h, { relic: "shadow_cloak" }); h.x = 200;
    const e = dummy(0); e.x = x; h.x = Math.max(60, Math.min(700, x - 120)); e.facing = h.x > x ? 1 : -1;
    tap("KeyI"); step(30);
    assert.ok(dealt(e) > 0, `x=${x}`);
    assert.ok(h.x >= 24 && h.x <= 736);
  }
});

test("影袭必定算背击；敌人稍后会转过身来", () => {
  const h = fresh(); wear(h, { relic: "shadow_cloak" }); const e = dummy(150);
  let backs = 0; tap("KeyI"); step(20, () => { backs += game.popups.some((p) => p.text === "BACK!") ? 1 : 0; });
  assert.ok(backs > 0); assert.ok(h.x > e.x);
  step(90); assert.equal(e.facing, 1);
});

test("召唤物吸引敌人、会到期、重复召唤不叠加", () => {
  const h = fresh(); wear(h, { relic: "bone_horn" }); game.enemies = [];
  const e = world.spawnEnemy({ type: "goblin", x: h.x + 120, z: h.z }); e.hp = e.maxHp = 9999; e.aiCd = 0; game.enemies.push(e);
  tap("KeyI"); step(20); assert.equal(game.allies.length, 1);
  const ally = game.allies[0]; h.x = 40; step(200);
  assert.ok(ally.hp < 120, "敌人应当攻击召唤物"); assert.ok(dealt(e) > 0);
  h.cds.summon_bones = 0; h.mp = 120; tap("KeyI"); step(20); assert.equal(game.allies.length, 1);
  game.enemies = [dummy(400)]; step(600); assert.equal(game.allies.length, 0);
});

test("装备界面：打开即暂停，安全区可换装，战斗区只能看", () => {
  const h = fresh({ dx: 300 }); down("KeyD"); step(3); const x = h.x;
  down("KeyB"); assert.equal(game.mode, "menu"); step(30); assert.equal(h.x, x);
  down("ArrowDown"); down("Enter"); assert.equal(h.loadout.weapon, "rusty_greatsword");
  down("KeyB"); assert.equal(game.mode, "play"); step(5); assert.equal(h.vx, 0);
  world.loadRoom(roomIndex("camp"));
  game.progress.unlocked.push("gale_rapier", "bone_horn");
  down("KeyB"); down("ArrowDown"); down("Enter"); assert.equal(h.loadout.weapon, "gale_rapier"); assert.equal(h.slots.weapon, "swd_stabs");
  down("ArrowRight"); down("ArrowDown"); down("Enter"); assert.equal(h.loadout.relic, "bone_horn");
  down("KeyB"); world.startRun(); assert.equal(game.hero.loadout.relic, "bone_horn"); // the build survives
});

test("人物面板与背包：渲染立绘装备栏、详细属性、战力值与消耗品口袋", async () => {
  const { combatPower } = await import("../public/js/menu.js");
  const h = fresh({ dx: 300 });
  world.loadRoom(roomIndex("camp"));
  const basePow = combatPower(h, game.progress);
  assert.ok(basePow > 100);
  equip(h, "weapon", "crimson_sword");
  equip(h, "armor", "knight_plate");
  assert.ok(combatPower(h, game.progress) > basePow, "换上高阶装备后战力提升");

  down("KeyB");
  const html = document.getElementById("menu").innerHTML;
  assert.match(html, /人物与背包/);
  assert.match(html, /人物属性面板/);
  assert.match(html, /assets\/portraits\/swordsman\.png/);
  assert.match(html, /bag-grid/);
  assert.match(html, /红瓶/);
  assert.match(html, /复活币/);
  down("KeyB");
});
