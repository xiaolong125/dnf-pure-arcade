// 2.5D Physics Debris & Boss Breakable-Part Shards.
// Pieces launch along parabolic arcs, spin, bounce twice on the 2.5D floor lane, and settle as battlefield trophies.
// Rendering is 100% deterministic (zero Math.random); spawning uses deterministic/combat RNG only outside render().
import { IMG } from "./assets.js";
import { FLOOR_BOT, FLOOR_TOP } from "./config.js";
import { ctx, radialGrad, setSmooth } from "./screen.js";
import { game } from "./state.js";

export const MAX_DEBRIS = 48;

function pushDebris(piece) {
  if (!Array.isArray(game.debris)) game.debris = [];
  if (game.debris.length >= MAX_DEBRIS) game.debris.shift();
  game.debris.push(piece);
}

// Spawn hand-painted debris chunks when a destructible prop shatters
export function spawnPropDebris(kind, x, z, dir = 1) {
  const recipes = {
    barrel: [
      { sprite: "wood_plank",  vx: 58,  vz: -18, vh: -155, scale: 0.92, vrot: 9.5 },
      { sprite: "wood_plank",  vx: -46, vz: 14,  vh: -175, scale: 0.84, vrot: -11.0 },
      { sprite: "wood_plank",  vx: 26,  vz: 22,  vh: -130, scale: 0.78, vrot: 7.5 },
      { sprite: "barrel_hoop", vx: 72,  vz: 8,   vh: -145, scale: 0.95, vrot: 8.0 },
      { sprite: "barrel_hoop", vx: -62, vz: -12, vh: -120, scale: 0.85, vrot: -6.5 },
    ],
    crate: [
      { sprite: "wood_plank", vx: 68,  vz: -16, vh: -168, scale: 0.98, vrot: 10.5 },
      { sprite: "wood_plank", vx: -58, vz: 12,  vh: -182, scale: 0.92, vrot: -9.5 },
      { sprite: "wood_plank", vx: 32,  vz: 20,  vh: -135, scale: 0.86, vrot: 12.0 },
      { sprite: "wood_plank", vx: -28, vz: -22, vh: -148, scale: 0.82, vrot: -8.0 },
    ],
    chest: [
      { sprite: "chest_lid",  vx: -54, vz: -14, vh: -205, scale: 1.0,  vrot: -8.5, glow: "#ffd347" },
      { sprite: "wood_plank", vx: 64,  vz: 14,  vh: -155, scale: 0.86, vrot: 10.0 },
      { sprite: "wood_plank", vx: 38,  vz: -18, vh: -138, scale: 0.80, vrot: 7.2 },
    ],
    hell_pillar: [
      { sprite: "obsidian_shard", vx: 82,  vz: -18, vh: -210, scale: 1.05, vrot: 11.0, glow: "#e879f9" },
      { sprite: "obsidian_shard", vx: -76, vz: 16,  vh: -195, scale: 0.95, vrot: -10.0, glow: "#e879f9" },
      { sprite: "obsidian_shard", vx: 36,  vz: 24,  vh: -170, scale: 0.85, vrot: 9.0, glow: "#c084fc" },
      { sprite: "obsidian_shard", vx: -40, vz: -24, vh: -185, scale: 0.88, vrot: -8.5, glow: "#e879f9" },
    ],
    boss_core: [
      { sprite: "obsidian_shard", vx: 78,  vz: -14, vh: -200, scale: 0.96, vrot: 10.5, glow: "#ff6438" },
      { sprite: "obsidian_shard", vx: -72, vz: 18,  vh: -188, scale: 0.92, vrot: -9.5, glow: "#ff6438" },
      { sprite: "obsidian_shard", vx: 28,  vz: 22,  vh: -162, scale: 0.82, vrot: 8.5, glow: "#ffd347" },
    ],
    ice_shelter: [
      { sprite: "ice_shard", vx: 76,  vz: -16, vh: -205, scale: 1.04, vrot: 10.0, glow: "#7ce8ff" },
      { sprite: "ice_shard", vx: -68, vz: 18,  vh: -190, scale: 0.94, vrot: -9.0, glow: "#7ce8ff" },
      { sprite: "ice_shard", vx: 32,  vz: 22,  vh: -165, scale: 0.86, vrot: 8.2, glow: "#b8f4ff" },
      { sprite: "ice_shard", vx: -36, vz: -20, vh: -176, scale: 0.88, vrot: -7.6, glow: "#7ce8ff" },
    ],
  };
  const specs = recipes[kind];
  if (!specs) return;
  const f = dir >= 0 ? 1 : -1;
  for (let i = 0; i < specs.length; i++) {
    const s = specs[i];
    const jitter = 0.88 + (Math.random() * 0.24);
    pushDebris({
      sprite: s.sprite,
      x: x + (i - 1.5) * 4,
      z: Math.max(FLOOR_TOP + 2, Math.min(FLOOR_BOT - 2, z + (i % 2 === 0 ? -2 : 2))),
      h: 14 + i * 3,
      vx: s.vx * f * jitter,
      vz: s.vz * jitter,
      vh: s.vh * jitter,
      rot: (i * 0.7) % (Math.PI * 2),
      vrot: s.vrot * f,
      scale: s.scale,
      glow: s.glow || null,
      bounces: 0,
      resting: false,
      age: 0,
      trophy: false,
    });
  }
}

