// Authentic Classic DNF 60/70-Cap Berserker (狂战士 · 狱血魔神) VFX Renderer.
// Pure deep arterial crimson + obsidian black-blood shadow + razor rose-white specular core (ZERO orange/fire).
// Renders 6 custom 4-frame hand-painted HD RGBA VFX strips (IMG.vfx.*) with crisp deterministic choreography.
// 100% deterministic (zero Math.random) so combat RNG & replay determinism stay intact.
import { block, bolt, noise, ring } from "./pixels.js";
import { ctx, radialGrad, setSmooth } from "./screen.js";
import { game } from "./state.js";
import { drawVfx } from "./vfx.js";

const CRIMSON = ["#1c0209", "#b80622", "#ff1c42", "#ffeef3"];
const BLOOD_DARK = ["#0e0105", "#6e0416", "#d80a28", "#ffc2d0"];

// Flying compact hand-painted UPRIGHT (+) Crimson Gore Cross wave projectile (launched by 十字斩!)
export function renderBloodCrossWave(p) {
  const sx = Math.round(p.x - game.camX);
  const sy = Math.round(p.z - 32);
  const fade = Math.min(1, p.left / 45);
  const pulse = 0.95 + 0.06 * Math.sin(p.age * 28);
  ctx.save();
  ctx.translate(sx, sy);
  if (p.dir < 0) ctx.scale(-1, 1);

  // Subtle dark-crimson trailing smear behind the upright + cross
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = 0.26 * fade;
  ctx.fillStyle = radialGrad(-8, 0, 2, -8, 0, 24, [
    [0, "#ff1c42"], [0.5, "rgba(150, 6, 28, 0.36)"], [1, "rgba(0,0,0,0)"],
  ], "#d80a28");
  ctx.beginPath(); ctx.ellipse(-8, 0, 26, 18, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // Strictly UPRIGHT (+) Gore Cross (rot: 0) alternating between peak clash F1 & blazing F2
  drawVfx("gore_cross", 0, 0, {
    frame: Math.floor(p.age * 16) % 2 === 0 ? 2 : 1,
    sx: 0.72 * pulse, sy: 0.76 * pulse,
    rot: 0,
    alpha: fade, bloom: 0.42,
  });
  ctx.restore();
}

const DRAW = {
  // Pure dark-crimson blood streak left behind on Backstep (后跳)
  bloodStep: (t, seed, sl) => {
    const dx = (sl.x - sl.owner.x) * sl.facing, dz = sl.z - sl.owner.z;
    bolt(0, -24, dx, dz - 20, { pal: CRIMSON, amp: 4.5, w: 4.5 * (1 - t) + 1, seed });
    ring(dx, dz, 8 + t * 14, 3 + t * 5, 1.8, { pal: BLOOD_DARK, gone: t * 0.82 });
  },

  // 十字斩 (True Classic DNF Gore Cross):
  // Hit 1 (t < 0.34): Razor HORIZONTAL slash (—) -> Hit 2 (t >= 0.34): VERTICAL chop intersecting into UPRIGHT (+) cross!
  bloodCross: (t) => {
    const cx = 38, cy = -34;
    const frame = t < 0.34 ? 0 : t < 0.56 ? 1 : t < 0.80 ? 2 : 3;
    const snap = frame === 0 ? Math.min(1, t / 0.14) : frame === 1 ? Math.min(1, (t - 0.34) / 0.10) : 1;
    const scale = frame === 0
      ? 0.86 + 0.16 * snap
      : (0.92 + 0.14 * snap) * (frame === 2 ? 1.06 : 1.0);
    const fade = t < 0.76 ? 1 : Math.max(0, 1 - (t - 0.76) / 0.24);

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = (frame === 0 ? 0.20 : 0.32) * fade;
    ctx.fillStyle = radialGrad(cx, cy, 2, cx, cy, 32 * scale, [
      [0, "#ff2a50"], [0.45, "rgba(155, 6, 28, 0.38)"], [1, "rgba(0,0,0,0)"],
    ], "#d80a28");
    ctx.beginPath(); ctx.arc(cx, cy, 32 * scale, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Strictly UPRIGHT (+) cross (rot: 0)
    drawVfx("gore_cross", cx, cy, { frame, sx: scale, sy: scale, rot: 0, alpha: fade, bloom: 0.44 });
    if (frame >= 1) {
      const rT = Math.min(1, (t - 0.34) / 0.66);
      ring(cx, 0, 10 + rT * 26, 4 + rT * 8, 1.8 * fade + 0.3, { pal: BLOOD_DARK, gone: rT * 0.88 });
    }
  },

  // 崩山击 (True Classic DNF Mountainous Wheel): Fierce downward slam splashing a wide dark-crimson liquid blood wave!
  bloodMountain: (t) => {
    const ox = 34;
    const pop = Math.min(1, t / 0.16);
    const ease = 1 - (1 - pop) * (1 - pop);
    const sx = 0.78 + 0.26 * ease + t * 0.08;
    const sy = 0.82 + 0.22 * ease;
    const fade = t < 0.74 ? 1 : Math.max(0, 1 - (t - 0.74) / 0.26);

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.28 * fade;
    ctx.fillStyle = radialGrad(ox, 0, 4, ox, 0, 62 * sx, [
      [0, "#e60e30"], [0.5, "rgba(130, 5, 24, 0.36)"], [1, "rgba(0,0,0,0)"],
    ], "#c80824");
    ctx.beginPath(); ctx.ellipse(ox, 0, 62 * sx, 19 * sx, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    drawVfx("blood_mountain", ox, 2, { t, sx, sy, alpha: fade, bloom: 0.36 });
    ring(ox, 0, 18 + t * 52, 6 + t * 17, 2.4 * fade + 0.4, { pal: BLOOD_DARK, gone: t * 0.88 });
  },

  // 怒气爆发 (True Classic DNF Outrage Break — 红眼灵魂技!):
  // Cracked crimson blood-rune ring at feet -> towering jagged spiky crimson-black blood pillars shooting straight up!
  outrageBreak: (t) => {
    const pop = Math.min(1, t / 0.16);
    const ease = 1 - (1 - pop) * (1 - pop);
    const pulse = 1 + 0.04 * Math.sin(t * 28);
    const sx = (0.86 + 0.18 * ease) * (0.98 + 0.03 * pulse);
    const sy = (0.84 + 0.22 * ease) * pulse;
    const fade = t < 0.78 ? 1 : Math.max(0, 1 - (t - 0.78) / 0.22);

    // Dark obsidian-crimson ground shadow + arterial red aura (zero orange!)
    ctx.save();
    ctx.globalAlpha = 0.38 * fade;
    ctx.fillStyle = radialGrad(0, 2, 6, 0, 2, 60 * sx, [
      [0, "rgba(22, 2, 8, 0.75)"], [0.55, "rgba(155, 6, 28, 0.36)"], [1, "rgba(0,0,0,0)"],
    ], "#6e0416");
    ctx.beginPath(); ctx.ellipse(0, 2, 60 * sx, 20 * sx, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    drawVfx("outrage_break", 0, 3, { t, sx, sy, alpha: fade, bloom: 0.38 });

    const waveR = 16 + ((t * 2.4) % 1) * 48;
    ring(0, 0, waveR, waveR * 0.33, 2.2 * fade + 0.4, { pal: CRIMSON, gone: ((t * 2.4) % 1) * 0.88 });
  },

  // 嗜魂之手 (True Classic DNF 抓头 / Bloodlust!):
  // F0: Giant crimson-black clawed Blood Hand lunges to clamp enemy
  // F1: Clenched demonic fist crushes enemy with pressure veins & inward blood siphon
  // F2: Explosive vertical crimson Blood Fountain erupts skyward on slam!
  // F3: Shattering blood-hand shards & dark-crimson smoke dissipate
  bloodHand: (t) => {
    const fade = t < 0.82 ? 1 : Math.max(0, 1 - (t - 0.82) / 0.18);
    if (t < 0.30) {
      const u = t / 0.30;
      const reach = 18 + (1 - (1 - u) * (1 - u)) * 18;
      drawVfx("blood_hand", reach, -2, { frame: 0, sx: 0.82 + 0.14 * u, sy: 0.82 + 0.14 * u, alpha: Math.min(1, u * 3), bloom: 0.34 });
    } else if (t < 0.64) {
      const u = (t - 0.30) / 0.34;
      const shakeX = Math.sin(t * 96) * 1.4;
      const shakeY = Math.cos(t * 82) * 1.2;
      const hx = 36 + u * 4 + shakeX;
      const hy = -6 - Math.sin(u * Math.PI) * 8 + shakeY;

      // Dark-crimson blood-siphon glow around the crushing fist
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.28 + 0.14 * Math.sin(u * Math.PI);
      ctx.fillStyle = radialGrad(hx, hy - 22, 2, hx, hy - 22, 30, [
        [0, "#ff2a50"], [0.5, "rgba(140, 4, 24, 0.38)"], [1, "rgba(0,0,0,0)"],
      ], "#d80a28");
      ctx.beginPath(); ctx.arc(hx, hy - 22, 30, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      drawVfx("blood_hand", hx, hy, { frame: 1, sx: 0.94 + 0.06 * Math.sin(u * Math.PI), sy: 0.94 + 0.06 * Math.sin(u * Math.PI), alpha: 1, bloom: 0.38 });
      // Subtle crimson energy tether linking the Berserker's palm to the crushing Blood Hand
      bolt(14, -30, hx - 10, hy - 22, { pal: CRIMSON, amp: 3, w: 2.2, seed: Math.floor(t * 40) });
    } else {
      const b = (t - 0.64) / 0.36;
      const frame = b < 0.56 ? 2 : 3;
      const burstPop = Math.min(1, b / 0.18);
      const bx = 42;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.34 * fade;
      ctx.fillStyle = radialGrad(bx, -16, 4, bx, -16, 42, [
        [0, "#ff1c42"], [0.5, "rgba(145, 5, 26, 0.38)"], [1, "rgba(0,0,0,0)"],
      ], "#d80a28");
      ctx.beginPath(); ctx.ellipse(bx, -16, 36, 46, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      drawVfx("blood_hand", bx, 4, {
        frame,
        sx: 0.98 + 0.14 * burstPop,
        sy: 1.04 + 0.18 * burstPop,
        alpha: fade,
        bloom: 0.44,
      });
      ring(bx, 0, 14 + b * 44, 5 + b * 15, 2.4 * fade + 0.4, { pal: CRIMSON, gone: b * 0.88 });
    }
  },

  // 崩山裂地斩 (大崩): Focused rolling forward dark-crimson blood wave + jagged blood pillars!
  bloodRupture: (t) => {
    const fade = t < 0.74 ? 1 : Math.max(0, 1 - (t - 0.74) / 0.26);
    const p1 = Math.min(1, t / 0.18);
    drawVfx("blood_mountain", 34, 3, { t, sx: 0.78 + 0.24 * p1, sy: 0.78 + 0.24 * p1, alpha: fade, bloom: 0.34 });
    drawVfx("outrage_break", 34, 4, { t, sx: 0.78 + 0.18 * p1, sy: 0.76 + 0.24 * p1, alpha: fade * 0.9, bloom: 0.36 });
    if (t > 0.14) {
      const t2 = (t - 0.14) / 0.86;
      const p2 = Math.min(1, t2 / 0.22);
      drawVfx("outrage_break", 76, 3, { t: t2, sx: -(0.72 + 0.24 * p2), sy: 0.74 + 0.28 * p2, alpha: fade, bloom: 0.40 });
    }
    ring(50, 0, 18 + t * 58, 7 + t * 20, 2.6 * fade + 0.4, { pal: BLOOD_DARK, gone: t * 0.85 });
  },

  // 嗜魂封魔斩 (True Classic DNF 大吸 / Bloody Twister):
  // Pitch-black & deep-crimson suction vortex + inward horizontal blood wind streaks -> crisp UPRIGHT (+) Gore Cross finish!
  bloodVortex: (t) => {
    const cx = 48, cy = -32;
    if (t < 0.72) {
      const u = t / 0.72;
      const grow = Math.min(1, u / 0.16);
      const shrink = u > 0.86 ? Math.max(0.28, 1 - (u - 0.86) / 0.14) : 1;
      const s = (0.48 + 0.56 * grow) * shrink;

      // Dark obsidian abyssal suction core
      ctx.save();
      ctx.globalAlpha = 0.58 * grow * shrink;
      ctx.fillStyle = radialGrad(cx, cy, 3, cx, cy, 42 * s, [
        [0, "#070003"], [0.38, "rgba(92, 3, 18, 0.72)"], [0.76, "rgba(210, 10, 40, 0.26)"], [1, "rgba(0,0,0,0)"],
      ], "#5c0312");
      ctx.beginPath(); ctx.arc(cx, cy, 42 * s, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      // Inward-pulling dark-crimson horizontal vacuum wind streaks (classic DNF 大吸 suction feel!)
      ctx.save();
      setSmooth(true);
      for (let i = 0; i < 6; i++) {
        const p = (u * 3.2 + i / 6) % 1;
        const side = i % 2 === 0 ? 1 : -0.65;
        const startX = cx + side * (66 - p * 54);
        const endX = startX - side * (16 * (1 - p * 0.5));
        const yOff = ((i % 3) - 1) * 14 * (1 - p * 0.65);
        ctx.globalAlpha = Math.sin(p * Math.PI) * 0.78 * grow * shrink;
        ctx.strokeStyle = i % 2 === 0 ? "#e60e30" : "#ff6b86";
        ctx.lineWidth = 1.6 * (1 - p * 0.4);
        ctx.beginPath();
        ctx.moveTo(startX, cy + yOff);
        ctx.lineTo(endX, cy + yOff * 0.65);
        ctx.stroke();
      }
      ctx.restore();

      drawVfx("blood_vortex", cx, cy, { t: u * 4.5, loop: true, sx: s * 1.04, sy: s * 0.96, rot: -t * 9.5, alpha: 0.96, bloom: 0.36 });

      const pullR = 54 * (1 - ((t * 2.6) % 1)) + 10;
      ring(cx, 0, pullR, pullR * 0.32, 1.4, { pal: BLOOD_DARK, gone: 0.45 });
    } else {
      const b = (t - 0.72) / 0.28;
      const fade = 1 - b;
      drawVfx("gore_cross", cx, cy, { frame: b < 0.55 ? 2 : 3, sx: 0.95 + 0.32 * b, sy: 0.90 + 0.28 * b, rot: 0, alpha: fade, bloom: 0.48 });
      ring(cx, 0, 18 + b * 54, 6 + b * 18, 2.6 * fade + 0.4, { pal: CRIMSON, gone: b * 0.85 });
    }
  },

  // 血气之刃 (True Classic DNF Blood Sword): Pure dark-crimson demonic Blood Greatsword condensing, surging & detonating!
  bloodSwordThrust: (t) => {
    const ext = Math.min(1, t / 0.22);
    const ease = 1 - (1 - ext) * (1 - ext);
    const fade = t < 0.68 ? 1 : Math.max(0, 1 - (t - 0.68) / 0.32);
    const sx = 0.68 + 0.34 * ease;
    const x = 14 + ease * 18;
    drawVfx("blood_sword", x, -34, { t, sx, sy: 0.88 + 0.12 * ease, alpha: fade, bloom: 0.38 });
    if (t > 0.28) {
      const b = (t - 0.28) / 0.72;
      drawVfx("gore_cross", x + 84 * sx, -34, { frame: b < 0.5 ? 2 : 3, sx: 0.48 + 0.28 * b, sy: 0.48 + 0.28 * b, rot: 0, alpha: (1 - b) * 0.75, additiveOnly: true });
    }
  },

  // 暴走 / 血之狂暴 (Frenzy Roar): Focused dark-crimson spiky blood surge off the hero
  frenzyRoar: (t) => {
    const pop = Math.min(1, t / 0.22);
    const fade = 1 - t;
    drawVfx("outrage_break", 0, 3, { t, sx: 0.64 + 0.24 * pop, sy: 0.68 + 0.26 * pop, alpha: fade * 0.86, bloom: 0.40 });
    ring(0, 0, 14 + t * 50, 5 + t * 16, 2.4 * fade + 0.4, { pal: CRIMSON, gone: t * 0.85 });
  },

  // 魔狱血刹 (True Classic DNF Extreme Overkill — 狱血魔神一觉!):
  // Coagulated dark-crimson demonic Blood Greatsword plunging into a crimson-black blood sea + spiky blood eruption!
  bloodAwaken: (t) => {
    const fade = t < 0.80 ? 1 : Math.max(0, 1 - (t - 0.80) / 0.20);
    const seaR = 98 * Math.min(1, t * 2.4);
    ctx.save();
    ctx.globalAlpha = 0.52 * fade;
    ctx.fillStyle = radialGrad(72, 0, 6, 72, 0, seaR, [
      [0, "#120106"], [0.35, "#9e0620"], [0.75, "rgba(180, 8, 34, 0.36)"], [1, "rgba(0,0,0,0)"],
    ], "#8e051c");
    ctx.beginPath(); ctx.ellipse(72, 0, seaR, seaR * 0.34, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    const appear = Math.min(1, t / 0.16);
    const plunge = t < 0.26 ? 0 : Math.min(1, (t - 0.26) / 0.14);
    const pEase = plunge * plunge;
    const hiltX = -6 + pEase * 32;
    const hiltY = -132 + pEase * 56;
    const swordScale = (0.76 + 0.40 * appear) * (1 + pEase * 0.08);
    const swordAlpha = t < 0.78 ? Math.min(1, appear * 1.3) : Math.max(0, 1 - (t - 0.78) / 0.22);

    if (t >= 0.34) {
      const imp = (t - 0.34) / 0.66;
      const impPop = Math.min(1, imp / 0.18);
      const impFade = imp < 0.72 ? 1 : Math.max(0, 1 - (imp - 0.72) / 0.28);
      drawVfx("blood_mountain", 82, 4, { t: imp, sx: 0.90 + 0.32 * impPop, sy: 0.86 + 0.32 * impPop, alpha: impFade, bloom: 0.38 });
      drawVfx("outrage_break", 82, 6, { t: imp, sx: 0.92 + 0.30 * impPop, sy: 0.88 + 0.34 * impPop, alpha: impFade, bloom: 0.44 });
      ring(82, 0, 22 + imp * 86, 8 + imp * 28, 3.0 * impFade + 0.4, { pal: CRIMSON, gone: imp * 0.85 });
    }

    drawVfx("blood_sword", hiltX, hiltY, {
      t: Math.min(0.99, t * 1.15),
      sx: swordScale, sy: swordScale * 1.06,
      rot: 0.76,
      alpha: swordAlpha, bloom: 0.44,
    });
  },
};

const PLANTED = new Set(["bloodCross", "bloodMountain", "outrageBreak", "bloodHand", "bloodRupture", "bloodVortex", "bloodAwaken"]);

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

// Persistent boiling dark-crimson Berserker Frenzy aura when 暴走 / 血之狂暴 is active!
export function renderFrenzyAura(h) {
  const t = game.time;
  const sx = Math.round(h.x - game.camX), sy = Math.round(h.z - h.h);
  ctx.save();
  setSmooth(true);
  ctx.globalCompositeOperation = "lighter";
  const pulse = 0.72 + 0.28 * Math.sin(t * 9.5);
  ctx.globalAlpha = 0.34 * pulse;
  ctx.fillStyle = radialGrad(sx, sy - 34, 4, sx, sy - 34, 34, [
    [0, "#e60e30"], [0.52, "rgba(145, 5, 28, 0.55)"], [1, "rgba(0,0,0,0)"],
  ], "#d80a28");
  ctx.beginPath(); ctx.arc(sx, sy - 34, 34, 0, Math.PI * 2); ctx.fill();

  for (let i = 0; i < 6; i++) {
    const p = (t * 1.65 + i / 6) % 1;
    const bx = sx + Math.sin(t * 5.2 + i * 2.1) * 16;
    const by = sy - 4 - p * 56;
    const r = (1 - p) * 3.0 + 0.8;
    ctx.globalAlpha = Math.sin(p * Math.PI) * 0.86;
    ctx.fillStyle = i % 2 === 0 ? "#d80a28" : "#ff8da4";
    ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 0.65 * pulse;
  ctx.strokeStyle = "#e60e30";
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
    bolt(-8, y, -8 - len, y + noise(seed + i * 3) * 5, { pal: i === 1 ? BLOOD_DARK : CRIMSON, amp: 3, w: 3, seed: seed + i });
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
    ctx.globalAlpha = Math.sin(phase * Math.PI) * 0.72;
    ctx.fillStyle = i === 1 ? BLOOD_DARK[2] : CRIMSON[2];
    block(ex, ey, phase < 0.5 ? 2 : 1);
  }
  ctx.restore();
}
