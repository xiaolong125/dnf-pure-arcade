import assert from "node:assert/strict";
import { test } from "node:test";
import { CLASSES } from "../public/js/data/classes.js";
import { equip } from "../public/js/equipment.js";
import { canEquip } from "../public/js/progress.js";
import { currentClassId, loadSave, switchClass, writeSave } from "../public/js/save.js";
import { cast, down, dummy, env, fresh, game, render, step, tap, up, world } from "./harness.mjs";
import { isArcane } from "../public/js/arcane.js";
import { SLASH_KINDS } from "../public/js/assets.js";
import { isBlade } from "../public/js/blade.js";
import { ACTIONS } from "../public/js/data/skills.js";
import { bulletHeight } from "../public/js/gunfire.js";
import { heroPose } from "../public/js/render.js";
import { isStrike } from "../public/js/strikes.js";
import { sfx } from "../public/js/audio.js";
import { BGM_TRACKS, bgm } from "../public/js/bgm.js";

const dealt = (e) => 9999 - e.hp;

test("四职业选人界面：键盘切换与进入游戏生效", () => {
  fresh();
  world.openCharacterSelect();
  assert.equal(game.mode, "title");
  assert.equal(currentClassId(), "swordsman");
  render();

  down("ArrowRight");
  assert.equal(currentClassId(), "striker");
  render();

  down("Digit3");
  assert.equal(currentClassId(), "ranger");
  render();

  down("Digit4");
  assert.equal(currentClassId(), "mage");
  render();

  down("Enter");
  assert.equal(game.mode, "play");
  assert.equal(game.hero.classId, "mage");
});

test("三职业存档彼此独立，刷新后各自保留", () => {
  fresh({ classId: "swordsman" });
  game.progress.gold = 111;
  writeSave();

  switchClass("striker");
  game.progress.gold = 222;
  world.startRun();
  equip(game.hero, "weapon", "thunder_gloves");
  writeSave();

  switchClass("ranger");
  game.progress.gold = 333;
  world.startRun();
  equip(game.hero, "weapon", "crimson_revolver");
  writeSave();

  game.progress = null;
  loadSave();
  assert.equal(currentClassId(), "ranger");
  assert.equal(game.progress.gold, 333);
  assert.equal(game.progress.loadout.weapon, "crimson_revolver");

  switchClass("striker");
  assert.equal(game.progress.gold, 222);
  assert.equal(game.progress.loadout.weapon, "thunder_gloves");

  switchClass("swordsman");
  assert.equal(game.progress.gold, 111);
});

test("职业武器限制：不能装备其他职业专属武器", () => {
  assert.equal(canEquip("swordsman", "weapon", "brass_gauntlets"), false);
  assert.equal(canEquip("striker", "weapon", "rusty_greatsword"), false);
  assert.equal(canEquip("ranger", "weapon", "thunder_gloves"), false);
  assert.equal(canEquip("striker", "weapon", "thunder_gloves"), true);
  assert.equal(canEquip("ranger", "weapon", "crimson_revolver"), true);
});

test("雷鸣拳皇：四段普攻连招、升龙拳、觉醒柱全部生效", () => {
  const h = fresh({ classId: "striker", dx: 36 });
  const e = game.enemies[0];
  const seen = new Set();
  down("KeyJ");
  step(120, () => seen.add(h.state));
  assert.ok(seen.has("str_atk1") && seen.has("str_atk2") && seen.has("str_atk3") && seen.has("str_atk4"), `seen: ${[...seen]}`);
  assert.ok(dealt(e) > 0);

  const h2 = fresh({ classId: "striker", dx: 42 });
  const e2 = game.enemies[0];
  tap("KeyK");
  step(40);
  assert.ok(dealt(e2) > 0);
  assert.equal(h2.state, "idle");

  const h3 = fresh({ classId: "striker", dx: 55 });
  const e3 = game.enemies[0];
  tap("KeyO");
  step(120);
  render();
  assert.ok(dealt(e3) > 0);
  assert.equal(h3.state, "idle");
});

