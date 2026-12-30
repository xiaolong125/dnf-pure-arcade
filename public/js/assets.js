import { SPRITES } from "./data/sprites.js";
import { game } from "./state.js";

// IMG[group][name] -> { img, w, h, ax, ay, scale, flash, gold, redTint, coldTint, violetTint }
export const IMG = {};

function makePlaceholderCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = Math.max(8, Math.round(w || 32));
  c.height = Math.max(8, Math.round(h || 32));
  const x = c.getContext("2d");
  x.fillStyle = "#2b1c36";
  x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = "#d946ef";
  const sz = Math.max(4, Math.min(12, Math.floor(Math.min(c.width, c.height) / 4)));
  for (let py = 0; py < c.height; py += sz) {
    for (let px = 0; px < c.width; px += sz) {
      if (((px / sz) + (py / sz)) % 2 === 0) x.fillRect(px, py, sz, sz);
    }
  }
  x.strokeStyle = "#ffd347";
  x.strokeRect(0.5, 0.5, c.width - 1, c.height - 1);
  return c;
}

// Perceptual Scale2x / AdvMAME2x HD filter (DNF-style "纹理平滑" anti-jaggy pass).
// Smooths diagonal pixel stairs into crisp 2x bevels while keeping outlines and palette razor-sharp.
// Skipped cleanly when running inside the headless Node test mock (no getImageData).
function similarPx(u, v) {
  if (u === v) return true;
  const a1 = (u >>> 24) & 255, a2 = (v >>> 24) & 255;
  if (a1 < 24 && a2 < 24) return true;
  if (Math.abs(a1 - a2) > 48) return false;
  const r1 = u & 255, g1 = (u >>> 8) & 255, b1 = (u >>> 16) & 255;
  const r2 = v & 255, g2 = (v >>> 8) & 255, b2 = (v >>> 16) & 255;
  return (Math.abs(r1 - r2) + Math.abs(g1 - g2) + Math.abs(b1 - b2)) <= 30;
}

function scale2xPass(srcData, w, h) {
  const src = new Uint32Array(srcData.buffer, srcData.byteOffset, w * h);
  const ow = w * 2, oh = h * 2;
  const out = new Uint8ClampedArray(ow * oh * 4);
  const dst = new Uint32Array(out.buffer);
  for (let y = 0; y < h; y++) {
    const ym = y > 0 ? y - 1 : 0;
    const yp = y < h - 1 ? y + 1 : h - 1;
    const row = y * w, rowU = ym * w, rowD = yp * w;
    const oRow0 = (y * 2) * ow, oRow1 = oRow0 + ow;
    for (let x = 0; x < w; x++) {
      const xm = x > 0 ? x - 1 : 0;
      const xp = x < w - 1 ? x + 1 : w - 1;
      const P = src[row + x];
      const A = src[rowU + x];
      const B = src[row + xp];
      const C = src[row + xm];
      const D = src[rowD + x];
      let e0 = P, e1 = P, e2 = P, e3 = P;
      if (!similarPx(A, D) && !similarPx(C, B)) {
        if (similarPx(C, A)) e0 = A;
        if (similarPx(A, B)) e1 = B;
        if (similarPx(D, C)) e2 = C;
        if (similarPx(B, D)) e3 = D;
      }
      const ox = x * 2;
      dst[oRow0 + ox] = e0;
      dst[oRow0 + ox + 1] = e1;
      dst[oRow1 + ox] = e2;
      dst[oRow1 + ox + 1] = e3;
    }
  }
  return { data: out, w: ow, h: oh };
}

function upscaleSpriteHD(img) {
  const w = img.width || 0, h = img.height || 0;
  if (w < 4 || h < 4 || w > 220 || h > 220) return { canvas: img, scale: 1 };
  try {
    const tmp = document.createElement("canvas");
    tmp.width = w; tmp.height = h;
    const tx = tmp.getContext("2d");
    tx.imageSmoothingEnabled = false;
    tx.drawImage(img, 0, 0);
    const im = tx.getImageData?.(0, 0, w, h);
    if (!im || !im.data || im.data.length !== w * h * 4) return { canvas: img, scale: 1 };

    // Two clean Scale2x passes (4x HD smooth contour) for ultra-clean Retina rendering
    const p1 = scale2xPass(im.data, w, h);
    const p2 = scale2xPass(p1.data, p1.w, p1.h);
    const out = document.createElement("canvas");
    out.width = p2.w; out.height = p2.h;
    const ox = out.getContext("2d");
    const outIm = ox.createImageData(p2.w, p2.h);
    outIm.data.set(p2.data);
    ox.putImageData(outIm, 0, 0);
    return { canvas: out, scale: 4 };
  } catch {
    return { canvas: img, scale: 1 };
  }
}

