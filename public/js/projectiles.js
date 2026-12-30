import { renderArcaneOrb, staffHeight } from "./arcane.js";
import { SLASH_FRAMES, SLASH_SIZE } from "./assets.js";
import { sfx } from "./audio.js";
import { renderBloodCrossWave } from "./blade.js";
import { applyZoneHit } from "./combat.js";
import { FLOOR_BOT, FLOOR_TOP } from "./config.js";
import { ROOMS } from "./data/rooms.js";
import { CLASSES } from "./data/classes.js";
import { ACTIONS } from "./data/skills.js";
import { addShake, burstParticles, spawnShock, spawnSlash } from "./fx.js";
import { bulletHeight, renderBullet } from "./gunfire.js";
import { EMBER, GOLD, ROSE } from "./pixels.js";
import { heroFrame, onSprite } from "./render.js";
import { ctx } from "./screen.js";
import { game } from "./state.js";
import { renderOrb } from "./strikes.js";

// kind -> flight & look. Wave kinds use baked slash frames, `orb` is a thunder ball, `arcane` a mage orb; the rest are bullets
// (`look` in gunfire.js) with a `flash` at the barrel ([size, palette, light])
// and a `burst` where they hit ([kind, seconds]).
// `tick` lets a slow one strike the same target again every so many seconds; `splash` is the [rx, rz] of an explosion on impact,
// `explode` that of one wherever the flight ends.
// `life` (seconds, instead of speed and range) stays put, or with `follow` on the hero; `inert` only hurts when it explodes.
// `homing` steers across the lanes in px/s, `weave` swings that many px around its line.
const KINDS = {
  bloodCrossWave: { speed: 320, range: 155, rx: 18, rz: 24, up: 32, bladeCross: true, trail: "#d80a28" },
  fireWave:     { speed: 330, range: 300, rx: 16, rz: 26, up: 30, frames: "wave", trail: "#e60e30" },
  thunderWave:  { speed: 350, range: 290, rx: 16, rz: 26, up: 30, orb: true, trail: "#5cc8ff" },
  bullet:       { speed: 460, range: 320, rx: 14, rz: 28, up: 34, look: "tracer", flash: [11, GOLD, "gold"], burst: ["spark", 0.16], trail: "#ffd347", singleHit: true },
  pierceBullet: { speed: 530, range: 380, rx: 18, rz: 30, up: 31, look: "rail", flash: [17, ROSE, "rose"], burst: ["pierced", 0.26], trail: "#ff5e8a" },
  frostWave:    { speed: 340, range: 320, rx: 18, rz: 28, up: 30, frames: "frostWave", trail: "#9be0ff" },
  clawWave:     { speed: 380, range: 230, rx: 16, rz: 24, up: 30, frames: "clawWave", trail: "#3fe0b4" },
  thunderOrb:   { speed: 130, range: 220, rx: 24, rz: 30, up: 34, orb: true, tick: 0.2, trail: "#5cc8ff" },
  pellet:       { speed: 520, range: 180, rx: 14, rz: 26, up: 33, look: "tracer", flash: [15, GOLD, "gold"], burst: ["spark", 0.16], trail: "#ffd347", singleHit: true },
  shell:        { speed: 430, range: 360, rx: 16, rz: 28, up: 32, look: "flame", flash: [19, EMBER, "ember"], burst: ["blast", 0.42], trail: "#ff8c2e", singleHit: true, splash: [72, 38] },
  stoneBullet:  { speed: 480, range: 380, rx: 20, rz: 30, up: 31, look: "rail", pal: GOLD, light: "gold", flash: [17, GOLD, "gold"], burst: ["spark", 0.2], trail: "#ffcf40" },
  boneBullet:   { speed: 400, range: 260, rx: 14, rz: 28, up: 34, look: "tracer", burst: ["spark", 0.16], trail: "#58d5ff", singleHit: true },
  fireBullet:   { speed: 490, range: 350, rx: 16, rz: 28, up: 32, look: "flame", flash: [15, EMBER, "ember"], burst: ["blast", 0.34], trail: "#ff6b35" },
  arcaneBolt:   { speed: 370, range: 240, rx: 15, rz: 28, up: 36, arcane: true, trail: "#6ee7ff", singleHit: true },
  starOrb:      { speed: 310, range: 270, rx: 20, rz: 30, up: 36, arcane: true, trail: "#ffd347" },
  fireball:     { speed: 300, range: 260, rx: 18, rz: 30, up: 36, arcane: true, trail: "#ff7836", singleHit: true, explode: { rx: 68, rz: 42, pal: "fire" } },
  starMissile:  { speed: 340, range: 300, rx: 14, rz: 24, up: 36, arcane: true, trail: "#ffd347", singleHit: true, homing: 150 },
  soulBolt:     { speed: 340, range: 260, rx: 14, rz: 28, up: 36, arcane: true, trail: "#7fdcff", singleHit: true },
  thunderLance: { speed: 780, range: 440, rx: 24, rz: 30, up: 36, arcane: true, trail: "#ffd347" },
  twinStar:     { speed: 260, range: 330, rx: 18, rz: 24, up: 34, arcane: true, trail: "#d08bff", weave: 30 },
  fireTornado:  { speed: 135, range: 230, rx: 30, rz: 30, up: 0, arcane: true, trail: "#ff5424", tick: 0.32 },
  blizzard:     { life: 2.4, rx: 62, rz: 34, up: 0, arcane: true, trail: "#d9f6ff", tick: 0.4 },
  singularity:  { life: 1.4, rx: 78, rz: 44, up: 0, arcane: true, trail: "#a45cff", tick: 0.25, explode: { rx: 70, rz: 42, pal: "void" } },
  starOrbit:    { life: 4, rx: 50, rz: 32, up: 0, arcane: true, trail: "#c4f4ff", tick: 0.5, follow: true },
  starMine:     { life: 0.42, rx: 0, rz: 0, up: 0, arcane: true, trail: "#a45cff", inert: true, explode: { rx: 60, rz: 40, pal: "star" } },
};

