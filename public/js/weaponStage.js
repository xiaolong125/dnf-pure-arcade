// Hi-bit Interactive Weapon Showcase Stage (pure Canvas 2D, zero dependencies).
// Inspired by dotta-experiments: crisp pixel-art 2.5D floating weapon before a dark studio wall,
// soft diagonal light shafts, accelerating metallic shimmer along steel/crystal edges,
// interactive pointer tilt, reinforcement-tier (+7/+10/+12) aura & drifting petals/embers,
// and live Kiri Forge hammer-surge burst. 100% deterministic (never calls Math.random).

import { RARITY, WEAPONS } from "./data/items.js";

const SPRITE_W = 96;
const SPRITE_H = 48;
const spriteCache = new Map();

function mkRadial(ctx, x0, y0, r0, x1, y1, r1, stops, fallback) {
  const g = ctx.createRadialGradient?.(x0, y0, r0, x1, y1, r1);
  if (g && typeof g.addColorStop === "function") {
    for (const [p, c] of stops) g.addColorStop(p, c);
    return g;
  }
  return fallback || stops[0]?.[1] || "#ffffff";
}

function mkLinear(ctx, x0, y0, x1, y1, stops, fallback) {
  const g = ctx.createLinearGradient?.(x0, y0, x1, y1);
  if (g && typeof g.addColorStop === "function") {
    for (const [p, c] of stops) g.addColorStop(p, c);
    return g;
  }
  return fallback || stops[0]?.[1] || "#ffffff";
}

// Deterministic pseudo-random in [0, 1)
function hash01(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

// Crisp whole-pixel helper for the 96x48 Hi-bit weapon grid
function pxHelper(ctx) {
  const rect = (x, y, w, h, col) => {
    ctx.fillStyle = col;
    ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
  };
  const dot = (x, y, col) => {
    ctx.fillStyle = col;
    ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
  };
  const line = (x0, y0, x1, y1, w, col) => {
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.5));
    ctx.fillStyle = col;
    const hw = Math.floor(w / 2);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      ctx.fillRect(Math.round(x0 + (x1 - x0) * t) - hw, Math.round(y0 + (y1 - y0) * t) - hw, Math.max(1, Math.round(w)), Math.max(1, Math.round(w)));
    }
  };
  const disc = (cx, cy, r, col) => {
    ctx.fillStyle = col;
    const rr = r * r;
    for (let dy = -Math.ceil(r); dy <= Math.ceil(r); dy++) {
      for (let dx = -Math.ceil(r); dx <= Math.ceil(r); dx++) {
        if (dx * dx + dy * dy <= rr) ctx.fillRect(Math.round(cx + dx), Math.round(cy + dy), 1, 1);
      }
    }
  };
  return { rect, dot, line, disc };
}

// Adds a crisp 1px dark anime/hi-bit outline around non-transparent pixels
function addHiBitOutline(srcCanvas, outlineRgba = [14, 10, 24, 255]) {
  const w = srcCanvas.width, h = srcCanvas.height;
  const sctx = srcCanvas.getContext("2d");
  const im = sctx?.getImageData?.(0, 0, w, h);
  if (!im || !im.data) return srcCanvas;
  const src = im.data;
  const out = new Uint8ClampedArray(src);
  const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = (y * w + x) * 4;
      if (src[i + 3] > 20) continue;
      for (const [dx, dy] of dirs) {
        if (src[((y + dy) * w + (x + dx)) * 4 + 3] > 120) {
          out[i] = outlineRgba[0];
          out[i + 1] = outlineRgba[1];
          out[i + 2] = outlineRgba[2];
          out[i + 3] = outlineRgba[3];
          break;
        }
      }
    }
  }
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const cx = c.getContext("2d");
  const oim = cx.createImageData(w, h);
  oim.data.set(out);
  cx.putImageData(oim, 0, 0);
  return c;
}

