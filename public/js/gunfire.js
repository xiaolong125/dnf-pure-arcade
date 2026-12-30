// How the ranger's guns look: hand-painted 4-frame VFX + razor muzzle fire & crisp bullets.
import { BLUE, EMBER, GOLD, ROSE, VIOLET, block, noise, ring } from "./pixels.js";
import { ctx } from "./screen.js";
import { game } from "./state.js";
import { drawVfx } from "./vfx.js";

// ---- light and volume, baked once
const GLOW = 64;
function bake(size, paint) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const x = c.getContext("2d"), im = x.createImageData(size, size);
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const col = paint(px + 0.5 - size / 2, py + 0.5 - size / 2, px, py);
    if (col) im.data.set(col, (py * size + px) * 4);
  }
  x.putImageData(im, 0, 0);
  return c;
}
// Light falls off in dithered steps, so it stays pixel art instead of turning into a soft blur
const glowSprite = (r, g, b) => bake(GLOW, (x, y, px, py) => {
  const v = 1 - Math.hypot(x, y) / (GLOW / 2) + ((px + py) % 2 ? 0.05 : -0.05);
  if (v <= 0.05) return null;
  const step = Math.ceil(Math.min(1, v) * 6) / 6;
  return [r, g, b, 255 * step * step * 0.8];
});
const LIGHT = { rose: glowSprite(255, 70, 160), gold: glowSprite(255, 176, 60), ember: glowSprite(255, 104, 30) };

function glow(light, x, y, rx, ry = rx, alpha = 1) {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha *= Math.max(0, alpha);
  ctx.drawImage(LIGHT[light], Math.round(x - rx), Math.round(y - ry), Math.max(1, Math.round(rx * 2)), Math.max(1, Math.round(ry * 2)));
  ctx.restore();
}

// Face of a revolver's cylinder: shaded steel, a red-hot rim and six chambers. One frame per 10 degrees.
const DRUM = 136, CHAMBERS = 6;
const drumFrames = Array.from({ length: 6 }, (_, f) => bake(DRUM, (x, y, px, py) => {
  const r = Math.hypot(x, y), a = Math.atan2(y, x) - f * Math.PI / 18, slot = Math.PI * 2 / CHAMBERS;
  const near = ((a % slot) + slot * 1.5) % slot - slot / 2; // angle to the closest chamber
  const flute = 64 - 7 * Math.max(0, 1 - Math.abs(Math.abs(near) - slot / 2) / 0.16); // notches between chambers
  if (r > flute) return null;
  if (r > flute - 3) return [255, 96, 170, 255];
  if (r > flute - 6) return [122, 20, 74, 255];
  const hole = Math.hypot(r * Math.cos(near) - 41, r * Math.sin(near));
  if (hole < 11) return hole > 9 ? [255, 190, 90, 255] : [22, 8, 22, 255];
  if (hole < 13.5) return [38, 26, 48, 255];
  if (r < 7) return [255, 214, 240, 255];
  if (r < 10) return [38, 26, 48, 255];
  const shade = (-x * 0.5 - y) / 64 * 0.55 + 0.45 + ((px + py) % 2 ? 0.06 : -0.06);
  return shade > 0.75 ? [150, 128, 172, 255] : shade > 0.45 ? [102, 80, 126, 255] : shade > 0.2 ? [70, 50, 92, 255] : [48, 32, 66, 255];
}));

