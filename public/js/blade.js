// Original 60fps HD Anime Swordsmanship VFX Engine — 「绯刃剑豪 · 瞬影连斩流」 (Crimson Phantom Blade).
// Pure fluid 60fps Canvas 2D geometry: tapered Bezier blade ribbons, delayed Vergil/iaijutsu spatial flash-cut
// lines, 3D-foreshortened helical blade-wind rings, crimson eclipse shockwaves, and razor diamond sparks.
// 100% deterministic (zero Math.random) so combat RNG & replay determinism stay intact.
import { block, bolt, noise, ring } from "./pixels.js";
import { ctx, linearGrad, radialGrad, setSmooth } from "./screen.js";
import { game } from "./state.js";

const CRIMSON = ["#1a020a", "#c8082a", "#ff2450", "#fff0f5"];
const BLOOD_DARK = ["#0e0105", "#7a041a", "#e61238", "#ffc8d6"];

// Deterministic pseudo-random in [0, 1) — zero Math.random consumption
function hash01(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

// Smooth tapered 60fps elliptical crescent sword-slash ribbon with ink edge, crimson body & incandescent white core
function drawSlashRibbon(cx, cy, rx, ry, a0, a1, maxW, {
  tilt = 0,
  alpha = 1,
  ink = "#1c020a",
  mid = "#e60e38",
  bright = "#ff3864",
  core = "#fff6f9",
  notches = true,
  bloom = 0.55,
} = {}) {
  if (alpha <= 0.01 || Math.abs(a1 - a0) < 0.04 || maxW <= 0.5) return;
  const steps = 26;
  const outer = [];
  const inner = [];
  const coreInner = [];

  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const a = a0 + (a1 - a0) * u;
    const ca = Math.cos(a), sa = Math.sin(a);
    // Asymmetric anime smear profile: sharper tapered tail, fuller swept leading blade edge
    const env = Math.pow(Math.sin(u * Math.PI), 0.72) * (0.42 + 0.72 * Math.pow(u, 0.55));
    const notch = notches && i > 2 && i < steps - 3
      ? 1 - 0.16 * Math.max(0, Math.sin(u * 26)) * (1 - u * 0.65)
      : 1;
    const w = maxW * env * notch;
    const ox = ca * rx, oy = sa * ry;
    const ix = ca * Math.max(2, rx - w), iy = sa * Math.max(2, ry - w * (ry / Math.max(1, rx)));
    const cw = Math.max(0.8, w * 0.30);
    const cix = ca * Math.max(2, rx - cw), ciy = sa * Math.max(2, ry - cw * (ry / Math.max(1, rx)));
    outer.push([ox, oy]);
    inner.push([ix, iy]);
    coreInner.push([cix, ciy]);
  }

  const tracePoly = (oPts, iPts) => {
    ctx.beginPath();
    ctx.moveTo(oPts[0][0], oPts[0][1]);
    for (let i = 1; i < oPts.length; i++) ctx.lineTo(oPts[i][0], oPts[i][1]);
    for (let i = iPts.length - 1; i >= 0; i--) ctx.lineTo(iPts[i][0], iPts[i][1]);
    ctx.closePath();
  };

  ctx.save();
  setSmooth(true);
  ctx.translate(cx, cy);
  if (tilt) ctx.rotate(tilt);

  // 1. Crisp dark obsidian-crimson anime ink outline (makes sword arcs pop on every dungeon background!)
  ctx.globalAlpha = alpha * 0.86;
  tracePoly(outer, inner);
  ctx.fillStyle = ink;
  ctx.fill();
  ctx.lineWidth = 2.0;
  ctx.strokeStyle = ink;
  ctx.stroke();

  // 2. Saturated crimson-scarlet ribbon body
  const head = outer[Math.floor(steps * 0.82)];
  const tail = outer[Math.floor(steps * 0.12)];
  ctx.globalAlpha = alpha * 0.94;
  ctx.fillStyle = linearGrad(tail[0], tail[1], head[0], head[1], [
    [0, "rgba(110, 4, 24, 0.25)"],
    [0.35, mid],
    [0.82, bright],
    [1, core],
  ], mid);
  tracePoly(outer, inner);
  ctx.fill();

  // 3. Incandescent razor-white leading cutting edge
  ctx.globalAlpha = alpha * 0.98;
  ctx.fillStyle = core;
  tracePoly(outer, coreInner);
  ctx.fill();

  // 4. Additive neon crimson bloom pass
  if (bloom > 0) {
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = alpha * bloom;
    ctx.fillStyle = bright;
    tracePoly(outer, inner);
    ctx.fill();
  }

  // 5. Fine kinetic trailing speed-arc lines along the sweep
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = alpha * 0.58;
  ctx.strokeStyle = core;
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  for (let i = Math.floor(steps * 0.25); i <= Math.floor(steps * 0.92); i++) {
    const p = outer[i];
    if (i === Math.floor(steps * 0.25)) ctx.moveTo(p[0] * 1.05, p[1] * 1.05);
    else ctx.lineTo(p[0] * 1.05, p[1] * 1.05);
  }
  ctx.stroke();

  ctx.restore();
}