// `opts.slope` drifts across the lanes, in pixels per pixel flown (for the ranger's scatter shot).
// `dirMul` = -1 shoots behind the hero (for Ranger's Wild Shot & 360° Awakening).
// `at` puts it somewhere else than in front of the hero.
export function spawnProjectile(kind, opts, dirMul = 1, at = null) {
  const h = game.hero, k = KINDS[kind];
  const dir = h.facing * dirMul;
  if (k.follow) game.projectiles = game.projectiles.filter((p) => p.kind !== kind); // recast replaces it
  const { x, z } = at || { x: h.x + (k.life ? 0 : dir * 24), z: h.z };
  game.projectiles.push({
    kind, opts, dir, x, z, left: k.life || k.range, age: 0, vz: 0, hitIds: new Set(), slope: opts.slope || 0,
    standing: !!k.life, front: !!k.follow, // `front`: half of it is drawn over the hero
    ...(k.arcane && k.up && { fromUp: staffHeight(h), hue: game.projectiles.length, lane: h.z }),
    ...(k.flash && fireFrom(h, k, dirMul)),
  });
}

// A summoned shooter has no barrel data of its own: shots are drawn from in front of it, but start at its body to reach a target up close
export function spawnAllyShot(a, kind, opts) {
  const k = KINDS[kind];
  game.projectiles.push({ kind, opts, dir: a.facing, x: a.x, z: a.z, left: k.range, age: 0, vz: 0, hitIds: new Set(), slope: 0, fromX: a.x + a.facing * 24, up: k.up, drop: 0 });
}

// Flash and ejected shell at the barrel that fires. Returns the line the bullet is drawn along: { fromX, up, drop }.
function fireFrom(h, k, dirMul) {
  const spin = ACTIONS[h.state]?.spin, turned = spin && Math.floor(h.stateTime / spin) % 2 ? -1 : 1; // a spinning body swaps its guns
  const [front, back] = CLASSES[h.classId].look.muzzles[heroFrame(h)] || [[24, k.up]];
  const [ahead, up] = onSprite(h, dirMul * turned > 0 ? front : back || front), x = ahead * turned;
  const sl = spawnSlash(h, "muzzle", 0.14);
  Object.assign(sl, { at: [x, up], dir: dirMul, size: k.flash[0], pal: k.flash[1], light: k.flash[2] });
  // Fixed speeds instead of Math.random, which also decides crits
  const vary = (game.projectiles.length * 7) % 5;
  game.particles.push({ x: h.x + h.facing * (x - dirMul * 16), z: h.z, h: h.h + up, vx: -h.facing * dirMul * (38 + vary * 9), vz: 6 + vary * 3,
    vh: -120 - vary * 14, size: 2, color: "#ffcf5a", gravity: 460, life: 0.7, maxLife: 0.7 });
  const fromX = h.x + h.facing * x, from = h.h + up;
  if (h.h <= 0) return { fromX, up: from, drop: 0 };
  // From the air it goes for the chest of the nearest enemy in the lane, else slants down to the end of its range
  const away = (e) => (e.x - fromX) * h.facing * dirMul;
  const target = game.enemies.filter((e) => e.hp > 0 && Math.abs(e.z - h.z) <= k.rz && away(e) > 12 && away(e) < k.range).sort((a, b) => away(a) - away(b))[0];
  return { fromX, up: from, drop: target ? Math.min(1.4, (from - target.h - 26) / away(target)) : (from - k.up) / k.range };
}