function disc(x, y, r, col) {
  ctx.fillStyle = col;
  for (let dy = -Math.floor(r); dy <= r; dy += 2) {
    const w = 2 * Math.sqrt(Math.max(0, r * r - dy * dy));
    if (w >= 1) block(x, y + dy, w, 2);
  }
}
// Solid streak, thick at (x1, y1) and pointed at (x0, y0)
function lance(x0, y0, x1, y1, w, pal) {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 2)), steep = Math.abs(y1 - y0) > Math.abs(x1 - x0);
  for (const [col, m] of [[pal[0], 1.35], [pal[1], 1], [pal[2], 0.6], [pal[3], 0.25]]) {
    ctx.fillStyle = col;
    for (let i = 0; i <= n; i++) {
      const across = Math.max(1, w * m * i / n);
      block(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, steep ? across : 3, steep ? 3 : across);
    }
  }
}
// Fireball that boils up, cools and leaves smoke. `r` is its full radius.
function explosion(t, r, pal, light) {
  glow(light, 0, 0, r * 1.5, r * 1.5, 0.45 * (1 - t));
  const size = r * (0.45 + 0.55 * Math.min(1, t * 3.5));
  if (t > 0.35) {
    ctx.save(); ctx.globalAlpha *= 0.6 * (1 - t);
    for (let i = 0; i < 6; i++) disc(Math.cos(i * 1.05) * size * 0.7, Math.sin(i * 1.05) * size * 0.5 - t * 16, size * 0.42, "#3a2436");
    ctx.restore();
  }
  for (const [col, m, until] of [[pal[0], 1, 0.85], [pal[1], 0.82, 0.68], [pal[2], 0.56, 0.48], [pal[3], 0.34, 0.3]]) {
    if (t >= until) continue;
    const s = size * m * (1 - 0.6 * (t / until) ** 3);
    for (let i = 0; i < 7; i++) disc(Math.cos(i * 0.9) * s * 0.55, Math.sin(i * 0.9) * s * 0.5 + noise(i) * 2, s * 0.52, col);
  }
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 0.4 + noise(i) * 0.4, d = r * (0.8 + t);
    lance(Math.cos(a) * (d - r * 0.6 * (1 - t)), Math.sin(a) * (d - r * 0.6 * (1 - t)), Math.cos(a) * d, Math.sin(a) * d, 4 * (1 - t) + 1, pal);
  }
}

const VOLLEY = 0.1, FIRST = 0.14; // timing of rng_awaken's shots in data/skills.js
const volleys = (age) => Math.max(0, Math.min(6, Math.floor((age - FIRST) / VOLLEY + 1.001)));