test("绯影枪侠：远程子弹命中、空中射击、前后乱射与觉醒生效", () => {
  // Distant enemy hit by normal bullet
  const h = fresh({ classId: "ranger", dx: 155 });
  const e = game.enemies[0];
  tap("KeyJ");
  step(50);
  render();
  assert.ok(dealt(e) > 0, "普攻子弹应命中远处敌人");

  // Air shot fires bullet
  const hAir = fresh({ classId: "ranger", dx: 130 });
  const eAir = game.enemies[0];
  tap("Space");
  step(5);
  tap("KeyJ");
  step(50);
  assert.ok(dealt(eAir) > 0, "跳射应命中远处敌人");

  // Wild fire hits both front and back enemies
  const hWild = fresh({ classId: "ranger", dx: 120 });
  equip(hWild, "weapon", "wild_pistols");
  const front = game.enemies[0];
  const back = world.spawnEnemy({ type: "goblin", x: hWild.x - 95, z: hWild.z });
  back.hp = back.maxHp = 9999; back.speed = 0; back.aiCd = 999;
  game.enemies.push(back);
  tap("KeyU");
  step(90);
  render();
  assert.ok(dealt(front) > 0 && dealt(back) > 0, "双枪乱射应命中前后敌人");

  // Awakening hits enemy and cleanly returns to idle
  const hAwk = fresh({ classId: "ranger", dx: 60 });
  const eAwk = game.enemies[0];
  tap("KeyO");
  step(120);
  render();
  assert.ok(dealt(eAwk) > 0);
  assert.equal(hAwk.state, "idle");
});

test("四职业史诗掉落名称与渲染元数据完整", () => {
  for (const id of ["swordsman", "striker", "ranger", "mage"]) {
    const cls = CLASSES[id];
    assert.ok(cls.epicName && cls.atkIcon && cls.role && cls.accent && cls.pillarPal?.length === 4, id);
  }
});

test("星辉魔女：骑杖飞行、站定回蓝、冰刺/火球/冰环/连锁闪电/陨星全部生效且特效不消耗随机数", () => {
  // Normal magic bolt hits distant target + standing MP regen > running MP regen
  const h = fresh({ classId: "mage", dx: 150 });
  const e = game.enemies[0];
  h.mp = 40;
  step(30);
  const standGain = h.mp - 40;
  down("KeyD");
  step(2);
  h.mp = 40;
  step(30);
  const runGain = h.mp - 40;
  up("KeyD");
  assert.ok(standGain > runGain * 2 && runGain > 0, `standing ${standGain}, running ${runGain}`);

  const hAtk = fresh({ classId: "mage", dx: 150 });
  const eAtk = game.enemies[0];
  tap("KeyJ");
  step(50);
  render();
  assert.ok(dealt(eAtk) > 0, "普攻魔法弹应命中远处敌人");

  // Air cast fires magic bolt
  const hAir = fresh({ classId: "mage", dx: 140 });
  const eAir = game.enemies[0];
  tap("Space");
  step(5);
  tap("KeyJ");
  step(50);
  assert.ok(dealt(eAir) > 0, "跳施法应命中远处敌人");

  // Fireball splash hits two nearby targets and applies burn
  const hFire = fresh({ classId: "mage", dx: 100 });
  const f1 = game.enemies[0];
  const f2 = world.spawnEnemy({ type: "goblin", x: f1.x + 28, z: f1.z });
  f2.hp = f2.maxHp = 9999; f2.speed = 0; f2.aiCd = 999;
  game.enemies.push(f2);
  tap("KeyU");
  step(70);
  render();
  assert.ok(dealt(f1) > 0 && dealt(f2) > 0, "火球爆炸应溅射周围目标");
  assert.ok(f1.status.burn > 0);

  // Frost ring slows enemies around mage
  const hFrost = fresh({ classId: "mage", dx: 60 });
  equip(hFrost, "weapon", "frost_staff");
  const eFrost = game.enemies[0];
  tap("KeyU");
  step(40);
  render();
  assert.ok(dealt(eFrost) > 0 && eFrost.status.slow > 0);

  // Chain lightning jumps across multiple enemies (up to 4)
  const hChain = fresh({ classId: "mage", dx: 90 });
  equip(hChain, "weapon", "thunder_grimoire");
  const c1 = game.enemies[0];
  const c2 = world.spawnEnemy({ type: "goblin", x: c1.x + 80, z: c1.z });
  const c3 = world.spawnEnemy({ type: "goblin", x: c1.x + 150, z: c1.z });
  for (const x of [c2, c3]) { x.hp = x.maxHp = 9999; x.speed = 0; x.aiCd = 999; game.enemies.push(x); }
  tap("KeyU");
  step(45, () => { const b = env.randCount; render(); assert.equal(env.randCount, b); });
  assert.ok(dealt(c1) > 0 && dealt(c2) > 0 && dealt(c3) > 0, "连锁闪电应连续跳跃命中多目标");

  // Awakening meteor hits & returns to idle without consuming RNG in render
  const hMet = fresh({ classId: "mage", dx: 65 });
  const eMet = game.enemies[0];
  tap("KeyO");
  step(120, () => { const b = env.randCount; render(); assert.equal(env.randCount, b); });
  assert.ok(dealt(eMet) > 0);
  assert.equal(hMet.state, "idle");

  // Class weapon restriction
  assert.equal(canEquip("mage", "weapon", "rusty_greatsword"), false);
  assert.equal(canEquip("swordsman", "weapon", "thunder_grimoire"), false);
  assert.equal(canEquip("mage", "weapon", "thunder_grimoire"), true);
});

