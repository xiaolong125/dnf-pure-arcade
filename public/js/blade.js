// Authentic Original-DNF Berserker (狂战士 · 狱血魔神) blood-magic VFX renderer.
// Every effect is 100% deterministic (zero Math.random) so combat RNG & replay determinism stay intact.
import { EMBER, block, bolt, noise, ring } from "./pixels.js";
import { ctx, linearGrad, radialGrad, setSmooth } from "./screen.js";
import { game } from "./state.js";

const CRIMSON = ["#4a0616", "#d9163a", "#ff7a92", "#fff2e6"];
const MAGMA = ["#38040e", "#ff1e3c", "#ff7a45", "#fff4cc"];

// Helper: draw a glowing tapered crimson blood-energy slash between (x1,y1) and (x2,y2)
function bloodBeam(x1, y1, x2, y2, width, alpha = 1) {
  if (width <= 0.3 || alpha <= 0.01) return;
  ctx.save();
  ctx.lineCap = "round";
  ctx.globalAlpha = alpha * 0.78;
  ctx.strokeStyle = "#480212";
  ctx.lineWidth = width * 2.05;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();

  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = alpha * 0.88;
  ctx.strokeStyle = "#ff1838";
  ctx.lineWidth = width * 1.18;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();

  ctx.globalAlpha = alpha * 0.96;
  ctx.strokeStyle = "#ffe8ee";
  ctx.lineWidth = Math.max(1.2, width * 0.38);
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.restore();
}

