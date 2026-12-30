// How the witch's magic looks: 4-frame hand-painted elemental/astral VFX + crisp sigils & stardust.
// 100% deterministic (never calls Math.random, which decides crits).
import { CLASSES } from "./data/classes.js";
import { block, bolt, noise, ring } from "./pixels.js";
import { heroFrame, onSprite } from "./render.js";
import { ctx, radialGrad } from "./screen.js";
import { game } from "./state.js";
import { drawVfx } from "./vfx.js";

// Dark edge, body, light, core
const STAR = ["#1e468a", "#52d1ff", "#c4f4ff", "#ffffff"], VIOLET = ["#3b166e", "#a45cff", "#e2b8ff", "#ffffff"];
const ICE = ["#23609e", "#7fdcff", "#d9f6ff", "#ffffff"], FIRE = ["#7a1610", "#ff5424", "#ffc247", "#fff7cc"];
const GOLD = ["#8a5410", "#ffd347", "#fff5b8", "#ffffff"], VOID = ["#16062e", "#7a2ce0", "#d08bff", "#ffffff"];
const BLOOD = ["#5a0a1c", "#ff2e4c", "#ff9aa8", "#fff0f0"], THORN = ["#1c4424", "#4fae5a", "#b8f0a4", "#f4ffe8"];
const PALETTES = { star: STAR, fire: FIRE, void: VOID, blood: BLOOD }; // for effects told their colour by the game data

function line(x0, y0, x1, y1, w, col) {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 2));
  ctx.fillStyle = col;
  for (let i = 0; i <= n; i++) block(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, w);
}

function star(cx, cy, r, pal = STAR) {
  if (r < 0.8) return;
  ctx.fillStyle = pal[1];
  block(cx, cy, r * 2.2, Math.max(1, r * 0.5));
  block(cx, cy, Math.max(1, r * 0.5), r * 2.2);
  ctx.fillStyle = pal[3];
  block(cx, cy, r * 1.1, Math.max(1, r * 0.35));
  block(cx, cy, Math.max(1, r * 0.35), r * 1.1);
}

function disc(cx, cy, r, pal, layers = [1.2, 0.95, 0.65, 0.35]) {
  layers.forEach((m, i) => {
    const rr = r * m;
    ctx.fillStyle = pal[i];
    for (let dy = -Math.floor(rr); dy <= rr; dy += 2) block(cx, cy + dy, 2 * Math.sqrt(Math.max(0, rr * rr - dy * dy)), 2);
  });
}

// Moon with its belly forward, like the one on the staff
function crescent(cx, cy, r, pal) {
  for (const [col, m] of [[pal[1], 1], [pal[3], 0.62]]) {
    const rr = r * m;
    ctx.fillStyle = col;
    for (let dy = -Math.floor(rr); dy <= rr; dy++) {
      const front = Math.sqrt(Math.max(0, rr * rr - dy * dy));
      const back = Math.max(-front, -rr * 0.6 + Math.sqrt(Math.max(0, (rr * 1.02) ** 2 - dy * dy)));
      if (front > back) ctx.fillRect(Math.round(cx + back), Math.round(cy + dy), Math.max(1, Math.round(front - back)), 1);
    }
  }
}

function crystal(x, base, h, w, lean = 0, pal = ICE) {
  for (let y = 0; y < h; y += 2) {
    const k = y / h, ww = Math.max(1, w * (k < 0.25 ? 0.75 + k : 1.33 * (1 - k))), cx = x + lean * k;
    ctx.fillStyle = pal[0]; block(cx, base - y, ww + 2, 2);
    ctx.fillStyle = pal[1]; block(cx, base - y, ww, 2);
    if (ww > 3) { ctx.fillStyle = pal[2]; block(cx - ww * 0.18, base - y, ww * 0.45, 2); }
    if (ww > 6) { ctx.fillStyle = pal[3]; block(cx - ww * 0.25, base - y, 1, 2); }
  }
}