test("BGM 引擎：七首场景曲目调度正常、支持本地自定义音乐源切换且 N 键可静音", async () => {
  sfx.unlock();
  bgm.setMuted(false);
  assert.equal(BGM_TRACKS.length, 7);
  assert.ok(BGM_TRACKS.includes("frost_dungeon") && BGM_TRACKS.includes("frost_boss"));
  for (const track of BGM_TRACKS) {
    bgm.setTrack(track, track === "boss" || track === "frost_boss" ? 1.1 : 1);
    for (let i = 0; i < 8; i++) {
      bgm.nextTime -= 0.15;
      bgm.update();
    }
    assert.equal(bgm.trackId, track);
    assert.equal(bgm.trackSource(track).kind, "synth");
  }
  await bgm.setCustomTrack("camp", new Blob(["fake-audio"], { type: "audio/mpeg" }), "seria.mp3");
  assert.deepEqual(bgm.trackSource("camp"), { kind: "custom", name: "seria.mp3" });
  bgm.setPreview("camp");
  assert.equal(bgm.previewId, "camp");
  bgm.setPreview(null);
  await bgm.clearCustomTrack("camp");
  assert.equal(bgm.trackSource("camp").kind, "synth");

  const before = bgm.muted;
  down("KeyN");
  assert.equal(bgm.muted, !before);
  down("KeyN");
  assert.equal(bgm.muted, before);
});

test("所有攻击和技能用到的特效都存在", () => {
  const known = (kind) => isStrike(kind) || isArcane(kind) || isBlade(kind) || kind in SLASH_KINDS;
  for (const [id, a] of Object.entries(ACTIONS)) {
    const fx = [...(a.start || []), ...(a.events || []).flatMap((e) => e.fx), ...(a.land?.fx || [])];
    for (const [name, kind] of fx) if (name === "slash") assert.ok(known(kind), `${id}: ${kind}`);
  }
  for (const c of Object.values(CLASSES)) for (const kind of c.air.slashes) assert.ok(known(kind), kind);
});

