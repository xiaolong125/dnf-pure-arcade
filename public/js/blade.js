// Authentic AAA Hand-Painted DNF Berserker (狂战士 · 狱血魔神) VFX Renderer.
// Renders custom hand-painted HD RGBA sprites (IMG.vfx.*) with smooth dynamic scale/rotation/bloom.
// 100% deterministic (zero Math.random) so combat RNG & replay determinism stay intact.
import { IMG } from "./assets.js";
import { EMBER, block, bolt, noise, ring } from "./pixels.js";
import { ctx, radialGrad, setSmooth } from "./screen.js";
import { game } from "./state.js";

const CRIMSON = ["#4a0616", "#d9163a", "#ff7a92", "#fff2e6"];
const MAGMA = ["#38040e", "#ff1e3c", "#ff7a45", "#fff4cc"];

// Helper: draw an HD hand-painted VFX sprite with transform, opacity, and optional additive bloom pass
function drawVfx(name, x, y, { sx = 1, sy = 1, rot = 0, alpha = 1, bloom = 0.45, additiveOnly = false } = {}) {
  const sp = IMG.vfx?.[name];
  if (!sp?.img || alpha <= 0.01) return false;
  ctx.save();
  setSmooth(true);
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
  if (!additiveOnly) {
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.drawImage(sp.img, -sp.ax, -sp.ay, sp.w, sp.h);
  }
  if (bloom > 0 || additiveOnly) {
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = Math.min(1, alpha * (additiveOnly ? 1 : bloom));
    ctx.drawImage(sp.img, -sp.ax, -sp.ay, sp.w, sp.h);
  }
  ctx.restore();
  return true;
}

