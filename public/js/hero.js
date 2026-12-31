import { summonSkeleton } from "./allies.js";
import { staffHeight } from "./arcane.js";
import { sfx } from "./audio.js";
import { applyHeroHitbox, applyZoneHit, impactFeedback, strikeEnemy } from "./combat.js";
import { FLOOR_BOT, FLOOR_TOP } from "./config.js";
import { CHAINS, CLASSES } from "./data/classes.js";
import { ROOMS } from "./data/rooms.js";
import { ACTIONS, ATTACKS, SKILLS } from "./data/skills.js";
import { LINK_WINDOW, activeSlot, hasteOf, skillCooldown, skillCost } from "./equipment.js";
import { addCallout, addPopup, addShake, burstParticles, pushParticle, spawnShock, spawnSlash } from "./fx.js";
import { buffer, consumeBuffer, held, keys, touchStick } from "./input.js";
import { openMenu } from "./menu.js";
import { getHeroSprite, heroPose } from "./render.js";
import { writeSave } from "./save.js";
import { settings } from "./settings.js";
import { spawnProjectile } from "./projectiles.js";
import { game } from "./state.js";
import { voice } from "./voice.js";
import { loadRoom, nearAnvil, nearNorton, nearSeria, restAtTown } from "./world.js";

const DODGE_BASE_CD = 0.45; // Pure DNF Backstep (后跳) short CD (no stamina bar! Perfect Backstep resets it instantly)
const GRAB_BASE_CD = 5.0;
const GRAB_MP_COST = 10;
export const GRAB_INFO = {
  swordsman: { name: "锁刃瞬斩", short: "锁刃", color: "#ff2450", healPct: 0.08, mult: 1.55, shockPal: ["#ff3864", "#c8082a", "#4a0312", "#ff2450"] },
  striker:   { name: "旋风背摔", short: "背摔", color: "#ffd347", healPct: 0,    mult: 1.72, shockPal: ["#ffffff", "#ffd347", "#ff9b24", "#7ee8ff"] },
  ranger:    { name: "致命踏射", short: "踏射", color: "#ff6b35", healPct: 0,    mult: 1.68, shockPal: ["#fff4d6", "#ff6b35", "#ff2e4c", "#ffd347"] },
  mage:      { name: "暗影斗篷", short: "斗篷", color: "#c084fc", healPct: 0,    mult: 1.62, shockPal: ["#ffffff", "#c084fc", "#7c3aed", "#7ee8ff"] },
};

function tryGrab(ix) {
  const h = game.hero;
  if (h.h > 4 || !(buffer.grab > 0)) return false;
  if (h.grabCd > 0 && h.grabCd <= buffer.grab) return false;
  buffer.grab = 0;
  if (h.grabCd > 0) { addPopup(h.x, h.z - 58, "抓取冷却中", "#b8aecf", 0.85); return false; }
  if (h.mp < GRAB_MP_COST) { addPopup(h.x, h.z - 58, "MP 不足", "#58b8ff", 0.9); return false; }
  if (ix !== 0) h.facing = Math.sign(ix);
  const info = GRAB_INFO[h.classId] || GRAB_INFO.swordsman;
  let target = null, bestD = Infinity;
  for (const e of game.enemies) {
    if (e.hp <= 0 || e.state === "dead" || e.h > 52) continue;
    const dx = (e.x - h.x) * h.facing;
    const dz = Math.abs(e.z - h.z);
    if (dx >= -22 && dx <= 72 && dz <= 32) {
      const d = Math.abs(dx) + dz * 1.4;
      if (d < bestD) { bestD = d; target = e; }
    }
  }
  if (!target) {
    h.grabCd = 1.1;
    h.vx = h.facing * 90;
    sfx.swing(1.05);
    addPopup(h.x, h.z - 54, `${info.short}落空`, "#a69bbd", 0.82);
    return false;
  }
  h.mp -= GRAB_MP_COST;
  const cdFactor = Math.max(0.45, 1 - (h.mods?.allCd || 0) - (h.runes?.flashStep ? 0.20 : 0));
  h.grabCd = GRAB_BASE_CD * cdFactor;
  if (h.runes?.manaSurge) {
    h.mp = Math.min(h.maxMp, h.mp + 18);
    addPopup(h.x, h.z - 76, "魔泉涌动 +18MP", "#7ca8ff", 0.92);
  }
  startHeroState("grab");
  h.invuln = Math.max(h.invuln, 0.58);
  h.grabTarget = target;
  h.grabPhase = 0;
  h.grabWasArmor = !!target.superArmor;
  h.vx = 0; h.vz = 0;
  const isBoss = target.type === "boss" || target.type === "frost_boss";
  if (!isBoss) {
    target.state = "grabbed";
    target.stateTime = 0;
    target.superArmor = false;
    target.telegraph = null;
    target.vx = 0; target.vz = 0;
  } else if (target.superArmor) {
    target.superArmor = false;
    target.telegraph = null;
  }
  sfx.grab();
  voice.playSkill(h.classId, "grab", { audioCtx: sfx.ctx, audioOut: sfx.out });
  if (h.classId === "swordsman") spawnSlash(h, "bladeLock", isBoss ? 0.44 : 0.50);
  burstParticles(target.x, target.z, 28, 16, info.color, 125, 90);
  addPopup(h.x, h.z - 64, `${info.name}!`, info.color, 1.18);
  if (h.grabWasArmor) {
    addCallout("GRAB BREAK!", "无敌抓取 · 破除霸体!", "#ffd347");
  }
  return true;
}