// Six-pointed star in a double ring, lying on the floor and slowly turning
function sigil(t, pal, r = 34) {
  const rr = r * Math.min(1, 0.4 + t * 5), turn = t * 1.6, gone = Math.max(0, t - 0.55) * 1.8;
  ring(0, 0, rr, rr * 0.34, 2, { pal, gone });
  ring(0, 0, rr * 0.78, rr * 0.265, 1, { pal, gone });
  if (gone > 0.5) return;
  for (const start of [0, Math.PI]) {
    const p = [0, 1, 2].map((i) => { const a = turn + start + i * Math.PI * 2 / 3; return [Math.cos(a) * rr * 0.78, Math.sin(a) * rr * 0.265]; });
    for (let i = 0; i < 3; i++) line(...p[i], ...p[(i + 1) % 3], 1, pal[1]);
  }
  for (let i = 0; i < 4; i++) { const a = -turn * 2 + i * Math.PI / 2; star(Math.cos(a) * rr, Math.sin(a) * rr * 0.34 - t * 10, 3, pal); }
}

function flameColumn(tall, wide, seed) {
  for (const [col, m] of [[FIRE[0], 1], [FIRE[1], 0.78], [FIRE[2], 0.48], [FIRE[3], 0.22]]) {
    ctx.fillStyle = col;
    for (let y = 0; y < tall * (0.7 + m * 0.3); y += 3) {
      const k = y / tall, sway = Math.sin(seed * 1.3 + y * 0.12) * 4 * k;
      block(sway, -y, wide * m * (1 - k * k) * (0.85 + noise(seed * 3 + y) * 0.2), 3);
    }
  }
}

// [ahead, up] of the staff's moon on the sprite shown right now
const staffTip = (h) => CLASSES[h.classId].look.staff[heroFrame(h)] || CLASSES[h.classId].look.staff.idle0;
export const staffHeight = (h) => onSprite(h, staffTip(h))[1] + h.h;

