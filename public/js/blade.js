// Authentic DNF Berserker (狂战士 · 狱血魔神) blood-magic VFX renderer.
// Every effect is 100% deterministic (zero Math.random) so combat RNG & replay determinism stay intact.
import { EMBER, block, bolt, noise, ring } from "./pixels.js";
import { ctx, linearGrad, radialGrad, setSmooth } from "./screen.js";
import { game } from "./state.js";

const CRIMSON = ["#4a0616", "#d9163a", "#ff7a92", "#fff2e6"];
const MAGMA = ["#38040e", "#ff1e3c", "#ff7a45", "#fff4cc"];

// Helper: draw a glowing tapered energy slash bar between (x1,y1) and (x2,y2)
function bloodBeam(x1, y1, x2, y2, width, alpha = 1) {
  if (width <= 0.3 || alpha <= 0.01) return;
  ctx.save();
  ctx.lineCap = "round";
  // Dark crimson blood outer shadow
  ctx.globalAlpha = alpha * 0.72;
  ctx.strokeStyle = "#4d0414";
  ctx.lineWidth = width * 1.95;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();

  // Vibrant additive crimson glow
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = alpha * 0.85;
  ctx.strokeStyle = "#ff1f42";
  ctx.lineWidth = width * 1.15;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();

  // Incandescent rose-white razor core
  ctx.globalAlpha = alpha * 0.95;
  ctx.strokeStyle = "#ffe6ec";
  ctx.lineWidth = Math.max(1.2, width * 0.38);
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.restore();
}

