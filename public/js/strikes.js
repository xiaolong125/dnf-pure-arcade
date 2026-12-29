// How the striker's blows look: straight pressure and lightning instead of a sword's arc. Drawing only.
import { GUNFIRE } from "./gunfire.js";
import { BLUE, GOLD, JADE, block, bolt, noise, ring } from "./pixels.js";
import { ctx } from "./screen.js";
import { game } from "./state.js";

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

  // Rising dragon: two strands wind up around the body
  dragon: (t, seed) => {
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
    bolt(14, -66, 18 + noise(seed) * 12, -118, { pal: GOLD, amp: 6, w: 4, seed });
    ring(8, 0, 14 + t * 26, 5 + t * 8, 2, { pal: GOLD, gone: t });
  },

  // One-inch punch: power runs into the fist, then leaves it as three rings
  gather: (t, seed) => {
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9 + noise(i) * 0.4, d = 44 * (1 - t) + 6;
      bolt(36 + Math.cos(a) * d, -45 + Math.sin(a) * d, 36, -45, { amp: 4, w: 2, seed: seed + i });
    }
    ctx.fillStyle = BLUE[3]; block(36, -45, 5 + t * 6);
  },
  inchBlast: (t, seed) => {
    for (let i = 0; i < 3; i++) {
      const u = Math.min(1, t * 1.5 - i * 0.18);
      if (u > 0) ring(38 + i * 20 + u * 22, -42, 6 + u * 9, 18 + u * (24 - i * 5), 3 * (1 - u) + 1, { pal: i === 1 ? GOLD : BLUE, gone: u * 0.85 });
    }
    for (let i = 0; i < 4; i++) {
      const a = -0.75 + i * 0.5;
      bolt(38, -42, 38 + Math.cos(a) * (40 + t * 30), -42 + Math.sin(a) * (26 + t * 18), { pal: i % 2 ? GOLD : BLUE, w: 7 * (1 - t) + 2, seed: seed + i });
    }
  },

  // Whirlwind that the spinning kicks carry along
  cyclone: (t) => {
    const fade = Math.max(0, (t - 0.7) / 0.3);
    ctx.globalAlpha *= 0.65; // the kicks inside have to stay readable
    for (let i = 0; i < 5; i++) {
      const a = t * 34 + i * 1.3, r = 17 + i * 5;
      ring(Math.sin(t * 20 + i) * 3, -4 - i * 13, r, r * 0.3, 3, { pal: i % 3 === 2 ? BLUE : JADE, from: a, to: a + 3.6, gone: fade });
    }
  },
  kickBurst: (t, seed) => {
    thrust(34, -30, 30, 20, t, JADE, seed);
    ring(20, -30, 18 + t * 26, 18 + t * 20, 3 * (1 - t) + 1, { pal: JADE, from: -1.2, to: 1.2, gone: t * 0.8 });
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

// Lightning from the ceiling, in place of the swordsman's blood pillars
export function renderSkyBolt(p, x, y) {
  ctx.save();
  if (p.delay > 0) {
    ctx.globalAlpha = 0.7;
    ring(x, y, 20, 7, 2, { gone: 0.35 });
  } else {
    const t = p.age / p.dur, left = 1 - t, seed = Math.floor(p.age * 22) + p.x;
    ctx.globalAlpha = Math.min(1, left * 1.8);
    bolt(x + noise(p.x) * 34, 0, x, y, { amp: 13, w: 9 * left + 1, seed });
    for (const side of [-1, 1]) bolt(x, y - 6, x + side * (24 + t * 26), y - 16 + noise(seed + side) * 14, { amp: 6, w: 4 * left + 1, seed: seed + side });
    ring(x, y, 14 + t * 24, 5 + t * 8, 3 * left + 1, { gone: t * 0.8 });
    ring(x, y, 8 + t * 14, 3 + t * 5, 2, { pal: GOLD, gone: t });
  }
  ctx.restore();
}