const DRAW = {
  // Rings of the element opening at the moon of the staff
  castFlash: (t, seed, sl) => {
    const [x, up] = onSprite(sl.owner, staffTip(sl.owner));
    ring(x, -up, 4 + t * 13, 6 + t * 15, 2 * (1 - t) + 1, { pal: VIOLET, gone: t * 0.7 });
    star(x, -up, (10 + t * 6) * (1 - t * 0.7), STAR);
    for (let i = 0; i < 5; i++) { const a = i * 1.257 + seed; star(x + Math.cos(a) * t * 22, -up + Math.sin(a) * t * 22, 3 * (1 - t), GOLD); }
  },

  iceSpikes: (t) => {
    const fade = t < 0.74 ? 1 : Math.max(0, 1 - (t - 0.74) / 0.26);
    if (!drawVfx("ice_spikes", 0, 8, { t, sx: 0.92, sy: 0.96, alpha: fade, bloom: 0.45 })) {
      const grow = t < 0.18 ? t / 0.18 : 1 - Math.max(0, t - 0.7) * 1.6;
      for (const [x, tall, wide, lean] of [[-27, 24, 9, -9], [27, 26, 9, 10], [-13, 44, 12, -5], [15, 48, 12, 6], [1, 68, 15, 1]]) crystal(x, 2, tall * grow, wide, lean);
    }
    ring(0, 0, 26 + t * 22, 9 + t * 7, 2.4 * fade + 0.4, { pal: ICE, gone: t * 0.78 });
    for (let i = 0; i < 4; i++) star(noise(i + 3) * 34, -14 - (noise(i * 5) + 1) * 24 - t * 16, 3.5 * fade, ICE);
  },

  // Frost races outwards along the floor with 4-frame hand-painted glacier crystal clusters!
  frostRing: (t) => {
    const out = 1 - (1 - t) ** 3, rx = 18 + out * 88, ry = rx * 0.36;
    const fade = t < 0.76 ? 1 : Math.max(0, 1 - (t - 0.76) / 0.24);
    for (const [m, w, pal] of [[1, 4, ICE], [0.8, 2.5, STAR], [0.55, 1.5, VIOLET]]) ring(0, 0, rx * m, ry * m, w * (1 - t) + 1, { pal, gone: t * 0.7 });
    const drew = drawVfx("ice_spikes", -rx * 0.62, 6, { t, sx: 0.64, sy: 0.68, alpha: fade * 0.92, bloom: 0.4 })
      && drawVfx("ice_spikes", rx * 0.62, 6, { t, sx: -0.64, sy: 0.68, alpha: fade * 0.92, bloom: 0.4 })
      && drawVfx("ice_spikes", 0, 10, { t, sx: 0.78, sy: 0.80, alpha: fade * 0.95, bloom: 0.45 });
    if (!drew) {
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2, tall = (20 + noise(i) * 8) * (1 - t * 0.75);
        crystal(Math.cos(a) * rx * 0.94, Math.sin(a) * ry * 0.94, tall, 7, Math.cos(a) * 9);
      }
    }
    for (let i = 0; i < 6; i++) star(noise(i * 3) * rx, -20 - (noise(i * 7) + 1) * 18, 3.2 * (1 - t), ICE);
  },

  firePillar: (t, seed) => {
    const fade = t < 0.74 ? 1 : Math.max(0, 1 - (t - 0.74) / 0.26);
    if (!drawVfx("arcane_fire", 0, 8, { t, sx: 0.92, sy: 0.96, alpha: fade, bloom: 0.56 })) {
      const rise = Math.min(1, 0.3 + t * 7), left = 1 - Math.max(0, t - 0.45) * 1.6;
      flameColumn(112 * rise * left, 40 * left, seed);
    }
    ring(0, 0, 22 + t * 28, 8 + t * 10, 3 * (1 - t) + 0.5, { pal: FIRE, gone: t * 0.75 });
  },

  // Vines bend up around the prey and close above it
  thornCage: (t) => {
    const grow = Math.min(1, t * 6);
    ring(0, 0, 40, 14, 2, { pal: THORN, gone: t * 0.5 });
    for (let v = 0; v < 7; v++) {
      const a = (v / 7) * Math.PI * 2 + 0.3, bx = Math.cos(a) * 36, by = Math.sin(a) * 12;
      const at = (s) => [bx * (1 - s ** 3 * 0.95) + Math.sin(s * 11 + v * 2) * 4, by * (1 - s) - s * 66];
      // Outline first in one go, or every step would cut the vine into beads
      for (const [col, more, dx] of [[THORN[0], 2, 0], [THORN[1], 0, 0], [THORN[2], -3, -1]]) {
        ctx.fillStyle = col;
        for (let s = 0; s <= grow; s += 0.02) { const [x, y] = at(s); block(x + dx, y, Math.max(1, 5 - s * 3 + more)); }
      }
      for (let i = 1; i < 7 * grow; i++) {
        const [x, y] = at(i / 7), side = i % 2 ? 1 : -1;
        block(x + side * 4, y - 1, 4, 2); block(x + side * 6, y - 2, 2, 2);
      }
    }
  },

  starBeam: (t, seed, sl) => {
    const [x0, up] = onSprite(sl.owner, staffTip(sl.owner)), w = 15 * Math.min(1, t * 8) * (1 - Math.max(0, t - 0.75) * 3.6);
    const y = (x) => -up + (up - 36) * Math.min(1, x / 110); // aimed at a goblin's chest
    for (const [pal, m] of [[STAR[0], 1.25], [STAR[1], 0.95], [STAR[2], 0.6], [STAR[3], 0.32]]) {
      ctx.fillStyle = pal;
      for (let x = 0; x < 268; x += 4) block(x0 + x, y(x), 4, Math.max(1, w * m * (0.85 + noise(seed + x) * 0.18) * Math.min(1, (268 - x) / 30)));
    }
    for (const side of [0, Math.PI]) for (let x = 6; x < 262; x += 4) {
      ctx.fillStyle = side ? GOLD[1] : VIOLET[1];
      block(x0 + x, y(x) + Math.sin(x * 0.07 - t * 26 + side) * (w * 0.75 + 3), 3);
    }
    ring(x0, -up, 7, 14, 2, { pal: VIOLET }); star(x0, -up, 13 + noise(seed) * 3, GOLD);
    star(x0 + 264, y(264), 9 + noise(seed + 2) * 3, STAR);
  },

  // Leaves as stars, arrives as stars; a dotted constellation joins the two places
  blinkFlash: (t, seed, sl) => {
    const dx = (sl.owner.x - sl.x) * sl.facing, dz = sl.owner.z - sl.z, left = 1 - t;
    ring(0, 0, 10 + t * 20, 4 + t * 7, 2, { pal: VIOLET, gone: t * 0.8 });
    for (let i = 0; i < 10; i++) star(noise(i * 2.3) * 17 * (1 + t * 0.4), -8 - i * 6 - t * 26, 5 * left, i % 3 ? STAR : GOLD);
    for (let i = 1; i < 7; i++) star(dx * i / 7, dz * i / 7 - 34 + noise(i * 9) * 9, (i % 2 ? 4 : 2.5) * left, i % 2 ? STAR : VIOLET);
    crescent(0, -36, 15 * left, STAR);
  },

  // World space: from the staff through every enemy it jumped to
  chainArc: (t, seed, sl) => {
    const pts = sl.pts, pal = PALETTES[sl.pal];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], x0 = a.x - game.camX, y0 = a.z - a.h, x1 = b.x - game.camX, y1 = b.z - b.h;
      if (pal) for (const k of [0, 1]) bolt(x0, y0, x1, y1, { pal, amp: 5, w: 4 * (1 - t) + 1, seed: k + i * 11 }); // no `seed`: blood flows, it does not flicker
      else {
        bolt(x0, y0, x1, y1, { pal: VIOLET, amp: 15, w: 2, seed: seed + 40 + i * 7 });
        bolt(x0, y0, x1, y1, { pal: i % 2 ? GOLD : STAR, amp: 9, w: 7 * (1 - t) + 2, seed: seed + i * 11 });
      }
      star(x1, y1, 11 * (1 - t * 0.5), pal || GOLD);
      ring(x1, b.z, 14 + t * 10, 5 + t * 4, 2, { pal: pal || STAR, gone: t });
    }
  },

  nova: (t, seed, sl) => {
    const pal = PALETTES[sl.pal], r = 16 + (1 - (1 - t) ** 2) * 52;
    const fade = Math.min(1, (1 - t) * 2.2);
    ring(0, 14, r, r * 0.36, 4.2 * (1 - t) + 0.6, { pal, gone: t * 0.75 });
    const vfxName = sl.pal === "fire" ? "gun_blast" : sl.pal === "void" ? "void_singularity" : "meteor_blast";
    const drew = drawVfx(vfxName, 0, vfxName === "meteor_blast" ? 18 : 0, {
      t,
      sx: vfxName === "meteor_blast" ? 0.68 : 0.92 + 0.18 * t,
      sy: vfxName === "meteor_blast" ? 0.68 : 0.92 + 0.18 * t,
      alpha: fade, bloom: 0.56,
    });
    if (!drew) {
      if (t < 0.22) disc(0, 0, 24 * (1 - t * 2.5), pal);
      if (t < 0.6) ring(0, 0, 14 + t * 46, 14 + t * 38, 4 * (1 - t), { pal, gone: t });
    }
    for (let i = 0; i < 7; i++) { const a = i * 0.897 + 0.2; star(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.6, 6 * (1 - t), i % 2 ? pal : GOLD); }
  },

  meteorAura: (t, seed) => {
    sigil(Math.min(0.5, t), VIOLET, 62);
    sigil(Math.min(0.5, t * 0.8), GOLD, 38);
    for (let i = 0; i < 9; i++) { const k = (t * 1.8 + i / 9) % 1; star(noise(i * 3) * 46, -k * 96, 4 * (1 - k), i % 2 ? GOLD : STAR); }
    if (seed % 2 === 0) star(0, -84, 10 * (1 - t * 0.4), GOLD);
  },

  sigilStar: (t) => sigil(t, STAR), sigilIce: (t) => sigil(t, ICE), sigilFire: (t) => sigil(t, FIRE), sigilBolt: (t) => sigil(t, GOLD),
  sigilVoid: (t) => sigil(t, VOID), sigilBlood: (t) => sigil(t, BLOOD), sigilThorn: (t) => sigil(t, THORN),
};