// Helper: draw a boiling crimson blood-lava geyser column at (cx, cy)
function bloodColumn(cx, cy, w, h, t, seed) {
  if (h <= 2 || w <= 1) return;
  ctx.save();
  // Dark crimson body silhouette
  ctx.globalAlpha = 0.82 * Math.min(1, (1 - t) * 2.2);
  const bodyGrad = linearGrad(cx, cy - h, cx, cy, [
    [0, "rgba(180, 12, 42, 0)"],
    [0.25, "rgba(190, 14, 46, 0.88)"],
    [0.75, "rgba(95, 6, 22, 0.95)"],
    [1, "rgba(50, 4, 14, 0.92)"],
  ], "#8a0c24");
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.55, cy);
  ctx.quadraticCurveTo(cx - w * 0.42, cy - h * 0.55, cx - w * 0.14, cy - h);
  ctx.lineTo(cx + w * 0.14, cy - h);
  ctx.quadraticCurveTo(cx + w * 0.42, cy - h * 0.55, cx + w * 0.55, cy);
  ctx.closePath();
  ctx.fill();

  // Additive glowing blood-magma core
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = 0.88 * Math.min(1, (1 - t) * 2.0);
  const coreGrad = linearGrad(cx, cy - h * 0.95, cx, cy, [
    [0, "rgba(255, 80, 96, 0)"],
    [0.2, "#ff3858"],
    [0.65, "#ff785c"],
    [1, "#fff0d6"],
  ], "#ff3858");
  ctx.fillStyle = coreGrad;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.28, cy);
  ctx.quadraticCurveTo(cx - w * 0.2, cy - h * 0.5, cx, cy - h * 0.96);
  ctx.quadraticCurveTo(cx + w * 0.2, cy - h * 0.5, cx + w * 0.28, cy);
  ctx.closePath();
  ctx.fill();

  // Boiling blood droplets bursting out the top
  for (let i = 0; i < 4; i++) {
    const p = (t * 1.6 + i * 0.23) % 1;
    const dx = (noise(seed + i * 13) * 0.9) * w * (0.6 + p * 0.8);
    const dy = -h * (0.45 + p * 0.72) + p * p * 18;
    const r = (1 - p) * (2.2 + (i % 2) * 1.2);
    ctx.globalAlpha = (1 - p) * 0.9;
    ctx.fillStyle = i % 2 === 0 ? "#ff2a4b" : "#ffba8a";
    ctx.beginPath(); ctx.arc(cx + dx, cy + dy, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

const DRAW = {
  // Crimson blood-flame streak left behind on Backstep (后跳)
  bloodStep: (t, seed, sl) => {
    const dx = (sl.x - sl.owner.x) * sl.facing, dz = sl.z - sl.owner.z;
    bolt(0, -24, dx, dz - 20, { pal: CRIMSON, amp: 6, w: 6 * (1 - t) + 1, seed });
    ring(dx, dz, 10 + t * 18, 4 + t * 6, 2, { pal: EMBER, gone: t * 0.8 });
  },

  // 十字斩 (Gore Cross): Huge glowing crimson X/Cross slash that expands & detonates
  bloodCross: (t, seed) => {
    setSmooth(true);
    const cx = 42, cy = -34;
    const grow = Math.min(1, t / 0.26);
    const fade = t < 0.55 ? 1 : Math.max(0, 1 - (t - 0.55) / 0.45);
    const span = (30 + t * 24) * grow;
    const w = (7.5 - t * 4.2) * Math.min(1, grow * 1.4);

    // Blood mist bloom behind the cross
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.42 * fade;
    ctx.fillStyle = radialGrad(cx, cy, 2, cx, cy, span * 1.15, [
      [0, "#ff4766"], [0.45, "rgba(210, 16, 48, 0.55)"], [1, "rgba(0,0,0,0)"],
    ], "#ff2e4c");
    ctx.beginPath(); ctx.arc(cx, cy, span * 1.15, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Vertical-tilted slash first, horizontal cross slash snaps in right after
    bloodBeam(cx - span * 0.22, cy - span * 1.05, cx + span * 0.22, cy + span * 0.95, w, fade);
    if (t > 0.08) {
      const hGrow = Math.min(1, (t - 0.08) / 0.2);
      const hSpan = (38 + t * 26) * hGrow;
      bloodBeam(cx - hSpan, cy + 4, cx + hSpan, cy - 8, w * 1.08, fade);
    }
    // Center cross flash star + flying blood crystals
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.9 * fade;
    ctx.fillStyle = "#fff0f4";
    ctx.beginPath(); ctx.arc(cx, cy - 2, 4 + (1 - t) * 5, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.4 + t * 0.6;
      const d = 10 + t * 44;
      ctx.fillStyle = i % 2 ? "#ff2648" : "#ff9aa8";
      ctx.beginPath(); ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.72, 2.2 * fade, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    ring(cx, 0, 14 + t * 38, 5 + t * 12, 2.5 * fade + 0.5, { pal: CRIMSON, gone: t * 0.85 });
  },

  // 崩山击 (Mountainous Wheel): Ground blood-magma pool + 5 jagged crimson geysers bursting skyward
  bloodMountain: (t, seed) => {
    setSmooth(true);
    const ox = 34;
    const fade = t < 0.58 ? 1 : Math.max(0, 1 - (t - 0.58) / 0.42);
    const rise = t < 0.22 ? t / 0.22 : Math.max(0.15, 1 - (t - 0.22) * 0.85);
    const spread = 56 + t * 42;

    // Boiling crimson magma pool on the floor
    ctx.save();
    ctx.globalAlpha = 0.72 * fade;
    ctx.fillStyle = radialGrad(ox, 0, 4, ox, 0, spread, [
      [0, "#ff4a5e"], [0.42, "#b50c2a"], [0.78, "rgba(72, 4, 18, 0.75)"], [1, "rgba(0,0,0,0)"],
    ], "#b50c2a");
    ctx.beginPath(); ctx.ellipse(ox, 0, spread, spread * 0.34, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // 5 roaring crimson blood-wave geysers across the impact zone
    const cols = [
      [-36, 14, 48], [-18, 18, 72], [0, 24, 92], [20, 19, 76], [38, 15, 52],
    ];
    for (let i = 0; i < cols.length; i++) {
      const [dx, w, maxH] = cols[i];
      const wave = Math.max(0, rise - Math.abs(dx) * 0.004);
      bloodColumn(ox + dx * (0.85 + t * 0.3), 2, w * (1 - t * 0.35), maxH * wave, t, seed + i * 7);
    }

    // Concentric crimson shockwaves
    ring(ox, 0, 22 + t * 72, 8 + t * 24, 4 * fade + 1, { pal: MAGMA, gone: t * 0.85 });
    ring(ox, 0, 14 + t * 46, 5 + t * 15, 2.5 * fade + 0.5, { pal: CRIMSON, gone: t * 0.9 });
  },

  // 怒气爆发 (Outrage Break): Iconic DNF Berserker crimson blood-lava eruption all around the hero!
  outrageBreak: (t, seed) => {
    setSmooth(true);
    const fade = t < 0.68 ? 1 : Math.max(0, 1 - (t - 0.68) / 0.32);

    // Phase 1 & 2: Glowing demonic crimson blood-circle beneath the Berserker
    const sigR = 54 + Math.min(1, t * 2.5) * 34;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.55 * fade;
    ctx.fillStyle = radialGrad(0, 0, 6, 0, 0, sigR, [
      [0, "#ff5c6c"], [0.4, "#d60e32"], [0.78, "rgba(110, 8, 28, 0.45)"], [1, "rgba(0,0,0,0)"],
    ], "#d60e32");
    ctx.beginPath(); ctx.ellipse(0, 0, sigR, sigR * 0.35, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#ff425e";
    ctx.lineWidth = 2.2 * fade;
    ctx.beginPath(); ctx.ellipse(0, 0, sigR * 0.88, sigR * 0.30, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();

    // 7 towering crimson lava pillars surging upward in two rapid waves!
    const pillars = [
      [-56, 2, 16, 74, 0.06],
      [-34, -8, 20, 96, 0.02],
      [-14, 7, 22, 112, 0.00],
      [6, -6, 26, 122, 0.00],
      [24, 8, 22, 108, 0.02],
      [44, -4, 18, 90, 0.05],
      [62, 4, 15, 70, 0.08],
    ];
    for (let i = 0; i < pillars.length; i++) {
      const [dx, dz, w, maxH, delay] = pillars[i];
      const u = Math.max(0, (t - delay) / (1 - delay));
      if (u <= 0) continue;
      // Double-pulse eruption feel (matches the 2-hit Outrage Break!)
      const env = u < 0.18 ? u / 0.18 : u < 0.55 ? 0.85 + 0.15 * Math.sin(u * 22) : Math.max(0, 1 - (u - 0.55) / 0.45);
      bloodColumn(dx, dz, w * (0.9 + 0.2 * env), maxH * env, u, seed + i * 11);
    }

    // Explosive blood-lava rings & crimson lightning veins
    ring(0, 0, 20 + t * 78, 7 + t * 26, 4.5 * fade + 1, { pal: MAGMA, gone: t * 0.8 });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + t * 3.5;
      const rx = Math.cos(a) * (24 + t * 44);
      bolt(rx * 0.5, -10, rx, -78 - (i % 2) * 26, { pal: CRIMSON, amp: 7, w: 3.5 * fade + 1, seed: seed + i * 5 });
    }
  },

  // 崩山裂地斩 (大崩): Massive forward crimson canyon rupture + 9 volcanic blood pillars!
  bloodRupture: (t, seed) => {
    setSmooth(true);
    const fade = t < 0.62 ? 1 : Math.max(0, 1 - (t - 0.62) / 0.38);
    // Glowing lava rift running forward along the ground
    ctx.save();
    ctx.globalAlpha = 0.82 * fade;
    ctx.fillStyle = radialGrad(68, 0, 6, 68, 0, 96, [
      [0, "#ff5c48"], [0.45, "#b80a28"], [0.8, "rgba(56, 4, 14, 0.7)"], [1, "rgba(0,0,0,0)"],
    ], "#b80a28");
    ctx.beginPath(); ctx.ellipse(68, 0, 96, 30, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    for (let i = 0; i < 7; i++) {
      const u = Math.max(0, (t - i * 0.035) / 0.82);
      if (u <= 0 || u >= 1) continue;
      const env = u < 0.2 ? u / 0.2 : Math.max(0, 1 - (u - 0.2) / 0.8);
      const dx = 18 + i * 20;
      const dz = (i % 2 === 0 ? -7 : 7);
      bloodColumn(dx, dz, 16 + (i % 3) * 4, (74 + (i % 2) * 32) * env, u, seed + i * 9);
    }
    ring(56, 0, 26 + t * 84, 9 + t * 28, 4.5 * fade + 1, { pal: MAGMA, gone: t * 0.82 });
  },

  // 嗜魂封魔斩 (大吸 / Blood Vortex): Huge swirling black-crimson vortex sucking foes in, then crimson cross explosion!
  bloodVortex: (t, seed) => {
    setSmooth(true);
    const cx = 42, cy = -32;
    const isBlast = t >= 0.72;
    if (!isBlast) {
      const u = t / 0.72;
      const r = 46 * (0.45 + 0.65 * Math.sin(Math.min(1, u * 1.4) * Math.PI * 0.5)) * (1 - Math.max(0, u - 0.82) * 2.2);
      ctx.save();
      // Dark black-red demonic singularity core
      ctx.globalAlpha = 0.82;
      ctx.fillStyle = radialGrad(cx, cy, 2, cx, cy, Math.max(6, r), [
        [0, "#140208"], [0.32, "#78061e"], [0.65, "rgba(235, 22, 58, 0.65)"], [1, "rgba(0,0,0,0)"],
      ], "#78061e");
      ctx.beginPath(); ctx.arc(cx, cy, Math.max(6, r), 0, Math.PI * 2); ctx.fill();

      // 6 inward-spiraling crimson suction ribbons
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < 6; i++) {
        const baseA = (i / 6) * Math.PI * 2 - t * 14;
        ctx.strokeStyle = i % 2 === 0 ? "#ff264c" : "#ff8da0";
        ctx.lineWidth = 2.6 - (i % 2) * 0.8;
        ctx.globalAlpha = 0.78;
        ctx.beginPath();
        for (let s = 0; s <= 10; s++) {
          const frac = s / 10;
          const rad = (r * 1.25) * (1 - frac * 0.85);
          const ang = baseA + frac * 2.2;
          const px = cx + Math.cos(ang) * rad;
          const py = cy + Math.sin(ang) * rad * 0.78;
          if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.restore();
      // Contracting floor suction ring
      const pullR = 64 * (1 - (t * 2.6) % 1) + 10;
      ring(cx, 0, pullR, pullR * 0.34, 2.5, { pal: CRIMSON, gone: 0.25 });
    } else {
      // Finale: huge crimson detonation slash!
      const b = (t - 0.72) / 0.28;
      const fade = 1 - b;
      bloodBeam(cx - 56 * (0.4 + b * 0.8), cy - 8, cx + 56 * (0.4 + b * 0.8), cy + 12, 12 * fade + 2, fade);
      bloodBeam(cx - 18, cy - 48 * (0.4 + b * 0.8), cx + 22, cy + 44 * (0.4 + b * 0.8), 9 * fade + 1.5, fade);
      ring(cx, 0, 22 + b * 74, 8 + b * 24, 4.5 * fade + 1, { pal: MAGMA, gone: b * 0.85 });
    }
  },

  // 血气之刃 (Blood Sword): Condensed crimson greatsword lance thrusting forward + detonation
  bloodSwordThrust: (t) => {
    setSmooth(true);
    const fade = 1 - t;
    const ext = Math.min(1, t * 3.2);
    const x0 = 18, x1 = 18 + 86 * ext, y = -34;
    bloodBeam(x0, y, x1, y, 8.5 * fade + 2, fade);
    // Cross-guard flare
    bloodBeam(x0 + 12, y - 16 * fade, x0 + 12, y + 16 * fade, 4 * fade + 1, fade);
    ring(x1, y, 5 + t * 14, 12 + t * 22, 2.5 * fade + 0.5, { pal: CRIMSON, gone: t * 0.85 });
  },

  // 暴走 / 血之狂暴 (Frenzy Roar): Shattering demonic blood shockwaves & rising crimson inferno around hero
  frenzyRoar: (t, seed) => {
    setSmooth(true);
    const fade = 1 - t;
    bloodColumn(0, 0, 38 * (0.7 + t * 0.6), 94 * Math.min(1, t * 2.6) * fade, t, seed);
    ring(0, 0, 18 + t * 68, 6 + t * 22, 4 * fade + 1, { pal: MAGMA, gone: t * 0.85 });
    ring(0, -28, 12 + t * 46, 12 + t * 46, 2.8 * fade + 0.5, { pal: CRIMSON, gone: t * 0.85 });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + t * 4;
      bolt(0, -26, Math.cos(a) * (24 + t * 46), -26 + Math.sin(a) * (24 + t * 36), { pal: CRIMSON, amp: 5, w: 3 * fade + 1, seed: seed + i });
    }
  },

  // 魔狱血刹 (Extreme Overkill — 狱血魔神一觉): Colossal Crimson Blood Greatsword plunges from the sky into a Blood Sea!
  bloodAwaken: (t, seed) => {
    setSmooth(true);
    const fade = t < 0.72 ? 1 : Math.max(0, 1 - (t - 0.72) / 0.28);
    // Colossal demonic blood-sea magic circle on the ground
    const seaR = 115 * Math.min(1, t * 2.6);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.58 * fade;
    ctx.fillStyle = radialGrad(64, 0, 8, 64, 0, seaR, [
      [0, "#ff4a68"], [0.45, "#b8082a"], [0.8, "rgba(72, 4, 18, 0.4)"], [1, "rgba(0,0,0,0)"],
    ], "#b8082a");
    ctx.beginPath(); ctx.ellipse(64, 0, seaR, seaR * 0.32, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#ff385c";
    ctx.lineWidth = 2.4 * fade;
    ctx.beginPath(); ctx.ellipse(64, 0, seaR * 0.9, seaR * 0.28, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();

    // Colossal Blood Greatsword hovering overhead (0..0.28), then plunging diagonally into the ground!
    const plunge = t < 0.26 ? 0 : Math.min(1, (t - 0.26) / 0.16);
    const tipX = 16 + plunge * 78;
    const tipY = -88 + plunge * 92;
    const hiltX = tipX - 54;
    const hiltY = tipY - 82;
    const sw = (14 - Math.max(0, t - 0.42) * 14) * fade;
    if (sw > 1) {
      // Main colossal blood blade
      bloodBeam(hiltX, hiltY, tipX, tipY, sw, fade);
      // Giant demonic crossguard
      const gx = hiltX + (tipX - hiltX) * 0.24, gy = hiltY + (tipY - hiltY) * 0.24;
      bloodBeam(gx - 22, gy + 14, gx + 22, gy - 14, sw * 0.52, fade);
    }

    // Impact blood dome & surging fissures after the colossal blood sword hits the floor
    if (t >= 0.34) {
      const imp = (t - 0.34) / 0.66;
      const impFade = 1 - imp;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.65 * impFade;
      ctx.fillStyle = radialGrad(94, -12, 4, 94, -12, 34 + imp * 96, [
        [0, "#fff0f4"], [0.3, "#ff2a4f"], [0.7, "rgba(160, 10, 38, 0.45)"], [1, "rgba(0,0,0,0)"],
      ], "#ff2a4f");
      ctx.beginPath(); ctx.arc(94, -12, 34 + imp * 96, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ring(94, 0, 26 + imp * 112, 10 + imp * 36, 5 * impFade + 1, { pal: MAGMA, gone: imp * 0.85 });
      for (let i = 0; i < 4; i++) {
        bolt(94, -16, 40 + i * 38, -96 - (i % 2) * 32, { pal: CRIMSON, amp: 9, w: 4 * impFade + 1, seed: seed + i * 13 });
      }
    }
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
  // Crimson-black blood heat aura shrouding the Berserker
  ctx.globalAlpha = 0.36 * pulse;
  ctx.fillStyle = radialGrad(sx, sy - 34, 4, sx, sy - 34, 34, [
    [0, "#ff3858"], [0.5, "rgba(195, 14, 44, 0.55)"], [1, "rgba(0,0,0,0)"],
  ], "#ff2e4c");
  ctx.beginPath(); ctx.arc(sx, sy - 34, 34, 0, Math.PI * 2); ctx.fill();

  // Rising boiling blood flames around feet & torso
  for (let i = 0; i < 6; i++) {
    const p = (t * 1.65 + i / 6) % 1;
    const bx = sx + Math.sin(t * 5.2 + i * 2.1) * 16;
    const by = sy - 4 - p * 56;
    const r = (1 - p) * 3.4 + 0.8;
    ctx.globalAlpha = Math.sin(p * Math.PI) * 0.85;
    ctx.fillStyle = i % 2 === 0 ? "#ff2446" : "#ff8c9e";
    ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill();
  }
  // Swirling crimson ring at feet
  ctx.globalAlpha = 0.65 * pulse;
  ctx.strokeStyle = "#ff2e4c";
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.ellipse(sx, sy, 23 + pulse * 3, 7.5, 0, t * 4, t * 4 + 4.4); ctx.stroke();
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