// Bespoke Hi-bit pixel painter for all 20 weapons in WEAPONS
function drawWeaponPixels(ctx, id, accent) {
  const { rect, dot, line, disc } = pxHelper(ctx);
  const cy = 24;

  // ---- SWORDSMAN (5 blades) ----
  if (id === "rusty_greatsword") {
    // Pommel & leather grip
    disc(11, cy, 3, "#6d6678"); disc(11, cy, 1.6, "#b2a8bf");
    rect(13, cy - 2, 11, 4, "#5c3b28");
    for (let x = 14; x < 23; x += 2) rect(x, cy - 2, 1, 4, "#8a5c3c");
    // Heavy iron crossguard
    rect(23, cy - 9, 4, 18, "#6e7282");
    rect(24, cy - 8, 2, 16, "#b7bece");
    dot(24, cy - 7, "#ffffff");
    // Broad notched iron greatsword blade
    rect(27, cy - 5, 50, 10, "#7b8194");
    rect(27, cy - 5, 50, 4, "#cfd6e6");
    rect(27, cy - 5, 48, 2, "#f0f4ff");
    rect(27, cy + 2, 48, 3, "#515668");
    // Fuller groove & battle notches
    rect(29, cy - 1, 38, 2, "#454a5c");
    rect(44, cy - 5, 2, 2, "#322738");
    rect(61, cy + 3, 2, 2, "#322738");
    // Rust patina flecks
    rect(34, cy + 1, 4, 2, "#8f4d2d");
    rect(52, cy - 2, 5, 2, "#8f4d2d");
    // Tapered tip
    for (let i = 0; i < 10; i++) {
      const h = Math.max(1, 10 - i);
      rect(77 + i, cy - Math.floor(h / 2), 1, h, i < 5 ? "#d8e0f0" : "#ffffff");
    }
    return;
  }

  if (id === "gale_rapier") {
    // Jade pommel & slender silver grip
    disc(10, cy, 2.5, "#3fe0b4"); disc(10, cy, 1.2, "#d8fff3");
    rect(12, cy - 1, 10, 3, "#30594e");
    rect(14, cy - 1, 6, 1, "#66f0c8");
    // Ornate swept basket guard
    line(22, cy - 7, 26, cy + 7, 2, "#9be8d4");
    line(18, cy - 5, 25, cy - 7, 2, "#48b89b");
    line(18, cy + 5, 25, cy + 7, 2, "#48b89b");
    disc(24, cy, 3.2, "#48b89b"); disc(24, cy, 1.8, "#c8ffef");
    // Needle-slender rapier blade
    rect(27, cy - 2, 54, 4, "#b8d0dc");
    rect(27, cy - 2, 56, 2, "#f2fbff");
    rect(27, cy + 1, 50, 1, "#5c7d8f");
    rect(28, cy, 42, 1, "#52f0c4");
    rect(81, cy - 1, 7, 2, "#ffffff");
    return;
  }

  if (id === "crimson_sword") {
    // Demon skull pommel & black-gold hilt
    disc(10, cy, 3.5, "#5c1022"); disc(10, cy, 2, "#ff385c"); dot(10, cy, "#fff0a0");
    rect(13, cy - 2, 10, 4, "#291826");
    for (let x = 14; x < 22; x += 2) rect(x, cy - 2, 1, 4, "#d49b38");
    // Swept demonic fang crossguard
    line(22, cy - 11, 29, cy - 5, 3, "#3a2538");
    line(22, cy + 11, 29, cy + 5, 3, "#3a2538");
    line(23, cy - 10, 28, cy - 5, 1, "#f2b84b");
    line(23, cy + 10, 28, cy + 5, 1, "#f2b84b");
    disc(26, cy, 4, "#8a1228"); disc(26, cy, 2.2, "#ff385c"); dot(26, cy, "#fff5cc");
    // Massive serrated dark-iron magma greatsword
    rect(29, cy - 6, 48, 12, "#2f2438");
    rect(29, cy - 6, 48, 3, "#8b7c9c");
    rect(29, cy - 6, 44, 1, "#e8dff5");
    rect(29, cy + 3, 46, 3, "#1b1322");
    // Molten crimson blood-vein core
    rect(30, cy - 2, 44, 4, "#b80e2e");
    rect(31, cy - 1, 42, 2, "#ff385c");
    rect(34, cy - 1, 32, 1, "#ffd878");
    // Jagged upper serrations
    for (let x = 35; x <= 67; x += 8) {
      rect(x, cy - 8, 3, 2, "#b5a6c8");
      dot(x + 1, cy - 9, "#ff4d6d");
    }
    // Brutal bevel tip
    for (let i = 0; i < 12; i++) {
      const h = Math.max(1, 12 - i);
      rect(77 + i, cy - Math.floor(h / 2), 1, h, i < 6 ? "#ff385c" : "#ffe6a8");
    }
    return;
  }

  if (id === "frost_greatsword") {
    // Glacial pommel & wrapped dark grip
    disc(10, cy, 3, "#499ad6"); disc(10, cy, 1.5, "#d6f8ff");
    rect(13, cy - 2, 10, 4, "#233652");
    rect(15, cy - 2, 6, 2, "#58a6db");
    // Crystalline frost wing guard
    line(22, cy - 11, 28, cy - 4, 3, "#62c8ff");
    line(22, cy + 11, 28, cy + 4, 3, "#62c8ff");
    rect(23, cy - 7, 4, 14, "#b8f0ff");
    disc(26, cy, 3.2, "#ffffff");
    // Faceted translucent ice greatsword
    rect(28, cy - 5, 48, 10, "#469fd9");
    rect(28, cy - 5, 48, 5, "#94e4ff");
    rect(28, cy - 5, 46, 2, "#e8fbff");
    rect(28, cy + 2, 46, 3, "#265c94");
    // Crystal facet chevron reflections
    for (let x = 33; x <= 69; x += 9) {
      line(x, cy - 4, x + 4, cy, 1, "#ffffff");
      line(x + 4, cy, x, cy + 4, 1, "#2a69a8");
    }
    for (let i = 0; i < 12; i++) {
      const h = Math.max(1, 10 - Math.floor(i * 0.9));
      rect(76 + i, cy - Math.floor(h / 2), 1, h, i < 6 ? "#9eeeff" : "#ffffff");
    }
    return;
  }

  if (id === "blood_katana") {
    // Classic curved cursed katana (dotta-experiments tribute!)
    // Tsuka (wrapped hilt) with diamond crimson wrap & golden kashira
    rect(9, cy + 2, 16, 4, "#1e1526");
    for (let x = 11; x < 24; x += 3) {
      rect(x, cy + 3, 2, 2, "#d91642");
      dot(x, cy + 2, "#f0c254");
    }
    rect(8, cy + 2, 2, 4, "#f0c254");
    // Golden tsuba (handguard)
    rect(25, cy - 4, 3, 14, "#d49b38");
    rect(26, cy - 3, 1, 12, "#fff0a8");
    // Sweeping curved katana blade with razor white spine & crimson hamon wave
    for (let i = 0; i < 60; i++) {
      const t = i / 59;
      const x = 28 + i;
      const curveY = cy + 2 - Math.pow(t, 1.85) * 9.5;
      const thickness = i > 52 ? Math.max(1, Math.round((60 - i) * 0.65)) : 4;
      // Dark obsidian spine
      rect(x, curveY - thickness + 1, 1, Math.max(1, thickness - 2), "#2c243a");
      // Gleaming silver-crimson cutting edge (hamon)
      dot(x, curveY, "#ff3660");
      dot(x, curveY + 1, i % 4 < 2 ? "#ffdce8" : "#ffffff");
      if (i > 4 && i < 50 && i % 5 === 0) dot(x, curveY - 1, "#ff688c");
    }
    return;
  }

  // ---- STRIKER (5 gauntlets / greaves / claws) ----
  if (id === "brass_gauntlets" || id === "thunder_gloves" || id === "dragon_gauntlets") {
    const isThunder = id === "thunder_gloves";
    const isDragon = id === "dragon_gauntlets";
    const base = isThunder ? "#d99f26" : isDragon ? "#9e2a24" : "#9c7032";
    const hi = isThunder ? "#fff09c" : isDragon ? "#ff9248" : "#e3ba68";
    const dark = isThunder ? "#5c3b10" : isDragon ? "#421114" : "#4f3416";
    const glow = isThunder ? "#66e0ff" : isDragon ? "#ff5c28" : "#ffd278";

    // Cuff & forearm guard
    rect(16, cy - 9, 18, 18, dark);
    rect(18, cy - 8, 15, 16, base);
    rect(18, cy - 8, 15, 4, hi);
    // Heavy fist block
    rect(33, cy - 12, 34, 24, dark);
    rect(35, cy - 10, 30, 20, base);
    rect(35, cy - 10, 30, 5, hi);
    // Armored finger ridges
    for (let y = cy - 8; y <= cy + 6; y += 5) {
      rect(63, y, 8, 4, base);
      rect(63, y, 8, 1, hi);
      rect(70, y, 3, 4, hi);
      if (isThunder || isDragon) dot(72, y + 1, glow);
    }
    // Thumb plate
    rect(46, cy + 10, 14, 6, base);
    rect(46, cy + 10, 14, 2, hi);
    // Core emblem / knuckles
    disc(48, cy, 5.2, dark);
    disc(48, cy, 3.6, glow);
    disc(47, cy - 1, 1.8, "#ffffff");
    if (isDragon) {
      // Curved bone spikes
      line(36, cy - 10, 26, cy - 17, 3, "#efe2cc");
      line(48, cy - 10, 42, cy - 18, 3, "#efe2cc");
      line(60, cy - 10, 58, cy - 17, 2, "#fff5e4");
    } else if (isThunder) {
      // Golden wing fins & storm bolts
      line(32, cy - 10, 22, cy - 16, 2, "#fff09c");
      line(32, cy + 10, 22, cy + 16, 2, "#fff09c");
      line(55, cy - 13, 66, cy - 16, 1, "#8ce8ff");
      line(66, cy - 16, 75, cy - 10, 1, "#ffffff");
    } else {
      // Brass rivets
      for (const [rx, ry] of [[22, cy - 5], [22, cy + 4], [38, cy - 7], [38, cy + 6]]) {
        disc(rx, ry, 1.5, "#ffe59e");
      }
    }
    return;
  }

  if (id === "cyclone_greaves") {
    // Sleek armored shin greave & winged heel
    rect(28, cy - 14, 18, 22, "#204a46");
    rect(30, cy - 13, 14, 20, "#3ca693");
    rect(30, cy - 13, 5, 20, "#9efae0");
    // Armored boot foot pointing right
    rect(28, cy + 6, 36, 9, "#1d3d3c");
    rect(30, cy + 7, 32, 6, "#49bfaa");
    rect(32, cy + 7, 28, 2, "#c8fff0");
    // Emerald wind wings sweeping back
    line(28, cy - 8, 12, cy - 15, 3, "#5eead4");
    line(28, cy - 2, 15, cy - 7, 3, "#a8ffef");
    line(28, cy + 4, 17, cy + 1, 2, "#ffffff");
    // Knee crystal
    disc(42, cy - 12, 4, "#3fe0b4"); disc(42, cy - 12, 2, "#ffffff");
    return;
  }

  if (id === "gale_claws") {
    // Wrist bracer
    rect(16, cy - 8, 20, 16, "#2c3d3c");
    rect(18, cy - 7, 16, 14, "#577570");
    rect(18, cy - 7, 16, 3, "#a7f3d0");
    disc(26, cy, 3.2, "#3fe0b4"); disc(26, cy, 1.5, "#ffffff");
    // Three sweeping razor claw blades
    for (const [yo, len] of [[-9, 44], [0, 48], [9, 42]]) {
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const x = 36 + i;
        const y = cy + yo + Math.pow(t, 1.9) * (yo < 0 ? 4 : yo > 0 ? -3 : 2);
        const h = i > len - 10 ? Math.max(1, Math.round((len - i) * 0.35)) : 3;
        rect(x, y, 1, h, "#9eb5ba");
        dot(x, y, "#ffffff");
        dot(x, y + h, "#5eead4");
      }
    }
    return;
  }

  // ---- RANGER (5 firearms) ----
  if (id === "twin_revolvers" || id === "crimson_revolver") {
    const isCrim = id === "crimson_revolver";
    const metal = isCrim ? "#3b2230" : "#9aa6b8";
    const hi = isCrim ? "#ff5c77" : "#eef4ff";
    const dark = isCrim ? "#1d0f18" : "#4a5366";
    const grip = isCrim ? "#6b1224" : "#784828";
    // Long precision barrel
    rect(40, cy - 9, 42, 7, dark);
    rect(40, cy - 9, 42, 4, metal);
    rect(40, cy - 9, 40, 2, hi);
    // Front iron sight & underlug
    rect(78, cy - 12, 3, 3, hi);
    rect(44, cy - 2, 30, 3, dark);
    if (isCrim) {
      rect(44, cy - 6, 34, 1, "#ffd878");
      dot(82, cy - 7, "#ff4757");
    }
    // Fluted 6-shot cylinder
    rect(26, cy - 9, 14, 11, dark);
    rect(27, cy - 8, 12, 9, metal);
    rect(28, cy - 6, 10, 2, hi);
    rect(28, cy - 2, 10, 2, dark);
    // Frame, trigger guard & hammer
    rect(21, cy - 9, 6, 12, metal);
    line(19, cy - 11, 22, cy - 9, 2, hi);
    rect(27, cy + 2, 11, 6, dark);
    rect(29, cy + 3, 7, 3, "#14101f"); // trigger hole
    // Curved grip
    line(22, cy + 2, 14, cy + 15, 7, grip);
    line(21, cy + 2, 14, cy + 14, 2, isCrim ? "#ff4757" : "#b57644");
    return;
  }

  if (id === "wild_pistols") {
    // Sleek tactical rose-gold semi-auto with glowing pink reflex optic
    rect(24, cy - 9, 52, 9, "#422740");
    rect(24, cy - 9, 52, 5, "#cf638f");
    rect(24, cy - 9, 50, 2, "#ffd1e6");
    // Compensator vents
    for (let x = 64; x <= 72; x += 4) rect(x, cy - 8, 2, 4, "#1e1222");
    // Reflex sight on top
    rect(34, cy - 14, 12, 5, "#2b1c30");
    rect(36, cy - 13, 8, 3, "#ff6b9e");
    dot(40, cy - 12, "#ffffff");
    // Lower tactical rail & laser module
    rect(46, cy, 24, 4, "#291c30");
    rect(68, cy + 1, 4, 2, "#ff4757");
    // Angled tactical grip
    line(29, cy, 22, cy + 15, 8, "#291c30");
    line(29, cy + 1, 23, cy + 14, 2, "#ff87b8");
    return;
  }

  if (id === "sawn_shotgun") {
    // Heavy double-barrel sawn-off shotgun
    rect(34, cy - 9, 44, 6, "#464d5e");
    rect(34, cy - 9, 44, 3, "#a8b4c9");
    rect(34, cy - 9, 42, 1, "#ffffff");
    rect(34, cy - 3, 42, 5, "#343947");
    rect(34, cy - 3, 42, 2, "#7e8a9e");
    // Walnut forend grip
    rect(40, cy + 1, 20, 5, "#7d4827");
    rect(41, cy + 1, 18, 2, "#b57445");
    // Brass receiver & sawed walnut stock
    rect(24, cy - 8, 12, 10, "#b88635");
    rect(25, cy - 7, 10, 3, "#ffe08c");
    line(24, cy - 2, 10, cy + 10, 8, "#703f22");
    line(24, cy - 4, 11, cy + 7, 2, "#b06e40");
    return;
  }

  if (id === "thunder_cannon") {
    // Heavy sci-fi azure electromagnetic hand-cannon
    rect(20, cy - 11, 58, 15, "#233652");
    rect(22, cy - 10, 54, 13, "#49709c");
    rect(22, cy - 10, 54, 3, "#bfe8ff");
    // Glowing cyan railgun barrel core & magnetic rings
    rect(28, cy - 5, 52, 5, "#19263d");
    rect(30, cy - 4, 48, 3, "#52d4ff");
    rect(32, cy - 3, 44, 1, "#ffffff");
    for (let x = 38; x <= 68; x += 10) {
      rect(x, cy - 12, 4, 17, "#92b8d9");
      rect(x + 1, cy - 11, 2, 15, "#e6f8ff");
    }
    // Rear stock & grip
    rect(12, cy - 7, 10, 10, "#233652");
    line(30, cy + 4, 24, cy + 16, 7, "#1e2a40");
    return;
  }

  // ---- MAGE (5 staffs / grimoire / void orb) ----
  if (id === "apprentice_staff" || id === "frost_staff" || id === "ember_wand") {
    const isFrost = id === "frost_staff";
    const isEmber = id === "ember_wand";
    const shaft = isFrost ? "#6c8db5" : isEmber ? "#c48a2b" : "#784e2e";
    const shaftHi = isFrost ? "#cceeff" : isEmber ? "#ffe48f" : "#b58254";
    const core = isFrost ? "#6ee7ff" : isEmber ? "#ff7a24" : "#b48cff";
    const coreHi = isFrost ? "#ffffff" : isEmber ? "#fff6b8" : "#f0dbff";
    // Long staff shaft
    rect(10, cy - 2, 56, 4, shaft);
    rect(10, cy - 2, 56, 1, shaftHi);
    rect(10, cy - 3, 4, 6, shaftHi);
    // Ornate staff head / crescent / sunburst
    if (isFrost) {
      line(64, cy, 76, cy - 12, 3, "#8ce8ff");
      line(64, cy, 76, cy + 12, 3, "#8ce8ff");
      line(68, cy - 6, 86, cy, 3, "#b8f4ff");
      line(68, cy + 6, 86, cy, 3, "#62c8ff");
      disc(76, cy, 5.5, core); disc(76, cy, 2.8, coreHi);
    } else if (isEmber) {
      for (let a = 0; a < 8; a++) {
        const ang = (a / 8) * Math.PI * 2;
        line(74, cy, 74 + Math.cos(ang) * 12, cy + Math.sin(ang) * 12, 2, "#ffd347");
      }
      disc(74, cy, 6.5, "#ff5024"); disc(74, cy, 4.2, core); disc(73, cy - 1, 2.2, coreHi);
    } else {
      // Crescent moon cradle + glowing arcane orb
      disc(74, cy, 10, "#d4a64a");
      disc(78, cy, 8, "#000000"); // cut inner crescent cleanly using destination-out
      ctx.save();
      ctx.globalCompositeOperation = "destination-out";
      disc(79, cy, 7.8, "#000");
      ctx.restore();
      disc(76, cy, 5.2, "#7c4dff");
      disc(76, cy, 3.4, core);
      disc(75, cy - 1, 1.8, coreHi);
    }
    return;
  }

  if (id === "thunder_grimoire") {
    // Open floating golden-bound lightning grimoire
    // Left & right covers
    rect(22, cy - 13, 25, 28, "#3e225c");
    rect(49, cy - 13, 25, 28, "#3e225c");
    // Gold filigree border
    rect(22, cy - 13, 52, 2, "#ffd347");
    rect(22, cy + 13, 52, 2, "#ffd347");
    rect(22, cy - 13, 2, 28, "#ffd347");
    rect(72, cy - 13, 2, 28, "#ffd347");
    rect(46, cy - 12, 4, 26, "#b88224");
    // Glowing parchment pages
    rect(25, cy - 10, 21, 22, "#f5ead2");
    rect(50, cy - 10, 21, 22, "#ede0c4");
    // Glowing arcane thunder rune lines
    for (let y = cy - 7; y <= cy + 7; y += 4) {
      rect(28, y, 14, 1, "#58a6ff");
      rect(53, y, 14, 1, "#58a6ff");
    }
    // Central lightning bolt sigil
    line(48, cy - 9, 44, cy, 2, "#ffe275");
    line(44, cy, 51, cy, 2, "#ffffff");
    line(51, cy, 46, cy + 9, 2, "#ffe275");
    return;
  }

  // Default / void_orb: Levitating dark-void singularity with tilted astral rings
  disc(48, cy, 13, "#2b0d47");
  disc(48, cy, 10, "#120621");
  disc(48, cy, 6, "#06020d");
  // Glowing horizon rim
  for (let a = 0; a < 36; a++) {
    const ang = (a / 36) * Math.PI * 2;
    dot(48 + Math.cos(ang) * 11, cy + Math.sin(ang) * 11, a % 2 === 0 ? "#d66bff" : "#ffffff");
    // Tilted planetary orbital ring
    const rx = Math.cos(ang) * 26;
    const ry = Math.sin(ang) * 7;
    const tx = rx * 0.92 - ry * 0.38;
    const ty = rx * 0.38 + ry * 0.92;
    rect(48 + tx, cy + ty, 2, 2, a % 3 === 0 ? "#ffe275" : "#c084fc");
  }
  dot(44, cy - 4, "#ffffff");
  dot(45, cy - 4, accent || "#d66bff");
}