const PLANTED = new Set(["iceSpikes", "frostRing", "firePillar", "thornCage", "blinkFlash", "nova"]); // stay where they were cast
export const isArcane = (kind) => Object.hasOwn(DRAW, kind);
export const isUnderfoot = (kind) => kind.startsWith("sigil") || kind === "meteorAura"; // drawn under the actors

export function renderArcane(sl) {
  const t = 1 - sl.life / sl.maxLife, seed = Math.floor(sl.life * 28);
  ctx.save();
  ctx.globalAlpha = Math.min(1, (1 - t) * 2.6);
  if (sl.kind !== "chainArc") {
    const from = PLANTED.has(sl.kind) ? sl : sl.owner;
    ctx.translate(Math.round(from.x - game.camX), Math.round(from.z - from.h));
    if (sl.facing < 0) ctx.scale(-1, 1);
  }
  DRAW[sl.kind](t, seed, sl);
  ctx.restore();
}

// `rise` bends it when the projectile is changing lanes
function tail(n, gap, w, pal, seed, rise = 0) {
  for (let i = n; i >= 1; i--) {
    ctx.fillStyle = pal[i < n * 0.4 ? 2 : i < n * 0.7 ? 1 : 0];
    block(-i * gap, noise(seed + i) * 1.5 + rise * i, w * (1 - i / (n + 1)) + 1);
  }
}

