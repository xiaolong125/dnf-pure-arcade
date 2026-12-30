// How the striker's blows look: hand-painted 4-frame thunder/wind VFX + crisp pressure accents.
import { GUNFIRE } from "./gunfire.js";
import { BLUE, GOLD, JADE, block, bolt, noise, ring } from "./pixels.js";
import { ctx, radialGrad } from "./screen.js";
import { game } from "./state.js";
import { drawVfx } from "./vfx.js";

// A blow travelling forward: speed lines that end in a pressure ring around the fist or foot
function thrust(x, y, len, size, t, pal, seed) {
  const reach = x + len * Math.min(1, t * 2.4), left = 1 - t;
  for (const [col, m] of [[pal[0], 1], [pal[1], 0.7], [pal[2], 0.35]]) {
    ctx.fillStyle = col;
    for (let i = 0; i < 12; i++) {
      const u = i / 12;
      if (u < t * 0.8) continue; // the tail catches up with the fist
      block(x - 14 + (reach - x + 14) * u, y, (len + 14) / 12 + 1, size * 1.35 * m * (0.25 + 0.75 * u) * left);
    }
  }
  const r = size * (0.7 + t * 1.3);
  ring(reach, y, r * 0.36, r, 3 * left + 1, { pal, gone: t * 0.9 });
  for (let i = 0; i < 3; i++) {
    const a = noise(seed + i) * 1.1;
    bolt(reach, y, reach + Math.cos(a) * size * (0.8 + t), y + Math.sin(a) * size * (0.8 + t), { pal, amp: 4, w: 4 * left + 2, seed: seed + i });
  }
}

