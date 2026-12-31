import { sfx } from "./audio.js";
import { CLASSES } from "./data/classes.js";
import { impulseDebris } from "./debris.js";
import { disturbMist } from "./lighting.js";
import { triggerWorldShock, updatePostFx } from "./postfx.js";
import { settings } from "./settings.js";
import { game } from "./state.js";

export function addShake(amount) {
  if (!settings.shake) return;
  game.shake = Math.max(game.shake, amount);
}

export function addPopup(x, y, text, color = "#ffffff", scale = 1) {
  game.popups.push({
    x: x + (Math.random() - 0.5) * 10,
    y, vy: -38 - Math.random() * 14,
    text, color, scale,
    life: 0.72, maxLife: 0.72,
  });
}

export const MAX_PARTICLES = 500;

export function pushParticle(pt) {
  if (game.particles.length >= MAX_PARTICLES) game.particles.shift();
  game.particles.push(pt);
}

export function burstParticles(x, z, h, count, color, speed = 95, gravity = 320) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = speed * (0.35 + Math.random() * 0.75);
    pushParticle({
      x, z, h: h + Math.random() * 12,
      vx: Math.cos(a) * sp,
      vz: Math.sin(a) * sp * 0.35,
      vh: -40 - Math.random() * speed * 1.1,
      size: Math.random() < 0.45 ? 3 : 2,
      color, gravity,
      life: 0.25 + Math.random() * 0.32,
      maxLife: 0.57,
    });
  }
}

export function spawnSlash(owner, kind, life = 0.18) {
  const sl = { owner, facing: owner.facing, kind, x: owner.x, z: owner.z, h: owner.h, life, maxLife: life };
  game.slashes.push(sl);
  disturbMist(owner.x + (owner.facing || 1) * 24, owner.z, (owner.facing || 1) * 140, life >= 0.28 ? 0.85 : 0.45);
  return sl;
}

// Directional streaks + star flash at the contact point
export function spawnImpact(x, z, h, dir, color, big) {
  game.impacts.push({ x, z, h, big, color, rot: Math.random() * 0.8 - 0.4, life: big ? 0.17 : 0.12, maxLife: big ? 0.17 : 0.12 });
  const n = big ? 12 : 6;
  for (let i = 0; i < n; i++) {
    const a = (Math.random() - 0.5) * 1.7;
    const sp = (big ? 300 : 220) * (0.45 + Math.random() * 0.75);
    const life = 0.12 + Math.random() * 0.16;
    pushParticle({
      x, z, h, streak: true,
      vx: Math.cos(a) * sp * dir, vz: 0, vh: Math.sin(a) * sp,
      size: 2, color: i % 3 === 0 ? "#fff6d8" : color, gravity: 260,
      life, maxLife: life,
    });
  }
}

// pal: crack while hot, crack, outer ring and shards, inner ring
export function spawnShock(x, z, radius, pal = ["#ffb35c", "#ff5a34", "#ff3c4d", "#ffd98a"]) {
  const cracks = [];
  for (let i = 0; i < 8; i++) {
    let a = (i / 8) * Math.PI * 2 + Math.random() * 0.5, px = 0, py = 0;
    const pts = [[0, 0]];
    for (let j = 0; j < 3; j++) {
      const len = radius * (0.18 + Math.random() * 0.2);
      a += (Math.random() - 0.5) * 1.8;
      px += Math.cos(a) * len; py += Math.sin(a) * len * 0.36;
      pts.push([Math.round(px), Math.round(py)]);
    }
    cracks.push(pts);
  }
  // Integer origin: keeps the decal locked to the floor pixels while the camera pans
  game.shocks.push({ x: Math.round(x), z: Math.round(z), radius, pal, cracks, age: 0, dur: 1.1 });
  burstParticles(x, z, 4, Math.round(radius / 7), "#8c829e", 130, 420);
  // Secondary physics & post-FX: blast nearby resting debris/pickups, swirl ground mist, trigger WebGL2 shockwave ripple
  const blastPwr = Math.min(1.65, Math.max(0.55, radius / 60));
  impulseDebris(x, z, radius * 1.45, blastPwr);
  for (const pk of (game.pickups || [])) {
    if (pk.kind === "epic") continue;
    const dx = pk.x - x, dz = (pk.z - z) * 1.5;
    const dist = Math.hypot(dx, dz);
    if (dist < radius * 1.35) {
      const f = 1 - dist / (radius * 1.35);
      pk.vx += (dist > 2 ? dx / dist : 0.5) * 62 * f * blastPwr;
      pk.vh = Math.min(pk.vh, -(88 + 65 * f) * blastPwr);
      if (pk.h < 2) pk.h = 2;
    }
  }
  disturbMist(x, z, 0, Math.min(1.8, radius / 48));
  if (radius >= 48) {
    triggerWorldShock(x, z - 12, Math.min(1.25, 0.48 + radius / 110), Math.min(0.52, 0.24 + radius / 230));
  }
}