test("赤鬼刃客血焰步态、冲刺拖尾、状态图标每帧渲染正常且不消耗随机数", () => {
  const h = fresh({ classId: "swordsman", dx: 45 });
  const e = game.enemies[0];
  e.hp = Math.round(e.maxHp * 0.5);
  e.status.burn = 3;
  e.status.slow = 3;
  e.superArmor = true;
  game.lastTarget = e;
  game.lastTargetTimer = 4;

  // Idle embers + status badges
  step(8, () => { const b = env.randCount; render(); assert.equal(env.randCount, b); });
  // Sprint blood-flame trail
  down("ShiftLeft"); down("KeyD");
  step(10, () => { const b = env.randCount; render(); assert.equal(env.randCount, b); });
  assert.ok(heroPose(h).rot > 0, "剑士冲刺前倾");
  up("ShiftLeft"); up("KeyD");
  // Blood-step dodge roll
  down("KeyD"); tap("KeyL");
  step(26, () => { const b = env.randCount; render(); assert.equal(env.randCount, b); });
  up("KeyD");
});

test("拳皇的动作和特效只管画面：每一帧都能画，且不消耗随机数（会改变暴击）", () => {
  const moves = [["KeyJ"], ["KeyK"], ["KeyI"], ["KeyO"], ["KeyL"], ["KeyU", "brass_gauntlets"], ["KeyU", "cyclone_greaves"], ["KeyU", "thunder_gloves"], ["KeyH"], ...["brass_gauntlets", "cyclone_greaves", "thunder_gloves", "gale_claws", "dragon_gauntlets"].map((w) => ["KeyY", w]), ["KeyU", "gale_claws"], ["KeyU", "dragon_gauntlets"]];
  for (const facing of [1, -1]) for (const [key, weapon] of moves) {
    const h = fresh({ classId: "striker" }); h.facing = facing;
    if (weapon) equip(h, "weapon", weapon);
    cast(key);
    step(80, () => { const before = env.randCount; render(); assert.equal(env.randCount, before, key); });
  }
  const h = fresh({ classId: "striker" });
  down("KeyD"); step(6); assert.ok(heroPose(h).lift >= 0 && heroPose(h).rot === 0);
  down("ShiftLeft"); step(3); assert.ok(heroPose(h).rot > 0, "冲刺前倾");
  tap("Space"); step(15); assert.ok(heroPose(h).rot > 1, "冲刺跳前空翻"); step(17); assert.equal(h.state, "jump"); assert.equal(Math.cos(heroPose(h).rot), 1, "落地前转完");
});

test("枪手：每一枪都从画面上的枪口打出，带火光和弹壳，且画面不消耗随机数", () => {
  const shots = [["KeyJ"], ["KeyO"], ["KeyU", "twin_revolvers"], ["KeyU", "wild_pistols"], ["KeyU", "crimson_revolver"], ["KeyU", "sawn_shotgun"], ["KeyY", "twin_revolvers"], ["KeyY", "wild_pistols"], ["KeyY", "sawn_shotgun"], ["KeyY", "thunder_cannon"], ["Space"], ["KeyK"], ["KeyH"], ["KeyL"]];
  const { muzzles } = CLASSES.ranger.look, tips = Object.values(muzzles).flat();
  const nearTip = ([x, y]) => tips.some(([tx, ty]) => Math.hypot(Math.abs(x) - Math.abs(tx), y - ty) < 14); // the pose moves them a little
  for (const facing of [1, -1]) for (const [key, weapon] of shots) {
    const h = fresh({ classId: "ranger", dx: 400 }), seen = new Set(); h.facing = facing; h.x = 400; game.props = []; // crates stop bullets
    if (weapon) equip(h, "weapon", weapon);
    cast(key); if (key === "KeyJ" || key === "Space") down("KeyJ");
    step(70, () => {
      for (const p of game.projectiles) seen.add(p);
      for (const sl of game.slashes) if (sl.kind === "muzzle") assert.ok(nearTip(sl.at), `${key} ${h.state} ${sl.at}`);
      const before = env.randCount; render(); assert.equal(env.randCount, before, key);
    });
    assert.equal(seen.size > 0, key !== "KeyL", key);
    for (const p of seen) assert.ok(Number.isFinite(p.up) && p.up > 30 && Math.abs(p.fromX - h.x) < 220, `${key} ${p.up}`);
  }
});