// kind -> (t, seed, slash). Origin at the owner's feet, +x is where the blow goes. t runs 0 -> 1.
// Offsets are where the fist or foot is in the matching sprite.
const DRAW = {
  jab: (t, seed) => thrust(32, -47, 16, 13, t, BLUE, seed),
  hook: (t, seed) => {
    ring(8, -46, 24, 30, 7 * (1 - t) + 1, { from: 1.1 - t * 0.8, to: -0.9 - t * 0.7, gone: t * 0.8 });
    bolt(22, -59, 34 + t * 8, -76 - t * 8, { amp: 4, w: 3, seed });
  },
  straight: (t, seed) => {
    thrust(36, -45, 34, 26, t, BLUE, seed);
    ring(40 + t * 14, -45, 5 + t * 5, 14 + t * 16, 2, { pal: GOLD, gone: t });
  },
  dropKick: (t, seed) => thrust(32, -23, 26, 20, t, BLUE, seed),

  // Rising dragon (升龙勾拳): 4-frame hand-painted blue-gold thunder dragon rising from cracked lightning crater!
  dragon: (t, seed) => {
    const fade = t < 0.74 ? 1 : Math.max(0, 1 - (t - 0.74) / 0.26);
    if (!drawVfx("thunder_dragon", 10, 4, {
      t,
      sx: 0.88 + 0.14 * Math.min(1, t * 2.2),
      sy: 0.92 + 0.14 * Math.min(1, t * 2.2),
      alpha: fade, bloom: 0.55,
    })) {
      const top = 104 * Math.min(1, t * 2.2);
      for (const [phase, pal] of [[0, GOLD], [Math.PI, BLUE]]) {
        for (const [col, w] of [[pal[1], 6], [pal[2], 3]]) {
          ctx.fillStyle = col;
          for (let y = Math.max(0, (t - 0.45) * 190); y < top; y += 2) {
            const a = y * 0.085 - t * 9 + phase, r = 9 + y * 0.14;
            block(8 + Math.cos(a) * r, -y, w * (0.55 + 0.45 * Math.sin(a)) * (1 - t * 0.6) + 1);
          }
        }
      }
    }
    ring(10, 0, 16 + t * 32, 6 + t * 10, 2.2 * fade + 0.4, { pal: GOLD, gone: t * 0.85 });
  },

  // One-inch punch (崩雷寸拳): power gathers, then unleashes 4-frame hand-painted triple supersonic thunder blast!
  gather: (t, seed) => {
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9 + noise(i) * 0.4, d = 44 * (1 - t) + 6;
      bolt(36 + Math.cos(a) * d, -45 + Math.sin(a) * d, 36, -45, { amp: 4, w: 2, seed: seed + i });
    }
    ctx.fillStyle = BLUE[3]; block(36, -45, 5 + t * 6);
  },
  inchBlast: (t, seed) => {
    const fade = t < 0.72 ? 1 : Math.max(0, 1 - (t - 0.72) / 0.28);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.38 * fade;
    ctx.fillStyle = radialGrad(42, -42, 4, 42, -42, 58, [
      [0, "#fff4b8"], [0.45, "rgba(74, 163, 255, 0.45)"], [1, "rgba(0,0,0,0)"],
    ], "#4aa3ff");
    ctx.beginPath(); ctx.arc(42, -42, 58, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    if (!drawVfx("inch_blast", 24, -42, {
      t,
      sx: 0.92 + 0.24 * Math.min(1, t * 2.4),
      sy: 0.90 + 0.14 * Math.min(1, t * 2.4),
      alpha: fade, bloom: 0.58,
    })) {
      for (let i = 0; i < 3; i++) {
        const u = Math.min(1, t * 1.5 - i * 0.18);
        if (u > 0) ring(38 + i * 20 + u * 22, -42, 6 + u * 9, 18 + u * (24 - i * 5), 3 * (1 - u) + 1, { pal: i === 1 ? GOLD : BLUE, gone: u * 0.85 });
      }
    }
  },

  // Whirlwind (旋风飞踢): 4-frame hand-painted spinning cyan-azure hurricane vortex!
  cyclone: (t) => {
    const fade = Math.max(0, (t - 0.75) / 0.25);
    if (!drawVfx("cyclone_kick", 0, -34, {
      t: t * 3.8, loop: true,
      sx: 0.96, sy: 0.98,
      alpha: 0.86 * (1 - fade), bloom: 0.45,
    })) {
      ctx.globalAlpha *= 0.65;
      for (let i = 0; i < 5; i++) {
        const a = t * 34 + i * 1.3, r = 17 + i * 5;
        ring(Math.sin(t * 20 + i) * 3, -4 - i * 13, r, r * 0.3, 3, { pal: i % 3 === 2 ? BLUE : JADE, from: a, to: a + 3.6, gone: fade });
      }
    }
  },
  kickBurst: (t, seed) => {
    const fade = t < 0.7 ? 1 : Math.max(0, 1 - (t - 0.7) / 0.3);
    if (!drawVfx("inch_blast", 18, -32, { t, sx: 0.66, sy: 0.64, alpha: fade * 0.92, bloom: 0.48 })) {
      thrust(34, -30, 30, 20, t, JADE, seed);
    }
    ring(20, -30, 18 + t * 26, 18 + t * 20, 2.5 * (1 - t) + 0.6, { pal: JADE, from: -1.2, to: 1.2, gone: t * 0.8 });
  },
  palm: (t, seed) => {
    ring(38, -36, 5 + t * 8, 12 + t * 14, 4 * (1 - t) + 1, { gone: t * 0.8 });
    bolt(36, -36, 52, -36 + noise(seed) * 20, { amp: 4, w: 3, seed });
  },

  // Awakening: lightning crawls over the body
  aura: (t, seed) => {
    for (let i = 0; i < 3; i++) {
      const x = noise(seed + i * 7) * 22, y = -8 - (i * 15 + seed * 5) % 62;
      bolt(x, y, x + noise(seed + i) * 16, y - 22, { pal: i % 2 ? GOLD : BLUE, amp: 6, w: 3, seed: seed + i });
    }
    ring(0, 0, 20 + (t * 90) % 34, 7 + (t * 90) % 34 * 0.3, 2, { gone: t * 0.6 });
  },
  // Thunder step: the bolt stretches from where it began to where the hero is now
  step: (t, seed, sl) => {
    const dx = (sl.x - sl.owner.x) * sl.facing, dz = sl.z - sl.owner.z;
    for (const [y, w] of [[-38, 9], [-14, 7]]) bolt(-6, y, dx, dz + y, { amp: 9, w: w * (1 - t) + 2, seed: seed + y });
    ring(dx, dz, 8 + t * 16, 3 + t * 6, 2, { gone: t });
  },
  ...GUNFIRE,
};
const PLANTED = new Set(["inchBlast", "flames"]); // stay where they went off instead of following the hero
const BEHIND = new Set(["drum", "flames"]);       // drawn under the actors