// Origin is the middle of the projectile; for the ones standing on the floor (`up` 0) it is the floor
const ORBS = {
  arcaneBolt: (p, seed) => { tail(8, 4, 7, STAR, seed); crescent(0, 0, 9, STAR); star(3, 0, 5, STAR); if (seed % 3 === 0) star(-18, noise(seed) * 6, 3, VIOLET); },
  starOrb: (p, seed) => {
    tail(10, 5, 11, GOLD, seed); disc(0, 0, 9, GOLD); star(0, 0, 13 + noise(seed) * 2, GOLD);
    for (const turn of [0, Math.PI]) star(Math.cos(p.age * 13 + turn) * 15, Math.sin(p.age * 13 + turn) * 9, 4, VIOLET);
  },
  starMissile: (p, seed) => {
    const odd = p.hue % 2;
    tail(11, 4, 5, odd ? VIOLET : STAR, seed, p.vz * -0.016); star(0, 0, 7, odd ? VIOLET : GOLD);
  },
  soulBolt: (p, seed) => { tail(7, 4, 7, ICE, seed); disc(0, 0, 6, ICE); star(0, 0, 7, ICE); },
  fireball: (p, seed) => {
    for (let i = 7; i >= 1; i--) {
      ctx.fillStyle = FIRE[i < 3 ? 2 : i < 5 ? 1 : 0];
      block(-i * 6, noise(seed + i) * 4, 19 * (1 - i / 8), 15 * (1 - i / 8));
    }
    disc(0, 0, 13, FIRE);
    ring(0, 0, 17, 17, 2, { pal: FIRE, from: p.age * 14, to: p.age * 14 + 2.2 }); ring(0, 0, 17, 17, 2, { pal: GOLD, from: p.age * 14 + 3.1, to: p.age * 14 + 5.2 });
  },
  thunderLance: (p, seed) => {
    bolt(-92, 0, 18, 0, { pal: VIOLET, amp: 11, w: 3, seed: seed + 9 });
    bolt(-74, 0, 22, 0, { pal: GOLD, amp: 4, w: 7, seed });
    for (let i = 0; i < 18; i++) { ctx.fillStyle = i < 5 ? GOLD[3] : GOLD[1]; block(34 - i, 0, 1, i * 0.9); } // spearhead
    star(22, 0, 11, GOLD);
  },
  twinStar: (p, seed) => {
    const pal = p.opts.phase > 0 ? VIOLET : GOLD;
    tail(9, 5, 11, pal, seed, p.vz * -0.02); disc(0, 0, 9, pal); ring(0, 0, 16, 6, 2, { pal: p.opts.phase > 0 ? STAR : FIRE }); star(0, 0, 12, pal);
  },
  fireTornado: (p, seed) => {
    ring(0, 0, 28, 10, 2.5, { pal: FIRE, from: p.age * 12, to: p.age * 12 + 4 });
    if (!drawVfx("arcane_fire", 0, 8, { t: p.age * 2.4, loop: true, sx: 0.82, sy: 0.86, alpha: 0.94, bloom: 0.52 })) {
      for (const [col, m] of [[FIRE[0], 1.15], [FIRE[1], 0.9], [FIRE[2], 0.5], [FIRE[3], 0.2]]) {
        ctx.fillStyle = col;
        for (let y = 0; y < 90; y += 3) block(Math.sin(p.age * 13 + y * 0.09) * (2 + y * 0.08), -y, (13 + y * 0.42 + noise(seed + y) * 5) * m, 3);
      }
    }
  },
  blizzard: (p) => {
    ring(0, 0, 62, 22, 2, { pal: ICE }); ring(0, 0, 50, 17, 2, { pal: STAR, from: p.age * 3, to: p.age * 3 + 4 });
    const grow = Math.min(1, p.age * 4);
    for (const [x, y, tall] of [[-44, 4, 20], [-20, -9, 16], [8, 9, 24], [30, -7, 18], [48, 5, 15]]) crystal(x, y, tall * grow, 8, x * 0.12);
    ctx.fillStyle = "rgba(190, 232, 255, 0.13)";
    for (let y = 0; y < 104; y += 4) block(Math.sin(p.age * 5 + y * 0.06) * 5, -y, 92 + y * 0.25, 4);
    for (let i = 0; i < 90; i++) { // wind-blown snow
      const k = (p.age * (1.3 + (i % 4) * 0.25) + i * 0.137) % 1, x = noise(i * 3.7) * 56 + (k - 0.5) * 34, y = noise(i * 9.1) * 16 - (1 - k) * 98;
      ctx.fillStyle = ICE[1 + i % 3]; block(x, y, 2, 2); block(x - 2, y - 3, 1, 4);
      if (i % 9 === 0) star(x, y, 4, ICE);
    }
    for (const [y, w] of [[-18, 52], [-40, 56], [-62, 60], [-86, 56]]) ring(0, y, w, w * 0.2, 2, { pal: ICE, from: p.age * 7 + y, to: p.age * 7 + y + 2.2 });
  },
  singularity: (p, seed) => {
    const grow = Math.min(1, p.age * 5) * (p.left < 0.18 ? p.left / 0.18 : 1);
    ring(0, 0, 70 * grow, 24 * grow, 2, { pal: VOID, from: -p.age * 5, to: -p.age * 5 + 4.6 });
    if (!drawVfx("void_singularity", 0, -38, {
      t: p.age * 2.4, loop: true,
      sx: grow * 0.96, sy: grow * 0.96,
      rot: -p.age * 1.5,
      alpha: 0.96, bloom: 0.55,
    })) {
      for (let i = 0; i < 26; i++) {
        const k = (p.age * 1.5 + i * 0.171) % 1, a = i * 2.4 + k * 5, r = (1 - k) * 74;
        ctx.fillStyle = VOID[1 + i % 3]; block(Math.cos(a) * r, -38 + Math.sin(a) * r * 0.42, 1 + (1 - k) * 4, 2);
      }
      disc(0, -38, 21 * grow, [VOID[1], VOID[2], VOID[0], "#04010a"], [1.22, 1.08, 0.98, 0.86]);
    }
    star(noise(seed) * 26, -38 + noise(seed + 4) * 12, 4, GOLD);
  },
  // Drawn in two halves so the stars pass behind and in front of the witch
  starOrbit: (p, seed, front) => {
    const fade = Math.min(1, p.left * 2);
    if (!front) ring(0, 0, 50, 17, 1, { pal: VIOLET, from: p.age * 2, to: p.age * 2 + 5 });
    for (let i = 0; i < 5; i++) for (let k = 5; k >= 0; k--) {
      const a = p.age * 6 + i * 1.2566 - k * 0.12;
      if (Math.sin(a) > 0 !== front) continue;
      const x = Math.cos(a) * 48, y = -32 + Math.sin(a) * 15;
      if (k) { ctx.fillStyle = (i % 2 ? GOLD : STAR)[1]; block(x, y, 5 - k * 0.8); } else star(x, y, 8 * fade, i % 2 ? GOLD : STAR);
    }
  },
  starMine: (p, seed) => {
    const k = Math.min(1, p.age / 0.4);
    sigil(Math.min(0.4, k * 0.4), VIOLET, 40);
    for (let i = 0; i < 8; i++) { const a = i * 0.785 + k * 4, r = 44 * (1 - k); star(Math.cos(a) * r, -30 + Math.sin(a) * r * 0.7, 4, i % 2 ? STAR : VIOLET); }
    disc(0, -30, 4 + k * 9, VIOLET); star(0, -30, 9 + k * 9 + noise(seed) * 2, GOLD);
  },
};