// Build & cache crisp Hi-bit weapon sprite + silhouette mask
export function getWeaponHiBitSprite(weaponId) {
  if (spriteCache.has(weaponId)) return spriteCache.get(weaponId);
  if (typeof document === "undefined") return null;
  const item = WEAPONS[weaponId];
  const raw = document.createElement("canvas");
  raw.width = SPRITE_W;
  raw.height = SPRITE_H;
  const rctx = raw.getContext("2d");
  if (!rctx) return null;
  drawWeaponPixels(rctx, weaponId, item?.vfxColor || "#ffd347");
  const outlined = addHiBitOutline(raw);
  spriteCache.set(weaponId, outlined);
  return outlined;
}

// Reinforcement tier visual palette (+0 / +7 / +10 / +12)
export function forgeTierStyle(forgeLv, item) {
  const baseCol = item?.vfxColor || RARITY[item?.rarity || "common"]?.color || "#ffd347";
  if (forgeLv >= 12) {
    return {
      tier: "SOVEREIGN +12",
      col: "#ffd347",
      col2: "#ff4757",
      shimmerSpeed: 1.85,
      shimmerAlpha: 0.95,
      particleCount: 28,
      shaftAlpha: 0.24,
      glowRadius: 68,
    };
  }
  if (forgeLv >= 10) {
    return {
      tier: "RADIANT +10",
      col: "#ff7ae6",
      col2: "#ffd347",
      shimmerSpeed: 1.45,
      shimmerAlpha: 0.85,
      particleCount: 22,
      shaftAlpha: 0.20,
      glowRadius: 56,
    };
  }
  if (forgeLv >= 7) {
    return {
      tier: "PLASMA +7",
      col: "#58d5ff",
      col2: "#c2f2ff",
      shimmerSpeed: 1.15,
      shimmerAlpha: 0.72,
      particleCount: 16,
      shaftAlpha: 0.16,
      glowRadius: 46,
    };
  }
  return {
    tier: forgeLv > 0 ? `FORGED +${forgeLv}` : (RARITY[item?.rarity || "common"]?.name || "普通"),
    col: baseCol,
    col2: "#ffffff",
    shimmerSpeed: 0.82,
    shimmerAlpha: 0.56,
    particleCount: item?.rarity === "epic" ? 16 : 10,
    shaftAlpha: 0.12,
    glowRadius: item?.rarity === "epic" ? 42 : 30,
  };
}