const EFFECTS = {
  sfx: (h, name, ...args) => sfx[name](...args),
  slash: (h, kind, life) => spawnSlash(h, kind, life),
  shock: (h, dx, radius) => spawnShock(h.x + h.facing * dx, h.z, radius, CLASSES[h.classId].look?.shock),
  burst: (h, dx, up, ...args) => burstParticles(h.x + h.facing * dx, h.z, up, ...args),
  popup: (h, up, ...args) => addPopup(h.x, h.z - up, ...args),
  shake: (h, amount) => addShake(amount),
  flash: (h, alpha) => { game.screenFlash = alpha; },
  dim: (h, alpha) => { game.dimAlpha = alpha; },
  push: (h, speed) => { h.vx = h.facing * speed; },
  leap: (h, speed) => { h.vh = -speed; h.h = 2; },
  stop: (h) => { h.vx = 0; h.vz = 0; },
  touchdown: () => landHero(),
  rehit: (h) => h.hitIds.clear(),
  turn: (h, ix) => { if (ix !== 0) { const s = Math.sign(ix); h.facing = s; h.vx = Math.abs(h.vx) * s; } },
  faceNear: (h, ix) => { if (ix !== 0) h.facing = Math.sign(ix); else faceFoe(h); },
  pillars: (h) => spawnPillars(h.pillars),
  projectile: (h, kind, opts) => spawnProjectile(kind, opts, 1),
  backProjectile: (h, kind, opts) => spawnProjectile(kind, opts, -1),
  eruption: (h, dx, opts) => {
    const x = h.x + h.facing * dx;
    spawnShock(x, h.z, 46, opts.pal || CLASSES[h.classId].look?.shock);
    applyZoneHit(x, h.z, 27, 32, opts, h.facing * Math.sign(dx), new Set());
  },
  bombard: (h, range, offset, opts) => {
    const aim = aimAhead(h, range), x = aim.x + offset, { z } = aim;
    const { rx = 27, pal, blast, fx } = opts;
    spawnShock(x, z, rx + 19, pal);
    burstParticles(x, z, 6, 12, pal[1], 110, 260);
    if (fx) spawnSlash({ x, z, h: 0, facing: h.facing }, ...fx);
    if (blast) {
      const at = { x, z, facing: h.facing };
      spawnSlash({ ...at, h: 14 }, "bigBlast", 0.4);
      for (const side of [-24, 24]) spawnSlash({ ...at, x: x + side, h: 0 }, "flames", 0.6);
    }
    applyZoneHit(x, z, rx, 32, opts, h.facing, new Set());
  },
  zone: (h, range, kind, opts) => spawnProjectile(kind, opts, 1, aimAhead(h, range)),
  summon: (h, shot) => summonSkeleton(shot),
  buff: (h, name, seconds) => { h.buffs[name] = seconds; },
  blink: (h, range) => blinkBehind(h, range),
  retreat: (h, distance) => blinkAway(h, distance),
  chainLightning: (h, maxTargets, range, opts) => castChainLightning(h, maxTargets, range, opts),
};

function runFx(list, ix) {
  for (const [name, ...args] of list) EFFECTS[name](game.hero, ...(name === "turn" || name === "faceNear" ? [ix] : args));
}

function startHeroState(st) {
  const h = game.hero;
  h.state = st;
  h.stateTime = 0;
  h.hitIds.clear();
  h.eventsFired = 0;
  h.landed = false;
  h.superArmor = false;
  if (st !== "idle") h.comboGrace = 0;
}

const AWAKEN_SUBS = {
  swordsman: "FINAL ECLIPSE · 终焉绯月剑域",
  striker: "THUNDER EMPEROR AWAKENING",
  ranger: "CRIMSON REAPER AWAKENING",
  mage: "ASTRAL METEOR AWAKENING",
};

function startAction(id) {
  const h = game.hero, act = ACTIONS[id];
  startHeroState(id);
  h.superArmor = !!act.armor;
  if (act.invuln) h.invuln = Math.max(h.invuln, act.invuln);
  const isAwaken = id === h.slots?.awaken && !!SKILLS[id];
  if (isAwaken) {
    game.cutIn = {
      classId: h.classId,
      title: SKILLS[id].name,
      sub: AWAKEN_SUBS[h.classId] || "AWAKENING",
      accent: CLASSES[h.classId]?.accent || "#ffd347",
      age: 0,
      dur: 0.56,
    };
  }
  if (SKILLS[id]) {
    voice.playSkill(h.classId, id, { isAwaken, audioCtx: sfx.ctx, audioOut: sfx.out });
  } else if (id === "atk3" || id === "str_atk4" || id === "rng_atk3" || id === "mag_atk3") {
    voice.playComboFinisher(h.classId, sfx.ctx, sfx.out);
  }
  if (act.start) runFx(act.start, 0);
}

function applyZAssist(h) {
  const on = settings.zAssist === "on" || (settings.zAssist === "auto" && typeof document !== "undefined" && !!document.body?.classList?.contains("touch-on"));
  if (!on || h.h > 0) return;
  let best = null, bestScore = Infinity;
  for (const e of game.enemies) {
    if (e.hp <= 0) continue;
    const dx = (e.x - h.x) * h.facing;
    const dz = Math.abs(e.z - h.z);
    if (dx >= -14 && dx <= 115 && dz > 3 && dz <= 38) {
      const score = dz * 2 + Math.abs(dx);
      if (score < bestScore) { bestScore = score; best = e; }
    }
  }
  if (best) {
    const stepZ = Math.max(-11, Math.min(11, best.z - h.z));
    h.z = Math.max(FLOOR_TOP, Math.min(FLOOR_BOT, h.z + stepZ));
  }
}

