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
  ctx.imageSmoothingEnabled = false;
}

export function beginFrame() {
  const cw = canvas?.clientWidth || 0;
  const ch = canvas?.clientHeight || 0;
  const dpr = Math.min(Math.max(Number(globalThis.devicePixelRatio) || 1, 1), 3);
  if (cw !== lastCssW || ch !== lastCssH || dpr !== lastDpr) {
    syncScreen();
  } else {
    ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    ctx.imageSmoothingEnabled = false;
  }
}

syncScreen();

if (typeof window !== "undefined") {
  window.addEventListener?.("resize", syncScreen);
}
if (typeof ResizeObserver === "function" && canvas) {
  new ResizeObserver(syncScreen).observe(canvas);
}