function registerSprite(grp, name, meta, source) {
  const isHiRes = grp === "scene" || grp === "portraits" || grp === "icons";
  if (isHiRes) {
    IMG[grp][name] = {
      img: source,
      w: meta.w, h: meta.h,
      ax: meta.ax ?? meta.w / 2,
      ay: meta.ay ?? meta.h - 1,
      scale: 1,
    };
    return;
  }
  if (meta.hd) {
    if (grp === "props" || grp === "vfx" || grp === "debris") {
      IMG[grp][name] = {
        img: source,
        w: meta.w, h: meta.h,
        ax: meta.ax ?? meta.w / 2,
        ay: meta.ay ?? meta.h - 1,
        frames: meta.frames || 1,
        scale: 1,
        flash: grp === "props" ? makeTintedCanvas(source, "#ffffff") : null,
      };
      return;
    }
    const hdScale = Math.max(1, Math.round((source.naturalHeight || source.height || meta.h) / Math.max(1, meta.h)));
    const blade = grp === "swordsman" ? extractBladeMask(source, meta) : null;
    IMG[grp][name] = {
      img: source,
      w: meta.w, h: meta.h,
      ax: meta.ax ?? meta.w / 2,
      ay: meta.ay ?? meta.h - 1,
      scale: hdScale,
      flash: makeTintedCanvas(source, "#ffffff"),
      gold: makeOutlineCanvas(source, "#ffcf40", Math.max(2, Math.round(hdScale * 0.75))),
      redTint: makeTintedCanvas(source, "#ff3b4a"),
      coldTint: makeTintedCanvas(source, "#58d5ff"),
      violetTint: makeTintedCanvas(source, "#d66bff"),
      bladeMask: blade?.mask || null,
      bladeBox: blade?.box || null,
      bladeCache: blade ? new Map() : null,
    };
    return;
  }
  const { canvas: hdSrc, scale } = upscaleSpriteHD(source);
  const blade = grp === "swordsman" ? extractBladeMask(source, meta) : null;
  IMG[grp][name] = {
    img: hdSrc,
    w: meta.w, h: meta.h,
    ax: meta.ax ?? meta.w / 2,
    ay: meta.ay ?? meta.h - 1,
    scale,
    flash: makeTintedCanvas(hdSrc, "#ffffff"),
    gold: makeOutlineCanvas(hdSrc, "#ffcf40", scale),
    redTint: makeTintedCanvas(hdSrc, "#ff3b4a"),
    coldTint: makeTintedCanvas(hdSrc, "#58d5ff"),
    violetTint: makeTintedCanvas(hdSrc, "#d66bff"),
    bladeMask: blade?.mask || null,
    bladeBox: blade?.box || null,
    bladeCache: blade ? new Map() : null,
  };
}