// Spawn a dramatic Boss breakable part (horn, pauldron, frost crown, frost pauldron)
export function spawnBossPartDebris(sprite, x, z, h = 58, dir = 1, glow = "#ff7836") {
  const f = dir >= 0 ? 1 : -1;
  pushDebris({
    sprite,
    x,
    z: Math.max(FLOOR_TOP + 4, Math.min(FLOOR_BOT - 4, z + 4)),
    h,
    vx: f * (96 + Math.random() * 28),
    vz: (Math.random() - 0.5) * 34,
    vh: -225 - Math.random() * 35,
    rot: 0,
    vrot: f * 8.6,
    scale: 1.0,
    glow,
    bounces: 0,
    resting: false,
    age: 0,
    trophy: true,
  });
}

// Kick nearby resting or airborne debris pieces into the air when shocks/slams/awakenings explode nearby.
// 100% deterministic (never calls Math.random).
export function impulseDebris(x, z, radius = 84, power = 1.0) {
  if (!Array.isArray(game.debris) || game.debris.length === 0) return 0;
  const r = Math.max(20, radius);
  const pwr = Math.max(0.25, Math.min(2.0, power));
  let kicked = 0;
  for (let i = 0; i < game.debris.length; i++) {
    const d = game.debris[i];
    const dx = d.x - x;
    const dz = (d.z - z) * 1.45;
    const dist = Math.hypot(dx, dz);
    if (dist > r) continue;
    const falloff = 1 - dist / r;
    const dirX = dist > 2 ? dx / dist : ((i % 2 === 0) ? 1 : -1);
    const dirZ = dist > 2 ? dz / dist : ((i % 3) - 1) * 0.35;
    d.resting = false;
    d.bounces = 0;
    d.vx += dirX * (95 + 65 * falloff) * pwr;
    d.vz += dirZ * 26 * falloff * pwr;
    d.vh = Math.min(d.vh, -(115 + 105 * falloff) * pwr);
    d.vrot = dirX * (7.5 + 5.5 * falloff) * pwr;
    if (d.h < 2) d.h = 2;
    kicked++;
  }
  return kicked;
}

export function updateDebris(dt, room) {
  if (!Array.isArray(game.debris) || game.debris.length === 0) return;
  const maxW = (room?.width || 560) - 18;
  for (let i = game.debris.length - 1; i >= 0; i--) {
    const d = game.debris[i];
    d.age += dt;
    if (d.resting) continue;

    d.x = Math.max(18, Math.min(maxW, d.x + d.vx * dt));
    d.z = Math.max(FLOOR_TOP + 2, Math.min(FLOOR_BOT - 2, d.z + d.vz * dt));
    d.vh += 680 * dt;
    d.h -= d.vh * dt;
    d.rot += d.vrot * dt;

    if (d.h <= 0) {
      d.h = 0;
      d.bounces += 1;
      if (d.bounces <= 2 && Math.abs(d.vh) > 70) {
        d.vh = -Math.abs(d.vh) * 0.40;
        d.vx *= 0.62;
        d.vz *= 0.55;
        d.vrot *= 0.55;
      } else {
        d.vh = 0;
        d.vx = 0;
        d.vz = 0;
        d.vrot = 0;
        d.resting = true;
        // Settle at a natural resting tilt near horizontal
        d.rot = Math.round(d.rot / Math.PI) * Math.PI + ((i % 3) - 1) * 0.14;
      }
    }
  }
}

export function renderDebrisPiece(d) {
  const sp = IMG.debris?.[d.sprite];
  const sx = d.x - game.camX;
  const sy = d.z - d.h;
  const shrink = Math.max(0.45, 1 - d.h / 140);
  const rx = ((sp?.w || 18) * 0.44 * d.scale) * shrink;

  // Ground contact shadow
  ctx.save();
  ctx.fillStyle = radialGrad(sx, d.z, 0, sx, d.z, Math.max(4, rx), [
    [0, "rgba(5, 3, 10, 0.55)"],
    [0.65, "rgba(6, 4, 12, 0.28)"],
    [1, "rgba(6, 4, 12, 0)"],
  ], "rgba(6, 4, 12, 0.4)");
  ctx.beginPath();
  ctx.ellipse(sx, d.z, Math.max(4, rx), Math.max(2, rx * 0.36), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Optional molten/frost/arcane pulse glow for Boss parts & crystal shards
  if (d.glow) {
    const pulse = d.resting ? (0.35 + 0.18 * Math.sin(game.time * 4.5 + d.x * 0.1)) : 0.72;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = pulse * (d.trophy ? 0.55 : 0.35);
    const gr = (d.trophy ? 22 : 14) * d.scale;
    ctx.fillStyle = radialGrad(sx, sy - 4, 1, sx, sy - 4, gr, [
      [0, d.glow], [1, "rgba(0,0,0,0)"],
    ], d.glow);
    ctx.beginPath();
    ctx.arc(sx, sy - 4, gr, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  setSmooth(true);
  ctx.translate(sx, sy - (sp ? sp.h * 0.38 * d.scale : 4));
  ctx.rotate(d.rot);
  if (sp?.img) {
    const w = sp.w * d.scale, h = sp.h * d.scale;
    ctx.drawImage(sp.img, -w / 2, -h / 2, w, h);
  } else {
    ctx.fillStyle = d.glow || "#8f5e34";
    ctx.fillRect(-6 * d.scale, -3 * d.scale, 12 * d.scale, 6 * d.scale);
  }
  ctx.restore();
}