function startAttack(step, ix) {
  const h = game.hero, combo = CLASSES[h.classId].combo;
  if (ix !== 0) h.facing = Math.sign(ix);
  applyZAssist(h);
  h.vx = h.facing * (ACTIONS[combo[step]].lunge + (ix !== 0 ? 36 : 0));
  startAction(combo[step]);
  h.comboNext = (step + 1) % combo.length;
  h.comboGrace = 0.45;
}

function faceFoe(h) {
  const e = nearestEnemy(h, () => true);
  if (e && e.x !== h.x) h.facing = e.x > h.x ? 1 : -1;
}

function consumeSkill(slot, ix) {
  const h = game.hero, cast = activeSlot(h, slot), id = h.slots[cast];
  if (!(buffer[slot] > 0)) return false;
  if (h.cds[id] > 0 && h.cds[id] <= buffer[slot]) return false;
  buffer[slot] = 0;
  if (h.cds[id] > 0) { addPopup(h.x, h.z - 58, "冷却中", "#b8aecf", 0.85); return false; }
  const cost = skillCost(h, id);
  if (h.mp < cost) { addPopup(h.x, h.z - 58, "MP 不足", "#58b8ff", 0.9); return false; }
  h.mp -= cost;
  h.cds[id] = skillCooldown(h, cast);
  if (CHAINS[slot]) h.links[slot] = cast === slot ? LINK_WINDOW : 0;
  if (ix !== 0) h.facing = Math.sign(ix);
  else if (cast !== slot) faceFoe(h);
  startAction(id);

  // P2-2 Set & SP Rune LV.3 skill-morph triggers
  if (cast === "relic") {
    if ((h.sets?.astral_arcane || 0) >= 2) {
      const lid = h.slots?.launcher;
      if (lid) h.cds[lid] = 0;
      h.mp = Math.min(h.maxMp, h.mp + 15);
      addPopup(h.x, h.z - 76, "奥术超载! 刷新一技", "#7ee8ff", 1.0);
      addCallout("ARCANE SURGE!", "星辉奥术 2件 · +15MP", "#7ee8ff");
    }
    if (h.runes?.manaSurge) {
      h.mp = Math.min(h.maxMp, h.mp + 18);
      burstParticles(h.x, h.z, 26, 12, "#7ca8ff", 95, -60);
      addPopup(h.x, h.z - 64, "魔泉涌动 +18MP", "#7ca8ff", 0.92);
    }
  } else if ((cast === "weapon" || cast === "weapon2") && h.runes?.aftershock) {
    const sx = h.x + h.facing * 42;
    spawnShock(sx, h.z, 54, ["#ffffff", "#ff785a", "#ff3c4d", "#ffd347"]);
    applyZoneHit(sx, h.z, 58, 32, { mult: 0.65, kbX: 70, skill: true, fromProc: true }, h.facing, new Set());
    addPopup(sx, h.z - 54, "护石 · 裂地余震!", "#ff9b70", 0.94);
  } else if (cast === "awaken" && h.runes?.megaAwaken) {
    h.buffs.haste = Math.max(h.buffs.haste || 0, 2.5);
    addCallout("ULTIMATE RUNE!", "护石 · 终极觉醒 (+2柱 & 急速)", "#d66bff");
  }
  return true;
}

// Pure DNF Backstep (后跳): always hops backward in a low parabolic arc without turning around,
// can cancel normal attacks, supports mid-air Backstep Attack (后跳斩/后跳反击), and triggers on L / V or ↓+Jump.
function tryDodge(ix, iz) {
  const h = game.hero;
  if (h.h > 0 || !(buffer.dodge > 0)) return false;
  if (h.dodgeCd > 0 && h.dodgeCd <= buffer.dodge) return false;
  buffer.dodge = 0;
  if (h.dodgeCd > 0) return false;
  const d = CLASSES[h.classId].dodge;
  h.dodgeCd = DODGE_BASE_CD * (1 - (h.mods.dodgeCd || 0));
  startHeroState("dodge");
  const dzSign = Math.sign(iz);
  h.vh = -(430 * d.dur); // parabolic hop matching backstep duration (~10..16px low arc)
  h.h = 1;
  h.airSpeed = CLASSES[h.classId].airWalk;
  h.airSwings = 0;
  h.dodge = { rolling: false, vx: -h.facing * d.backstep, vz: dzSign * 56, perfect: false };
  sfx.jump();
  burstParticles(h.x, h.z, 2, 6, CLASSES[h.classId].look?.spark || "#8c829e", 55, 180);
  const { dodgeFx } = CLASSES[h.classId].look || {};
  if (dodgeFx) spawnSlash(h, dodgeFx, d.dur);
  return true;
}

function tryBackstepJump(ix, iz) {
  const h = game.hero;
  if (h.h > 0 || iz <= 0 || ix !== 0 || !(buffer.jump > 0) || h.dodgeCd > 0) return false;
  buffer.jump = 0;
  buffer.dodge = 0.16;
  return tryDodge(0, 0);
}