// Extracts ONLY the metallic greatsword blade pixels (largest connected steel component) per frame,
// so the weapon aura hugs the true sword silhouette in idle, run, jump, backstep, and every swing!
function extractBladeMask(source, meta) {
  const natW = source.naturalWidth || source.width;
  const natH = source.naturalHeight || source.height;
  if (!natW || !natH || typeof document === "undefined") return null;
  // Work at logical sprite size for instant extraction on 4x HD character sprites too
  const sw = Math.min(natW, Math.max(16, Math.round(meta.w || natW)));
  const sh = Math.min(natH, Math.max(16, Math.round(meta.h || natH)));
  const tmp = document.createElement("canvas");
  tmp.width = sw; tmp.height = sh;
  const tx = tmp.getContext("2d");
  if (!tx || typeof tx.getImageData !== "function") return null;
  tx.drawImage(source, 0, 0, sw, sh);
  let data;
  try { data = tx.getImageData(0, 0, sw, sh).data; } catch { return null; }

  const isSteel = new Uint8Array(sw * sh);
  const lumMin = meta.hd ? 76 : 105;
  const satMax = meta.hd ? 26 : 30;
  const blueBias = meta.hd ? 12 : 8;
  for (let i = 0; i < sw * sh; i++) {
    const o = i * 4;
    const a = data[o + 3];
    if (a <= 128) continue;
    const r = data[o], g = data[o + 1], b = data[o + 2];
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const lum = (r + g + b) / 3;
    if (lum > lumMin && (max - min) < satMax && b >= r - blueBias) isSteel[i] = 1;
  }

  // Keep the largest 5x5-connected component (pure greatsword blade, zero stray armor highlights)
  const vis = new Uint8Array(sw * sh);
  const queue = new Int32Array(sw * sh);
  let best = null;
  for (let start = 0; start < sw * sh; start++) {
    if (!isSteel[start] || vis[start]) continue;
    let head = 0, tail = 0;
    queue[tail++] = start;
    vis[start] = 1;
    while (head < tail) {
      const idx = queue[head++];
      const cx = idx % sw, cy = (idx / sw) | 0;
      for (let dy = -2; dy <= 2; dy++) {
        const ny = cy + dy;
        if (ny < 0 || ny >= sh) continue;
        const row = ny * sw;
        for (let dx = -2; dx <= 2; dx++) {
          const nx = cx + dx;
          if (nx < 0 || nx >= sw) continue;
          const ni = row + nx;
          if (isSteel[ni] && !vis[ni]) {
            vis[ni] = 1;
            queue[tail++] = ni;
          }
        }
      }
    }
    if (!best || tail > best.length) best = queue.slice(0, tail);
  }
  if (!best || best.length < 18) return null;

  const mask = document.createElement("canvas");
  mask.width = sw; mask.height = sh;
  const mx = mask.getContext("2d");
  const out = mx.createImageData(sw, sh);
  let minX = sw, maxX = 0, minY = sh, maxY = 0;
  for (let k = 0; k < best.length; k++) {
    const idx = best[k];
    const x = idx % sw, y = (idx / sw) | 0;
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    const o = idx * 4;
    out.data[o] = 255; out.data[o + 1] = 255; out.data[o + 2] = 255; out.data[o + 3] = 255;
  }
  mx.putImageData(out, 0, 0);
  const sx = meta.w / sw, sy = meta.h / sh;
  const ax = meta.ax ?? meta.w / 2, ay = meta.ay ?? meta.h - 1;
  return {
    mask,
    box: { x0: minX * sx - ax, y0: minY * sy - ay, x1: maxX * sx - ax, y1: maxY * sy - ay },
  };
}

function makeTintedCanvas(img, color) {
  const c = document.createElement("canvas");
  c.width = img.width; c.height = img.height;
  const x = c.getContext("2d");
  x.imageSmoothingEnabled = false;
  x.drawImage(img, 0, 0);
  x.globalCompositeOperation = "source-in";
  x.fillStyle = color;
  x.fillRect(0, 0, c.width, c.height);
  return c;
}

function makeOutlineCanvas(img, color, scale = 1) {
  const pad = Math.max(1, Math.round(scale));
  const c = document.createElement("canvas");
  c.width = img.width + pad * 2; c.height = img.height + pad * 2;
  const x = c.getContext("2d");
  x.imageSmoothingEnabled = false;
  const solid = makeTintedCanvas(img, color);
  const dirs = [[-pad, 0], [pad, 0], [0, -pad], [0, pad], [-pad, -pad], [pad, -pad], [-pad, pad], [pad, pad]];
  for (const [dx, dy] of dirs) x.drawImage(solid, dx + pad, dy + pad);
  x.drawImage(img, pad, pad);
  return c;
}

// Logical slash draw size stays 128 for layout compatibility, baked at 256x256 HD resolution
// with silky-smooth anti-aliased energy gradients, hot incandescent cores & kinetic blade trails.
export const SLASH_SIZE = 128;
const SLASH_RES = 256;

export const SLASH_FRAME_COUNT = 6;

const PAL_CRIMSON = [[255, 232, 240], [255, 250, 252], [228, 12, 46], [56, 4, 16]];

const PAL_BLADE_UP = [[255, 242, 246], [255, 255, 255], [224, 24, 58], [72, 6, 22]];

const PAL_FLAME = [[255, 232, 152], [255, 254, 236], [255, 134, 38], [168, 36, 16]];