export function renderArcaneOrb(p, x, y, front = false) {
  ctx.save();
  ctx.translate(x, y);
  if (p.dir < 0) ctx.scale(-1, 1);
  ctx.globalAlpha = Math.min(1, p.standing ? p.left * 6 : p.left / 35);
  ORBS[p.kind](p, Math.floor(p.age * 24), front);
  ctx.restore();
}

// In flight: two ribbons of stardust wind behind the broom; a sprint stretches them into a comet with a bow wave
export function renderBroomTrail(h) {
  const fast = h.sprinting || h.state !== "run";
  ctx.save();
  ctx.translate(Math.round(h.x - game.camX), Math.round(h.z - h.h));
  if (h.facing < 0) ctx.scale(-1, 1);
  if (h.h <= 0) { // the draught on the floor below
    const k = (game.time * 3) % 1;
    ctx.globalAlpha = 0.5 * (1 - k);
    ring(-8 - k * 26, 0, 10 + k * 14, 3 + k * 4, 1, { pal: STAR });
    ctx.globalAlpha = 1;
  }
  const len = fast ? 104 : 52;
  for (const [pal, phase, thick] of [[VIOLET, Math.PI, 6], [STAR, 0, 5], ...(fast ? [[GOLD, Math.PI / 2, 3]] : [])]) {
    for (let i = 0; i < len; i += 2) {
      const k = i / len;
      ctx.globalAlpha = 0.85 * (1 - k);
      ctx.fillStyle = pal[k < 0.25 ? 2 : k < 0.65 ? 1 : 0];
      block(-26 - i, -24 + Math.sin(game.time * 15 - i * 0.11 + phase) * (2 + k * 8), 3, thick * (1 - k) + 1);
    }
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < (fast ? 8 : 4); i++) {
    const k = (game.time * 1.7 + i * 0.29) % 1;
    star(-26 - k * len, -24 + noise(i * 5) * 12 + k * 8, 4.5 * (1 - k), [GOLD, STAR, VIOLET][i % 3]);
  }
  if (fast) {
    ctx.globalAlpha = 0.7;
    ring(18, -44, 30, 25, 2, { pal: STAR, from: -0.95, to: 0.95 });
    ring(14, -44, 38, 32, 1, { pal: VIOLET, from: -0.7, to: 0.7 });
  }
  ctx.restore();
}