function landHero() {
  const h = game.hero;
  h.landT = 0.1;
  burstParticles(h.x, h.z, 2, 6, "#8c829e", 45, 160);
}

const SLOT_PRIORITY = ["awaken", "weapon", "weapon2", "relic", "launcher", "talent"];
function tryStartSkill(ix) {
  const h = game.hero;
  return SLOT_PRIORITY.some((slot) => {
    const act = ACTIONS[h.slots[activeSlot(h, slot)]];
    return (h.h <= 4 || act?.land || act?.airOk) && consumeSkill(slot, ix);
  });
}

function spawnPillars(count) {
  const h = game.hero, r = ROOMS[game.roomIdx];
  for (let i = 0; i < count; i++) {
    const px = Math.max(36, Math.min(r.width - 36, h.x + h.facing * (48 + i * 48)));
    const pz = Math.max(FLOOR_TOP + 10, Math.min(FLOOR_BOT - 8, h.z + (i % 2 === 0 ? -10 : 12)));
    game.pillars.push({
      x: px, z: pz,
      delay: i * 0.08,
      age: 0, dur: 0.55,
      hitIds: new Set(),
    });
  }
}

const distTo = (h) => (e) => Math.abs(e.x - h.x) + Math.abs(e.z - h.z);
function nearestEnemy(h, accept) {
  const dist = distTo(h);
  return game.enemies.filter((e) => e.hp > 0 && accept(e)).sort((a, b) => dist(a) - dist(b))[0];
}

function aimAhead(h, range) {
  const ahead = (e) => (e.x - h.x) * h.facing;
  return nearestEnemy(h, (e) => ahead(e) > 0 && ahead(e) <= range)
    || { x: Math.max(24, Math.min(ROOMS[game.roomIdx].width - 24, h.x + h.facing * 150)), z: h.z };
}

function blinkAway(h, distance) {
  const lo = 24, hi = ROOMS[game.roomIdx].width - 24;
  const e = nearestEnemy(h, () => true), from = e || { x: h.x + h.facing };
  const side = h.x === from.x ? -h.facing : Math.sign(h.x - from.x);
  const inRoom = (x) => Math.max(lo, Math.min(hi, x)), gap = (x) => Math.abs(x - from.x);
  const back = inRoom(h.x + side * distance), past = inRoom(from.x - side * distance);
  leaveShadow(h);
  h.x = e && gap(past) > gap(back) ? past : back;
  if (e) h.facing = e.x >= h.x ? 1 : -1;
  burstParticles(h.x, h.z, 26, 14, "#b48cff", 90, -60);
}

function leaveShadow(h) {
  game.ghosts.push({ sp: getHeroSprite(), x: h.x, z: h.z, h: h.h, facing: h.facing, life: 0.35, maxLife: 0.35 });
  burstParticles(h.x, h.z, 26, 14, "#b48cff", 90, -60);
}

function blinkBehind(h, range) {
  const room = ROOMS[game.roomIdx];
  const dist = distTo(h);
  const near = game.enemies.filter((e) => e.hp > 0 && e.h < 40 && dist(e) <= range);
  leaveShadow(h);
  if (near.length) {
    const e = near.reduce((m, n) => (dist(n) < dist(m) ? n : m));
    h.x = e.x - e.facing * 36;
    h.z = e.z;
    h.facing = e.facing;
  } else {
    h.x += h.facing * 90;
  }
  h.x = Math.max(24, Math.min(room.width - 24, h.x));
  if (near.length) h.facing = near.reduce((m, n) => (dist(n) < dist(m) ? n : m)).x >= h.x ? 1 : -1;
  burstParticles(h.x, h.z, 26, 14, "#b48cff", 90, -60);
}

function castChainLightning(h, maxTargets, range, opts) {
  const pts = [{ x: h.x + h.facing * 30, z: h.z, h: staffHeight(h) }];
  const picked = new Set();
  const results = [];
  let cx = h.x, cz = h.z;

  for (let i = 0; i < maxTargets; i++) {
    let best = null, bestD = Infinity;
    for (const e of game.enemies) {
      if (e.hp <= 0 || picked.has(e.id)) continue;
      const d = Math.hypot(e.x - cx, (e.z - cz) * 1.4);
      if (d <= (i === 0 ? range : 190) && d < bestD) { best = e; bestD = d; }
    }
    if (!best) break;
    picked.add(best.id);
    pts.push({ x: best.x, z: best.z, h: best.h + 30 });
    results.push(strikeEnemy(best, opts, best.x >= cx ? 1 : -1));
    burstParticles(best.x, best.z, best.h + 30, 8, opts.pal ? "#ff2e4c" : "#6ee7ff", 110, 90);
    cx = best.x; cz = best.z;
  }

  if (pts.length === 1) {
    pts.push({ x: h.x + h.facing * 150, z: h.z, h: 34 });
  }
  game.slashes.push({ owner: h, facing: h.facing, kind: "chainArc", pal: opts.pal, pts, life: 0.24, maxLife: 0.24 });
  impactFeedback(results, opts, h.facing);
}

function chargeFx(h) {
  const [hot, cool] = CLASSES[h.classId].look?.charge || ["#ffd0e0", "#ff3c6c"];
  for (let i = 0; i < 3; i++) {
    const a = Math.random() * Math.PI * 2, d = 46 + Math.random() * 30;
    pushParticle({
      x: h.x + Math.cos(a) * d, z: h.z, h: Math.max(2, 40 + Math.sin(a) * d), streak: true,
      vx: -Math.cos(a) * d / 0.18, vz: 0, vh: Math.sin(a) * d / 0.18,
      size: 2, color: i === 0 ? hot : cool, gravity: 0, life: 0.18, maxLife: 0.18,
    });
  }
}