// Razor-sharp anime iaijutsu / Vergil dimensional flash-cut needle line!
function drawFlashCut(x1, y1, x2, y2, maxThick, progress, {
  alpha = 1,
  glow = "#ff1e4a",
  mid = "#d80830",
  core = "#ffffff",
  shatter = false,
} = {}) {
  if (alpha <= 0.01) return;
  const dx = x2 - x1, dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 2) return;
  const ang = Math.atan2(dy, dx);
  const mx = (x1 + x2) * 0.5, my = (y1 + y2) * 0.5;
  const extend = Math.min(1, progress / 0.18);
  const halfLen = (len * 0.5) * (0.25 + 0.75 * extend);
  const thick = maxThick * (progress < 0.25 ? (0.4 + 0.6 * (progress / 0.25)) : Math.max(0.18, 1 - (progress - 0.25) * 0.78));

  ctx.save();
  setSmooth(true);
  ctx.translate(mx, my);
  ctx.rotate(ang);

  const spindle = (hl, th) => {
    ctx.beginPath();
    ctx.moveTo(-hl, 0);
    ctx.quadraticCurveTo(0, -th, hl, 0);
    ctx.quadraticCurveTo(0, th, -hl, 0);
    ctx.closePath();
  };

  // Obsidian-crimson spatial rift backing
  ctx.globalAlpha = alpha * 0.82;
  ctx.fillStyle = "#140107";
  spindle(halfLen * 1.04, thick * 1.45);
  ctx.fill();

  // Saturated glowing crimson outer flare
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = alpha * 0.72;
  ctx.fillStyle = glow;
  spindle(halfLen * 1.02, thick * 1.15);
  ctx.fill();

  // Mid arterial crimson blade body
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = alpha * 0.92;
  ctx.fillStyle = mid;
  spindle(halfLen, thick * 0.78);
  ctx.fill();

  // Blinding razor-white center needle
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = alpha;
  ctx.fillStyle = core;
  spindle(halfLen * 0.94, Math.max(0.65, thick * 0.36));
  ctx.fill();

  // Optional shattering dimensional light-slashes bursting off the rift!
  if (shatter && progress > 0.35) {
    const sp = (progress - 0.35) / 0.65;
    const sa = alpha * (1 - sp);
    ctx.globalAlpha = sa * 0.88;
    ctx.strokeStyle = core;
    ctx.lineWidth = 1.2 * (1 - sp * 0.5);
    for (let k = -2; k <= 2; k++) {
      const ox = k * (halfLen * 0.34);
      const off = (6 + sp * 22) * (k % 2 === 0 ? 1 : -1);
      ctx.beginPath();
      ctx.moveTo(ox - 5, off * 0.25);
      ctx.lineTo(ox + 7, off);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// Crisp anime 4-point diamond star clash glint
function drawCrossGlint(cx, cy, size, rot, alpha, color = "#ff2450") {
  if (alpha <= 0.01 || size <= 1) return;
  ctx.save();
  setSmooth(true);
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.globalCompositeOperation = "lighter";

  ctx.globalAlpha = alpha * 0.42;
  ctx.fillStyle = radialGrad(0, 0, 1, 0, 0, size * 0.85, [
    [0, "#ffffff"], [0.35, color], [1, "rgba(0,0,0,0)"],
  ], color);
  ctx.beginPath(); ctx.arc(0, 0, size * 0.85, 0, Math.PI * 2); ctx.fill();

  const star = (rLong, rShort, col, a) => {
    ctx.globalAlpha = a;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(0, -rLong); ctx.lineTo(rShort, -rShort);
    ctx.lineTo(rLong, 0); ctx.lineTo(rShort, rShort);
    ctx.lineTo(0, rLong); ctx.lineTo(-rShort, rShort);
    ctx.lineTo(-rLong, 0); ctx.lineTo(-rShort, -rShort);
    ctx.closePath(); ctx.fill();
  };
  star(size, size * 0.16, color, alpha * 0.88);
  star(size * 0.76, size * 0.09, "#ffffff", alpha);
  ctx.restore();
}

// Deterministic flying razor diamond blade-sparks (zero Math.random)
function drawBladeSparks(cx, cy, count, radiusX, radiusY, t, seed, color = "#ff2a55") {
  const fade = t < 0.55 ? 1 : Math.max(0, 1 - (t - 0.55) / 0.45);
  if (fade <= 0.01) return;
  ctx.save();
  setSmooth(true);
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < count; i++) {
    const h1 = hash01(seed + i * 3.17);
    const h2 = hash01(seed + i * 7.31 + 19);
    const ang = h1 * Math.PI * 2;
    const dist = (0.28 + 0.72 * h2) * (0.25 + 0.85 * Math.sqrt(t));
    const px = cx + Math.cos(ang) * radiusX * dist;
    const py = cy + Math.sin(ang) * radiusY * dist - t * 14 * h2;
    const len = (5 + 6 * h1) * fade;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(ang);
    ctx.globalAlpha = fade * (0.65 + 0.35 * h1);
    ctx.fillStyle = i % 3 === 0 ? "#ffffff" : color;
    ctx.beginPath();
    ctx.moveTo(-len, 0); ctx.lineTo(0, -1.6); ctx.lineTo(len, 0); ctx.lineTo(0, 1.6);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

// Flying 60fps sleek crescent sword wave projectile (launched by 瞬影拔刀斩!)
export function renderBloodCrossWave(p) {
  const sx = Math.round(p.x - game.camX);
  const sy = Math.round(p.z - 32);
  const fade = Math.min(1, p.left / 48);
  const pulse = 0.96 + 0.06 * Math.sin(p.age * 32);
  ctx.save();
  ctx.translate(sx, sy);
  if (p.dir < 0) ctx.scale(-1, 1);

  // Subtle crimson air-wake behind the flying razor crescent
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = 0.28 * fade;
  ctx.fillStyle = radialGrad(-8, 0, 2, -8, 0, 26, [
    [0, "#ff2a55"], [0.55, "rgba(180, 10, 38, 0.34)"], [1, "rgba(0,0,0,0)"],
  ], "#e60e38");
  ctx.beginPath(); ctx.ellipse(-8, 0, 28, 20, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // Sharp forward-curving 60fps crimson-white crescent sword wave + intersecting iaido flash streak
  drawSlashRibbon(-10, 0, 28 * pulse, 30 * pulse, -1.28, 1.28, 13, {
    alpha: fade, bloom: 0.52, notches: true,
  });
  drawFlashCut(-22, 0, 22, 0, 3.2, 0.35, { alpha: fade * 0.82 });
  ctx.restore();
}

const DRAW = {
  // Backstep (后跳) crisp crimson shadow streak
  bloodStep: (t, seed, sl) => {
    const dx = (sl.x - sl.owner.x) * sl.facing, dz = sl.z - sl.owner.z;
    drawFlashCut(0, -28, dx, dz - 22, 4.0 * (1 - t) + 0.8, t, { alpha: 1 - t * 0.75 });
    ring(dx, dz, 8 + t * 14, 3 + t * 5, 1.6, { pal: BLOOD_DARK, gone: t * 0.85 });
  },

  // A: 升龙破空斩 (Skyward Fang) — Tall 60fps sweeping vertical-crescent launch ribbon + rising diamond sparks!
  skywardFang: (t) => {
    const fade = t < 0.58 ? 1 : Math.max(0, 1 - (t - 0.58) / 0.42);
    const sweep = Math.min(1, t / 0.34);
    const ease = 1 - (1 - sweep) * (1 - sweep);
    const aHead = 1.05 - ease * 3.15;
    const aTail = 1.15 - Math.max(0, (t - 0.16) / 0.84) * 2.95;
    drawSlashRibbon(12, -32, 46, 52, aTail, aHead, 16, {
      tilt: -0.18, alpha: fade, mid: "#d80a30", bright: "#ff335c", core: "#ffffff", bloom: 0.48,
    });
    drawFlashCut(18, -6, 46, -68, 4.2, t, { alpha: fade * 0.85 });
    drawCrossGlint(40, -56, 16 * (1 - t * 0.6), t * 2, fade * 0.82);
    drawBladeSparks(28, -36, 7, 26, 36, t, 11);
  },

  // S: 瞬影拔刀斩 (Phantom Iaido Draw) —
  // Phase 1 (t < 0.38): Blinding razor horizontal flash-cut slicing cleanly through enemies during dash!
  // Phase 2 (t >= 0.38): Delayed spatial cross-cut DETONATION with shattering diamond star flash!
  phantomIaido: (t) => {
    const fade = t < 0.74 ? 1 : Math.max(0, 1 - (t - 0.74) / 0.26);
    if (t < 0.40) {
      const u = t / 0.40;
      // Wide sweeping horizontal drawing ribbon + piercing 140px iaido cut line
      const head = -1.4 + u * 2.7;
      const tail = -1.6 + Math.max(0, u - 0.22) * 2.4;
      drawSlashRibbon(22, -30, 68, 22, tail, head, 13, {
        alpha: 0.92, bloom: 0.48,
      });
      drawFlashCut(-28, -32, 92, -32, 5.2, u * 0.5, { alpha: 1 });
      drawCrossGlint(36, -32, 18 * Math.sin(u * Math.PI), u * 1.5, 0.9);
    } else {
      const b = (t - 0.40) / 0.60;
      const pop = Math.min(1, b / 0.16);
      // Horizontal rift snaps open + intersecting vertical dimensional cleave bursts through!
      drawFlashCut(-24, -32, 96, -32, 5.8, 0.35 + b * 0.65, { alpha: fade, shatter: true });
      drawFlashCut(38, -76, 38, 12, 6.2 * pop, b, { alpha: fade, shatter: true });
      drawSlashRibbon(38, -32, 34 + b * 14, 38 + b * 12, -2.1 + b * 1.2, 0.9 + b * 0.9, 11 * fade, {
        alpha: fade * 0.85, bloom: 0.55,
      });
      drawCrossGlint(38, -32, 26 * (1 - b * 0.55), b * 1.8, fade);
      drawBladeSparks(38, -32, 10, 48, 34, b, 37);
      ring(38, 0, 14 + b * 36, 4 + b * 11, 2.0 * fade + 0.3, { pal: CRIMSON, gone: b * 0.88 });
    }
  },

  // D (Takeoff): 陨月跃斩空中旋轮 — 360° glowing crimson moon-wheel wrapping the vaulting hero!
  crescentVault: (t) => {
    const fade = t < 0.72 ? 1 : Math.max(0, 1 - (t - 0.72) / 0.28);
    const spin = t * Math.PI * 3.8;
    drawSlashRibbon(2, -32, 38, 38, spin - 2.3, spin, 14, {
      alpha: fade * 0.92, bloom: 0.50,
    });
    drawSlashRibbon(2, -32, 30, 30, spin + 0.9, spin + 3.0, 9, {
      alpha: fade * 0.68, mid: "#9e0624", bright: "#ff2a55", bloom: 0.35,
    });
  },

  // D (Touchdown): 陨月跃斩落地裂斩 — Crisp downward vertical cleave + sleek 2.5D crescent ground wave + 3 fanning blade-rays!
  crescentSlam: (t) => {
    const ox = 32;
    const pop = Math.min(1, t / 0.14);
    const ease = 1 - (1 - pop) * (1 - pop);
    const fade = t < 0.68 ? 1 : Math.max(0, 1 - (t - 0.68) / 0.32);

    // Subtle crimson impact glow on floor
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.32 * fade;
    ctx.fillStyle = radialGrad(ox, 0, 4, ox, 0, 68 * (0.65 + 0.35 * ease), [
      [0, "#ff2a55"], [0.5, "rgba(175, 8, 36, 0.36)"], [1, "rgba(0,0,0,0)"],
    ], "#e60e38");
    ctx.beginPath(); ctx.ellipse(ox, 0, 68 * (0.65 + 0.35 * ease), 21 * (0.65 + 0.35 * ease), 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Downward heavy moon-cleave arc right at impact point
    if (t < 0.55) {
      const u = t / 0.55;
      drawSlashRibbon(ox - 10, -34, 52, 48, -2.5 + u * 1.1, 0.48 + u * 0.25, 18 * (1 - u * 0.45), {
        alpha: 1 - u * 0.7, bloom: 0.55,
      });
    }

    // 3 fanning razor ground blade-rays slicing out from the greatsword impact!
    const rayLen = 28 + 56 * ease;
    drawFlashCut(ox - 6, 0, ox + rayLen, 0, 5.2 * fade, t, { alpha: fade, shatter: true });
    drawFlashCut(ox - 4, -2, ox + rayLen * 0.84, -18, 4.0 * fade, t, { alpha: fade * 0.88 });
    drawFlashCut(ox - 4, 2, ox + rayLen * 0.84, 15, 4.0 * fade, t, { alpha: fade * 0.88 });

    // Wide sleek 2.5D perspective crescent floor shockwave
    drawSlashRibbon(ox, 0, 22 + 54 * ease, 8 + 18 * ease, -2.3, 2.3, 9 * fade + 1.5, {
      alpha: fade * 0.9, bloom: 0.45, notches: false,
    });
    drawCrossGlint(ox, -6, 24 * (1 - t * 0.55), t * 1.4, fade);
    drawBladeSparks(ox, -8, 12, 62, 28, t, 73);
    ring(ox, 0, 18 + t * 56, 6 + t * 18, 2.2 * fade + 0.3, { pal: CRIMSON, gone: t * 0.88 });
  },

  // F: 绯刃乱舞 (Crimson Tempest) — 60fps 4-stroke flowing anime sword-dance!
  // Stroke 1: `/` -> Stroke 2: `\` -> Stroke 3: wide `—` -> Stroke 4: full-moon crimson burst!
  crimsonTempest: (t) => {
    const strokeWindow = (start, dur) => {
      if (t < start || t > start + dur) return -1;
      return (t - start) / dur;
    };

    // Stroke 1: Diagonal `/` downward slash + flash-cut
    const u1 = strokeWindow(0.00, 0.34);
    if (u1 >= 0) {
      const f = u1 < 0.6 ? 1 : 1 - (u1 - 0.6) / 0.4;
      drawSlashRibbon(20, -32, 58, 36, -2.3 + u1 * 1.2, 0.75 + u1 * 0.5, 15 * f, { tilt: -0.45, alpha: f, bloom: 0.50 });
      drawFlashCut(-14, -60, 68, -4, 4.4, u1, { alpha: f * 0.9 });
      drawCrossGlint(28, -32, 16 * f, 0.5, f * 0.85);
    }

    // Stroke 2: Reverse diagonal `\` rising slash + flash-cut
    const u2 = strokeWindow(0.20, 0.34);
    if (u2 >= 0) {
      const f = u2 < 0.6 ? 1 : 1 - (u2 - 0.6) / 0.4;
      drawSlashRibbon(24, -34, 60, 38, 0.9 - u2 * 0.6, -2.1 - u2 * 0.4, 15 * f, { tilt: 0.45, alpha: f, bloom: 0.50 });
      drawFlashCut(-12, -6, 72, -62, 4.4, u2, { alpha: f * 0.9 });
      drawCrossGlint(32, -34, 18 * f, -0.5, f * 0.85);
    }

    // Stroke 3: Wide 240° horizontal blade sweep around hero
    const u3 = strokeWindow(0.40, 0.34);
    if (u3 >= 0) {
      const f = u3 < 0.6 ? 1 : 1 - (u3 - 0.6) / 0.4;
      drawSlashRibbon(12, -28, 68, 24, -2.8 + u3 * 1.4, 1.35 + u3 * 0.5, 16 * f, { alpha: f, bloom: 0.52 });
      drawFlashCut(-38, -28, 82, -28, 4.8, u3, { alpha: f * 0.92, shatter: true });
    }

    // Stroke 4: Full-moon crimson crescent burst finisher!
    const u4 = strokeWindow(0.62, 0.38);
    if (u4 >= 0) {
      const f = u4 < 0.55 ? 1 : 1 - (u4 - 0.55) / 0.45;
      const r = 46 + u4 * 20;
      drawSlashRibbon(18, -34, r, r * 0.86, -2.6 + u4 * 1.1, 1.6 + u4 * 0.6, 18 * f, { alpha: f, bloom: 0.62 });
      drawFlashCut(-24, -56, 74, -10, 5.4, u4, { alpha: f, shatter: true });
      drawFlashCut(-20, -8, 72, -62, 5.4, u4, { alpha: f, shatter: true });
      drawCrossGlint(26, -34, 28 * f, u4 * 2.2, f);
      drawBladeSparks(24, -32, 14, 62, 42, u4, 109);
      ring(18, 0, 18 + u4 * 52, 6 + u4 * 17, 2.4 * f + 0.3, { pal: CRIMSON, gone: u4 * 0.88 });
    }
  },

  // G: 剑风聚阵 (Blade Gale Gather) —
  // Phase 1 (t < 0.66): 3 layered 3D-foreshortened helical silver-crimson wind-blade rings + inward suction gusts!
  // Phase 2 (t >= 0.66): Wide razor drawing cleave lifting the gathered enemy stack!
  bladeGale: (t) => {
    const cx = 42, cy = -28;
    if (t < 0.66) {
      const u = t / 0.66;
      const grow = Math.min(1, u / 0.16);
      const shrink = u > 0.84 ? Math.max(0.35, 1 - (u - 0.84) / 0.16) : 1;
      const s = (0.55 + 0.45 * grow) * shrink;

      // Subtle translucent dark-crimson vortex core (never hides hero or enemies!)
      ctx.save();
      ctx.globalAlpha = 0.30 * grow * shrink;
      ctx.fillStyle = radialGrad(cx, cy, 4, cx, cy, 46 * s, [
        [0, "#140107"], [0.55, "rgba(180, 10, 40, 0.36)"], [1, "rgba(0,0,0,0)"],
      ], "#a80624");
      ctx.beginPath(); ctx.ellipse(cx, cy, 46 * s, 26 * s, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      // 3 helical wind-blade rings orbiting at stacked heights
      const spin = t * 18;
      for (let k = 0; k < 3; k++) {
        const ly = cy + (k - 1) * 14 * s;
        const rx = (52 - k * 8) * s;
        const ry = rx * 0.34;
        const ang = spin * (k % 2 === 0 ? 1 : -1.15) + k * 2.1;
        drawSlashRibbon(cx, ly, rx, ry, ang, ang + 2.6, 8.5, {
          alpha: 0.82 * grow * shrink,
          mid: k === 1 ? "#ff2a55" : "#c8082a",
          bright: k === 1 ? "#ff7a98" : "#ff2a55",
          bloom: 0.45,
          notches: false,
        });
      }

      // 8 inward-streaming razor suction wind lines pulling mobs straight onto the sword tip
      ctx.save();
      setSmooth(true);
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < 8; i++) {
        const p = (u * 3.4 + i / 8) % 1;
        const a = (i / 8) * Math.PI * 2 + u * 2.2;
        const rOut = (84 - p * 68) * s;
        const rIn = Math.max(4, rOut - 18 * (1 - p * 0.4));
        ctx.globalAlpha = Math.sin(p * Math.PI) * 0.82 * grow * shrink;
        ctx.strokeStyle = i % 2 === 0 ? "#ff2a55" : "#ffe8f0";
        ctx.lineWidth = 1.6 * (1 - p * 0.35);
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * rOut, cy + Math.sin(a) * rOut * 0.42);
        ctx.lineTo(cx + Math.cos(a + 0.22) * rIn, cy + Math.sin(a + 0.22) * rIn * 0.42);
        ctx.stroke();
      }
      ctx.restore();

      const pullR = 64 * (1 - ((t * 2.8) % 1)) + 12;
      ring(cx, 0, pullR, pullR * 0.32, 1.5, { pal: CRIMSON, gone: 0.48 });
    } else {
      const b = (t - 0.66) / 0.34;
      const fade = 1 - b;
      // Crisp wide horizontal crescent drawing cleave + dimensional flash-cut lifting all gathered mobs!
      drawSlashRibbon(cx - 8, cy, 66 + b * 14, 34 + b * 8, -2.5 + b * 1.1, 1.45 + b * 0.5, 19 * fade, {
        alpha: fade, bloom: 0.60,
      });
      drawFlashCut(cx - 56, cy, cx + 68, cy, 6.4, b, { alpha: fade, shatter: true });
      drawCrossGlint(cx, cy, 28 * fade, b * 2.0, fade);
      drawBladeSparks(cx, cy, 12, 66, 36, b, 191);
      ring(cx, 0, 18 + b * 58, 6 + b * 19, 2.5 * fade + 0.3, { pal: CRIMSON, gone: b * 0.88 });
    }
  },

  // Z: 锁刃瞬斩 (Blade Lock Execution — grab!)
  // Phase 0 (t < 0.64): 3 razor crimson energy blade-chains snapping into a spinning diamond cage + life-drain ribbon!
  // Phase 1 (t >= 0.64): Blinding dual-axis iaijutsu flash-cut shattering the blade-cage!
  bladeLock: (t) => {
    const cx = 36, cy = -30;
    const fade = t < 0.82 ? 1 : Math.max(0, 1 - (t - 0.82) / 0.18);
    if (t < 0.64) {
      const u = t / 0.64;
      const snap = Math.min(1, u / 0.22);
      const r = 34 - snap * 10 + Math.sin(u * 38) * 1.2;

      // Subtle glowing crimson lock halo behind target
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.26 + 0.12 * Math.sin(u * Math.PI);
      ctx.fillStyle = radialGrad(cx, cy, 2, cx, cy, 32, [
        [0, "#ff2a55"], [0.55, "rgba(165, 6, 34, 0.35)"], [1, "rgba(0,0,0,0)"],
      ], "#e60e38");
      ctx.beginPath(); ctx.arc(cx, cy, 32, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      // 3 criss-crossing crimson-white energy blade chains locking the target
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI) / 3 + u * 0.45;
        const dx = Math.cos(a) * r * 1.25, dy = Math.sin(a) * r * 1.15;
        drawFlashCut(cx - dx, cy - dy, cx + dx, cy + dy, 3.2, Math.min(0.4, u * 1.4), { alpha: 0.92 });
      }
      // Crisp glowing diamond snare ring
      ctx.save();
      setSmooth(true);
      ctx.translate(cx, cy);
      ctx.rotate(u * 1.8);
      ctx.strokeStyle = "#ffeef5";
      ctx.lineWidth = 1.4;
      ctx.globalAlpha = 0.88;
      ctx.beginPath();
      ctx.moveTo(0, -r); ctx.lineTo(r, 0); ctx.lineTo(0, r); ctx.lineTo(-r, 0); ctx.closePath();
      ctx.stroke();
      ctx.restore();

      // Crimson life-drain tether pulling vitality back into the Swordsman
      bolt(14, -30, cx - 8, cy, { pal: CRIMSON, amp: 3.2, w: 2.2, seed: Math.floor(t * 42) });
    } else {
      const b = (t - 0.64) / 0.36;
      // Blinding dual-axis iaijutsu flash-cut execution shattering the diamond cage!
      drawFlashCut(cx - 52, cy - 26, cx + 56, cy + 22, 6.4, b, { alpha: fade, shatter: true });
      drawFlashCut(cx - 32, cy + 36, cx + 44, cy - 46, 5.8, b, { alpha: fade, shatter: true });
      drawSlashRibbon(cx, cy, 42 + b * 14, 42 + b * 14, -2.2 + b * 1.4, 1.1 + b * 0.9, 14 * fade, {
        alpha: fade * 0.92, bloom: 0.62,
      });
      drawCrossGlint(cx, cy, 30 * fade, b * 2.4, fade);
      drawBladeSparks(cx, cy, 14, 52, 48, b, 251);
      ring(cx, 0, 14 + b * 48, 5 + b * 16, 2.4 * fade + 0.3, { pal: CRIMSON, gone: b * 0.88 });
    }
  },

  // H: 终焉·绯月剑域 (Final Eclipse — Judgement Cut End!)
  // 14 rapid razor dimensional flash-cut lines weaving across the battlefield -> simultaneous eclipse shatter!
  finalEclipse: (t) => {
    const cx = 74, cy = -44;
    const fade = t < 0.78 ? 1 : Math.max(0, 1 - (t - 0.78) / 0.22);

    // Colossal glowing crimson-black Eclipse Moon halo behind the slash web
    const moonAppear = Math.min(1, t / 0.16);
    const moonR = 54 * (0.7 + 0.3 * moonAppear) * (t > 0.44 ? 1 + (t - 0.44) * 0.28 : 1);
    ctx.save();
    setSmooth(true);
    ctx.globalAlpha = 0.56 * fade * moonAppear;
    ctx.fillStyle = radialGrad(cx, cy - 12, moonR * 0.35, cx, cy - 12, moonR * 1.45, [
      [0, "#0b0005"], [0.62, "#0b0005"], [0.74, "#ff1e4a"], [0.92, "rgba(180, 6, 36, 0.35)"], [1, "rgba(0,0,0,0)"],
    ], "#d80a30");
    ctx.beginPath(); ctx.arc(cx, cy - 12, moonR * 1.45, 0, Math.PI * 2); ctx.fill();
    ctx.globalCompositeOperation = "lighter";
    ctx.strokeStyle = "#ff5e82";
    ctx.lineWidth = 2.0;
    ctx.globalAlpha = 0.75 * fade * moonAppear;
    ctx.beginPath(); ctx.arc(cx, cy - 12, moonR * 0.92, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();

    // 14 deterministic high-speed Judgement Cut dimensional slash lines carving the battlefield web!
    const cutCount = 14;
    for (let i = 0; i < cutCount; i++) {
      const startT = i * 0.022;
      if (t < startT) continue;
      const local = Math.min(1, (t - startT) / 0.55);
      const h1 = hash01(i * 5.7 + 3);
      const h2 = hash01(i * 9.3 + 17);
      const ang = (h1 - 0.5) * Math.PI * 0.92 + (i % 2 === 0 ? 0.25 : -0.25);
      const ox = cx + (h2 - 0.5) * 145;
      const oy = cy + (hash01(i * 13.1) - 0.5) * 68;
      const half = 58 + h1 * 48;
      const x1 = ox - Math.cos(ang) * half, y1 = oy - Math.sin(ang) * half;
      const x2 = ox + Math.cos(ang) * half, y2 = oy + Math.sin(ang) * half;
      const shatterNow = t >= 0.42;
      const thick = shatterNow ? (4.6 + 2.4 * Math.sin((t - 0.42) * Math.PI * 1.6)) * fade : 3.2;
      drawFlashCut(x1, y1, x2, y2, thick, shatterNow ? 0.36 + (t - 0.42) * 1.1 : Math.min(0.32, local * 0.9), {
        alpha: fade * (shatterNow ? 0.98 : 0.85),
        shatter: shatterNow,
      });
    }

    // Simultaneous Eclipse Shatter shockwave + sweeping crimson crescent across the arena!
    if (t >= 0.40) {
      const imp = (t - 0.40) / 0.60;
      const impFade = imp < 0.66 ? 1 : Math.max(0, 1 - (imp - 0.66) / 0.34);
      drawSlashRibbon(cx, -24, 96 + imp * 38, 36 + imp * 14, -2.6 + imp * 1.2, 1.8 + imp * 0.5, 22 * impFade, {
        alpha: impFade, bloom: 0.65,
      });
      drawCrossGlint(cx, cy, 44 * impFade, imp * 2.5, impFade);
      drawBladeSparks(cx, -28, 22, 115, 62, imp, 313);
      ring(cx, 0, 26 + imp * 104, 9 + imp * 34, 3.0 * impFade + 0.4, { pal: CRIMSON, gone: imp * 0.86 });
    }
  },

  // Secondary weapon arts (all unified in pure 60fps razor anime blade art!)
  bloodRupture: (t) => {
    const fade = t < 0.70 ? 1 : Math.max(0, 1 - (t - 0.70) / 0.30);
    const ease = 1 - Math.pow(1 - Math.min(1, t / 0.20), 2);
    drawSlashRibbon(36, -24, 62 + ease * 20, 32 + ease * 10, -2.4 + t * 0.9, 1.3 + t * 0.5, 18 * fade, { alpha: fade, bloom: 0.55 });
    drawFlashCut(8, 0, 116 * ease + 16, -28 * ease, 6.0 * fade, t, { alpha: fade, shatter: true });
    drawFlashCut(20, -4, 108 * ease + 10, 10 * ease, 4.8 * fade, t, { alpha: fade * 0.9, shatter: true });
    drawCrossGlint(54, -22, 28 * fade, t * 2, fade);
    drawBladeSparks(54, -18, 14, 72, 34, t, 401);
    ring(54, 0, 20 + t * 62, 7 + t * 20, 2.5 * fade + 0.3, { pal: CRIMSON, gone: t * 0.86 });
  },

  bloodSwordThrust: (t) => {
    const ext = Math.min(1, t / 0.22);
    const ease = 1 - (1 - ext) * (1 - ext);
    const fade = t < 0.65 ? 1 : Math.max(0, 1 - (t - 0.65) / 0.35);
    const tipX = 24 + 92 * ease;
    drawFlashCut(12, -32, tipX, -32, 6.8 * fade, t, { alpha: fade, shatter: t > 0.26 });
    drawSlashRibbon(tipX - 24, -32, 34, 24, -1.1, 1.1, 12 * fade, { alpha: fade * 0.88, bloom: 0.55 });
    drawCrossGlint(tipX, -32, 22 * fade, t * 2.5, fade);
    drawBladeSparks(tipX - 8, -32, 8, 34, 22, t, 449);
  },

  frenzyRoar: (t) => {
    const fade = 1 - t;
    const r = 24 + t * 44;
    drawSlashRibbon(0, -30, r, r * 0.42, -3.1 + t * 3.2, 1.8 + t * 3.2, 12 * fade, { alpha: fade * 0.9, bloom: 0.55 });
    drawCrossGlint(0, -32, 24 * fade, t * 2, fade);
    drawBladeSparks(0, -28, 10, 48, 36, t, 503);
    ring(0, 0, 14 + t * 52, 5 + t * 17, 2.4 * fade + 0.3, { pal: CRIMSON, gone: t * 0.85 });
  },
};

// Clean aliases so every existing slash key & test assertion resolves seamlessly to 60fps blade art
DRAW.bloodCross = DRAW.phantomIaido;
DRAW.bloodMountain = DRAW.crescentSlam;
DRAW.outrageBreak = DRAW.crimsonTempest;
DRAW.bloodVortex = DRAW.bladeGale;
DRAW.bloodHand = DRAW.bladeLock;
DRAW.bloodAwaken = DRAW.finalEclipse;

const PLANTED = new Set([
  "phantomIaido", "bloodCross",
  "crescentSlam", "bloodMountain",
  "bladeGale", "bloodVortex",
  "bladeLock", "bloodHand",
  "bloodRupture",
  "finalEclipse", "bloodAwaken",
]);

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

// Persistent sleek crimson Blade-Flow aura when 剑意解放 / 绯月狂舞 is active
export function renderFrenzyAura(h) {
  const t = game.time;
  const sx = Math.round(h.x - game.camX), sy = Math.round(h.z - h.h);
  ctx.save();
  setSmooth(true);
  ctx.globalCompositeOperation = "lighter";
  const pulse = 0.72 + 0.28 * Math.sin(t * 9.5);
  ctx.globalAlpha = 0.30 * pulse;
  ctx.fillStyle = radialGrad(sx, sy - 34, 4, sx, sy - 34, 34, [
    [0, "#ff2450"], [0.52, "rgba(175, 8, 36, 0.48)"], [1, "rgba(0,0,0,0)"],
  ], "#e60e38");
  ctx.beginPath(); ctx.arc(sx, sy - 34, 34, 0, Math.PI * 2); ctx.fill();

  for (let i = 0; i < 6; i++) {
    const p = (t * 1.7 + i / 6) % 1;
    const bx = sx + Math.sin(t * 5.2 + i * 2.1) * 16;
    const by = sy - 4 - p * 56;
    ctx.globalAlpha = Math.sin(p * Math.PI) * 0.88;
    ctx.fillStyle = i % 2 === 0 ? "#ff2450" : "#ffe8f0";
    ctx.beginPath();
    ctx.moveTo(bx, by - 3.5); ctx.lineTo(bx + 1.8, by); ctx.lineTo(bx, by + 3.5); ctx.lineTo(bx - 1.8, by);
    ctx.closePath(); ctx.fill();
  }
  ctx.globalAlpha = 0.65 * pulse;
  ctx.strokeStyle = "#ff2450";
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.ellipse(sx, sy, 23 + pulse * 3, 7.5, 0, t * 4.2, t * 4.2 + 4.4); ctx.stroke();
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
    bolt(-8, y, -8 - len, y + noise(seed + i * 3) * 5, { pal: i === 1 ? BLOOD_DARK : CRIMSON, amp: 2.5, w: 2.6, seed: seed + i });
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