const PAL_ENEMY = [[212, 196, 248], [246, 242, 255], [146, 114, 212], [68, 44, 118]];

const PAL_THUNDER = [[206, 244, 255], [255, 254, 236], [68, 168, 255], [22, 62, 158]];

const PAL_ROSE = [[255, 210, 242], [255, 250, 252], [255, 72, 168], [126, 20, 82]];

const PAL_VIOLET = [[248, 208, 255], [255, 250, 246], [214, 98, 255], [104, 22, 138]];

const PAL_FROST = [[224, 248, 255], [255, 255, 255], [108, 212, 255], [36, 98, 176]];

const PAL_JADE = [[208, 255, 238], [252, 255, 254], [54, 232, 184], [16, 102, 90]];

// r/w: outer radius & max thickness, sq: vertical squash, a0->a1: sweep angles,
// ox/oy: arc centre relative to the owner's feet, ring: the tail never catches up, leaving a full loop
export const SLASH_KINDS = {
  atk1:        { r: 50, w: 19, sq: 0.50, a0: -2.2, a1: 1.2,  ox: 6,  oy: 30, pal: PAL_CRIMSON },
  atk2:        { r: 52, w: 18, sq: 0.78, a0: 1.2,  a1: -1.9, ox: 4,  oy: 34, pal: PAL_CRIMSON },
  cleave:      { r: 48, w: 17, sq: 0.96, a0: -2.4, a1: 0.7,  ox: 8,  oy: 32, pal: PAL_CRIMSON },
  upper:       { r: 48, w: 15, sq: 1.00, a0: 1.0,  a1: -2.1, ox: 4,  oy: 34, pal: PAL_BLADE_UP },
  air:         { r: 48, w: 17, sq: 0.78, a0: -2.1, a1: 1.0,  ox: 8,  oy: 28, pal: PAL_CRIMSON },
  dash:        { r: 52, w: 22, sq: 0.36, a0: -2.5, a1: 1.0,  ox: 4,  oy: 26, pal: PAL_CRIMSON },
  whirl:       { r: 52, w: 24, sq: 0.36, a0: -3.1, a1: 3.1,  ox: 0,  oy: 24, pal: PAL_CRIMSON, ring: true },
  wave:        { r: 40, w: 18, sq: 1.00, a0: -1.4, a1: 1.4,  ox: 0,  oy: 0,  pal: PAL_CRIMSON },
  thunderWhirl: { r: 62, w: 34, sq: 0.36, a0: -3.1, a1: 3.1, ox: 0,  oy: 24, pal: PAL_THUNDER, ring: true },
  thunderKick: { r: 56, w: 24, sq: 0.72, a0: 1.2,  a1: -2.1, ox: 6,  oy: 32, pal: PAL_THUNDER },
  violetWhirl: { r: 62, w: 34, sq: 0.36, a0: -3.1, a1: 3.1,  ox: 0,  oy: 24, pal: PAL_VIOLET, ring: true },
  gunDance:    { r: 60, w: 30, sq: 0.34, a0: -3.1, a1: 3.1,  ox: 0,  oy: 14, pal: PAL_ROSE, ring: true },
  frostWave:   { r: 44, w: 20, sq: 1.00, a0: -1.4, a1: 1.4,  ox: 0,  oy: 0,  pal: PAL_FROST },
  clawWave:    { r: 38, w: 14, sq: 1.00, a0: -1.4, a1: 1.4,  ox: 0,  oy: 0,  pal: PAL_JADE },
  clawCut:     { r: 58, w: 22, sq: 0.60, a0: -2.2, a1: 1.2,  ox: 6,  oy: 30, pal: PAL_JADE },
  rangerKick:  { r: 52, w: 20, sq: 0.78, a0: 1.1,  a1: -2.0, ox: 6,  oy: 30, pal: PAL_VIOLET },
  enemy:       { r: 34, w: 9,  sq: 0.70, a0: -2.0, a1: 1.0,  ox: 6,  oy: 22, pal: PAL_ENEMY },
};

export const SLASH_FRAMES = {};

function lerpCol(a, b, t) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