test("枪手移动：后撤是后空翻，冲刺跳会转身，开枪有后坐，落定后姿势复原", () => {
  const h = fresh({ classId: "ranger", dx: 400 });
  tap("KeyL"); step(8); assert.ok(heroPose(h).rot < -1 && heroPose(h).lift > 0 && heroPose(h).glow > 0); step(40);
  tap("KeyJ"); step(2); assert.ok(heroPose(h).shift < 0); step(60);
  assert.deepEqual(heroPose(h), { rot: 0, lift: 0, squash: 0, glow: 0, shift: 0, turned: false });
  down("KeyD"); down("ShiftLeft"); step(4); tap("Space");
  const turned = new Set(); step(32, () => turned.add(heroPose(h).turned)); assert.equal(turned.size, 2);
});

test("枪手弹道：地面开枪水平直飞且高度打得到哥布林，空中开枪直线瞄向敌人", () => {
  for (const [key, weapon] of [["KeyJ"], ["KeyO"], ["KeyU", "twin_revolvers"], ["KeyU", "wild_pistols"], ["KeyU", "crimson_revolver"]]) {
    const h = fresh({ classId: "ranger", dx: 400 }), seen = new Set();
    if (weapon) equip(h, "weapon", weapon);
    tap(key); step(60, () => { for (const p of game.projectiles) seen.add(p); });
    for (const p of seen) { assert.equal(p.drop, 0, key); assert.ok(p.up >= 30 && p.up <= 54, `${key} 高度 ${p.up}`); }
  }
  for (const dx of [120, 220]) {
    fresh({ classId: "ranger", dx }); const e = game.enemies[0]; tap("Space"); step(12); tap("KeyJ"); step(1);
    const [p] = game.projectiles; assert.ok(p.drop > 0); assert.ok(Math.abs(bulletHeight(p, e.x) - 26) < 1, `${bulletHeight(p, e.x)}`);
  }
  fresh({ classId: "ranger" }); game.enemies[0].x = 0; game.hero.x = 200; tap("Space"); step(12); tap("KeyJ"); step(1); assert.ok(game.projectiles[0].drop < 0.3, "没有目标时不会往脚下打");
});

test("枪手觉醒后 5 秒加移速和射速，死亡左轮加得更多，到时恢复；技能时间轴不变", () => {
  const measure = (weapon, buffed) => {
    const h = fresh({ classId: "ranger", dx: 600 }); equip(h, "weapon", weapon); game.enemies[0].x = 9999;
    if (buffed) { tap("KeyO"); step(48); assert.equal(h.buffs.haste, 0, "打完六轮才给"); step(4); assert.ok(h.buffs.haste > 4.9); }
    h.x = 60; const x0 = h.x; down("KeyD"); step(30); const walked = h.x - x0; keysUp(); step(5);
    let shots = 0; const known = new Set(game.projectiles); down("KeyJ"); step(110, () => { for (const p of game.projectiles) if (!known.has(p)) { known.add(p); shots++; } render(); });
    keysUp(); step(30); tap("KeyU"); let frames = 0; step(60, () => { if (h.state.startsWith("rng_")) frames++; });
    step(240); assert.equal(h.buffs.haste, 0); assert.equal(h.state, "idle");
    const x1 = h.x = 60; down("KeyD"); step(30); const after = h.x - x1; keysUp();
    return { walked, shots, frames, after };
  };
  const keysUp = () => { for (const k of ["KeyD", "KeyJ"]) up(k); };
  const base = measure("twin_revolvers", false), some = measure("twin_revolvers", true), more = measure("crimson_revolver", true), plain = measure("crimson_revolver", false);
  assert.ok(Math.abs(some.walked / base.walked - 1.15) < 0.02 && Math.abs(more.walked / base.walked - 1.25) < 0.02, `${base.walked} ${some.walked} ${more.walked}`);
  assert.ok(some.shots > base.shots && more.shots > some.shots, `${base.shots} ${some.shots} ${more.shots}`);
  assert.equal(some.frames, base.frames); assert.equal(more.frames, plain.frames);
  assert.ok(Math.abs(some.after - base.after) < 0.01 && Math.abs(more.after - base.after) < 0.01);
});