// Helper: draw a thick boiling crimson blood-lava eruption geyser + popping blood bubbles
function bloodColumn(cx, cy, w, h, t, seed) {
  if (h <= 2 || w <= 1) return;
  ctx.save();
  ctx.globalAlpha = 0.86 * Math.min(1, (1 - t) * 2.2);
  const bodyGrad = linearGrad(cx, cy - h, cx, cy, [
    [0, "rgba(195, 10, 38, 0)"],
    [0.2, "rgba(210, 14, 46, 0.92)"],
    [0.72, "rgba(105, 6, 24, 0.96)"],
    [1, "rgba(52, 3, 14, 0.94)"],
  ], "#8a0c24");
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.62, cy);
  ctx.quadraticCurveTo(cx - w * 0.48, cy - h * 0.55, cx - w * 0.18, cy - h);
  ctx.lineTo(cx + w * 0.18, cy - h);
  ctx.quadraticCurveTo(cx + w * 0.48, cy - h * 0.55, cx + w * 0.62, cy);
  ctx.closePath();
  ctx.fill();

  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = 0.86 * Math.min(1, (1 - t) * 2.0);
  const coreGrad = linearGrad(cx, cy - h * 0.96, cx, cy, [
    [0, "rgba(255, 70, 92, 0)"],
    [0.2, "#ff2a4d"],
    [0.65, "#ff6852"],
    [1, "#ffebd0"],
  ], "#ff2a4d");
  ctx.fillStyle = coreGrad;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.32, cy);
  ctx.quadraticCurveTo(cx - w * 0.22, cy - h * 0.5, cx, cy - h * 0.96);
  ctx.quadraticCurveTo(cx + w * 0.22, cy - h * 0.5, cx + w * 0.32, cy);
  ctx.closePath();
  ctx.fill();

  // Boiling crimson blood bubbles bursting upward out of the column
  for (let i = 0; i < 4; i++) {
    const p = (t * 1.75 + i * 0.24) % 1;
    const dx = noise(seed + i * 13) * w * (0.65 + p * 0.85);
    const dy = -h * (0.35 + p * 0.78) + p * p * 22;
    const r = (1 - p) * (3.2 + (i % 2) * 1.6);
    ctx.globalAlpha = (1 - p) * 0.92;
    ctx.fillStyle = i % 2 === 0 ? "#ff1c3c" : "#ff9678";
    ctx.beginPath(); ctx.arc(cx + dx, cy + dy, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// Flying giant red 「十」 Gore Cross wave projectile (launched by 十字斩!)
export function renderBloodCrossWave(p) {
  const sx = Math.round(p.x - game.camX);
  const sy = Math.round(p.z - 32);
  const fade = Math.min(1, p.left / 55);
  const pulse = 0.88 + 0.12 * Math.sin(p.age * 28);
  const hSpan = 34 * pulse, vSpan = 36 * pulse;
  ctx.save();
  setSmooth(true);
  ctx.translate(sx, sy);
  if (p.dir < 0) ctx.scale(-1, 1);

  // Dark crimson trailing afterimage
  ctx.globalAlpha = 0.45 * fade;
  ctx.fillStyle = radialGrad(-8, 0, 2, -8, 0, 42, [
    [0, "#ff2244"], [0.55, "rgba(175, 8, 34, 0.45)"], [1, "rgba(0,0,0,0)"],
  ], "#ff2244");
  ctx.beginPath(); ctx.arc(-8, 0, 42, 0, Math.PI * 2); ctx.fill();

  // Iconic bold DNF 「十」 Blood Cross flying forward!
  bloodBeam(0, -vSpan, 4, vSpan, 8.2 * pulse, fade);
  bloodBeam(-hSpan, 2, hSpan * 1.12, -2, 8.6 * pulse, fade);

  // Razor leading edge glint + trailing crimson droplets
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = 0.92 * fade;
  ctx.fillStyle = "#fff0f4";
  ctx.beginPath(); ctx.arc(2, 0, 5.5, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 4; i++) {
    const dx = -12 - i * 11;
    const dy = Math.sin(p.age * 16 + i * 2.1) * 14;
    ctx.fillStyle = i % 2 ? "#ff2244" : "#ff8da0";
    ctx.beginPath(); ctx.arc(dx, dy, 2.4 * (1 - i * 0.18), 0, Math.PI * 2); ctx.fill();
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

  // 十字斩 (True DNF Gore Cross): Vertical cleave -> Horizontal cross slash right in front!
  bloodCross: (t) => {
    setSmooth(true);
    const cx = 38, cy = -34;
    const grow = Math.min(1, t / 0.22);
    const fade = t < 0.52 ? 1 : Math.max(0, 1 - (t - 0.52) / 0.48);
    const vSpan = (36 + t * 18) * grow;
    const w = (9 - t * 4.5) * Math.min(1, grow * 1.4);

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.46 * fade;
    ctx.fillStyle = radialGrad(cx, cy, 2, cx, cy, vSpan * 1.25, [
      [0, "#ff3858"], [0.45, "rgba(200, 10, 42, 0.58)"], [1, "rgba(0,0,0,0)"],
    ], "#ff2244");
    ctx.beginPath(); ctx.arc(cx, cy, vSpan * 1.25, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Vertical slash first, then snapping horizontal cross slash!
    bloodBeam(cx - 5, cy - vSpan, cx + 5, cy + vSpan, w, fade);
    if (t > 0.14) {
      const hGrow = Math.min(1, (t - 0.14) / 0.18);
      const hSpan = (44 + t * 22) * hGrow;
      bloodBeam(cx - hSpan, cy + 3, cx + hSpan, cy - 5, w * 1.12, fade);
    }
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.92 * fade;
    ctx.fillStyle = "#fff0f4";
    ctx.beginPath(); ctx.arc(cx, cy, 4.5 + (1 - t) * 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ring(cx, 0, 16 + t * 44, 5 + t * 14, 2.8 * fade + 0.5, { pal: CRIMSON, gone: t * 0.85 });
  },

  // 崩山击 (True DNF Mountainous Wheel): Wide splashing crimson blood pool + domed blood wave curtain + flying blood chunks!
  bloodMountain: (t, seed) => {
    setSmooth(true);
    const ox = 36;
    const fade = t < 0.60 ? 1 : Math.max(0, 1 - (t - 0.60) / 0.40);
    const spread = 66 + Math.min(1, t * 2.2) * 52;
    const waveH = (t < 0.24 ? t / 0.24 : Math.max(0.1, 1 - (t - 0.24) / 0.76)) * 64;

    // Wide boiling dark-crimson blood puddle splashed across the lane
    ctx.save();
    ctx.globalAlpha = 0.84 * fade;
    ctx.fillStyle = radialGrad(ox, 0, 6, ox, 0, spread, [
      [0, "#ff2646"], [0.46, "#a80824"], [0.80, "rgba(62, 3, 14, 0.82)"], [1, "rgba(0,0,0,0)"],
    ], "#a80824");
    ctx.beginPath(); ctx.ellipse(ox, 0, spread, spread * 0.36, 0, 0, Math.PI * 2); ctx.fill();

    // Iconic DNF Mountainous Wheel: Wide arching blood-splash wave crown surging out of the impact!
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.80 * fade;
    const crownGrad = linearGrad(ox, -waveH, ox, 4, [
      [0, "rgba(255, 70, 92, 0.15)"],
      [0.35, "rgba(255, 24, 56, 0.88)"],
      [1, "rgba(130, 6, 28, 0.92)"],
    ], "#ff1e3c");
    ctx.fillStyle = crownGrad;
    ctx.beginPath();
    ctx.moveTo(ox - spread * 0.82, 2);
    for (let i = 0; i <= 8; i++) {
      const u = i / 8;
      const x = ox + (u * 2 - 1) * spread * 0.82;
      const peak = Math.sin(u * Math.PI) * waveH * (0.72 + 0.38 * Math.abs(Math.sin(i * 2.1 + 0.6)));
      ctx.lineTo(x, -peak);
    }
    ctx.lineTo(ox + spread * 0.82, 2);
    ctx.closePath();
    ctx.fill();

    // Arcing crimson blood splashes flying outward from the smash!
    for (let i = 0; i < 10; i++) {
      const ang = -0.15 - (i / 9) * (Math.PI - 0.3);
      const dist = (22 + (i % 3) * 14) + t * 76;
      const bx = ox + Math.cos(ang) * dist;
      const by = Math.sin(ang) * dist * 0.68 + t * t * 44;
      const r = (1 - t * 0.7) * (2.6 + (i % 3) * 1.1);
      ctx.globalAlpha = fade * 0.92;
      ctx.fillStyle = i % 3 === 0 ? "#ffb4a2" : "#ff1e3c";
      ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // Concentric heavy crimson impact rings
    ring(ox, 0, 26 + t * 88, 9 + t * 30, 5 * fade + 1, { pal: MAGMA, gone: t * 0.85 });
    ring(ox, 0, 14 + t * 56, 5 + t * 18, 3 * fade + 0.5, { pal: CRIMSON, gone: t * 0.9 });
  },

  // 怒气爆发 (True DNF Outrage Break — 红眼灵魂技!): Giant boiling circular blood volcano + bubbling magma spheres!
  outrageBreak: (t, seed) => {
    setSmooth(true);
    const fade = t < 0.74 ? 1 : Math.max(0, 1 - (t - 0.74) / 0.26);
    const sigR = 64 + Math.min(1, t * 2.8) * 38;

    // Massive glowing circular crimson blood pool beneath the Berserker
    ctx.save();
    ctx.globalAlpha = 0.84 * fade;
    ctx.fillStyle = radialGrad(0, 0, 8, 0, 0, sigR, [
      [0, "#ff485e"], [0.42, "#c80a2a"], [0.78, "rgba(72, 4, 18, 0.8)"], [1, "rgba(0,0,0,0)"],
    ], "#c80a2a");
    ctx.beginPath(); ctx.ellipse(0, 0, sigR, sigR * 0.36, 0, 0, Math.PI * 2); ctx.fill();

    ctx.globalCompositeOperation = "lighter";
    ctx.strokeStyle = "#ff2e4c";
    ctx.lineWidth = 2.6 * fade;
    ctx.beginPath(); ctx.ellipse(0, 0, sigR * 0.92, sigR * 0.32, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();

    // 9 thick roiling crimson blood-lava pillars surging across 4 rapid eruption pulses!
    const pillars = [
      [-64, 4, 22, 86, 0.05],
      [-44, -10, 26, 108, 0.02],
      [-24, 9, 28, 126, 0.00],
      [-4, -8, 32, 138, 0.00],
      [14, 10, 30, 132, 0.01],
      [34, -7, 26, 114, 0.03],
      [54, 6, 22, 94, 0.05],
      [70, -2, 18, 76, 0.07],
    ];
    for (let i = 0; i < pillars.length; i++) {
      const [dx, dz, w, maxH, delay] = pillars[i];
      const u = Math.max(0, (t - delay) / (1 - delay));
      if (u <= 0) continue;
      // 4-pulse boiling volcano oscillation matching the 4-hit Outrage Break!
      const env = u < 0.14 ? u / 0.14 : u < 0.72 ? 0.82 + 0.18 * Math.sin(u * 28 + i) : Math.max(0, 1 - (u - 0.72) / 0.28);
      bloodColumn(dx, dz, w * (0.92 + 0.2 * env), maxH * env, u, seed + i * 11);
    }

    // Iconic DNF boiling blood-bubbles swelling and bursting above the eruption!
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 12; i++) {
      const bp = (t * 2.1 + i * 0.19) % 1;
      const bx = (noise(i * 17 + 3) * 0.92) * 68;
      const by = -10 - bp * 115;
      const br = (3.5 + (i % 3) * 2.4) * Math.sin(bp * Math.PI);
      ctx.globalAlpha = fade * Math.sin(bp * Math.PI) * 0.9;
      ctx.fillStyle = i % 3 === 0 ? "#ffd8c4" : "#ff1e40";
      ctx.beginPath(); ctx.arc(bx, by, Math.max(0.8, br), 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // Pulsing ground eruption shockwaves (synced to multi-hit cadence)
    const waveR = 22 + ((t * 2.4) % 1) * 86;
    ring(0, 0, waveR, waveR * 0.34, 4.5 * fade + 1, { pal: MAGMA, gone: ((t * 2.4) % 1) * 0.85 });
  },

  // 崩山裂地斩 (大崩): Massive forward crimson magma canyon + towering blood volcano wave!
  bloodRupture: (t, seed) => {
    setSmooth(true);
    const fade = t < 0.66 ? 1 : Math.max(0, 1 - (t - 0.66) / 0.34);
    ctx.save();
    ctx.globalAlpha = 0.86 * fade;
    ctx.fillStyle = radialGrad(72, 0, 8, 72, 0, 108, [
      [0, "#ff4838"], [0.46, "#b80824"], [0.82, "rgba(56, 3, 14, 0.78)"], [1, "rgba(0,0,0,0)"],
    ], "#b80824");
    ctx.beginPath(); ctx.ellipse(72, 0, 108, 34, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    for (let i = 0; i < 8; i++) {
      const u = Math.max(0, (t - i * 0.032) / 0.82);
      if (u <= 0 || u >= 1) continue;
      const env = u < 0.18 ? u / 0.18 : Math.max(0, 1 - (u - 0.18) / 0.82);
      const dx = 16 + i * 20;
      const dz = i % 2 === 0 ? -8 : 8;
      bloodColumn(dx, dz, 20 + (i % 3) * 5, (84 + (i % 2) * 34) * env, u, seed + i * 9);
    }
    ring(64, 0, 28 + t * 96, 10 + t * 32, 5 * fade + 1, { pal: MAGMA, gone: t * 0.84 });
  },

  // 嗜魂封魔斩 (True DNF 大吸 / Bloody Twister): Huge front crimson blood tornado suction -> Colossal horizontal blood cleave!
  bloodVortex: (t) => {
    setSmooth(true);
    const cx = 56, cy = -34;
    const isBlast = t >= 0.70;
    if (!isBlast) {
      const u = t / 0.70;
      const r = 56 * (0.48 + 0.62 * Math.sin(Math.min(1, u * 1.5) * Math.PI * 0.5)) * (1 - Math.max(0, u - 0.86) * 2.5);
      ctx.save();
      // Deep black-crimson tornado funnel core
      ctx.globalAlpha = 0.86;
      ctx.fillStyle = radialGrad(cx, cy, 3, cx, cy, Math.max(8, r), [
        [0, "#120106"], [0.30, "#7a041c"], [0.68, "rgba(240, 18, 52, 0.68)"], [1, "rgba(0,0,0,0)"],
      ], "#7a041c");
      ctx.beginPath(); ctx.arc(cx, cy, Math.max(8, r), 0, Math.PI * 2); ctx.fill();

      // 8 fierce inward-spiraling crimson wind ribbons pulling everything into the blade!
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < 8; i++) {
        const baseA = (i / 8) * Math.PI * 2 - t * 18;
        ctx.strokeStyle = i % 2 === 0 ? "#ff1c42" : "#ff8da4";
        ctx.lineWidth = 3.0 - (i % 2) * 0.9;
        ctx.globalAlpha = 0.82;
        ctx.beginPath();
        for (let s = 0; s <= 11; s++) {
          const frac = s / 11;
          const rad = (r * 1.38) * (1 - frac * 0.86);
          const ang = baseA + frac * 2.6;
          const px = cx + Math.cos(ang) * rad;
          const py = cy + Math.sin(ang) * rad * 0.72;
          if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.restore();
      // Contracting suction shockwaves on the floor
      for (let k = 0; k < 2; k++) {
        const pullR = 88 * (1 - ((t * 2.8 + k * 0.5) % 1)) + 12;
        ring(cx, 0, pullR, pullR * 0.34, 2.8, { pal: CRIMSON, gone: 0.2 });
      }
    } else {
      // Finale: COLOSSAL DNF 大吸 horizontal crimson blood-blade cleave!
      const b = (t - 0.70) / 0.30;
      const fade = 1 - b;
      const span = 78 * (0.45 + b * 0.85);
      bloodBeam(cx - span, cy - 6, cx + span * 1.15, cy + 10, 15 * fade + 2.5, fade);
      bloodBeam(cx - span * 0.7, cy + 14, cx + span * 0.85, cy - 18, 9 * fade + 1.5, fade);
      ring(cx, 0, 26 + b * 92, 9 + b * 30, 5 * fade + 1, { pal: MAGMA, gone: b * 0.85 });
    }
  },

  // 血气之刃 (Blood Sword): Giant condensed crimson greatsword lance thrusting forward + detonation
  bloodSwordThrust: (t) => {
    setSmooth(true);
    const fade = 1 - t;
    const ext = Math.min(1, t * 3.4);
    const x0 = 18, x1 = 18 + 94 * ext, y = -34;
    bloodBeam(x0, y, x1, y, 9.5 * fade + 2, fade);
    bloodBeam(x0 + 14, y - 18 * fade, x0 + 14, y + 18 * fade, 4.5 * fade + 1, fade);
    ring(x1, y, 6 + t * 16, 14 + t * 24, 2.8 * fade + 0.5, { pal: CRIMSON, gone: t * 0.85 });
  },

  // 暴走 / 血之狂暴 (Frenzy Roar): Shattering demonic blood shockwaves & rising crimson inferno around hero
  frenzyRoar: (t, seed) => {
    setSmooth(true);
    const fade = 1 - t;
    bloodColumn(0, 0, 44 * (0.7 + t * 0.6), 104 * Math.min(1, t * 2.6) * fade, t, seed);
    ring(0, 0, 20 + t * 76, 7 + t * 24, 4.5 * fade + 1, { pal: MAGMA, gone: t * 0.85 });
    ring(0, -28, 14 + t * 52, 14 + t * 52, 3 * fade + 0.5, { pal: CRIMSON, gone: t * 0.85 });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + t * 4;
      bolt(0, -26, Math.cos(a) * (26 + t * 50), -26 + Math.sin(a) * (26 + t * 38), { pal: CRIMSON, amp: 5, w: 3.2 * fade + 1, seed: seed + i });
    }
  },

  // 魔狱血刹 (Extreme Overkill — 狱血魔神一觉): Colossal Crimson Blood Demon Greatsword plunges into a Blood Sea!
  bloodAwaken: (t, seed) => {
    setSmooth(true);
    const fade = t < 0.75 ? 1 : Math.max(0, 1 - (t - 0.75) / 0.25);
    const seaR = 132 * Math.min(1, t * 2.5);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.62 * fade;
    ctx.fillStyle = radialGrad(72, 0, 8, 72, 0, seaR, [
      [0, "#ff4a68"], [0.46, "#b8082a"], [0.82, "rgba(72, 4, 18, 0.45)"], [1, "rgba(0,0,0,0)"],
    ], "#b8082a");
    ctx.beginPath(); ctx.ellipse(72, 0, seaR, seaR * 0.34, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#ff2e52";
    ctx.lineWidth = 2.8 * fade;
    ctx.beginPath(); ctx.ellipse(72, 0, seaR * 0.92, seaR * 0.30, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();

    // Colossal 170px Blood Demon Greatsword hovering overhead & absorbing blood streams, then plunging down!
    const plunge = t < 0.26 ? 0 : Math.min(1, (t - 0.26) / 0.16);
    const tipX = 18 + plunge * 86;
    const tipY = -96 + plunge * 100;
    const hiltX = tipX - 62;
    const hiltY = tipY - 94;
    const sw = (17 - Math.max(0, t - 0.44) * 16) * fade;
    if (sw > 1) {
      bloodBeam(hiltX, hiltY, tipX, tipY, sw, fade);
      const gx = hiltX + (tipX - hiltX) * 0.24, gy = hiltY + (tipY - hiltY) * 0.24;
      bloodBeam(gx - 28, gy + 18, gx + 28, gy - 18, sw * 0.56, fade);
    }

    if (t >= 0.34) {
      const imp = (t - 0.34) / 0.66;
      const impFade = 1 - imp;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.72 * impFade;
      ctx.fillStyle = radialGrad(104, -14, 6, 104, -14, 40 + imp * 112, [
        [0, "#fff0f4"], [0.3, "#ff2248"], [0.72, "rgba(165, 8, 36, 0.5)"], [1, "rgba(0,0,0,0)"],
      ], "#ff2248");
      ctx.beginPath(); ctx.arc(104, -14, 40 + imp * 112, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ring(104, 0, 30 + imp * 126, 12 + imp * 40, 5.5 * impFade + 1, { pal: MAGMA, gone: imp * 0.85 });
      for (let i = 0; i < 4; i++) {
        bolt(104, -16, 44 + i * 42, -106 - (i % 2) * 34, { pal: CRIMSON, amp: 9, w: 4.2 * impFade + 1, seed: seed + i * 13 });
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
  ctx.globalAlpha = 0.38 * pulse;
  ctx.fillStyle = radialGrad(sx, sy - 36, 4, sx, sy - 36, 36, [
    [0, "#ff2a4d"], [0.52, "rgba(195, 10, 42, 0.58)"], [1, "rgba(0,0,0,0)"],
  ], "#ff2446");
  ctx.beginPath(); ctx.arc(sx, sy - 36, 36, 0, Math.PI * 2); ctx.fill();

  for (let i = 0; i < 6; i++) {
    const p = (t * 1.65 + i / 6) % 1;
    const bx = sx + Math.sin(t * 5.2 + i * 2.1) * 18;
    const by = sy - 4 - p * 60;
    const r = (1 - p) * 3.6 + 0.9;
    ctx.globalAlpha = Math.sin(p * Math.PI) * 0.88;
    ctx.fillStyle = i % 2 === 0 ? "#ff1c3c" : "#ff8c9e";
    ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 0.68 * pulse;
  ctx.strokeStyle = "#ff2446";
  ctx.lineWidth = 1.7;
  ctx.beginPath(); ctx.ellipse(sx, sy, 24 + pulse * 3, 8, 0, t * 4, t * 4 + 4.4); ctx.stroke();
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