export function spawnPickup(kind, x, z, value = 0, extra = null) {
  const p = {
    kind, x, z, h: 12,
    vx: (Math.random() - 0.5) * 70,
    vz: (Math.random() - 0.5) * 26,
    vh: -150 - Math.random() * 60,
    value,
    age: 0,
    label: kind === "epic" ? (CLASSES[game.hero?.classId]?.epicName || "[史诗] 赤炎魔剑") : null,
    ...(extra || {}),
  };
  game.pickups.push(p);
  if (kind === "epic" || (kind === "loot" && p.rarity === "epic")) {
    sfx.epicBeam();
    addShake(kind === "epic" ? 7 : 5);
    game.screenFlash = Math.max(game.screenFlash, 0.52);
    game.camZoomPunch = Math.max(game.camZoomPunch || 0, 0.08);
    triggerWorldShock(x, z - 18, 1.15, 0.54, 0.42);
    if (game.slowMoTimer <= 0) {
      game.slowMoTimer = 0.52;
      game.timeScale = 0.34;
    }
    game.bannerTimer = 0;
    game.epicShine = {
      title: p.label || "[史诗] 闪光装备",
      sub: kind === "epic" ? "领主史诗战利品降临 · 走近拾取！" : "★ 史诗金光柱降临 · 走近拾取！",
      age: 0,
      dur: 1.9,
    };
  } else if (kind === "loot") {
    sfx.lootDrop(false);
    if (p.rarity === "rare") addShake(2.5);
  }
}

export function addCallout(title, sub = "", color = "#ffd347") {
  if (!Array.isArray(game.callouts)) game.callouts = [];
  // Deduplicate rapid identical callouts by refreshing timer
  const existing = game.callouts.find((c) => c.title === title);
  if (existing) {
    existing.age = 0;
    existing.sub = sub || existing.sub;
    existing.color = color;
    return;
  }
  game.callouts.unshift({ title, sub, color, age: 0, dur: 1.55 });
  if (game.callouts.length > 4) game.callouts.pop();
}

export function registerCombo(hits = 1) {
  game.combo += hits;
  if (game.combo > game.maxCombo) game.maxCombo = game.combo;
  if (game.progress?.stats) {
    game.progress.stats.bestCombo = Math.max(game.progress.stats.bestCombo || 0, game.combo);
  }
  game.comboTimer = 2.6;
  game.comboPop = 0.14;
}

// Purely cosmetic layer. Also runs during hit-stop: actors and blades freeze on
// contact while sparks, numbers and shake keep moving, which is what sells the impact.
export function updateFx(dt) {
  updatePostFx(dt);
  if (game.comboPop > 0) game.comboPop = Math.max(0, game.comboPop - dt);
  for (const a of [game.hero, ...game.enemies]) {
    a.lagHp = Math.max(a.hp, (a.lagHp ?? a.maxHp) - a.maxHp * 0.35 * dt);
  }
  for (const list of [game.impacts, game.ghosts]) {
    for (let i = list.length - 1; i >= 0; i--) {
      list[i].life -= dt;
      if (list[i].life <= 0) list.splice(i, 1);
    }
  }
  for (let i = game.particles.length - 1; i >= 0; i--) {
    const pt = game.particles[i];
    pt.life -= dt;
    pt.x += pt.vx * dt; pt.z += pt.vz * dt;
    pt.vh += pt.gravity * dt;
    pt.h -= pt.vh * dt;
    if (pt.h < 0) { pt.h = 0; pt.vh = -pt.vh * 0.35; pt.vx *= 0.7; }
    if (pt.life <= 0) game.particles.splice(i, 1);
  }
  for (let i = game.popups.length - 1; i >= 0; i--) {
    const pp = game.popups[i];
    pp.life -= dt;
    pp.y += pp.vy * dt;
    pp.vy *= Math.pow(0.12, dt);
    if (pp.life <= 0) game.popups.splice(i, 1);
  }
  if (Array.isArray(game.callouts)) {
    for (let i = game.callouts.length - 1; i >= 0; i--) {
      game.callouts[i].age += dt;
      if (game.callouts[i].age >= game.callouts[i].dur) game.callouts.splice(i, 1);
    }
  }

  // Camera shake decay, plus a short directional kick away from the hit
  game.kickX = Math.abs(game.kickX) > 0.3 ? game.kickX * Math.pow(0.00002, dt) : 0;
  if (game.shake > 0.1 || game.kickX !== 0) {
    game.shakeX = Math.round((Math.random() * 2 - 1) * game.shake + game.kickX);
    game.shakeY = Math.round((Math.random() * 2 - 1) * game.shake);
    game.shake *= Math.pow(0.0008, dt);
  } else {
    game.shake = 0; game.shakeX = 0; game.shakeY = 0;
  }
}
