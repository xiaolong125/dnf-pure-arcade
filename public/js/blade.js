// Crimson blood-flame visuals for the Swordsman (赤鬼刃客): sprint flame trail,
// idle greatsword embers, and crimson roll-step flare. Deterministic (no Math.random).
import { EMBER, block, bolt, noise, ring } from "./pixels.js";
import { ctx } from "./screen.js";
import { game } from "./state.js";

const CRIMSON = ["#5c081a", "#e62646", "#ff96a8", "#fff3e0"];

const DRAW = {
  // Crimson blood-flame streak left behind on dodge roll / backstep
  bloodStep: (t, seed, sl) => {
    const dx = (sl.x - sl.owner.x) * sl.facing, dz = sl.z - sl.owner.z;
    bolt(0, -24, dx, dz - 20, { pal: CRIMSON, amp: 6, w: 6 * (1 - t) + 1, seed });
    ring(dx, dz, 10 + t * 18, 4 + t * 6, 2, { pal: EMBER, gone: t * 0.8 });
  },
};

export const isBlade = (kind) => Object.hasOwn(DRAW, kind);

export function renderBlade(sl) {
  const t = 1 - sl.life / sl.maxLife;
  const seed = Math.floor(sl.life * 26);
  ctx.save();
  ctx.translate(Math.round(sl.owner.x - game.camX), Math.round(sl.owner.z - sl.owner.h));
  if (sl.facing < 0) ctx.scale(-1, 1);
  ctx.globalAlpha = Math.min(1, (1 - t) * 2.2);
  DRAW[sl.kind](t, seed, sl);
  ctx.restore();
}

// Blazing crimson-ember wisps trailing off the greatsword while sprinting
export function renderBladeTrail(h) {
  const seed = Math.floor(game.time * 24);
  ctx.save();
  ctx.translate(Math.round(h.x - game.camX), Math.round(h.z - h.h));
  if (h.facing < 0) ctx.scale(-1, 1);
  for (let i = 0; i < 3; i++) {
    const y = -12 - i * 16 + noise(seed + i * 5) * 4;
    const len = 24 + (noise(seed + i * 11) + 1) * 12;
    bolt(-8, y, -8 - len, y + noise(seed + i * 3) * 5, { pal: i === 1 ? EMBER : CRIMSON, amp: 3, w: 3, seed: seed + i });
  }
  ctx.restore();
}

// Subtle rising blood-flame embers from the greatsword while standing idle
export function renderBladeIdle(h) {
  const t = game.time;
  ctx.save();
  ctx.translate(Math.round(h.x - game.camX), Math.round(h.z - h.h));
  if (h.facing < 0) ctx.scale(-1, 1);
  for (let i = 0; i < 3; i++) {
    const phase = (t * 1.15 + i * 0.34) % 1;
    const ex = -12 + i * 7 + Math.sin(t * 4 + i * 2) * 3;
    const ey = -48 - phase * 22;
    ctx.globalAlpha = Math.sin(phase * Math.PI) * 0.75;
    ctx.fillStyle = i === 1 ? EMBER[2] : CRIMSON[1];
    block(ex, ey, phase < 0.5 ? 2 : 1);
  }
  ctx.restore();
}