function updateAction(h, act, dt, ix, iz, wantAttack) {
  const t = h.stateTime;
  if ((h.state in ATTACKS || (act.cancelAt && t >= act.cancelAt)) && (tryDodge(ix, iz) || tryBackstepJump(ix, iz))) return;
  const dashing = act.dash && t < act.dash.until;

  if (dashing) {
    h.vx = h.facing * act.dash.speed;
    h.vz = iz * act.dash.steerZ;
  } else {
    if (act.drag !== undefined) h.vx *= Math.pow(act.drag, dt);
    if (act.steerZ) h.vz = iz * act.steerZ;
    else if (!act.dash) h.vz = 0;
  }

  if (act.chargeUntil && t < act.chargeUntil) chargeFx(h);
  while (act.events && h.eventsFired < act.events.length && t >= act.events[h.eventsFired].at) {
    runFx(act.events[h.eventsFired++].fx, ix);
  }
  if (dashing && Math.random() < act.dash.trail.chance) runFx([act.dash.trail.fx], ix);
  if (act.land && !h.landed && h.h <= 0 && h.vh >= 0) {
    h.landed = true;
    runFx(act.land.fx, ix);
    applyHeroHitbox(act.land.hit);
  }
  const hit = act.hits?.findLast((w) => t >= w.from && t <= w.to);
  if (hit) applyHeroHitbox(hit);

  if (act.jumpCancelAt && t >= act.jumpCancelAt && consumeBuffer("jump")) {
    startHeroState("jump");
    h.vh = -275; h.h = 2; h.vx = h.facing * 90;
    h.airSpeed = CLASSES[h.classId].airWalk; h.airSwings = 0;
    sfx.jump();
    return;
  }
  const chained = Object.keys(h.links).find((slot) => h.slots[slot] === h.state);
  if (chained) {
    const nextSlot = CHAINS[chained];
    const wantChain = (buffer[chained] > 0 && activeSlot(h, chained) !== chained) || (nextSlot && buffer[nextSlot] > 0);
    if (wantChain) {
      const targetSlot = nextSlot && buffer[nextSlot] > 0 ? nextSlot : chained;
      if (t >= (act.linkAt ?? act.cancelAt) && (!act.land || h.landed)) { if (consumeSkill(targetSlot, ix)) return; }
      else buffer[targetSlot] = 0.14;
    }
  }
  if (act.cancelAt && t >= act.cancelAt && (!act.land || h.landed)) {
    if (tryGrab(ix)) return;
    if (tryStartSkill(ix)) return;
    if (act.chain && wantAttack()) { startAttack(h.comboNext, ix); return; }
    if (act.attackCancel && consumeBuffer("attack")) { startAttack(0, ix); return; }
  }
  const recovered = act.recoverAt && t >= act.recoverAt && (!act.land || h.landed) && (ix !== 0 || iz !== 0 || buffer.jump > 0);
  if (recovered || (t >= act.end && (!act.land || h.landed))) startHeroState("idle");
}