// Standing: the staff's moon glimmers, and while mana flows back motes climb from the floor into it
export function renderStaffGlow(h) {
  const [x, up] = staffTip(h);
  ctx.save();
  ctx.translate(Math.round(h.x - game.camX), Math.round(h.z - h.h));
  if (h.facing < 0) ctx.scale(-1, 1);
  star(x + 4, -up - 3, 2.5 + Math.sin(game.time * 4) * 1.5, STAR);
  if (h.mp < h.maxMp) {
    ring(0, 0, 25, 8, 1, { pal: STAR, from: game.time * 2, to: game.time * 2 + 4.4 });
    for (let i = 0; i < 6; i++) {
      const k = (game.time * 0.8 + i / 6) % 1, a = i * 2.1 + k * 3;
      star(Math.cos(a) * 27 * (1 - k) + x * k, -up * k + Math.sin(a) * 6 * (1 - k), 1.5 + k * 2, i % 2 ? STAR : VIOLET);
    }
  }
  ctx.restore();
}

// Between leaving and arriving there is only a streak of starlight
export function renderBlinkMote(h) {
  ctx.save();
  ctx.translate(Math.round(h.x - game.camX), Math.round(h.z - 34));
  if (h.dodge.vx < 0) ctx.scale(-1, 1);
  tail(14, 4, 7, STAR, Math.floor(game.time * 24)); star(0, 0, 10, STAR); star(0, 0, 5, GOLD);
  ctx.restore();
}