// Reusable scratch buffer for masked weapon shimmer (keeps zero per-frame allocations)
let shimmerBuf = null;
function getShimmerCanvas() {
  if (typeof document === "undefined") return null;
  if (!shimmerBuf) {
    shimmerBuf = document.createElement("canvas");
    shimmerBuf.width = SPRITE_W;
    shimmerBuf.height = SPRITE_H;
  }
  return shimmerBuf;
}

// Render one deterministic frame of the Hi-bit Weapon Pedestal onto `canvas`.
// Supports 3 looks inspired by dotta-experiments: "pixel" (crisp hi-bit), "forge" (high-contrast metallic), "aura" (overclocked elemental)
export function renderWeaponStageFrame(canvas, opts = {}) {
  const ctx = canvas?.getContext?.("2d");
  if (!ctx) return false;
  const cw = canvas.width || 320;
  const ch = canvas.height || 168;
  const weaponId = opts.weaponId || "rusty_greatsword";
  const item = WEAPONS[weaponId] || WEAPONS.rusty_greatsword;
  const forgeLv = Math.max(0, Math.min(12, opts.forgeLv || 0));
  const t = opts.time || 0;
  const look = opts.look || "pixel"; // "pixel" | "forge" | "aura"
  const tiltX = Math.max(-1, Math.min(1, opts.tiltX || 0));
  const tiltY = Math.max(-1, Math.min(1, opts.tiltY || 0));
  const surge = Math.max(0, Math.min(1, opts.surge || 0)); // Kiri forge hammer surge 0..1
  const locked = !!opts.locked;
  const compact = !!opts.compact;

  const tier = forgeTierStyle(forgeLv, item);
  const accent = forgeLv >= 7 ? tier.col : (item.vfxColor || tier.col);
  const accent2 = tier.col2 || "#ffffff";

  // 1. Dark ribbed studio wall backdrop (dotta-experiments style)
  ctx.save();
  ctx.fillStyle = mkRadial(ctx, cw * (0.5 + tiltX * 0.08), ch * (0.46 + tiltY * 0.06), 8, cw * 0.5, ch * 0.52, cw * 0.68, [
    [0, look === "aura" ? "#26183b" : "#1d172c"],
    [0.55, "#110d1c"],
    [1, "#07050c"],
  ], "#110d1c");
  ctx.fillRect(0, 0, cw, ch);

  // Subtle dark stone-wall brick grooves (parallax shifted by pointer tilt)
  ctx.fillStyle = "rgba(255, 255, 255, 0.025)";
  const rowH = compact ? 14 : 18;
  const pxOff = Math.round(tiltX * -6);
  const pyOff = Math.round(tiltY * -4);
  for (let y = (pyOff % rowH); y < ch; y += rowH) {
    ctx.fillRect(0, y, cw, 1);
    const stagger = (Math.floor((y - pyOff) / rowH) % 2) * 22;
    for (let x = ((pxOff + stagger) % 44) - 44; x < cw; x += 44) {
      ctx.fillRect(x, y, 1, rowH);
    }
  }

  // 2. Soft diagonal volumetric light shafts descending from upper-left
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const shaftAlpha = (tier.shaftAlpha + surge * 0.16) * (look === "aura" ? 1.35 : 1.0);
  for (let i = 0; i < 3; i++) {
    const sx = cw * (0.24 + i * 0.24) + Math.sin(t * 0.45 + i * 1.9) * 14 + tiltX * 10;
    const sw = (compact ? 22 : 34) + i * 8;
    ctx.globalAlpha = shaftAlpha * (0.65 + 0.35 * Math.sin(t * 0.8 + i * 2.1));
    ctx.fillStyle = mkLinear(ctx, sx, 0, sx + 54, ch, [
      [0, "rgba(255, 245, 220, 0)"],
      [0.25, accent],
      [0.72, accent],
      [1, "rgba(0, 0, 0, 0)"],
    ], accent);
    ctx.beginPath();
    ctx.moveTo(sx - sw * 0.5, 0);
    ctx.lineTo(sx + sw * 0.5, 0);
    ctx.lineTo(sx + sw * 0.9 + 52, ch);
    ctx.lineTo(sx - sw * 0.2 + 52, ch);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // 3. Floor pedestal reflection ellipse & magic sigil ring under floating weapon
  const floatY = Math.sin(t * 2.2) * (compact ? 2.5 : 4.2);
  const rockAngle = Math.sin(t * 1.35) * 0.045 + tiltX * 0.14 - (compact ? 0.08 : 0.12);
  const cx = cw * 0.5 + tiltX * (compact ? 5 : 9);
  const cy = ch * (compact ? 0.50 : 0.49) + floatY + tiltY * (compact ? 3 : 5);

  const floorY = ch * 0.83;
  ctx.save();
  ctx.fillStyle = "rgba(0, 0, 0, 0.52)";
  ctx.beginPath();
  ctx.ellipse(cx, floorY, cw * 0.28 - floatY * 0.8, compact ? 5 : 7.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = 0.22 + surge * 0.35 + (forgeLv >= 10 ? 0.12 : 0);
  ctx.fillStyle = mkRadial(ctx, cx, floorY, 2, cx, floorY, cw * 0.34, [
    [0, accent],
    [0.5, accent],
    [1, "rgba(0,0,0,0)"],
  ], accent);
  ctx.beginPath();
  ctx.ellipse(cx, floorY, cw * 0.34, compact ? 8 : 12, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rotating arcane pedestal ring for +7/+10/+12 or Epic weapons
  if (forgeLv >= 7 || item.rarity === "epic" || look === "aura") {
    ctx.strokeStyle = forgeLv >= 12 ? "#ffd347" : accent;
    ctx.lineWidth = compact ? 1 : 1.3;
    ctx.globalAlpha = 0.48 + 0.22 * Math.sin(t * 3.6) + surge * 0.3;
    ctx.beginPath();
    ctx.ellipse(cx, floorY, cw * 0.25, compact ? 5.5 : 8, 0, t * 1.1, t * 1.1 + 4.5);
    ctx.stroke();
  }
  ctx.restore();

  // 4. Back halo glow behind weapon
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const haloR = (tier.glowRadius + surge * 38) * (compact ? 0.72 : 1.15);
  ctx.globalAlpha = (locked ? 0.10 : 0.28 + surge * 0.42 + (look === "aura" ? 0.16 : 0));
  ctx.fillStyle = mkRadial(ctx, cx, cy, 4, cx, cy, haloR, [
    [0, accent2],
    [0.32, accent],
    [1, "rgba(0,0,0,0)"],
  ], accent);
  ctx.beginPath();
  ctx.arc(cx, cy, haloR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 5. Crisp Hi-bit Weapon Sprite + Masked Accelerating Metallic Shimmer
  const sprite = getWeaponHiBitSprite(weaponId);
  const scale = compact
    ? Math.max(1.5, Math.min(cw / 108, ch / 58))
    : Math.max(2.0, Math.min(cw / 106, ch / 62));
  const dw = SPRITE_W * scale;
  const dh = SPRITE_H * scale;

  if (sprite) {
    const sbuf = getShimmerCanvas();
    const sctx = sbuf?.getContext?.("2d");
    let drawSrc = sprite;

    if (sbuf && sctx) {
      sctx.clearRect(0, 0, SPRITE_W, SPRITE_H);
      sctx.imageSmoothingEnabled = false;
      sctx.drawImage(sprite, 0, 0);

      // Masked shimmer & lighting pass strictly inside weapon silhouette
      sctx.save();
      sctx.globalCompositeOperation = "source-atop";

      if (locked) {
        sctx.fillStyle = "rgba(10, 8, 18, 0.72)";
        sctx.fillRect(0, 0, SPRITE_W, SPRITE_H);
      } else {
        // Forge look adds crisp upper-left metallic bevel contrast
        if (look === "forge") {
          sctx.fillStyle = mkLinear(sctx, 0, 0, SPRITE_W * 0.3, SPRITE_H, [
            [0, "rgba(255, 252, 235, 0.28)"],
            [0.52, "rgba(255, 255, 255, 0)"],
            [1, "rgba(6, 4, 16, 0.38)"],
          ], "rgba(255,255,255,0.1)");
          sctx.fillRect(0, 0, SPRITE_W, SPRITE_H);
        }

        // Signature dotta-experiments accelerating shimmer sweep!
        // Smooth ease-in cubic ramp so light starts slow at hilt and whips across the tip!
        const cycle = (t * tier.shimmerSpeed) % 2.2;
        if (cycle < 1.0) {
          const u = cycle * cycle * (2.2 - 1.2 * cycle); // accelerating sweep
          const sx = -18 + u * (SPRITE_W + 46);
          const bandW = forgeLv >= 10 ? 15 : 11;
          sctx.globalAlpha = Math.min(1, tier.shimmerAlpha + surge * 0.35);
          sctx.fillStyle = mkLinear(sctx, sx - bandW, 0, sx + bandW, 18, [
            [0, "rgba(255,255,255,0)"],
            [0.35, accent],
            [0.5, "#ffffff"],
            [0.65, accent2],
            [1, "rgba(255,255,255,0)"],
          ], "#ffffff");
          sctx.fillRect(0, 0, SPRITE_W, SPRITE_H);
        }
        // Secondary micro-shimmer glint for +10/+12 or aura mode
        if (forgeLv >= 10 || look === "aura") {
          const c2 = (t * tier.shimmerSpeed * 1.4 + 1.1) % 2.0;
          if (c2 < 0.85) {
            const u2 = (c2 / 0.85) ** 2;
            const sx2 = -12 + u2 * (SPRITE_W + 34);
            sctx.globalAlpha = 0.65;
            sctx.fillStyle = mkLinear(sctx, sx2 - 6, 0, sx2 + 6, 14, [
              [0, "rgba(255,255,255,0)"],
              [0.5, accent],
              [1, "rgba(255,255,255,0)"],
            ], accent);
            sctx.fillRect(0, 0, SPRITE_W, SPRITE_H);
          }
        }
        // Forge ceremony white-gold surge flash
        if (surge > 0.05) {
          sctx.globalAlpha = surge * 0.72;
          sctx.fillStyle = "#fff8d6";
          sctx.fillRect(0, 0, SPRITE_W, SPRITE_H);
        }
      }
      sctx.restore();
      drawSrc = sbuf;
    }

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rockAngle);
    // Subtle 2.5D perspective horizontal foreshortening from pointer drag/hover
    const skewScaleX = 1 - Math.abs(tiltX) * 0.10;
    ctx.scale(skewScaleX, 1);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(drawSrc, -dw / 2, -dh / 2, dw, dh);
    ctx.restore();
  }

  // 6. Floating Hi-bit Particles (cherry petals for blood_katana, frost shards, thunder arcs, forge embers)
  if (!locked) {
    const isPetals = weaponId === "blood_katana" || weaponId === "crimson_sword";
    const isLightning = weaponId.includes("thunder") || forgeLv >= 12;
    const count = Math.round((tier.particleCount + surge * 14) * (compact ? 0.65 : 1.0) * (look === "aura" ? 1.3 : 1.0));
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < count; i++) {
      const seed = i * 17.3 + (weaponId.charCodeAt(0) || 1);
      const speed = 0.28 + hash01(seed) * 0.45 + surge * 0.5;
      const u = (t * speed + hash01(seed + 3.1)) % 1;
      const px = cx + (hash01(seed + 7.7) - 0.5) * cw * 0.72 + Math.sin(t * 2.1 + seed) * 10 + tiltX * 14;
      const py = isPetals
        ? (ch * 0.15 + u * ch * 0.76)
        : (ch * 0.86 - u * ch * 0.78);
      const alpha = Math.sin(u * Math.PI) * (0.55 + surge * 0.4);
      ctx.globalAlpha = Math.min(1, alpha);
      ctx.fillStyle = i % 3 === 0 ? "#ffffff" : i % 2 === 0 ? accent : accent2;
      const sz = compact ? 2 : (i % 4 === 0 ? 3 : 2);
      if (isPetals) {
        // Tumbling pixel petal
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(t * 3 + seed);
        ctx.fillRect(-sz, -1, sz * 2, 2);
        ctx.restore();
      } else {
        ctx.fillRect(Math.round(px), Math.round(py), sz, sz);
      }
    }

    // Crisp jagged lightning arcs for +12 Sovereign or Thunder weapons
    if (isLightning && !compact) {
      const arcPhase = Math.floor(t * 10);
      if (arcPhase % 3 !== 2 || surge > 0.2) {
        ctx.strokeStyle = forgeLv >= 12 ? "#ffe88a" : "#8ce8ff";
        ctx.lineWidth = 1.2;
        ctx.globalAlpha = 0.55 + surge * 0.35;
        for (let b = 0; b < 2; b++) {
          const sx = cx - dw * 0.35 + hash01(arcPhase * 5 + b) * dw * 0.7;
          const sy = cy + (hash01(arcPhase * 7 + b) - 0.5) * dh * 0.5;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          let lx = sx, ly = sy;
          for (let s = 1; s <= 4; s++) {
            lx += (hash01(arcPhase * 11 + b * 9 + s) - 0.4) * 18;
            ly += (hash01(arcPhase * 13 + b * 5 + s) - 0.5) * 14;
            ctx.lineTo(lx, ly);
          }
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  // 7. Subtle corner frame vignette & Forge Tier badge
  ctx.save();
  ctx.strokeStyle = forgeLv >= 12 ? "rgba(255, 211, 71, 0.55)" : forgeLv >= 10 ? "rgba(255, 122, 230, 0.45)" : "rgba(212, 166, 74, 0.24)";
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, cw - 1, ch - 1);
  ctx.restore();

  return true;
}

// Live RAF controller for mounted menu showcase canvas
const activeStage = {
  raf: 0,
  canvas: null,
  weaponId: "",
  forgeLv: 0,
  locked: false,
  compact: false,
  look: "pixel",
  tiltX: 0,
  tiltY: 0,
  targetTiltX: 0,
  targetTiltY: 0,
  surge: 0,
  startMs: 0,
  cleanup: null,
};

export function triggerWeaponStageSurge(strength = 1) {
  activeStage.surge = Math.max(activeStage.surge, Math.min(1, strength));
}

export function setWeaponStageLook(look) {
  if (look === "pixel" || look === "forge" || look === "aura") activeStage.look = look;
}

export function getWeaponStageLook() {
  return activeStage.look;
}

export function unmountWeaponStage() {
  if (activeStage.raf && typeof cancelAnimationFrame === "function") {
    cancelAnimationFrame(activeStage.raf);
  }
  activeStage.raf = 0;
  if (activeStage.cleanup) {
    activeStage.cleanup();
    activeStage.cleanup = null;
  }
  activeStage.canvas = null;
}

export function mountWeaponStage(canvas, { weaponId, forgeLv = 0, locked = false, compact = false, surge = 0 } = {}) {
  unmountWeaponStage();
  if (!canvas || typeof canvas.getContext !== "function") return;

  activeStage.canvas = canvas;
  activeStage.weaponId = weaponId;
  activeStage.forgeLv = forgeLv;
  activeStage.locked = locked;
  activeStage.compact = compact;
  if (surge > activeStage.surge) activeStage.surge = surge;
  if (!activeStage.startMs) activeStage.startMs = typeof performance !== "undefined" ? performance.now() : 0;

  const onMove = (e) => {
    const r = canvas.getBoundingClientRect?.();
    if (!r || !r.width || !r.height) return;
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    activeStage.targetTiltX = ((clientX - r.left) / r.width) * 2 - 1;
    activeStage.targetTiltY = ((clientY - r.top) / r.height) * 2 - 1;
  };
  const onLeave = () => {
    activeStage.targetTiltX = 0;
    activeStage.targetTiltY = 0;
  };
  canvas.addEventListener?.("pointermove", onMove);
  canvas.addEventListener?.("pointerleave", onLeave);
  activeStage.cleanup = () => {
    canvas.removeEventListener?.("pointermove", onMove);
    canvas.removeEventListener?.("pointerleave", onLeave);
  };

  // Render first frame synchronously so initial paint is instant
  const nowSec = () => ((typeof performance !== "undefined" ? performance.now() : 0) - activeStage.startMs) * 0.001;
  renderWeaponStageFrame(canvas, {
    weaponId: activeStage.weaponId,
    forgeLv: activeStage.forgeLv,
    locked: activeStage.locked,
    compact: activeStage.compact,
    look: activeStage.look,
    tiltX: activeStage.tiltX,
    tiltY: activeStage.tiltY,
    surge: activeStage.surge,
    time: nowSec(),
  });

  if (typeof requestAnimationFrame !== "function" || typeof window === "undefined" || !(window.innerWidth > 0)) {
    return;
  }

  let prevMs = performance.now();
  const tick = (ms) => {
    if (activeStage.canvas !== canvas || !canvas.isConnected) {
      unmountWeaponStage();
      return;
    }
    const dt = Math.min(0.05, Math.max(0.001, (ms - prevMs) * 0.001));
    prevMs = ms;
    activeStage.tiltX += (activeStage.targetTiltX - activeStage.tiltX) * Math.min(1, dt * 10);
    activeStage.tiltY += (activeStage.targetTiltY - activeStage.tiltY) * Math.min(1, dt * 10);
    if (activeStage.surge > 0) activeStage.surge = Math.max(0, activeStage.surge - dt * 1.4);

    renderWeaponStageFrame(canvas, {
      weaponId: activeStage.weaponId,
      forgeLv: activeStage.forgeLv,
      locked: activeStage.locked,
      compact: activeStage.compact,
      look: activeStage.look,
      tiltX: activeStage.tiltX,
      tiltY: activeStage.tiltY,
      surge: activeStage.surge,
      time: (ms - activeStage.startMs) * 0.001,
    });
    activeStage.raf = requestAnimationFrame(tick);
  };
  activeStage.raf = requestAnimationFrame(tick);
}