function bakeSlashFrames() {
  const c0 = SLASH_RES / 2;
  const kScale = SLASH_RES / SLASH_SIZE;
  for (const [kind, k] of Object.entries(SLASH_KINDS)) {
    SLASH_FRAMES[kind] = [];
    const rHi = k.r * kScale;
    const wHi = k.w * kScale;
    for (let f = 0; f < SLASH_FRAME_COUNT; f++) {
      const p = (f + 1) / SLASH_FRAME_COUNT;
      const head = Math.min(1, 0.35 + p * 1.1);
      const tail = k.ring ? 0 : Math.pow(Math.max(0, (p - 0.22) / 0.88), 1.25);
      const c = document.createElement("canvas");
      c.width = c.height = SLASH_RES;
      const x = c.getContext("2d");
      const im = x.createImageData(SLASH_RES, SLASH_RES);
      const data = im.data;
      const [cEdge, cCore, cMid, cDark] = k.pal;
      for (let py = 0; py < SLASH_RES; py++) {
        const dy = (py + 0.5 - c0) / k.sq;
        for (let px = 0; px < SLASH_RES; px++) {
          const dx = px + 0.5 - c0;
          const dist = Math.hypot(dx, dy);
          if (dist > rHi + 3 || dist < rHi - wHi - 4) continue;
          const u = (Math.atan2(dy, dx) - k.a0) / (k.a1 - k.a0);
          const v = (u - tail) / (head - tail); // 0 = fading tail, 1 = razor tip
          if (v <= 0 || v >= 1) continue;
          const width = wHi * Math.pow(v, 0.65) * Math.min(1, (1 - v) / 0.1) * (1 - tail * 0.45);
          const d = (rHi - dist) / Math.max(width, 0.001);
          if (d < -0.04 || d > 1.04) continue;

          // Smooth anti-aliased energy ribbon + subtle directional energy streaks (real DNF slash look)
          const edgeAA = d < 0 ? Math.max(0, 1 + d / 0.04) : d > 1 ? Math.max(0, 1 - (d - 1) / 0.04) : 1;
          const streak = 0.84 + 0.16 * Math.sin(d * 18 - v * 9 + f * 1.4);
          const tailFade = Math.min(1, Math.pow(v, 0.85) * 1.75) * (1 - tail * 0.35);
          const innerFade = d < 0.72 ? 1 : Math.max(0, 1 - (d - 0.72) / 0.32);
          const alpha = Math.min(1, edgeAA * tailFade * innerFade * streak);
          if (alpha < 0.03) continue;

          let rgb;
          if (d < 0.14) rgb = lerpCol(cEdge, cCore, Math.max(0, d) / 0.14);
          else if (d < 0.38) rgb = lerpCol(cCore, cMid, (d - 0.14) / 0.24);
          else rgb = lerpCol(cMid, cDark, Math.min(1, (d - 0.38) / 0.62));

          const o = (py * SLASH_RES + px) * 4;
          data[o] = rgb[0];
          data[o + 1] = rgb[1];
          data[o + 2] = rgb[2];
          data[o + 3] = Math.round(alpha * 255);
        }
      }
      x.putImageData(im, 0, 0);
      SLASH_FRAMES[kind].push(c);
    }
  }
}

export function loadAllAssets(onProgress) {
  bakeSlashFrames();
  const entries = [];
  for (const [grp, frames] of Object.entries(SPRITES)) {
    IMG[grp] = {};
    for (const [name, meta] of Object.entries(frames)) entries.push([grp, name, meta]);
  }
  game.loadProgress = { loaded: 0, total: entries.length, failed: 0 };
  onProgress?.(game.loadProgress);

  const jobs = entries.map(([grp, name, meta]) => new Promise((res) => {
    const im = new Image();
    const done = (source, failed = false) => {
      registerSprite(grp, name, meta, source);
      game.loadProgress.loaded += 1;
      if (failed) game.loadProgress.failed += 1;
      onProgress?.(game.loadProgress);
      res();
    };
    im.onload = () => done(im, false);
    im.onerror = () => {
      console.warn(`Sprite failed to load, using placeholder: assets/${grp}/${name}.png`);
      done(makePlaceholderCanvas(meta.w, meta.h), true);
    };
    const ver = typeof location !== "undefined" && location?.protocol?.startsWith("http") ? "?v=20261229e1" : "";
    im.src = `assets/${grp}/${name}.png${ver}`;
  }));
  return Promise.all(jobs);
}
