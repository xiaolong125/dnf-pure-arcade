import { H, W } from "./config.js";

export const canvas = document.getElementById("game");

export const ctx = canvas.getContext("2d", { alpha: false });

export const FONT_UI = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", -apple-system, BlinkMacSystemFont, sans-serif';
export const FONT_MONO = '"SF Mono", "JetBrains Mono", "PingFang SC", "Microsoft YaHei", monospace';
export const uiFont = (size, bold = false) => `${bold ? "700" : "500"} ${size}px ${FONT_UI}`;
export const monoFont = (size, bold = true) => `${bold ? "700" : "500"} ${size}px ${FONT_MONO}`;

const MIN_SCALE = 2;
const MAX_SCALE = 6;
let scaleX = 1, scaleY = 1;
let lastCssW = -1, lastCssH = -1, lastDpr = -1;

export function setSmooth(on = true) {
  ctx.imageSmoothingEnabled = on;
  if (on && "imageSmoothingQuality" in ctx) ctx.imageSmoothingQuality = "high";
}

// Safe gradient wrappers (works identically in browser & minimal Node test harness)
export function linearGrad(x0, y0, x1, y1, stops, fallback) {
  const g = ctx.createLinearGradient?.(x0, y0, x1, y1);
  if (g && typeof g.addColorStop === "function") {
    for (const [p, c] of stops) g.addColorStop(p, c);
    return g;
  }
  return fallback ?? stops[Math.floor(stops.length / 2)]?.[1] ?? "#ffffff";
}

export function radialGrad(x0, y0, r0, x1, y1, r1, stops, fallback) {
  const g = ctx.createRadialGradient?.(x0, y0, r0, x1, y1, r1);
  if (g && typeof g.addColorStop === "function") {
    for (const [p, c] of stops) g.addColorStop(p, c);
    return g;
  }
  return fallback ?? stops[0]?.[1] ?? "#ffffff";
}

export function roundRectPath(x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

export function syncScreen() {
  if (!canvas) return;
  const dpr = Math.min(Math.max(Number(globalThis.devicePixelRatio) || 1, 1), 3);
  const cssW = canvas.clientWidth || 0;
  const cssH = canvas.clientHeight || 0;
  lastCssW = cssW;
  lastCssH = cssH;
  lastDpr = dpr;

  let targetScale;
  if (cssW > 0 && cssH > 0) {
    targetScale = Math.max((cssW * dpr) / W, (cssH * dpr) / H);
  } else {
    const vw = Number(globalThis.innerWidth) || 0;
    targetScale = vw > 0 ? (Math.min(vw, 1280) * dpr) / W : 3;
  }
  const s = Math.max(MIN_SCALE, Math.min(MAX_SCALE, targetScale));
  const pw = Math.round(W * s);
  const ph = Math.round(H * s);
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  }
  scaleX = canvas.width / W;
  scaleY = canvas.height / H;
  ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
  setSmooth(true);
}

export function beginFrame() {
  const cw = canvas?.clientWidth || 0;
  const ch = canvas?.clientHeight || 0;
  const dpr = Math.min(Math.max(Number(globalThis.devicePixelRatio) || 1, 1), 3);
  if (cw !== lastCssW || ch !== lastCssH || dpr !== lastDpr) {
    syncScreen();
  } else {
    ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    setSmooth(true);
  }
}

syncScreen();

if (typeof window !== "undefined") {
  window.addEventListener?.("resize", syncScreen);
}
if (typeof ResizeObserver === "function" && canvas) {
  new ResizeObserver(syncScreen).observe(canvas);
}