// Flying giant hand-painted Crimson Gore Cross wave projectile (launched by 十字斩!)
export function renderBloodCrossWave(p) {
  const sx = Math.round(p.x - game.camX);
  const sy = Math.round(p.z - 34);
  const fade = Math.min(1, p.left / 55);
  const pulse = 0.92 + 0.10 * Math.sin(p.age * 28);
  ctx.save();
  ctx.translate(sx, sy);
  if (p.dir < 0) ctx.scale(-1, 1);
  // Subtle crimson air-bloom trail behind the flying cross
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = 0.36 * fade;
  ctx.fillStyle = radialGrad(-10, 0, 2, -10, 0, 42, [
    [0, "#ff2244"], [0.55, "rgba(180, 10, 38, 0.4)"], [1, "rgba(0,0,0,0)"],
  ], "#ff2244");
  ctx.beginPath(); ctx.arc(-10, 0, 42, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // Upright/tilted hand-painted DNF Gore Cross blade flying forward!
  drawVfx("gore_cross", 0, 0, {
    sx: 0.78 * pulse, sy: 0.84 * pulse,
    rot: Math.PI * 0.25 + Math.sin(p.age * 16) * 0.06,
    alpha: fade, bloom: 0.65,
  });
  ctx.restore();
}

const DRAW = {
  // Crimson blood-flame streak left behind on Backstep (后跳)
  bloodStep: (t, seed, sl) => {
    const dx = (sl.x - sl.owner.x) * sl.facing, dz = sl.z - sl.owner.z;
    bolt(0, -24, dx, dz - 20, { pal: CRIMSON, amp: 6, w: 6 * (1 - t) + 1, seed });
    ring(dx, dz, 10 + t * 18, 4 + t * 6, 2, { pal: EMBER, gone: t * 0.8 });
  },

  // 十字斩 (True DNF Gore Cross): Hand-painted razor-sharp crimson cross slash!
  bloodCross: (t) => {
    const cx = 42, cy = -36;
    const snap = Math.min(1, t / 0.16);
    const scale = (0.42 + 0.72 * (1 - (1 - snap) * (1 - snap))) * (1 + t * 0.22);
    const fade = t < 0.55 ? 1 : Math.max(0, 1 - (t - 0.55) / 0.45);
    // Warm crimson energy flash behind the cross
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.42 * fade;
    ctx.fillStyle = radialGrad(cx, cy, 4, cx, cy, 56 * scale, [
      [0, "#ff425e"], [0.45, "rgba(180, 8, 34, 0.45)"], [1, "rgba(0,0,0,0)"],
    ], "#ff2244");
    ctx.beginPath(); ctx.arc(cx, cy, 56 * scale, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Rotate 45° so the jagged painted X renders as a razor-sharp DNF 「十 / ✕」 Gore Cross!
    drawVfx("gore_cross", cx, cy, { sx: scale * 1.08, sy: scale * 1.04, rot: Math.PI * 0.22, alpha: fade, bloom: 0.7 });
    ring(cx, 0, 16 + t * 44, 5 + t * 14, 2.2 * fade + 0.4, { pal: CRIMSON, gone: t * 0.88 });
  },

  // 崩山击 (True DNF Mountainous Wheel): Hand-painted shattering blood-lava crater & splashing blood wave!
  bloodMountain: (t) => {
    const ox = 38;
    const pop = Math.min(1, t / 0.15);
    const ease = 1 - (1 - pop) * (1 - pop);
    const sx = 0.55 + 0.62 * ease + t * 0.16;
    const sy = (0.35 + 0.85 * ease) * (t < 0.55 ? 1 : Math.max(0.45, 1 - (t - 0.55) * 0.75));
    const fade = t < 0.62 ? 1 : Math.max(0, 1 - (t - 0.62) / 0.38);

    // Ground fiery impact glow
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.42 * fade;
    ctx.fillStyle = radialGrad(ox, 0, 6, ox, 0, 108 * sx, [
      [0, "#ff485e"], [0.5, "rgba(180, 10, 34, 0.4)"], [1, "rgba(0,0,0,0)"],
    ], "#ff2244");
    ctx.beginPath(); ctx.ellipse(ox, 0, 108 * sx, 34 * sx, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    drawVfx("blood_mountain", ox, 2, { sx, sy, alpha: fade, bloom: 0.5 });
    ring(ox, 0, 26 + t * 88, 9 + t * 28, 3.5 * fade + 0.5, { pal: MAGMA, gone: t * 0.88 });
  },

  // 怒气爆发 (True DNF Outrage Break — 红眼灵魂技!): Massive pulsing hand-painted volcanic blood eruption!
  outrageBreak: (t) => {
    const pop = Math.min(1, t / 0.14);
    const ease = 1 - (1 - pop) * (1 - pop);
    // 4-beat boiling surge matching the 4 multi-hit Outrage Break ticks!
    const pulse = 1 + 0.09 * Math.sin(t * 28);
    const sx = (0.68 + 0.44 * ease) * (0.96 + 0.06 * pulse);
    const sy = (0.45 + 0.76 * ease) * pulse * (t < 0.72 ? 1 : Math.max(0.5, 1 - (t - 0.72) * 0.9));
    const fade = t < 0.74 ? 1 : Math.max(0, 1 - (t - 0.74) / 0.26);

    // Wide molten lava floor glow
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.46 * fade;
    ctx.fillStyle = radialGrad(0, 0, 8, 0, 0, 112 * sx, [
      [0, "#ff5c48"], [0.48, "rgba(195, 12, 36, 0.48)"], [1, "rgba(0,0,0,0)"],
    ], "#ff2244");
    ctx.beginPath(); ctx.ellipse(0, 0, 112 * sx, 38 * sx, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Layer 1: Wide outer blood-splash base
    drawVfx("blood_mountain", 0, 4, { sx: sx * 0.95, sy: sy * 0.85, alpha: fade * 0.85, bloom: 0.35 });
    // Layer 2: Towering boiling volcanic blood eruption center!
    drawVfx("outrage_break", 0, 6, { sx: sx * 1.06, sy: sy * 1.08, alpha: fade, bloom: 0.55 });
    // Layer 3: Subtle mirrored additive flicker for living volcanic motion
    drawVfx("outrage_break", 0, 4, {
      sx: -sx * 0.82, sy: sy * (0.92 + 0.14 * Math.cos(t * 32)),
      alpha: fade * 0.45, additiveOnly: true,
    });

    const waveR = 24 + ((t * 2.4) % 1) * 86;
    ring(0, 0, waveR, waveR * 0.34, 3.2 * fade + 0.5, { pal: MAGMA, gone: ((t * 2.4) % 1) * 0.88 });
  },

  // 崩山裂地斩 (大崩): Rolling forward crimson blood-lava canyon eruption!
  bloodRupture: (t) => {
    const fade = t < 0.68 ? 1 : Math.max(0, 1 - (t - 0.68) / 0.32);
    const p1 = Math.min(1, t / 0.18);
    drawVfx("blood_mountain", 44, 4, { sx: 0.7 + 0.55 * p1, sy: 0.6 + 0.6 * p1, alpha: fade, bloom: 0.45 });
    drawVfx("outrage_break", 44, 6, { sx: 0.75 + 0.35 * p1, sy: 0.6 + 0.55 * p1, alpha: fade * 0.9, bloom: 0.45 });
    if (t > 0.14) {
      const p2 = Math.min(1, (t - 0.14) / 0.18);
      drawVfx("outrage_break", 104, 4, { sx: -(0.72 + 0.42 * p2), sy: 0.55 + 0.68 * p2, alpha: fade, bloom: 0.55 });
    }
    ring(64, 0, 28 + t * 96, 10 + t * 32, 3.8 * fade + 0.5, { pal: MAGMA, gone: t * 0.85 });
  },

  // 嗜魂封魔斩 (True DNF 大吸 / Bloody Twister): Spinning hand-painted demonic blood tornado -> Razor Gore Cross explosion!
  bloodVortex: (t) => {
    const cx = 58, cy = -34;
    if (t < 0.70) {
      const u = t / 0.70;
      const grow = Math.min(1, u / 0.18);
      const shrink = u > 0.86 ? Math.max(0.25, 1 - (u - 0.86) / 0.14) : 1;
      const s = (0.35 + 0.78 * grow) * shrink;

      // Dark obsidian-crimson suction bloom behind the spinning tornado
      ctx.save();
      ctx.globalAlpha = 0.65 * grow * shrink;
      ctx.fillStyle = radialGrad(cx, cy, 4, cx, cy, 62 * s, [
        [0, "#0a0104"], [0.35, "rgba(115, 4, 24, 0.75)"], [0.75, "rgba(220, 16, 48, 0.35)"], [1, "rgba(0,0,0,0)"],
      ], "#7a041c");
      ctx.beginPath(); ctx.arc(cx, cy, 62 * s, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      // Main spinning hand-painted blood vortex (large, dramatic DNF 大吸!)
      drawVfx("blood_vortex", cx, cy, { sx: s * 1.32, sy: s * 1.14, rot: -t * 14, alpha: 0.96, bloom: 0.5 });
      // Faster inner additive vortex layer for fierce swirling suction feel
      drawVfx("blood_vortex", cx, cy, { sx: s * 0.86, sy: s * 0.78, rot: -t * 22 + 1.1, alpha: 0.65, additiveOnly: true });

      // Subtle contracting suction shockwave on the floor
      const pullR = 86 * (1 - ((t * 2.6) % 1)) + 14;
      ring(cx, 0, pullR, pullR * 0.32, 1.6, { pal: CRIMSON, gone: 0.45 });
    } else {
      // Finale: EXPLOSIVE hand-painted Gore Cross + Blood Mountain blast!
      const b = (t - 0.70) / 0.30;
      const fade = 1 - b;
      const pop = Math.min(1, b / 0.22);
      drawVfx("blood_mountain", cx, 4, { sx: 0.65 + 0.65 * pop, sy: 0.6 + 0.6 * pop, alpha: fade, bloom: 0.5 });
      drawVfx("gore_cross", cx, cy, { sx: 0.9 + 0.65 * b, sy: 0.75 + 0.45 * b, rot: Math.PI * 0.22, alpha: fade, bloom: 0.75 });
      ring(cx, 0, 26 + b * 92, 9 + b * 30, 4 * fade + 0.5, { pal: MAGMA, gone: b * 0.85 });
    }
  },

  // 血气之刃 (Blood Sword): Hand-painted colossal demonic Blood Greatsword thrusting straight forward + cross burst!
  bloodSwordThrust: (t) => {
    const ext = Math.min(1, t / 0.24);
    const ease = 1 - (1 - ext) * (1 - ext);
    const fade = t < 0.60 ? 1 : Math.max(0, 1 - (t - 0.60) / 0.40);
    const sx = 0.5 + 0.62 * ease;
    const x = 14 + ease * 26;
    drawVfx("blood_sword", x, -36, { sx, sy: 0.88 + 0.14 * ease, alpha: fade, bloom: 0.55 });
    if (t > 0.24) {
      const b = (t - 0.24) / 0.76;
      drawVfx("gore_cross", x + 108 * sx, -36, { sx: 0.55 + 0.45 * b, sy: 0.55 + 0.45 * b, rot: Math.PI * 0.25, alpha: (1 - b) * 0.85, additiveOnly: true });
    }
  },

  // 暴走 / 血之狂暴 (Frenzy Roar): Roaring volcanic blood aura erupting off the hero
  frenzyRoar: (t) => {
    const pop = Math.min(1, t / 0.22);
    const fade = 1 - t;
    drawVfx("outrage_break", 0, 6, { sx: 0.62 + 0.36 * pop, sy: 0.65 + 0.45 * pop, alpha: fade * 0.92, bloom: 0.6 });
    ring(0, 0, 20 + t * 76, 7 + t * 24, 3.8 * fade + 0.5, { pal: MAGMA, gone: t * 0.85 });
  },

  // 魔狱血刹 (True DNF Extreme Overkill — 狱血魔神一觉!): Colossal hand-painted Demon Blood Greatsword plunges into a volcanic Blood Sea!
  bloodAwaken: (t) => {
    const fade = t < 0.80 ? 1 : Math.max(0, 1 - (t - 0.80) / 0.20);
    const seaR = 148 * Math.min(1, t * 2.4);
    // Blood Sea ground aura
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.58 * fade;
    ctx.fillStyle = radialGrad(86, 0, 8, 86, 0, seaR, [
      [0, "#ff3858"], [0.48, "#b8082a"], [0.82, "rgba(72, 4, 18, 0.45)"], [1, "rgba(0,0,0,0)"],
    ], "#b8082a");
    ctx.beginPath(); ctx.ellipse(86, 0, seaR, seaR * 0.34, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Colossal hand-painted Demon Blood Greatsword condenses overhead (0..0.28), then PLUNGES diagonally into the floor as cut-in exits!
    const appear = Math.min(1, t / 0.16);
    const plunge = t < 0.26 ? 0 : Math.min(1, (t - 0.26) / 0.14);
    const pEase = plunge * plunge;
    const hiltX = -16 + pEase * 46;
    const hiltY = -166 + pEase * 76;
    const swordScale = (0.78 + 0.68 * appear) * (1 + pEase * 0.14);
    const swordAlpha = t < 0.78 ? Math.min(1, appear * 1.3) : Math.max(0, 1 - (t - 0.78) / 0.22);

    // Impact eruption UNDER & AROUND the colossal plunged Demon Greatsword
    if (t >= 0.34) {
      const imp = (t - 0.34) / 0.66;
      const impPop = Math.min(1, imp / 0.18);
      const impFade = imp < 0.68 ? 1 : Math.max(0, 1 - (imp - 0.68) / 0.32);
      drawVfx("blood_mountain", 108, 6, { sx: 0.95 + 0.68 * impPop, sy: 0.82 + 0.68 * impPop, alpha: impFade, bloom: 0.55 });
      drawVfx("outrage_break", 108, 8, { sx: 0.98 + 0.58 * impPop, sy: 0.88 + 0.68 * impPop, alpha: impFade, bloom: 0.65 });
      ring(108, 0, 30 + imp * 136, 12 + imp * 44, 4.2 * impFade + 0.5, { pal: MAGMA, gone: imp * 0.85 });
    }

    // Draw the colossal Demon Blood Greatsword (angled +45° plunging right-downward, lingering impaled in full view!)
    drawVfx("blood_sword", hiltX, hiltY, {
      sx: swordScale, sy: swordScale * 1.14,
      rot: 0.78,
      alpha: swordAlpha, bloom: 0.65,
    });
  },
};

const PLANTED = new Set(["bloodCross", "bloodMountain", "outrageBreak", "bloodRupture", "bloodVortex", "bloodAwaken"]);

export const isBlade = (kind) => Object.hasOwn(DRAW, kind);

export function renderBlade(sl) {
  const from = PLANTED.has(sl.kind) ? sl : sl.owner;
  const t = 1 - sl.life / sl.maxLife;
  const seed = Math.floor(sl.life * 26);
  ctx.save();
  ctx.translate(Math.round(from.x - game.camX), Math.round(from.z - from.h));
  if (sl.facing < 0) ctx.scale(-1, 1);
  ctx.globalAlpha = Math.min(1, (1 - t) * 2.2);
  DRAW[sl.kind](t, seed, sl);
  ctx.restore();
}

// Persistent boiling crimson Berserker Frenzy aura when 暴走 / 血之狂暴 is active!
export function renderFrenzyAura(h) {
  const t = game.time;
  const sx = Math.round(h.x - game.camX), sy = Math.round(h.z - h.h);
  ctx.save();
  setSmooth(true);
  ctx.globalCompositeOperation = "lighter";
  const pulse = 0.72 + 0.28 * Math.sin(t * 9.5);
  ctx.globalAlpha = 0.36 * pulse;
  ctx.fillStyle = radialGrad(sx, sy - 34, 4, sx, sy - 34, 34, [
    [0, "#ff2a4d"], [0.52, "rgba(195, 10, 42, 0.55)"], [1, "rgba(0,0,0,0)"],
  ], "#ff2446");
  ctx.beginPath(); ctx.arc(sx, sy - 34, 34, 0, Math.PI * 2); ctx.fill();

  for (let i = 0; i < 6; i++) {
    const p = (t * 1.65 + i / 6) % 1;
    const bx = sx + Math.sin(t * 5.2 + i * 2.1) * 16;
    const by = sy - 4 - p * 56;
    const r = (1 - p) * 3.2 + 0.8;
    ctx.globalAlpha = Math.sin(p * Math.PI) * 0.88;
    ctx.fillStyle = i % 2 === 0 ? "#ff1c3c" : "#ff8c9e";
    ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 0.65 * pulse;
  ctx.strokeStyle = "#ff2446";
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.ellipse(sx, sy, 23 + pulse * 3, 7.5, 0, t * 4, t * 4 + 4.4); ctx.stroke();
  ctx.restore();
}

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
