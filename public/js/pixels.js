// Whole-pixel drawing for class effects, because canvas strokes blur at 480x270.
import { ctx } from "./screen.js";

// Palettes run from the dark rim to the white core
export const BLUE = ["#183a8a", "#4aa3ff", "#bfefff", "#ffffff"];
export const GOLD = ["#8a4a10", "#ffb62e", "#fff0a0", "#ffffff"];
export const JADE = ["#0f5a52", "#3fe0b4", "#c4ffe9", "#ffffff"];
export const ROSE = ["#6e1548", "#ff4fa8", "#ffc2ec", "#ffffff"];
export const VIOLET = ["#4a1a78", "#c05cff", "#edc8ff", "#ffffff"];
export const EMBER = ["#8a1c10", "#ff7a24", "#ffd878", "#fffbe0"];

// Repeatable noise in -1..1. Effects must not draw from Math.random: that sequence also decides crits.
export const noise = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
export const block = (x, y, w, h = w) => ctx.fillRect(Math.round(x - w / 2), Math.round(y - h / 2), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));

// Jagged line, thick to thin from the first point to the last
export function bolt(x0, y0, x1, y1, { pal = BLUE, amp = 7, w = 5, seed = 0 } = {}) {
  const len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.round(len / 14));
  const nx = -(y1 - y0) / (len || 1), ny = (x1 - x0) / (len || 1), pts = [];
  for (let i = 0; i <= n; i++) {
    const off = i === 0 || i === n ? 0 : noise(seed * 13.7 + i) * amp;
    pts.push([x0 + (x1 - x0) * i / n + nx * off, y0 + (y1 - y0) * i / n + ny * off]);
  }
  for (const [col, m] of [[pal[0], 1.2], [pal[1], 0.75], [pal[2], 0.3]]) {
    ctx.fillStyle = col;
    for (let i = 0; i < n; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1], steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 2));
      for (let s = 0; s < steps; s++) block(ax + (bx - ax) * s / steps, ay + (by - ay) * s / steps, Math.max(1, w * m * (1 - 0.6 * (i + s / steps) / n)));
    }
  }
}

// Part of an ellipse, crumbling as `gone` goes from 0 to 1
export function ring(cx, cy, rx, ry, w, { pal = BLUE, from = 0, to = Math.PI * 2, gone = 0 } = {}) {
  const n = Math.max(8, Math.ceil(Math.max(rx, ry) * Math.abs(to - from) / 2));
  for (const [col, m] of [[pal[1], 1], [pal[2], 0.45]]) {
    ctx.fillStyle = col;
    for (let i = 0; i <= n; i++) {
      if (noise(i * 3.1) * 0.5 + 0.5 < gone) continue;
      const a = from + (to - from) * i / n;
      block(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, Math.max(1, w * m));
    }
  }
}