// Same contract as DRAW in strikes.js: (t, seed, slash), origin at the feet, +x forwards
export const GUNFIRE = {
  // `at` is the tip of the barrel, `dir` where it points
  muzzle: (t, seed, { at: [x, y], dir, size, pal, light }) => {
    if (t < 0.5) {
      const u = 1 - t / 0.5;
      glow(light, x + dir * size * 0.4, -y, size * 1.3, size, 0.5 * u);
      for (const a of [0.7, -0.7]) lance(x + dir * Math.cos(a) * size * 0.8 * u, -y + Math.sin(a) * size * 0.8 * u, x, -y, size * 0.25 * u + 1, pal);
      lance(x + dir * size * 1.4, -y, x, -y, size * 0.55 * u + 2, pal);
    } else {
      ctx.globalAlpha *= 0.45;
      for (let i = 0; i < 3; i++) disc(x + dir * (4 + i * 5), -y - (t - 0.5) * 22 - i * 2, (1 - t) * size * 0.4 + 1, "#a996b8");
    }
  },

  // ---- where bullets land
  spark: (t) => {
    for (const a of [0.4, 1.9, 3.4, 5.0]) lance(Math.cos(a) * 14 * (0.6 + t), Math.sin(a) * 12 * (0.6 + t), 0, 0, 4 * (1 - t) + 1, GOLD);
  },
  // The round goes straight through (穿甲狙击): 4-frame hand-painted rose-magenta piercing burst!
  pierced: (t) => {
    const fade = Math.min(1, (1 - t) * 2.2);
    glow("rose", 8, 0, 24, 16, 0.42 * (1 - t));
    if (!drawVfx("gun_pierce", -6, 0, { t, sx: 0.78 + 0.16 * t, sy: 0.78 + 0.10 * t, alpha: fade, bloom: 0.58 })) {
      for (const a of [-0.3, 0, 0.3]) {
        const far = 16 + 26 * Math.min(1, t * 2.2) * (a ? 0.75 : 1);
        lance(Math.cos(a) * far, Math.sin(a) * far, Math.cos(a) * far * t * 0.9, Math.sin(a) * far * t * 0.9, 5 * (1 - t) + 1, ROSE);
      }
      ring(2 + t * 8, 0, 3 + t * 4, 9 + t * 11, 3 * (1 - t) + 1, { pal: ROSE, gone: t * 0.8 });
    }
  },
  blast: (t) => {
    const fade = Math.min(1, (1 - t) * 2.4);
    glow("ember", 0, 0, 28, 28, 0.42 * (1 - t));
    if (!drawVfx("gun_blast", 0, 0, { t, sx: 0.62 + 0.18 * t, sy: 0.62 + 0.18 * t, alpha: fade, bloom: 0.52 })) {
      explosion(t, 17, EMBER, "ember");
    }
  },
  bigBlast: (t) => {
    const fade = Math.min(1, (1 - t) * 2.4);
    glow("ember", 0, 0, 42, 42, 0.48 * (1 - t));
    if (!drawVfx("gun_blast", 0, 0, { t, sx: 0.92 + 0.24 * t, sy: 0.92 + 0.24 * t, alpha: fade, bloom: 0.58 })) {
      explosion(t, 26, EMBER, "ember");
    }
  },

  // ---- skills
  // Fire left on the floor by an explosion
  flames: (t, seed) => {
    for (let i = 0; i < 4; i++) {
      const h = (22 - i * 3) * (1 - t) * (0.75 + 0.25 * noise(seed + i)), x = (i - 1.5) * 8;
      for (const [col, m] of [[EMBER[0], 1], [EMBER[1], 0.75], [EMBER[2], 0.4]]) {
        ctx.fillStyle = col;
        for (let y = 0; y < h * m; y += 2) block(x + noise(seed + y) * y * 0.12, -y, 9 * m * (1 - y / (h * m)) + 1, 2);
      }
    }
  },

  // Awakening (死亡左轮转轮): 4-frame hand-painted glowing Death Revolver cylinder halo spinning behind the shooter!
  drum: (t, seed, sl) => {
    const age = sl.maxLife - sl.life, fired = volleys(age), u = fired ? Math.min(1, (age - FIRST - (fired - 1) * VOLLEY) / VOLLEY) : 0;
    const grow = Math.min(1, age / 0.11);
    const cy = -38;
    const fade = t < 0.82 ? 0.92 : Math.max(0, 0.92 * (1 - (t - 0.82) / 0.18));
    if (!drawVfx("death_revolver", 0, cy, {
      t: (fired * 0.25 + u * 0.25), loop: true,
      sx: grow * 0.96, sy: grow * 0.96,
      rot: age * 1.15,
      alpha: fade, bloom: 0.52,
    })) {
      const size = Math.round(DRUM * grow), frame = Math.floor(Math.min(0.999, u * 1.6) * 6);
      ctx.save();
      ctx.globalAlpha *= 0.6;
      ctx.drawImage(drumFrames[frame], -Math.round(size / 2), cy - Math.round(size / 2), size, size);
      ctx.restore();
      for (let i = 0; i < fired; i++) {
        const a = -Math.PI * 2 / 3 + frame * Math.PI / 18 + (fired - 1 - i) * Math.PI / 3, last = i === fired - 1;
        disc(Math.cos(a) * 41, cy + Math.sin(a) * 41, last ? 8 - u * 3 : 4, last ? GOLD[1] : GOLD[0]);
      }
    }
  },
  twirl: (t) => {
    const a = t * 14;
    for (let i = 0; i < 3; i++) ring(0, -10 - i * 20, 20 + t * 8, 6, 3 * (1 - t) + 1, { pal: i % 2 ? ROSE : VIOLET, from: a + i, to: a + i + 2.6, gone: t * 0.8 });
  },
};

// Bullets fly dead straight from the barrel: level from the ground, along the aim from the air (`drop` per pixel).
// Looks only: hits are decided on the floor, see applyZoneHit.
export const bulletHeight = (p, x) => Math.max(6, p.up - p.drop * Math.abs(x - p.fromX));
const outOfBarrel = (p, x) => (x - p.fromX) * p.dir >= 0;

function streak(p, len, w, pal) {
  for (const [col, m] of [[pal[0], 1.4], [pal[1], 1], [pal[2], 0.55], [pal[3], 0.25]]) {
    ctx.fillStyle = col;
    for (let d = 0; d < len; d += 3) {
      const x = p.x - p.dir * d;
      if (!outOfBarrel(p, x)) break;
      block(x - game.camX, p.z - p.slope * d - bulletHeight(p, x), 4, Math.max(1, w * m * (1 - d / len) * Math.min(1, (d + 3) / 9)));
    }
  }
}

