// Shared multi-frame HD hand-painted VFX sprite renderer for all 4 classes.
// Supports both single-frame and horizontal sprite-strip VFX (`frames: N` in SPRITES.vfx).
// 100% deterministic (zero Math.random) so combat RNG & replay determinism stay intact.
import { IMG } from "./assets.js";
import { ctx, setSmooth } from "./screen.js";

export function drawVfx(name, x, y, {
  t = null,
  frame = 0,
  loop = false,
  sx = 1,
  sy = 1,
  rot = 0,
  alpha = 1,
  bloom = 0.45,
  additiveOnly = false,
} = {}) {
  const sp = IMG.vfx?.[name];
  if (!sp?.img || alpha <= 0.01) return false;

  const count = Math.max(1, sp.frames || 1);
  let idx;
  if (t !== null && count > 1) {
    const u = loop ? (((t % 1) + 1) % 1) : Math.max(0, Math.min(0.9999, t));
    idx = Math.floor(u * count) % count;
  } else {
    idx = ((Math.floor(frame) % count) + count) % count;
  }

  const natW = sp.img.naturalWidth || sp.img.width || sp.w * count;
  const natH = sp.img.naturalHeight || sp.img.height || sp.h;
  const cellW = natW / count;

  ctx.save();
  setSmooth(true);
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);

  const drawPass = (a) => {
    ctx.globalAlpha = Math.min(1, Math.max(0, a));
    if (count > 1) {
      ctx.drawImage(sp.img, idx * cellW, 0, cellW, natH, -sp.ax, -sp.ay, sp.w, sp.h);
    } else {
      ctx.drawImage(sp.img, -sp.ax, -sp.ay, sp.w, sp.h);
    }
  };

  if (!additiveOnly) drawPass(alpha);
  if (bloom > 0 || additiveOnly) {
    ctx.globalCompositeOperation = "lighter";
    drawPass(alpha * (additiveOnly ? 1 : bloom));
  }
  ctx.restore();
  return true;
}