export function updateProjectiles(dt) {
  const room = ROOMS[game.roomIdx];
  for (let i = game.projectiles.length - 1; i >= 0; i--) {
    const p = game.projectiles[i], k = KINDS[p.kind];
    p.age += dt;
    const before = p.z;
    if (k.follow) ({ x: p.x, z: p.z } = game.hero);
    if (k.homing) seek(p, k, dt);
    if (k.weave) p.z = Math.max(FLOOR_TOP, Math.min(FLOOR_BOT, p.lane + Math.sin(p.age * 9) * k.weave * p.opts.phase));
    if (!k.life) { p.x += p.dir * k.speed * dt; p.z += p.slope * k.speed * dt; }
    p.vz = (p.z - before) / dt; // for the tail
    p.left -= k.life ? dt : k.speed * dt;
    if (k.tick && Math.floor(p.age / k.tick) > Math.floor((p.age - dt) / k.tick)) p.hitIds.clear();
    const prevHits = p.hitIds.size;
    if (!k.inert) applyZoneHit(p.x, p.z, k.rx, k.rz, p.opts, p.dir, p.hitIds);
    if (k.burst && p.hitIds.size > prevHits) {
      const [kind, life] = k.burst;
      spawnSlash({ x: p.x, z: p.z, h: bulletHeight(p, p.x), facing: p.dir }, kind === "blast" && p.opts.heavy ? "bigBlast" : kind, life);
    }
    const hitStopped = k.singleHit && p.hitIds.size > prevHits;
    if (hitStopped && k.splash) applyZoneHit(p.x, p.z, ...k.splash, p.opts, p.dir, p.hitIds); // whoever took the direct hit is not hit twice
    if (Math.random() < (k.frames || k.orb || k.arcane ? 0.7 : 0.35)) burstParticles(p.x - p.dir * 10, p.z, k.up - 10, 1, k.trail, 40, -50);
    if (hitStopped || p.left <= 0 || p.x < 10 || p.x > room.width - 10 || p.z < FLOOR_TOP || p.z > FLOOR_BOT) {
      if (k.explode) explode(p, k);
      else burstParticles(p.x, p.z, k.up - 4, k.frames || k.orb || k.arcane ? 8 : 5, k.trail, 90, 60);
      game.projectiles.splice(i, 1);
    }
  }
}

function explode(p, k) {
  const { rx, rz, pal } = k.explode;
  sfx.slam();
  addShake(5.5);
  spawnShock(p.x, p.z, rx, ["#ffffff", k.trail, k.trail, "#ffd347"]);
  spawnSlash({ x: p.x, z: p.z, h: 14, facing: p.dir }, "nova", 0.42).pal = pal;
  burstParticles(p.x, p.z, 30, 22, k.trail, 150, 180);
  burstParticles(p.x, p.z, 30, 12, "#ffd347", 120, 140);
  // Whoever took the direct hit is not hit twice, but a `finale` is a blow of its own
  const { finale } = p.opts;
  applyZoneHit(p.x, p.z, rx, rz, finale || p.opts, p.dir, finale ? new Set() : p.hitIds);
}

// Curves towards the lane of the nearest enemy ahead; the initial spread fades out first
function seek(p, k, dt) {
  p.slope *= Math.pow(0.01, dt);
  const gap = (e) => (e.x - p.x) * p.dir, dist = (e) => gap(e) + Math.abs(e.z - p.z) * 2;
  const [e] = game.enemies.filter((t) => t.hp > 0 && gap(t) > -10 && gap(t) < p.left).sort((a, b) => dist(a) - dist(b));
  if (e) p.z += Math.max(-k.homing * dt, Math.min(k.homing * dt, e.z - p.z));
}

export function renderProjectile(p, front = false) {
  const k = KINDS[p.kind];
  if (k.bladeCross) return renderBloodCrossWave(p);
  if (k.orb) return renderOrb(p, Math.round(p.x - game.camX), Math.round(p.z - k.up));
  if (k.look) return renderBullet(p, k);
  if (k.arcane) {
    // Leaves from the moon of the staff, then settles to its flying height
    const up = p.fromUp ? k.up + (p.fromUp - k.up) * Math.max(0, 1 - p.age / 0.22) : k.up;
    return renderArcaneOrb(p, Math.round(p.x - game.camX), Math.round(p.z - up), front);
  }
  const frames = SLASH_FRAMES[k.frames];
  const frame = frames[1 + Math.floor(p.age * 20) % 2]; // two fullest frames alternate as a flicker
  ctx.save();
  ctx.translate(Math.round(p.x - p.dir * 26 - game.camX), Math.round(p.z - k.up));
  if (p.dir < 0) ctx.scale(-1, 1);
  ctx.globalAlpha = Math.min(1, p.left / 60);
  ctx.drawImage(frame, -SLASH_SIZE / 2, -SLASH_SIZE / 2, SLASH_SIZE, SLASH_SIZE);
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha *= 0.55;
  ctx.drawImage(frame, -SLASH_SIZE / 2, -SLASH_SIZE / 2, SLASH_SIZE, SLASH_SIZE);
  ctx.restore();
}
