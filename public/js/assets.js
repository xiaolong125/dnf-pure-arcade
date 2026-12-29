import { SPRITES } from "./data/sprites.js";
import { game } from "./state.js";

// IMG[group][name] -> { img, w, h, ax, ay, flash, gold, redTint }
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

function registerSprite(grp, name, meta, source) {
  IMG[grp][name] = {
    img: source,
    w: meta.w, h: meta.h,
    ax: meta.ax ?? meta.w / 2,
    ay: meta.ay ?? meta.h - 1,
    flash: makeTintedCanvas(source, "#ffffff"),
    gold: makeOutlineCanvas(source, "#ffcf40"),
    redTint: makeTintedCanvas(source, "#ff3b4a"),
    coldTint: makeTintedCanvas(source, "#58d5ff"),
    violetTint: makeTintedCanvas(source, "#d66bff"),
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

function makeOutlineCanvas(img, color) {
  const c = document.createElement("canvas");
  c.width = img.width + 2; c.height = img.height + 2;
  const x = c.getContext("2d");
  x.imageSmoothingEnabled = false;
  const solid = makeTintedCanvas(img, color);
  const dirs = [[-1,0],[1,0],[0,-1],[0,1]];
  for (const [dx, dy] of dirs) x.drawImage(solid, dx + 1, dy + 1);
  x.drawImage(img, 1, 1);
  return c;
}

// Slash arcs are baked per-pixel once at startup: canvas arc() strokes are
// anti-aliased and constant-width, which reads as a blurry ring at 480x270.
export const SLASH_SIZE = 128;

export const SLASH_FRAME_COUNT = 6;

const PAL_CRIMSON = [[255, 190, 150], [255, 248, 226], [255, 46, 76], [122, 12, 40]];

const PAL_FLAME = [[255, 214, 120], [255, 252, 228], [255, 140, 46], [150, 38, 20]];

const PAL_ENEMY = [[196, 178, 236], [240, 236, 255], [138, 112, 196], [62, 44, 104]];

const PAL_THUNDER = [[190, 238, 255], [255, 252, 224], [74, 163, 255], [24, 58, 138]];

const PAL_ROSE = [[255, 196, 236], [255, 246, 250], [255, 79, 168], [110, 21, 72]];

const PAL_VIOLET = [[244, 194, 255], [255, 248, 240], [214, 107, 255], [96, 24, 124]];

const PAL_FROST = [[214, 244, 255], [255, 255, 255], [120, 208, 255], [40, 92, 160]];

const PAL_JADE = [[196, 255, 233], [250, 255, 252], [63, 224, 180], [15, 90, 82]];

// r/w: outer radius & max thickness, sq: vertical squash, a0->a1: sweep angles,
// ox/oy: arc centre relative to the owner's feet, ring: the tail never catches up, leaving a full loop
export const SLASH_KINDS = {
  atk1:        { r: 58, w: 26, sq: 0.52, a0: -2.3, a1: 1.3,  ox: 6,  oy: 30, pal: PAL_CRIMSON },
  atk2:        { r: 60, w: 24, sq: 0.80, a0: 1.3,  a1: -2.0, ox: 4,  oy: 34, pal: PAL_CRIMSON },
  cleave:      { r: 54, w: 20, sq: 1.00, a0: -2.5, a1: 0.7,  ox: 8,  oy: 32, pal: PAL_CRIMSON },
  upper:       { r: 54, w: 18, sq: 1.00, a0: 1.0,  a1: -2.2, ox: 4,  oy: 34, pal: PAL_FLAME },
  air:         { r: 56, w: 22, sq: 0.80, a0: -2.2, a1: 1.1,  ox: 8,  oy: 28, pal: PAL_CRIMSON },
  dash:        { r: 62, w: 32, sq: 0.36, a0: -2.6, a1: 1.1,  ox: 4,  oy: 26, pal: PAL_CRIMSON },
  whirl:       { r: 62, w: 34, sq: 0.36, a0: -3.1, a1: 3.1,  ox: 0,  oy: 24, pal: PAL_CRIMSON, ring: true },
  wave:        { r: 40, w: 18, sq: 1.00, a0: -1.4, a1: 1.4,  ox: 0,  oy: 0,  pal: PAL_FLAME },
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

function bakeSlashFrames() {
  const c0 = SLASH_SIZE / 2;
  for (const [kind, k] of Object.entries(SLASH_KINDS)) {
    SLASH_FRAMES[kind] = [];
    for (let f = 0; f < SLASH_FRAME_COUNT; f++) {
      const p = (f + 1) / SLASH_FRAME_COUNT;
      const head = Math.min(1, 0.35 + p * 1.1);
      const tail = k.ring ? 0 : Math.pow(Math.max(0, (p - 0.25) / 0.85), 1.2);
      const c = document.createElement("canvas");
      c.width = c.height = SLASH_SIZE;
      const x = c.getContext("2d");
      const im = x.createImageData(SLASH_SIZE, SLASH_SIZE);
      for (let py = 0; py < SLASH_SIZE; py++) {
        for (let px = 0; px < SLASH_SIZE; px++) {
          const dx = px + 0.5 - c0, dy = (py + 0.5 - c0) / k.sq;
          const u = (Math.atan2(dy, dx) - k.a0) / (k.a1 - k.a0);
          const v = (u - tail) / (head - tail); // 0 = fading tail, 1 = blade tip
          if (v <= 0 || v >= 1) continue;
          const width = k.w * Math.pow(v, 0.7) * Math.min(1, (1 - v) / 0.12) * (1 - tail * 0.5);
          const d = (k.r - Math.hypot(dx, dy)) / Math.max(width, 0.001);
          if (d < 0 || d > 1) continue;
          // Dithered dissolve keeps the tail crisp instead of alpha-blurred
          const noise = ((px * 37 + py * 91 + ((px * py) % 17) * 13) % 64) / 64;
          if (noise > v * 2.6 * (1 - tail * 0.6)) continue;
          const col = k.pal[d < 0.16 ? 0 : d < 0.42 ? 1 : d < 0.74 ? 2 : 3];
          const o = (py * SLASH_SIZE + px) * 4;
          im.data[o] = col[0]; im.data[o + 1] = col[1]; im.data[o + 2] = col[2]; im.data[o + 3] = 255;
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
    im.src = `assets/${grp}/${name}.png`;
  }));
  return Promise.all(jobs);
}