export function renderWard(h) {
  if (h.buffs.ward < 0.8 && Math.floor(game.time * 12) % 2) return;
  ctx.save();
  ctx.translate(Math.round(h.x - game.camX), Math.round(h.z - h.h));
  ctx.globalAlpha = 0.16; ctx.fillStyle = STAR[1];
  ctx.beginPath(); ctx.ellipse(0, -38, 38, 46, 0, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 0.85;
  ring(0, -38, 38, 46, 2, { pal: STAR });
  for (const turn of [0, 2.1, 4.2]) ring(0, -38, 34, 42, 2, { pal: GOLD, from: game.time * 2.4 + turn, to: game.time * 2.4 + turn + 0.5 });
  for (let i = 0; i < 4; i++) { const a = -game.time * 1.7 + i * 1.571; star(Math.cos(a) * 38, -38 + Math.sin(a) * 46, 5, i % 2 ? GOLD : STAR); }
  ctx.restore();
}

// Ice up to the hips of a frozen enemy; `wide` and `tall` are its sprite's
export function renderFrozen(x, y, wide, tall) {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = 0.85;
  for (const [k, m, lean] of [[-0.36, 0.4, -6], [0.36, 0.44, 6], [-0.12, 0.62, -2], [0.16, 0.56, 3]]) crystal(k * wide, 3, tall * m, wide * 0.24, lean);
  star(noise(Math.floor(game.time * 5)) * wide * 0.4, -tall * 0.5, 4, ICE);
  ctx.restore();
}

// The awakening's meteor: a mark on the floor, a burning star falling into it, then the blast
export function renderMeteor(p, x, y) {
  ctx.save();
  if (p.delay > 0) {
    ctx.save(); ctx.translate(x, y); sigil(0.3, VIOLET, 26); ctx.restore();
    const lead = Math.min(1, p.delay / 0.32), mx = x - 95 * lead, my = y - 230 * lead, seed = Math.floor(game.time * 24);
    for (const [pal, wide] of [[VIOLET, 30], [FIRE, 20]]) for (let i = 40; i >= 1; i--) {
      ctx.fillStyle = pal[i < 12 ? 2 : i < 26 ? 1 : 0];
      block(mx - i * 1.7, my - i * 4, wide * (1 - i / 41) + noise(seed + i) * 2, 5);
    }
    disc(mx, my, 14, FIRE); star(mx, my, 9, GOLD);
  } else {
    const t = p.age / p.dur, left = 1 - t, seed = Math.floor(p.age * 24) + Math.round(p.x);
    const fade = Math.min(1, left * 2.2);
    ctx.translate(x, y);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.48 * fade;
    ctx.fillStyle = radialGrad(0, 0, 6, 0, 0, 78, [
      [0, "#ffd347"], [0.45, "rgba(164, 92, 255, 0.45)"], [1, "rgba(0,0,0,0)"],
    ], "#a45cff");
    ctx.beginPath(); ctx.ellipse(0, 0, 78, 28, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    if (!drawVfx("meteor_blast", 0, 10, { t, sx: 1.05, sy: 1.08, alpha: fade, bloom: 0.65 })) {
      ctx.globalAlpha = Math.min(1, left * 1.9);
      flameColumn(Math.min(1, 0.4 + t * 6) * 128 * left, 44 * left + 6, seed);
    }
    ring(0, 0, 18 + t * 52, 7 + t * 18, 4 * left + 0.6, { pal: FIRE, gone: t * 0.78 });
    for (let i = 0; i < 6; i++) { const a = -0.3 - i * 0.48, r = 18 + t * 76; star(Math.cos(a) * r, Math.sin(a) * r * 0.8, 5.5 * left, i % 2 ? GOLD : VIOLET); }
  }
  ctx.restore();
}