export const isStrike = (kind) => Object.hasOwn(DRAW, kind);
export const isBehind = (kind) => BEHIND.has(kind);
export function renderStrike(sl) {
  const from = PLANTED.has(sl.kind) ? sl : sl.owner, t = 1 - sl.life / sl.maxLife;
  ctx.save();
  ctx.translate(Math.round(from.x - game.camX), Math.round(from.z - from.h));
  if (sl.facing < 0) ctx.scale(-1, 1);
  ctx.globalAlpha = Math.min(1, (1 - t) * 2.5);
  DRAW[sl.kind](t, Math.floor(sl.life * 30), sl);
  ctx.restore();
}

// Sparks snapping at the heels of a sprint
export function renderSprintArcs(h) {
  const seed = Math.floor(game.time * 24);
  ctx.save();
  ctx.translate(Math.round(h.x - game.camX), Math.round(h.z));
  if (h.facing < 0) ctx.scale(-1, 1);
  for (let i = 0; i < 3; i++) bolt(-6, -6 - i * 17, -30 - (noise(seed + i) + 1) * 14, -3 - i * 17 + noise(seed + i * 5) * 6, { amp: 5, w: 3, seed: seed + i });
  ctx.restore();
}

// A thunder ball. The last one of a volley is thrown harder and drawn bigger.
export function renderOrb(p, x, y) {
  const seed = Math.floor(p.age * 24), r = p.opts.heavy ? 15 : 10;
  ctx.save();
  ctx.translate(x, y);
  if (p.dir < 0) ctx.scale(-1, 1);
  ctx.globalAlpha = Math.min(1, p.left / 40);
  for (const dy of [-0.5, 0.5]) bolt(0, dy * r, -r * 3.4, dy * r * 1.6, { amp: 6, w: 4, seed: seed + dy });
  for (const [col, m] of [[BLUE[0], 1.25], [BLUE[1], 1], [BLUE[2], 0.7], [BLUE[3], 0.42]]) {
    ctx.fillStyle = col;
    const rr = r * m;
    for (let dy = -Math.floor(rr); dy <= rr; dy += 2) block(0, dy, 2 * Math.sqrt(Math.max(0, rr * rr - dy * dy)), 2);
  }
  ring(0, 0, r * 1.5, r * (0.5 + 0.4 * Math.abs(noise(seed))), 2, { from: seed, to: seed + 4 });
  ctx.restore();
}

// Lightning from the ceiling (雷鸣觉醒 · 天雷柱): 4-frame hand-painted heavenly thunder pillar!
export function renderSkyBolt(p, x, y) {
  ctx.save();
  if (p.delay > 0) {
    ctx.globalAlpha = 0.72;
    ring(x, y, 22, 8, 2, { pal: GOLD, gone: 0.35 });
    ring(x, y, 12, 4, 1.5, { pal: BLUE, gone: 0.25 });
  } else {
    const t = p.age / p.dur, left = 1 - t, seed = Math.floor(p.age * 22) + p.x;
    const fade = Math.min(1, left * 2.1);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.42 * fade;
    ctx.fillStyle = radialGrad(x, y, 4, x, y, 64, [
      [0, "#fff4b8"], [0.45, "rgba(74, 163, 255, 0.48)"], [1, "rgba(0,0,0,0)"],
    ], "#4aa3ff");
    ctx.beginPath(); ctx.ellipse(x, y, 64, 22, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    if (!drawVfx("sky_bolt", x, y + 6, { t, sx: 0.96, sy: 1.06, alpha: fade, bloom: 0.62 })) {
      ctx.globalAlpha = Math.min(1, left * 1.8);
      bolt(x + noise(p.x) * 34, 0, x, y, { amp: 13, w: 9 * left + 1, seed });
      for (const side of [-1, 1]) bolt(x, y - 6, x + side * (24 + t * 26), y - 16 + noise(seed + side) * 14, { amp: 6, w: 4 * left + 1, seed: seed + side });
    }
    ring(x, y, 16 + t * 34, 6 + t * 12, 2.5 * left + 0.5, { pal: GOLD, gone: t * 0.85 });
  }
  ctx.restore();
}