export function updateHero(dt) {
  const h = game.hero;
  const r = ROOMS[game.roomIdx];
  const cls = CLASSES[h.classId];

  const haste = hasteOf(h);
  h.stateTime += dt * (h.state in ATTACKS || h.state === "air_atk" ? 1 + haste.fire : 1);
  h.animTimer += dt * (1 + haste.move);
  if (h.invuln > 0) h.invuln = Math.max(0, h.invuln - dt);
  if (h.flash > 0) h.flash = Math.max(0, h.flash - dt);
  if (h.landT > 0) h.landT = Math.max(0, h.landT - dt);
  if (h.comboGrace > 0) h.comboGrace = Math.max(0, h.comboGrace - dt);
  if (h.dodgeCd > 0) h.dodgeCd = Math.max(0, h.dodgeCd - dt);
  if (h.grabCd > 0) h.grabCd = Math.max(0, h.grabCd - dt);
  if (h.setCd > 0) h.setCd = Math.max(0, h.setCd - dt);
  for (const k in h.buffs) h.buffs[k] = Math.max(0, h.buffs[k] - dt);
  if (h.buffs.lifesteal > 0 && Math.random() < 0.3) burstParticles(h.x, h.z, 20, 1, "#ff2e4c", 40, -120);

  // Pure DNF natural MP regeneration for all classes (Mage regenerates even faster while standing/casting)
  const settled = h.state === "idle" || h.state === "air_atk" || h.state in ACTIONS;
  const mpRate = cls.manaFlow ? ((settled || h.buffs.ward > 0) ? cls.manaFlow : 3.5) : 3.8;
  h.mp = Math.min(h.maxMp, h.mp + mpRate * (1 + (h.mods?.mpRegen || 0)) * dt);

  for (const k in h.cds) h.cds[k] = Math.max(0, h.cds[k] - dt);
  for (const k in h.links) h.links[k] = Math.max(0, h.links[k] - dt);

  // Quick potions (1 / 2)
  if (consumeBuffer("use_hp")) {
    if (h.hpPots > 0 && h.hp < h.maxHp) {
      h.hpPots -= 1;
      const heal = Math.round(h.maxHp * 0.45);
      h.hp = Math.min(h.maxHp, h.hp + heal);
      sfx.potion();
      addPopup(h.x, h.z - 58, `+${heal} HP`, "#ff5e6c", 1.1);
      burstParticles(h.x, h.z, 24, 14, "#ff5e6c", 75, 120);
    }
  }
  if (consumeBuffer("use_mp")) {
    if (h.mpPots > 0 && h.mp < h.maxMp) {
      h.mpPots -= 1;
      const rec = Math.round(h.maxMp * 0.55);
      h.mp = Math.min(h.maxMp, h.mp + rec);
      sfx.potion();
      addPopup(h.x, h.z - 58, `+${rec} MP`, "#58b8ff", 1.1);
      burstParticles(h.x, h.z, 24, 14, "#58b8ff", 75, 120);
    }
  }

  let ix = 0, iz = 0;
  const isDnf = settings.keyScheme === "dnf";
  if (keys.ArrowLeft || (!isDnf && keys.KeyA)) ix -= 1;
  if (keys.ArrowRight || (!isDnf && keys.KeyD)) ix += 1;
  if (keys.ArrowUp || (!isDnf && keys.KeyW)) iz -= 1;
  if (keys.ArrowDown || (!isDnf && keys.KeyS)) iz += 1;
  if (touchStick.active) {
    if (touchStick.ix !== 0) ix = touchStick.ix;
    if (touchStick.iz !== 0) iz = touchStick.iz;
  }
  held.attackTime = (held.attack || keys.KeyJ || keys.KeyX) ? held.attackTime + dt : 0;
  const wantAttack = () => consumeBuffer("attack") || held.attackTime > 0.18;
  const wantSprint = !!(keys.ShiftLeft || keys.ShiftRight || held.dashTap || touchStick.sprint);
  if (h.critNext > 0) h.critNext = Math.max(0, h.critNext - dt);

  // State machine
  if (h.state === "hurt") {
    for (const s in h.links) h.links[s] = 0;
    h.vx *= Math.pow(0.06, dt);
    if (h.h <= 0 && h.willKnockdown) {
      h.willKnockdown = false;
      startHeroState("knockdown");
      h.downT = 0.85;
      h.invuln = Math.max(h.invuln, 0.16);
      burstParticles(h.x, h.z, 4, 8, "#a69bbd", 60, 140);
    } else if (h.stateTime >= 0.30 && h.h <= 0) {
      startHeroState("idle");
    }
  }
  else if (h.state === "knockdown") {
    h.vx *= Math.pow(0.05, dt);
    h.vz = 0;
    h.downT = Math.max(0, (h.downT || 0) - dt);
    if (consumeBuffer("jump")) {
      startHeroState("rebound");
      h.invuln = Math.max(h.invuln, 0.85);
      h.vx = 0; h.vz = 0;
      sfx.jump();
      spawnShock(h.x, h.z, 34, ["#ffffff", "#ffd347", "#ffaa24", "#fff6d2"]);
      burstParticles(h.x, h.z, 12, 16, "#ffd347", 115, 60);
      addPopup(h.x, h.z - 54, "受身蹲伏! 无敌", "#ffd347", 1.15);
      addCallout("QUICK REBOUND!", "受身蹲伏 · 无敌 0.85s", "#ffd347");
      if (h.runes?.ironRebound) {
        spawnShock(h.x, h.z, 74, ["#ffffff", "#7ef0a6", "#ffd347", "#fff6d2"]);
        applyZoneHit(h.x, h.z, 78, 38, { mult: 0.85, kbX: 170, launch: 120, radial: true, heavy: true, fromProc: true }, h.facing, new Set());
        addPopup(h.x, h.z - 70, "护石 · 钢铁反震!", "#7ef0a6", 1.05);
      }
    } else if (h.downT <= 0) {
      h.invuln = Math.max(h.invuln, 0.25);
      startHeroState("idle");
    }
  }
  else if (h.state === "rebound") {
    h.vx = 0; h.vz = 0;
    if (h.stateTime >= 0.22 && (ix !== 0 || iz !== 0 || tryGrab(ix) || tryStartSkill(ix) || wantAttack())) {
      if (h.state === "rebound") startHeroState("idle");
    } else if (h.stateTime >= 0.65) {
      startHeroState("idle");
    }
  }
  else if (h.state === "grab") {
    const info = GRAB_INFO[h.classId] || GRAB_INFO.swordsman;
    const tgt = h.grabTarget;
    const isBoss = tgt && (tgt.type === "boss" || tgt.type === "frost_boss");
    h.vx = 0; h.vz = 0;
    if (tgt && tgt.hp > 0 && !isBoss && h.grabPhase === 0) {
      const lift = h.stateTime < 0.18 ? (h.stateTime / 0.18) * 32 : 32 - ((h.stateTime - 0.18) / 0.16) * 26;
      tgt.x = Math.max(26, Math.min(r.width - 26, h.x + h.facing * (28 + (h.stateTime > 0.22 ? 12 : 0))));
      tgt.z = h.z;
      tgt.h = Math.max(4, lift);
      tgt.facing = -h.facing;
    }
    const slamAt = isBoss ? 0.24 : 0.34;
    if (h.grabPhase === 0 && h.stateTime >= slamAt) {
      h.grabPhase = 1;
      const sx = Math.max(28, Math.min(r.width - 28, h.x + h.facing * 42));
      sfx.slam();
      addShake(7.8);
      spawnShock(sx, h.z, 62, info.shockPal);
      burstParticles(sx, h.z, 18, 24, info.color, 155, 220);
      const isSwdGrab = h.classId === "swordsman";
      if (tgt && tgt.hp > 0) {
        if (!isBoss) { tgt.state = "hurt"; tgt.stateTime = 0; tgt.h = 4; }
        const res = strikeEnemy(tgt, {
          mult: info.mult,
          kbX: isSwdGrab ? 62 : 165,
          launch: isSwdGrab ? 195 : 135,
          heavy: true, skill: true, breakArmor: true, hitStop: 0.08, shake: 6.5,
        }, h.facing);
        impactFeedback([res], { heavy: true, hitStop: 0.08, shake: 6.5 }, h.facing);
      }
      // AoE shockwave hitting nearby surrounding enemies (35% wider with flashStep rune!)
      const baseRad = isSwdGrab ? 50 : 66;
      const slamRad = h.runes?.flashStep ? Math.round(baseRad * 1.35) : baseRad;
      const hitSet = new Set(tgt ? [tgt.id] : []);
      applyZoneHit(sx, h.z, slamRad, h.runes?.flashStep ? 38 : (isSwdGrab ? 28 : 36), {
        mult: info.mult * 0.72,
        kbX: isSwdGrab ? 54 : 140,
        launch: isSwdGrab ? 165 : 110,
        heavy: true, skill: true, radial: true,
      }, h.facing, hitSet);
      if (info.healPct > 0) {
        const heal = Math.round(h.maxHp * info.healPct);
        h.hp = Math.min(h.maxHp, h.hp + heal);
        addPopup(h.x, h.z - 46, `+${heal} HP`, "#ff5e6c", 0.96);
      }
      h.grabTarget = null;
    }
    // Authentic DNF 嗜魂之手 combo follow-up: cancel slam recovery into skills or X!
    if (h.grabPhase === 1 && h.stateTime >= slamAt + 0.08) {
      if (tryStartSkill(ix)) return;
      if (consumeBuffer("attack")) { startAttack(0, ix); return; }
    }
    if (h.stateTime >= (isBoss ? 0.42 : 0.48)) {
      h.grabTarget = null;
      startHeroState("idle");
    }
  }
  else if (h.state === "idle" || h.state === "run") {
    if ((nearAnvil() || nearSeria() || nearNorton()) && consumeBuffer("interact")) {
      const atSeria = nearSeria() && !nearAnvil();
      const atNorton = nearNorton() && !nearAnvil() && !atSeria;
      startHeroState("idle");
      h.vx = h.vz = 0;
      restAtTown();
      openMenu(true, atSeria ? "shop" : atNorton ? "dismantle" : "forge");
    } else if (tryDodge(ix, iz) || tryBackstepJump(ix, iz)) {
      // backstepping
    } else if (tryGrab(ix)) {
      // invincible grab started
    } else if (tryStartSkill(ix)) {
      // skill started
    } else if (consumeBuffer("jump")) {
      startHeroState("jump");
      h.vh = -285;
      h.h = 1;
      const moveMul = 1 + haste.move + (h.mods?.moveSpd || 0);
      h.airSpeed = (wantSprint ? cls.airRun : cls.airWalk) * moveMul;
      h.airSwings = 0;
      h.vx = ix * h.airSpeed;
      h.vz = iz * 64;
      sfx.jump();
      burstParticles(h.x, h.z, 2, 6, "#8c829e", 55, 180);
    } else if (wantAttack()) {
      startAttack(h.comboGrace > 0 ? h.comboNext : 0, ix);
    } else {
      if (ix !== 0) h.facing = Math.sign(ix);
      const [spdX, spdZ] = wantSprint ? cls.run : cls.walk;
      const moveMul = 1 + haste.move + (h.mods?.moveSpd || 0);
      h.sprinting = wantSprint && (ix !== 0 || iz !== 0);
      h.vx = ix * spdX * moveMul;
      h.vz = iz * spdZ * moveMul;
      if (ix !== 0 || iz !== 0) {
        h.state = "run";
        h.stepTimer = (h.stepTimer || 0) - dt;
        if (h.stepTimer <= 0 && h.h <= 0 && h.classId !== "mage") {
          h.stepTimer = h.sprinting ? 0.19 : 0.28;
          sfx.footstep(h.sprinting);
        }
        if (h.sprinting && Math.random() < 0.25) {
          burstParticles(h.x - h.facing * 12, h.z, 2, 1, cls.look?.spark || "#7b708e", 28, 60);
        }
      } else {
        h.state = "idle";
        h.stepTimer = 0.08;
      }
    }
  }
  else if (h.state === "jump" || h.state === "air_atk") {
    if (ix !== 0) { h.vx = ix * h.airSpeed; if (h.state === "jump") h.facing = Math.sign(ix); }
    else h.vx *= Math.pow(0.25, dt);
    h.vz = iz * 60;
    if (h.state === "air_atk" && h.stateTime >= cls.air.dur) h.state = "jump";
    if ((h.state === "jump" || (h.state === "air_atk" && h.stateTime >= 0.10)) && tryStartSkill(ix)) {
      // air-capable follow-up skill (can cancel directly out of mid-air slash!)
    } else if (h.state === "jump" && h.airSwings < cls.air.maxSwings && wantAttack()) {
      h.airSwings += 1;
      h.state = "air_atk";
      h.stateTime = 0;
      h.hitIds.clear();
      if (cls.air.projectile) {
        sfx[cls.air.projectile.sfx || "gunshot"](false);
        h.vh = Math.min(h.vh, -85);
        spawnProjectile(cls.air.projectile.kind, cls.air.projectile.opts, 1);
      } else {
        sfx.swing(1.18);
        spawnSlash(h, cls.air.slashes[h.airSwings - 1]);
      }
    }
    if (h.state === "air_atk" && h.stateTime >= cls.air.hit.from && h.stateTime <= cls.air.hit.to) {
      const hit = applyHeroHitbox(cls.air.hit);
      if (hit) h.vh = Math.min(h.vh, -70);
    }
    if (h.h <= 0 && h.vh >= 0) {
      landHero();
      startHeroState("idle");
    }
  }
  else if (h.state === "dodge") {
    const d = cls.dodge, slow = 1 - 0.35 * Math.min(1, h.stateTime / d.dur);
    h.vx = h.dodge.vx * slow;
    h.vz = h.dodge.vz * slow;
    // DNF Backstep Counter-Attack (后跳斩 / 后跳射击 / 后跳空击): press Attack mid-backstep!
    if (h.stateTime >= 0.05 && h.h > 1 && wantAttack()) {
      h.airSwings = 1;
      h.state = "air_atk";
      h.stateTime = 0;
      h.hitIds.clear();
      h.vx *= 0.55;
      if (cls.air.projectile) {
        sfx[cls.air.projectile.sfx || "gunshot"](false);
        h.vh = Math.min(h.vh, -65);
        spawnProjectile(cls.air.projectile.kind, cls.air.projectile.opts, 1);
      } else {
        sfx.swing(1.18);
        spawnSlash(h, cls.air.slashes[0]);
      }
    } else if (h.stateTime >= d.dur || (h.stateTime >= 0.10 && h.h <= 0 && h.vh >= 0)) {
      h.h = 0; h.vh = 0;
      landHero();
      startHeroState("idle");
    }
  }
  else {
    updateAction(h, ACTIONS[h.state], dt, ix, iz, wantAttack);
  }

  // Afterimage trail
  const trailing = ACTIONS[h.state]?.ghosts || h.state === "dodge" || ((h.sprinting || h.buffs.haste > 0) && h.state === "run");
  h.ghostTimer -= dt;
  if (trailing && h.ghostTimer <= 0 && !heroPose(h).hidden) {
    h.ghostTimer = h.state === "run" ? 0.07 : 0.035;
    game.ghosts.push({ sp: getHeroSprite(), x: h.x, z: h.z, h: h.h, facing: h.facing, rot: heroPose(h).rot, life: 0.2, maxLife: 0.2 });
  }

  h.x += h.vx * dt;
  h.z += h.vz * dt;
  if (h.h > 0 || h.vh < 0) {
    h.vh += 860 * dt;
    h.h -= h.vh * dt;
    if (h.h <= 0) { h.h = 0; h.vh = 0; }
  }

  h.x = Math.max(24, Math.min(r.width - 24, h.x));
  h.z = Math.max(FLOOR_TOP, Math.min(FLOOR_BOT, h.z));

  // Room transition via 4-way grid portals (N / S / E / W) or linear area progression
  const exits = r.grid?.exits || {};
  const doorX = Math.round(r.width * 0.5);
  const nextIdx = r.nextRoomKey
    ? ROOMS.findIndex((rm) => rm.key === r.nextRoomKey)
    : exits.E
      ? ROOMS.findIndex((rm) => rm.key === exits.E)
      : (game.roomIdx < ROOMS.length - 1 && (ROOMS[game.roomIdx + 1]?.area || 1) === (r.area || 1) ? game.roomIdx + 1 : -1);

  if (game.roomCleared && exits.N && iz < 0 && Math.abs(h.x - doorX) <= 40 && h.z <= FLOOR_TOP + 10) {
    const dest = ROOMS.findIndex((rm) => rm.key === exits.N);
    if (dest >= 0) {
      sfx.portal();
      loadRoom(dest);
      game.hero.x = Math.round(ROOMS[dest].width * 0.5);
      game.hero.z = FLOOR_BOT - 18;
      writeSave();
    }
  } else if (game.roomCleared && exits.S && iz > 0 && Math.abs(h.x - doorX) <= 40 && h.z >= FLOOR_BOT - 10) {
    const dest = ROOMS.findIndex((rm) => rm.key === exits.S);
    if (dest >= 0) {
      sfx.portal();
      loadRoom(dest);
      game.hero.x = Math.round(ROOMS[dest].width * 0.5);
      game.hero.z = FLOOR_TOP + 22;
      writeSave();
    }
  } else if (game.roomCleared && nextIdx >= 0 && h.x >= r.width - 44) {
    sfx.portal();
    loadRoom(nextIdx);
    writeSave();
  } else if (game.roomCleared && (r.leftPortal || exits.W) && h.x <= 30 && ix < 0) {
    const dest = ROOMS.findIndex((rm) => rm.key === (r.leftPortal || exits.W));
    if (dest >= 0) {
      sfx.portal();
      loadRoom(dest);
      game.hero.x = r.labyrinth ? Math.max(60, ROOMS[dest].width - 76) : 136;
      game.hero.facing = r.labyrinth ? -1 : 1;
      writeSave();
    }
  }
}