const BULLETS = {
  tracer: (p) => streak(p, 30, 4, GOLD),
  // Armour piercing: a heavy slug on a long tail
  rail: (p, sx, sy, { pal = ROSE, light = "rose" }) => {
    const big = p.opts.breakArmor ? 1.4 : 1;
    streak(p, 84, 7 * big, pal);
    glow(light, sx, sy, 15 * big, 9 * big, 0.4);
  },
  flame: (p, sx, sy) => {
    const r = p.opts.heavy ? 9 : 6.5, seed = Math.floor(p.age * 30);
    glow("ember", sx, sy, r * 2.2, r * 1.8, 0.4);
    for (const [col, m, len] of [[EMBER[0], 1.2, 11], [EMBER[1], 0.95, 8], [EMBER[2], 0.62, 4], [EMBER[3], 0.3, 1]]) {
      for (let i = len; i >= 0; i--) {
        const x = p.x - p.dir * i * r * 0.55;
        if (outOfBarrel(p, x)) disc(x - game.camX, p.z - bulletHeight(p, x) + noise(seed + i) * i * 0.3, r * m * (1 - i / (len + 2)), col);
      }
    }
  },
};
export function renderBullet(p, k) {
  if (!outOfBarrel(p, p.x)) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, p.left / 40);
  BULLETS[k.look](p, p.x - game.camX, p.z - bulletHeight(p, p.x), k);
  ctx.restore();
}

// Coat tails streaming behind a sprint
export function renderCoatTails(h) {
  ctx.save();
  ctx.translate(Math.round(h.x - game.camX), Math.round(h.z));
  if (h.facing < 0) ctx.scale(-1, 1);
  for (const [y, len, pal] of [[-34, 40, ROSE], [-24, 52, VIOLET], [-15, 34, ROSE]]) {
    for (let i = 0; i < len; i += 2) {
      ctx.globalAlpha = 0.75 * (1 - i / len);
      ctx.fillStyle = pal[i < len * 0.3 ? 1 : 0];
      block(-12 - i, y + Math.sin(game.time * 16 - i * 0.16 + y) * i * 0.13, 3, 5 * (1 - i / len) + 1);
    }
  }
  ctx.restore();
}

// Haste: flames in the class colours lick up behind the body. Flickers during the last second.
export function renderHaste(h) {
  const left = h.buffs.haste, seed = Math.floor(game.time * 14), [outer, inner] = h.classId === "striker" ? [BLUE, GOLD] : [VIOLET, ROSE];
  if (left < 1 && Math.floor(game.time * 10) % 2) return;
  ctx.save();
  ctx.translate(Math.round(h.x - game.camX), Math.round(h.z - h.h));
  ctx.globalAlpha = 0.8;
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * 9 - 3, base = [-2, -14, -34, -46, -34, -14, -2][i], tall = 36 + noise(seed + i * 3) * 9;
    for (const [col, m] of [[outer[0], 1], [inner[0], 0.8], [inner[1], 0.5]]) {
      ctx.fillStyle = col;
      for (let y = 0; y < tall * m; y += 2) block(x + Math.sin(game.time * 11 + i * 2 + y * 0.2) * y * 0.12, base - y, 14 * m * (1 - y / (tall * m)) + 1, 2);
    }
  }
  const a = game.time * 7;
  for (const turn of [0, Math.PI]) ring(0, 0, 22, 7, 2, { pal: inner, from: a + turn, to: a + turn + 1.6 });
  ctx.restore();
}

// Now and then the front revolver is spun around the finger
export function renderGunTwirl(h) {
  const t = (game.time % 3.6) / 0.55;
  if (t >= 1) return;
  ctx.save();
  ctx.translate(Math.round(h.x - game.camX), Math.round(h.z));
  if (h.facing < 0) ctx.scale(-1, 1);
  for (const turn of [0, Math.PI]) ring(24, -48, 11, 11, 3, { pal: ["", "#8d93a8", "#f2f5ff"], from: t * 19 + turn, to: t * 19 + turn + 1.7 });
  ctx.restore();
}
