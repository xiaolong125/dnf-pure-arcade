import { IMG } from "./assets.js";
import { H, W } from "./config.js";
import { CLASSES } from "./data/classes.js";
import { currentDifficulty } from "./data/difficulty.js";
import { skillIconSpec } from "./data/icons.js";
import { ROOMS } from "./data/rooms.js";
import { SKILLS } from "./data/skills.js";
import { LINK_WINDOW, activeSlot, skillCooldown, skillCost } from "./equipment.js";
import { currentHint } from "./hints.js";
import { expNeeded, level } from "./progress.js";
import { activeQuest } from "./quests.js";
import { charProgress, currentClassId, hasCharProgress, hasProgress } from "./save.js";
import { ctx, linearGrad, monoFont, radialGrad, roundRectPath, setSmooth, uiFont } from "./screen.js";
import { settings } from "./settings.js";
import { game } from "./state.js";

export const CLASS_ORDER = ["swordsman", "striker", "ranger", "mage"];

export const TITLE_LAYOUT = {
  cards: CLASS_ORDER.map((id, i) => ({ id, x: 7 + i * 118, y: 44, w: 112, h: 152 })),
  startBtn: { x: 118, y: 222, w: 244, h: 28 },
};

export const VICTORY_LAYOUT = {
  cards: [0, 1, 2, 3].map((i) => ({ x: 56 + i * 94, y: 116, w: 84, h: 90 })),
  backBtn: { x: 164, y: 228, w: 152, h: 22 },
};

// Hand-painted 4x4 DNF square skill icon clipped cleanly inside an ornate HUD slot
function drawPaintedSkillIcon(skillId, slotKind, classId, x, y, w, h, col, ready) {
  const spec = skillIconSpec(skillId, classId, slotKind);
  const atlas = spec && IMG.icons?.[spec.sheet]?.img;
  if (!atlas) return false;
  const natW = atlas.naturalWidth || atlas.width || 512;
  const natH = atlas.naturalHeight || atlas.height || 512;
  const cw = natW / 4, ch = natH / 4;
  const ix = x + 0.8, iy = y + 0.8, iw = w - 1.6, ih = h - 1.6;

  ctx.save();
  roundRectPath(ix, iy, iw, ih, 2.2);
  ctx.clip();
  setSmooth(true);
  // Cover-fit the 1:1 painted tile slightly upward so the emblem centers cleanly above the bottom caption strip
  const sz = Math.max(iw, ih);
  const ox = ix - (sz - iw) * 0.5;
  const oy = iy - (sz - ih) * 0.36;
  ctx.globalAlpha = ready ? 1 : 0.42;
  ctx.drawImage(atlas, spec.col * cw, spec.row * ch, cw, ch, ox, oy, sz, sz);
  ctx.globalAlpha = 1;

  if (!ready) {
    ctx.fillStyle = "rgba(8, 6, 18, 0.48)";
    ctx.fillRect(ix, iy, iw, ih);
  } else {
    // Subtle glossy top bevel reflection (classic DNF icon sheen)
    ctx.fillStyle = linearGrad(ix, iy, ix, iy + 5.5, [
      [0, "rgba(255, 248, 232, 0.24)"], [1, "rgba(255, 248, 232, 0)"],
    ], "rgba(255,255,255,0.12)");
    ctx.fillRect(ix, iy, iw, 5.5);
  }

  // Sleek dark bottom gradient scrim so skill short name & MP number remain razor-sharp over any artwork
  ctx.fillStyle = linearGrad(ix, iy + ih - 8.5, ix, iy + ih, [
    [0, "rgba(8, 6, 16, 0)"], [0.42, "rgba(8, 6, 16, 0.68)"], [1, "rgba(6, 4, 12, 0.90)"],
  ], "rgba(8, 6, 16, 0.82)");
  ctx.fillRect(ix, iy + ih - 8.5, iw, 8.5);
  ctx.restore();
  return true;
}

// Fallback procedural ARPG skill icons if atlas images are not yet loaded
function drawSkillIcon(slotKind, classId, cx, cy, col, ready) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = ready ? col : "#5f5773";
  ctx.fillStyle = ready ? col : "#5f5773";
  ctx.lineWidth = 1.4;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (slotKind === "attack") {
    if (classId === "striker") {
      // Knuckle fist + impact burst
      roundRectPath(-5, -4, 9, 8, 2.5); ctx.fill();
      ctx.beginPath(); ctx.moveTo(5, -5); ctx.lineTo(8, -7); ctx.moveTo(6, 0); ctx.lineTo(9, 0); ctx.moveTo(5, 5); ctx.lineTo(8, 7); ctx.stroke();
    } else if (classId === "ranger") {
      // Twin pistol silhouette + muzzle spark
      ctx.beginPath(); ctx.moveTo(-7, -2); ctx.lineTo(4, -2); ctx.lineTo(4, 1); ctx.lineTo(-2, 1); ctx.lineTo(-4, 6); ctx.lineTo(-7, 6); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(6, -3); ctx.lineTo(9, -5); ctx.moveTo(6, -1); ctx.lineTo(9, 1); ctx.stroke();
    } else if (classId === "mage") {
      // Crescent moon staff tip
      ctx.beginPath(); ctx.moveTo(-6, 6); ctx.lineTo(2, -2); ctx.stroke();
      ctx.beginPath(); ctx.arc(3, -3, 4.5, 0.4, Math.PI * 1.65); ctx.stroke();
    } else {
      // Diagonal greatsword slash
      ctx.beginPath(); ctx.moveTo(-6, 6); ctx.lineTo(6, -6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-5, 1); ctx.lineTo(-1, 5); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, 7, -2.2, 0.2); ctx.lineWidth = 1.1; ctx.stroke();
    }
  } else if (slotKind === "launcher") {
    // Rising crescent uppercut arc + upward arrow
    ctx.beginPath(); ctx.arc(-1, 2, 7.5, -Math.PI * 0.85, Math.PI * 0.08); ctx.lineWidth = 2.0; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(2, -7); ctx.lineTo(5, -4); ctx.moveTo(2, -7); ctx.lineTo(-1, -4); ctx.lineWidth = 1.3; ctx.stroke();
  } else if (slotKind === "talent") {
    // Classic upright (+) Gore Cross emblem
    ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(7, 0); ctx.moveTo(0, -7); ctx.lineTo(0, 7); ctx.lineWidth = 2.1; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 2.2, 0, Math.PI * 2); ctx.fill();
  } else if (slotKind === "weapon") {
    // Shattering impact star / crossed blades
    ctx.beginPath(); ctx.moveTo(-7, 5); ctx.lineTo(7, -6); ctx.moveTo(-7, -6); ctx.lineTo(7, 5); ctx.lineWidth = 1.6; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 3.2, 0, Math.PI * 2); ctx.fill();
  } else if (slotKind === "weapon2") {
    // Explosive rage eruption ring + spikes
    ctx.beginPath(); ctx.arc(0, 0, 5.2, 0, Math.PI * 2); ctx.lineWidth = 1.6; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(0, -5); ctx.moveTo(0, 5); ctx.lineTo(0, 8); ctx.moveTo(-8, 0); ctx.lineTo(-5, 0); ctx.moveTo(5, 0); ctx.lineTo(8, 0); ctx.stroke();
  } else if (slotKind === "relic") {
    // Swirling arcane cyclone / diamond emblem
    ctx.beginPath(); ctx.ellipse(0, 0, 7.5, 3.4, -0.35, 0, Math.PI * 1.65); ctx.lineWidth = 1.5; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(3.5, 0); ctx.lineTo(0, 6); ctx.lineTo(-3.5, 0); ctx.closePath(); ctx.fill();
  } else if (slotKind === "grab") {
    // Grasping iron claw / grapple lock emblem
    ctx.beginPath();
    ctx.arc(0, 0, 5.8, Math.PI * 0.2, Math.PI * 1.8);
    ctx.moveTo(-4, -4); ctx.lineTo(-1, -1);
    ctx.moveTo(4, -4); ctx.lineTo(1, -1);
    ctx.moveTo(0, 6); ctx.lineTo(0, 2);
    ctx.lineWidth = 1.65; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 1.8, 0, Math.PI * 2); ctx.fill();
  } else {
    // Awakening radiant 4-point star + outer halo
    ctx.beginPath(); ctx.arc(0, 0, 7.5, 0, Math.PI * 2); ctx.lineWidth = 0.9; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -7.5); ctx.lineTo(2.2, -2.2); ctx.lineTo(7.5, 0); ctx.lineTo(2.2, 2.2);
    ctx.lineTo(0, 7.5); ctx.lineTo(-2.2, 2.2); ctx.lineTo(-7.5, 0); ctx.lineTo(-2.2, -2.2);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

// Ornate beveled DNF-style dark obsidian & gold panel
function drawDnfPanel(x, y, w, h, { r = 3, border = "#7a6340", fillTop = "rgba(20, 16, 32, 0.92)", fillBot = "rgba(10, 8, 18, 0.95)", lineWidth = 0.85 } = {}) {
  roundRectPath(x, y, w, h, r);
  ctx.fillStyle = linearGrad(x, y, x, y + h, [[0, fillTop], [1, fillBot]], fillBot);
  ctx.fill();
  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = border;
  ctx.stroke();
  // Subtle inner highlight along top edge
  ctx.fillStyle = "rgba(255, 236, 190, 0.08)";
  ctx.fillRect(x + r, y + 0.7, Math.max(0, w - r * 2), 1);
}

// Clipped circular HD portrait inside a metallic bronze-gold ring
function drawPortraitCircle(key, cx, cy, radius, rimColor = "#d9ad4a", glowColor = null) {
  const port = IMG.portraits?.[key]?.img || (key === "seria" ? IMG.props?.seria?.img : key === "goblin" ? IMG.goblin?.idle?.img : null);
  ctx.save();
  if (glowColor) {
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = radialGrad(cx, cy, radius * 0.5, cx, cy, radius * 1.45, [[0, glowColor], [1, "rgba(0,0,0,0)"]], glowColor);
    ctx.beginPath(); ctx.arc(cx, cy, radius * 1.45, 0, Math.PI * 2); ctx.fill();
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
  }
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = "#120d1c";
  ctx.fill();
  if (port) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 0.6, 0, Math.PI * 2);
    ctx.clip();
    setSmooth(true);
    // Focus slightly upward on the character's face/bust
    const sz = radius * 2.25;
    ctx.drawImage(port, cx - sz * 0.5, cy - sz * 0.44, sz, sz);
    ctx.restore();
  }
  // Metallic outer rim + bright top glint
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = linearGrad(cx, cy - radius, cx, cy + radius, [[0, "#fff0b0"], [0.45, rimColor], [1, "#5c4119"]], rimColor);
  ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

// Iconic DNF Crimson HP / Sapphire MP Glass Orb with rippling liquid & specular reflection
function drawGlassOrb(cx, cy, r, frac, lagFrac, colTop, colBot, colGlow) {
  const f = Math.max(0, Math.min(1, frac));
  const lf = Math.max(f, Math.min(1, lagFrac ?? f));
  ctx.save();
  // Dark glass basin
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = "#100a18"; ctx.fill();

  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r - 0.8, 0, Math.PI * 2);
  ctx.clip();

  // White lag-damage drain layer
  if (lf > f + 0.005) {
    const ly = cy + r - lf * (r * 2);
    ctx.fillStyle = "rgba(255, 224, 180, 0.72)";
    ctx.fillRect(cx - r, ly, r * 2, cy + r - ly);
  }
  // Main liquid body with gentle deterministic wave surface
  if (f > 0.005) {
    const fy = cy + r - f * (r * 2);
    ctx.fillStyle = linearGrad(cx, fy, cx, cy + r, [[0, colTop], [1, colBot]], colTop);
    ctx.beginPath();
    ctx.moveTo(cx - r - 1, cy + r + 1);
    for (let dx = -r; dx <= r; dx += 2) {
      const wave = Math.sin(game.time * 4.6 + dx * 0.28) * (f > 0.06 && f < 0.96 ? 1.0 : 0.2);
      ctx.lineTo(cx + dx, fy + wave);
    }
    ctx.lineTo(cx + r + 1, cy + r + 1);
    ctx.closePath();
    ctx.fill();

    // Inner bottom luminescence
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = radialGrad(cx, cy + r * 0.4, 1, cx, cy + r * 0.4, r, [[0, colGlow], [1, "rgba(0,0,0,0)"]], colGlow);
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
  }

  // Curved glass specular highlight
  ctx.fillStyle = "rgba(255, 255, 255, 0.32)";
  ctx.beginPath();
  ctx.ellipse(cx - r * 0.28, cy - r * 0.36, r * 0.34, r * 0.2, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Ornate gilded metallic ring
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = linearGrad(cx, cy - r, cx, cy + r, [[0, "#ffe89e"], [0.5, "#b88a38"], [1, "#4a3314"]], "#c79a42");
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

// Signature DNF Awakening Full-Screen Diagonal Cut-In Banner!
function renderAwakeningCutIn() {
  const c = game.cutIn;
  if (!c) return;
  const p = c.age / c.dur;
  const enter = Math.min(1, c.age / 0.14);
  const exit = p > 0.78 ? Math.max(0, 1 - (p - 0.78) / 0.22) : 1;
  const easeOut = 1 - Math.pow(1 - enter, 3);
  const alpha = Math.min(1, enter * 2.2) * exit;
  const port = IMG.portraits?.[c.classId]?.img;

  ctx.save();
  ctx.globalAlpha = alpha;

  // Slanted full-width dark energy band across upper screen (leaves battlefield & Awakening VFX unobstructed!)
  const bandTop = 32, bandH = 88, skew = 24;
  const slideX = (1 - easeOut) * -120 + (1 - exit) * 90;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-20, bandTop + 10);
  ctx.lineTo(W + 20, bandTop - 10);
  ctx.lineTo(W + 20, bandTop + bandH - 10);
  ctx.lineTo(-20, bandTop + bandH + 10);
  ctx.closePath();
  ctx.fillStyle = linearGrad(0, bandTop, W, bandTop + bandH, [
    [0, "rgba(10, 4, 18, 0.94)"],
    [0.45, "rgba(24, 10, 36, 0.92)"],
    [1, "rgba(8, 4, 16, 0.88)"],
  ], "rgba(14, 6, 22, 0.92)");
  ctx.fill();
  ctx.clip();

  // Class-colored dramatic energy wash
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = radialGrad(165 + slideX * 0.4, bandTop + bandH * 0.5, 10, 165, bandTop + bandH * 0.5, 220, [
    [0, c.accent], [0.55, "rgba(40, 10, 60, 0.25)"], [1, "rgba(0,0,0,0)"],
  ], c.accent);
  ctx.globalAlpha = alpha * 0.48;
  ctx.fillRect(0, bandTop - 20, W, bandH + 40);

  // High-speed anime kinetic lines streaming across the banner (deterministic)
  ctx.globalAlpha = alpha * 0.52;
  for (let i = 0; i < 16; i++) {
    const ly = bandTop + ((i * 7.3) % bandH);
    const lx = ((i * 67 + c.age * (540 + (i % 4) * 140)) % (W + 180)) - 90;
    const lw = 34 + (i % 5) * 18;
    ctx.fillStyle = i % 3 === 0 ? "#ffffff" : i % 2 === 0 ? "#ffd347" : c.accent;
    ctx.fillRect(lx, ly - (lx / W) * 16, lw, i % 4 === 0 ? 1.6 : 0.9);
  }
  ctx.globalCompositeOperation = "source-over";

  // Hero HD Anime Portrait inside slanted showcase window
  if (port) {
    const px = 44 + slideX * 0.65 + (c.age * 14);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(px + skew, bandTop - 16);
    ctx.lineTo(px + 158 + skew, bandTop - 16);
    ctx.lineTo(px + 158, bandTop + bandH + 16);
    ctx.lineTo(px, bandTop + bandH + 16);
    ctx.closePath();
    ctx.clip();
    setSmooth(true);
    const zoom = 1.0 + c.age * 0.06;
    const drawSz = 166 * zoom;
    ctx.drawImage(port, px + 80 - drawSz * 0.48, bandTop - 20 - (drawSz - 166) * 0.35, drawSz, drawSz);
    // Subtle dark gradient on right edge of portrait to blend seamlessly into text area
    ctx.fillStyle = linearGrad(px + 100, 0, px + 178, 0, [[0, "rgba(10,4,18,0)"], [1, "rgba(10,4,18,0.88)"]], "rgba(10,4,18,0)");
    ctx.fillRect(px + 95, bandTop - 20, 90, bandH + 40);
    ctx.restore();
  }
  ctx.restore();

  // Blazing gold + class-accent diagonal border lines
  ctx.save();
  ctx.strokeStyle = "#ffd347"; ctx.lineWidth = 2.0;
  ctx.beginPath(); ctx.moveTo(-10, bandTop + 10); ctx.lineTo(W + 10, bandTop - 10); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-10, bandTop + bandH + 10); ctx.lineTo(W + 10, bandTop + bandH - 10); ctx.stroke();
  ctx.strokeStyle = c.accent; ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.moveTo(-10, bandTop + 13); ctx.lineTo(W + 10, bandTop - 7); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-10, bandTop + bandH + 7); ctx.lineTo(W + 10, bandTop + bandH - 13); ctx.stroke();

  // Awakening Title Calligraphy on the right half
  const tx = 224 - slideX * 0.45;
  ctx.textAlign = "left";
  // Badge
  roundRectPath(tx, bandTop + 12, 94, 13.5, 2.5);
  ctx.fillStyle = c.accent; ctx.fill();
  ctx.lineWidth = 0.7; ctx.strokeStyle = "#ffd347"; ctx.stroke();
  ctx.fillStyle = "#ffffff"; ctx.font = monoFont(7.2, true);
  ctx.fillText("AWAKENING · 觉醒", tx + 7, bandTop + 21.2);

  // Huge bold italic skill title
  ctx.font = `italic ${uiFont(23, true)}`;
  ctx.lineWidth = 3.2; ctx.lineJoin = "round"; ctx.strokeStyle = "rgba(10, 4, 16, 0.96)";
  ctx.strokeText(`${c.title}!!`, tx, bandTop + 53);
  ctx.fillStyle = linearGrad(tx, bandTop + 28, tx, bandTop + 58, [
    [0, "#ffffff"], [0.45, "#ffe985"], [0.85, c.accent], [1, "#ff2e4c"],
  ], "#ffd347");
  ctx.fillText(`${c.title}!!`, tx, bandTop + 53);

  // Subtitle
  ctx.fillStyle = "#e6ddf5"; ctx.font = monoFont(7.6, true);
  ctx.fillText(c.sub, tx + 2, bandTop + 68);
  ctx.restore();

  // Initial impact white flash on cut-in entry
  if (c.age < 0.09) {
    ctx.fillStyle = `rgba(255, 250, 235, ${(1 - c.age / 0.09) * 0.42})`;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}

export function renderHUD() {
  const h = game.hero;
  const r = ROOMS[game.roomIdx];

  // Top-left Ornate Room Info + Difficulty Badge + Gold + Resurrection Tokens
  const diff = currentDifficulty(game.progress);
  drawDnfPanel(6, 5, 158, 31, { border: game.hellMode ? "#c084fc" : game.tower?.active ? "#a855f7" : "#826942" });
  ctx.fillStyle = game.tower?.active ? "#f0abfc" : "#ffd65c";
  ctx.font = uiFont(8.2, true);
  const stageHead = game.tower?.active ? `绝望之塔 · 第${game.tower.floor}层` : `${r.title} · ${r.name.slice(0, 6)}`;
  ctx.fillText(stageHead, 11, 15.0);
  // Difficulty / Hell pill
  roundRectPath(130, 7.5, 30, 10, 2);
  ctx.fillStyle = "rgba(10, 8, 20, 0.9)"; ctx.fill();
  const pillCol = game.hellMode ? "#e879f9" : diff.color;
  ctx.strokeStyle = pillCol; ctx.lineWidth = 0.7; ctx.stroke();
  ctx.fillStyle = pillCol; ctx.font = uiFont(6.3, true);
  ctx.textAlign = "center";
  ctx.fillText(game.hellMode ? "深渊柱" : diff.name, 145, 14.8);
  ctx.textAlign = "left";

  ctx.fillStyle = "#ffd347";
  ctx.font = monoFont(7.0, true);
  ctx.fillText(`金币 ${game.progress.gold}`, 11, 24.8);
  ctx.fillStyle = game.tokens > 0 ? "#8cf0ff" : "#ff6b6b";
  ctx.fillText(`复活币 x${game.tokens}`, 84, 24.8);
  ctx.fillStyle = game.tower?.active ? "#e9d5ff" : "#bfb5d6";
  ctx.font = monoFont(6.3, false);
  ctx.fillText(game.tower?.active ? `词缀: ${game.tower.affix?.name || ""}` : `SCORE ${game.score}`, 11, 33.2);

  // Compact DNF Adventure Quest Tracker right beneath top-left stage card
  const aq = activeQuest(game.progress);
  if (aq && !game.cutIn) {
    const qy = 39;
    const pulse = aq.ready ? (0.72 + 0.28 * Math.sin(game.time * 7)) : 1;
    ctx.save();
    ctx.globalAlpha = pulse;
    drawDnfPanel(6, qy, 134, 18, { border: aq.ready ? "#ffd347" : "#4f436b", fillTop: "rgba(16, 13, 28, 0.84)", fillBot: "rgba(10, 8, 18, 0.88)", r: 3 });
    ctx.fillStyle = aq.ready ? "#ffe275" : "#d9d0eb";
    ctx.font = uiFont(6.4, true);
    ctx.fillText(aq.ready ? `★ ${aq.q.title} · 按B领奖!` : `任务: ${aq.q.title}`, 10, qy + 8.5);
    ctx.fillStyle = "#9d92b8"; ctx.font = monoFont(6.0, true);
    ctx.textAlign = "right";
    ctx.fillText(`${aq.cur}/${aq.target}`, 136, qy + 8.5);
    ctx.textAlign = "left";
    ctx.fillStyle = "#1c162b"; ctx.fillRect(10, qy + 11.5, 126, 3);
    ctx.fillStyle = aq.ready ? "#ffd347" : "#58c4ff";
    ctx.fillRect(10, qy + 11.5, Math.round(126 * (aq.cur / Math.max(1, aq.target))), 3);
    ctx.restore();
  }

  // Top-right Authentic DNF 2D Grid Minimap (supports branching N/S/E/W side rooms!)
  const area = r.area ?? 1;
  const areaRooms = ROOMS.map((rm, idx) => ({ rm, idx })).filter(({ rm }) => (rm.area ?? 1) === area);
  const hasGrid = areaRooms.length > 1 && areaRooms.every(({ rm }) => !!rm.grid);
  let mmW = areaRooms.length * 20 + 6;
  if (hasGrid) {
    const maxGx = Math.max(...areaRooms.map(({ rm }) => rm.grid.gx));
    const maxGy = Math.max(...areaRooms.map(({ rm }) => rm.grid.gy));
    const cw = 13, ch = 11, sx = 18, sy = 15;
    mmW = (maxGx + 1) * sx + 4;
    const mmH = (maxGy + 1) * sy + 6;
    const ox = W - 6 - mmW + 4, oy = 8;
    drawDnfPanel(W - 6 - mmW, 5, mmW, mmH, { border: "#6b5785", r: 3 });
    const byKey = new Map(areaRooms.map((item) => [item.rm.key, item]));
    // Draw horizontal & vertical corridor connectors first
    for (const { rm } of areaRooms) {
      const rx = ox + rm.grid.gx * sx;
      const ry = oy + rm.grid.gy * sy;
      const cleared = game.clearedRooms?.has?.(rm.key) || rm.safe;
      ctx.fillStyle = cleared ? "#6ed69c" : "#6a5c87";
      if (rm.grid.exits?.E && byKey.has(rm.grid.exits.E)) ctx.fillRect(rx + cw, ry + ch * 0.5 - 1, sx - cw, 2);
      if (rm.grid.exits?.S && byKey.has(rm.grid.exits.S)) ctx.fillRect(rx + cw * 0.5 - 1, ry + ch, 2, sy - ch);
    }
    // Draw grid room tiles
    for (const { rm, idx } of areaRooms) {
      const rx = ox + rm.grid.gx * sx;
      const ry = oy + rm.grid.gy * sy;
      const isCur = idx === game.roomIdx;
      const cleared = rm.labyrinth
        ? (game.clearedRooms?.has?.(rm.key) || !!rm.safe)
        : (game.clearedRooms?.has?.(rm.key) || (idx < game.roomIdx && !rm.sideRoom));
      roundRectPath(rx, ry, cw, ch, 2);
      ctx.fillStyle = isCur
        ? (area === 2 ? "#2e7cf6" : area === 4 ? "#d97706" : "#d93446")
        : cleared
          ? "#2f7a52"
          : rm.boss
            ? "#5c1624"
            : rm.tileType === "shrine"
              ? "#164e38"
              : rm.sideRoom === "treasure"
                ? "#5c4318"
                : (rm.sideRoom === "elite" || rm.tileType === "elite")
                  ? "#4a1e5c"
                  : "#211c30";
      ctx.fill();
      ctx.lineWidth = isCur ? 1.05 : 0.6;
      ctx.strokeStyle = isCur ? "#ffd347" : rm.sideRoom === "treasure" ? "#ffd347" : rm.sideRoom === "elite" ? "#e879f9" : "#5e5078";
      ctx.stroke();
      ctx.fillStyle = isCur ? "#ffffff" : rm.sideRoom === "treasure" ? "#ffe47a" : rm.sideRoom === "elite" ? "#f0abfc" : "#d9d0eb";
      ctx.font = monoFont(6.6, true);
      ctx.textAlign = "center";
      ctx.fillText(rm.label, rx + cw * 0.5, ry + 8.1);
      ctx.textAlign = "left";
    }
  } else {
    const mx = W - 6 - mmW + 5, my = 8;
    drawDnfPanel(W - 6 - mmW, 5, mmW, 19, { border: "#6b5785", r: 3 });
    for (let i = 0; i < areaRooms.length; i++) {
      const { rm, idx } = areaRooms[i];
      const rx = mx + i * 20;
      const isCur = idx === game.roomIdx;
      roundRectPath(rx, my, 14, 12.5, 2);
      ctx.fillStyle = idx < game.roomIdx ? "#2f7a52" : isCur ? (area === 2 ? "#2e7cf6" : "#d93446") : "#211c30";
      ctx.fill();
      ctx.lineWidth = isCur ? 1.0 : 0.6;
      ctx.strokeStyle = isCur ? "#ffd347" : "#5e5078";
      ctx.stroke();
      ctx.fillStyle = isCur ? "#ffffff" : "#d9d0eb";
      ctx.font = monoFont(7.2, true);
      ctx.textAlign = "center";
      ctx.fillText(rm.label, rx + 7, my + 9.0);
      ctx.textAlign = "left";
      if (i < areaRooms.length - 1) {
        ctx.fillStyle = idx < game.roomIdx ? "#6ed69c" : "#6a5c87";
        ctx.fillRect(rx + 14.5, my + 5.5, 5, 1.8);
      }
    }
  }

  // Active Enemy / Boss Multi-Bar HP Gauge + Portrait + Golden Stagger Gauge
  const boss = game.enemies.find(e => e.type === "boss" || e.type === "frost_boss");
  const target = boss || (game.lastTargetTimer > 0 && game.lastTarget && game.lastTarget.hp > 0 ? game.lastTarget : null);
  if (target) {
    const targetIsBoss = target.type === "boss" || target.type === "frost_boss";
    const hasPoise = target.maxStagger > 0;
    const bw = targetIsBoss ? 186 : 146;
    const portPad = targetIsBoss ? 22 : 0;
    const bx = Math.round((W - (bw + portPad)) / 2) + portPad;
    const by = 6;
    const boxH = hasPoise ? 30 : 23;
    const frameCol = target.staggeredT > 0 ? "#ffd347" : targetIsBoss ? (target.type === "frost_boss" ? "#58d5ff" : "#e84352") : "#6c5a8a";

    drawDnfPanel(bx - 5 - portPad, by - 1, bw + 10 + portPad, boxH + 1, { border: frameCol, r: 3 });

    if (targetIsBoss) {
      drawPortraitCircle(target.type, bx - 14, by + boxH * 0.48, 12.5, frameCol, frameCol);
    }

    ctx.fillStyle = targetIsBoss ? "#ffe074" : "#f2ecfc";
    ctx.font = uiFont(7.8, true);
    ctx.fillText(target.staggeredT > 0 ? `${target.name} · 破防!` : target.name, bx + 1, by + 7.6);

    const bars = target.bars || 1;
    const barHp = target.maxHp / bars;
    const remBars = Math.ceil(target.hp / barHp);
    const curFrac = target.hp <= 0 ? 0 : ((target.hp - (remBars - 1) * barHp) / barHp);
    const palette = ["#e03546", "#f5a623", "#49c964", "#3d9cff", "#b35cff"];

    // Recessed HP track
    roundRectPath(bx, by + 10.5, bw, 7.5, 1.5);
    ctx.fillStyle = "#191224"; ctx.fill();
    if (remBars > 1) {
      ctx.fillStyle = palette[(remBars - 2) % palette.length];
      ctx.fillRect(bx + 0.5, by + 11, bw - 1, 6.5);
    }
    if (remBars >= 1) {
      const lagFrac = Math.min(1, ((target.lagHp ?? target.hp) - (remBars - 1) * barHp) / barHp);
      ctx.fillStyle = "#fff1cc";
      ctx.fillRect(bx + 0.5, by + 11, Math.round((bw - 1) * lagFrac), 6.5);
      ctx.fillStyle = palette[(remBars - 1) % palette.length];
      ctx.fillRect(bx + 0.5, by + 11, Math.round((bw - 1) * curFrac), 6.5);
    }
    // Glossy specular strip
    ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
    ctx.fillRect(bx + 0.5, by + 11, bw - 1, 2.2);
    if (bars > 1) {
      ctx.fillStyle = "#ffd347"; ctx.font = monoFont(7.8, true);
      ctx.textAlign = "right";
      ctx.fillText(`x${Math.max(0, remBars)}`, bx + bw, by + 7.6);
      ctx.textAlign = "left";
    }
    if (hasPoise) {
      ctx.fillStyle = "#18111f";
      ctx.fillRect(bx, by + 20.5, bw, 4.2);
      const frac = target.staggeredT > 0 ? Math.max(0, target.staggeredT / 2.5) : Math.min(1, (target.stagger || 0) / target.maxStagger);
      const flash = target.staggeredT > 0 && Math.floor(game.time * 14) % 2 === 0;
      ctx.fillStyle = target.staggeredT > 0 ? (flash ? "#ffffff" : "#ffd347") : linearGrad(bx, 0, bx + bw, 0, [[0, "#d48814"], [1, "#ffe066"]], "#f5a623");
      ctx.fillRect(bx, by + 20.5, Math.round(bw * frac), 4.2);
      ctx.fillStyle = "rgba(255, 255, 255, 0.3)";
      ctx.fillRect(bx, by + 20.5, Math.round(bw * frac), 1.3);
    }
    const badges = [];
    if (target.staggeredT > 0) badges.push([`破防 ${target.staggeredT.toFixed(1)}s`, "#ffd347"]);
    if (target.enraged) badges.push(["狂暴", "#ff4757"]);
    if (targetIsBoss && Array.isArray(target.parts)) {
      for (const pt of target.parts) {
        if (pt.broken) badges.push([`${pt.short} 已破!`, "#ffd347"]);
        else {
          const pct = Math.max(0, Math.round((pt.hp / Math.max(1, pt.maxHp)) * 100));
          badges.push([`${pt.short} ${pct}%`, target.type === "frost_boss" ? "#7ce8ff" : "#ff9b54"]);
        }
      }
    }
    if (target.status?.freeze > 0) badges.push([`冻结 ${target.status.freeze.toFixed(1)}s`, "#8cf0ff"]);
    if (target.status?.root > 0) badges.push([`困住 ${target.status.root.toFixed(1)}s`, "#8fe08a"]);
    if (target.status?.burn > 0) badges.push([`灼烧 ${target.status.burn.toFixed(0)}s`, "#ff8c2e"]);
    if (target.status?.slow > 0) badges.push([`减速 ${target.status.slow.toFixed(0)}s`, "#58d5ff"]);
    if (target.superArmor) badges.push(["霸体", "#ffcf40"]);
    if (badges.length) {
      let sx = bx;
      const sy = by + boxH + 2;
      ctx.font = uiFont(6.5, true);
      ctx.lineWidth = 0.6;
      for (const [txt, col] of badges) {
        const w = txt.length * 6 + 7;
        roundRectPath(sx, sy, w, 10, 2);
        ctx.fillStyle = "rgba(10, 8, 18, 0.9)"; ctx.fill();
        ctx.strokeStyle = col; ctx.stroke();
        ctx.fillStyle = col;
        ctx.fillText(txt, sx + 3.5, sy + 7.6);
        sx += w + 3;
      }
    }
  } else if (r.safe) {
    const tip = CLASSES[h.classId]?.tip || "F 凯丽强化/换装 · L/↓+跳 后跳躲招";
    const gapL = 168, gapR = W - 8 - mmW;
    const gapW = Math.max(120, gapR - gapL);
    const gapCx = Math.round((gapL + gapR) / 2);
    const tw = Math.min(gapW, tip.length * 6.3 + 16);
    const tx = Math.round(gapCx - tw / 2);
    const ty = (typeof document !== "undefined" && document.body?.classList?.contains("fs-mode")) ? 25 : 6;
    drawDnfPanel(tx, ty, tw, 15, { border: "#7a6340", r: 3 });
    ctx.fillStyle = CLASSES[h.classId]?.accent || "#ffd347";
    ctx.font = uiFont(6.1, true);
    ctx.textAlign = "center";
    ctx.fillText(`✦ ${tip}`, gapCx, ty + 10);
    if (r.key === "camp" && !currentHint()) {
      const drill = game.maxCombo >= 5
        ? "★ 连招热身完成！向右进「暗影地牢」，或向左进「寒霜古墓」"
        : "木桩练招: [J]三连 → [L/↓+跳]后跳斩 · 连按[K/U]变招";
      const dw = Math.min(gapW + 24, drill.length * 6.2 + 16);
      const dx = Math.round(gapCx - dw / 2);
      drawDnfPanel(dx, ty + 16.5, dw, 13, { border: "#52436e", r: 2.5 });
      ctx.fillStyle = game.maxCombo >= 5 ? "#9fe08a" : "#e8e0fa";
      ctx.fillText(drill, gapCx, ty + 25.3);
    }
    ctx.textAlign = "left";
  }

  const hint = currentHint();
  if (hint && !game.cutIn && game.bannerTimer <= 0) {
    drawDnfPanel(158, 52, 228, 17, { border: "#ffd347", r: 3 });
    ctx.fillStyle = "#ffeaa8"; ctx.font = uiFont(8.1, true); ctx.textAlign = "center";
    ctx.fillText(hint.text(document.body.classList.contains("touch-on")), 272, 63.2);
    ctx.textAlign = "left";
  }

  // Stylized DNF Arcade Combo Counter & Style Rank (Top-Right below minimap)
  if (game.combo >= 2) {
    const cx = W - 94, cy = hasGrid ? 62 : 47;
    const tier = game.combo >= 30 ? ["SSS", "UNSTOPPABLE!", "#ff3c5c"]
      : game.combo >= 18 ? ["SS", "SICK!!", "#d66bff"]
      : game.combo >= 10 ? ["S", "AWESOME!", "#ffd347"]
      : game.combo >= 5 ? ["A", "GREAT!", "#58d5ff"]
      : ["B", "GOOD!", "#d6d0e8"];
    const pop = game.comboPop / 0.14;
    const comboSz = 19 + Math.round(pop * 9);
    ctx.save();
    // Subtle glow behind combo
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.25 + pop * 0.25;
    ctx.fillStyle = radialGrad(cx + 34, cy - 4, 2, cx + 34, cy - 4, 42, [[0, tier[2]], [1, "rgba(0,0,0,0)"]], tier[2]);
    ctx.beginPath(); ctx.ellipse(cx + 34, cy - 4, 42, 18, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;

    ctx.font = `italic ${monoFont(comboSz, true)}`;
    ctx.lineWidth = 2.6; ctx.lineJoin = "round"; ctx.strokeStyle = "rgba(12, 4, 18, 0.94)";
    ctx.strokeText(`${game.combo}`, cx, cy);
    ctx.fillStyle = linearGrad(cx, cy - comboSz, cx, cy + 2, [[0, "#ffffff"], [0.4, "#ffe066"], [1, "#ff6830"]], "#ffd347");
    ctx.fillText(`${game.combo}`, cx, cy);

    ctx.font = `italic ${monoFont(8.5, true)}`;
    ctx.lineWidth = 1.6;
    ctx.strokeText("HIT!", cx + (game.combo >= 100 ? 44 : game.combo >= 10 ? 33 : 20), cy - 2);
    ctx.fillStyle = "#ff5e6c";
    ctx.fillText("HIT!", cx + (game.combo >= 100 ? 44 : game.combo >= 10 ? 33 : 20), cy - 2);

    // Style rank badge + text with crisp dark contour
    ctx.font = `italic ${monoFont(8.4, true)}`;
    ctx.lineWidth = 1.6; ctx.strokeStyle = "rgba(10, 4, 16, 0.92)";
    ctx.strokeText(`${tier[0]} · ${tier[1]}`, cx, cy + 10.5);
    ctx.fillStyle = tier[2];
    ctx.fillText(`${tier[0]} · ${tier[1]}`, cx, cy + 10.5);

    roundRectPath(cx, cy + 13.5, 80, 3.2, 1.5);
    ctx.fillStyle = "rgba(18, 12, 28, 0.88)"; ctx.fill();
    ctx.fillStyle = linearGrad(cx, 0, cx + 80, 0, [[0, "#ff4757"], [1, "#ffd347"]], "#ff5e6c");
    ctx.fillRect(cx + 0.4, cy + 13.9, Math.max(0, 79.2 * (game.comboTimer / 2.6)), 2.4);
    ctx.restore();
  }

  // DNF Side-Screen Tactical Combat Callouts (COUNTER / BACK ATTACK / BREAK / PERFECT)
  if (Array.isArray(game.callouts) && game.callouts.length && !game.cutIn) {
    const baseY = game.combo >= 2 ? (hasGrid ? 85 : 70) : (hasGrid ? 46 : 34);
    ctx.save();
    for (let i = 0; i < game.callouts.length; i++) {
      const co = game.callouts[i];
      const enter = Math.min(1, co.age / 0.12);
      const exit = co.age > co.dur - 0.25 ? Math.max(0, (co.dur - co.age) / 0.25) : 1;
      const slide = (1 - enter) * 28;
      const y = baseY + i * 15;
      ctx.globalAlpha = enter * exit * 0.95;
      const bw = Math.max(96, Math.min(132, (co.title.length * 4.4) + (co.sub ? co.sub.length * 6.4 : 0) + 14));
      const x = W - 8 - bw + slide;
      roundRectPath(x, y, bw, 12.5, 2.5);
      ctx.fillStyle = "rgba(12, 8, 22, 0.86)"; ctx.fill();
      ctx.strokeStyle = co.color; ctx.lineWidth = 0.7; ctx.stroke();
      ctx.fillStyle = co.color; ctx.font = `italic ${monoFont(6.3, true)}`;
      ctx.fillText(co.title, x + 4, y + 8.6);
      if (co.sub) {
        ctx.textAlign = "right";
        ctx.fillStyle = "#e6def6"; ctx.font = uiFont(5.7, false);
        ctx.fillText(co.sub, x + bw - 4, y + 8.5);
        ctx.textAlign = "left";
      }
    }
    ctx.restore();
  }

  // Animated GO NEXT sign in cleared combat rooms (positioned cleanly above the right portal nameplate)
  const hasNextInArea = !!r.nextRoomKey || (game.roomIdx < ROOMS.length - 1 && (ROOMS[game.roomIdx + 1]?.area || 1) === area);
  if (game.roomCleared && hasNextInArea && !r.safe && game.bannerTimer <= 0 && !game.cutIn) {
    const pulse = 0.55 + 0.45 * Math.sin(game.time * 8);
    const nudge = Math.sin(game.time * 6) * 2.5;
    ctx.save();
    ctx.globalAlpha = 0.4 + pulse * 0.6;
    drawDnfPanel(W - 96 + nudge, 74, 86, 22, { border: "#ffd347", fillTop: "rgba(38, 14, 24, 0.92)", fillBot: "rgba(16, 8, 22, 0.94)" });
    ctx.fillStyle = "#ffe070"; ctx.font = `italic ${monoFont(10, true)}`;
    ctx.textAlign = "center";
    ctx.fillText("GO NEXT →", W - 53 + nudge, 88.6);
    ctx.textAlign = "left";
    ctx.restore();
  }

  // ========================
  // ORNATE DNF BOTTOM ACTION BAR (y: 238..270)
  // ========================
  const hy = H - 31;
  ctx.fillStyle = linearGrad(0, hy, 0, H, [
    [0, "rgba(26, 21, 38, 0.96)"],
    [0.16, "rgba(15, 12, 24, 0.97)"],
    [1, "rgba(8, 6, 14, 0.98)"],
  ], "rgba(12, 10, 18, 0.96)");
  ctx.fillRect(0, hy, W, 31);
  // Gilded metallic top border strip
  ctx.fillStyle = linearGrad(0, hy, W, hy, [
    [0, "#5c4420"], [0.25, "#d4a64a"], [0.5, "#ffe596"], [0.75, "#d4a64a"], [1, "#5c4420"],
  ], "#8a6d3b");
  ctx.fillRect(0, hy, W, 1.1);

  // Active buffs floating just above bottom bar
  const BUFFS = { lifesteal: ["吸血", "#ff5e6c"], stone: ["霸体", "#ffcf40"], haste: ["急速", "#ff8ae0"], ward: ["护盾", "#6ee7ff"] };
  let bx0 = 8;
  if (game.blessing) {
    drawDnfPanel(bx0, hy - 14, 52, 11.5, { border: "#ffd347", r: 2.5 });
    ctx.fillStyle = "#ffe275"; ctx.font = uiFont(6.8, true);
    ctx.fillText("祝福 +15%", bx0 + 4, hy - 5.8);
    bx0 += 55;
  }
  for (const k in BUFFS) {
    if (!(h.buffs[k] > 0)) continue;
    drawDnfPanel(bx0, hy - 14, 46, 11.5, { border: BUFFS[k][1], r: 2.5 });
    ctx.fillStyle = BUFFS[k][1]; ctx.font = uiFont(7.0, true);
    ctx.fillText(`${BUFFS[k][0]} ${h.buffs[k].toFixed(1)}`, bx0 + 4, hy - 5.8);
    bx0 += 49;
  }

  // Hero HD Portrait Medallion + LV pill
  const curLv = level(game.progress);
  const clsAccent = CLASSES[h.classId]?.accent || "#ffd347";
  drawPortraitCircle(h.classId, 17, hy + 15.5, 12.2, "#d9ad4a", clsAccent);
  roundRectPath(6, hy + 22.5, 22, 7.2, 2);
  ctx.fillStyle = "rgba(12, 8, 22, 0.95)"; ctx.fill();
  ctx.strokeStyle = "#ffd347"; ctx.lineWidth = 0.6; ctx.stroke();
  ctx.fillStyle = "#ffe070"; ctx.font = monoFont(5.6, true);
  ctx.textAlign = "center";
  ctx.fillText(`LV.${curLv}`, 17, hy + 27.9);
  ctx.textAlign = "left";

  // DNF HP Crimson Orb + MP Sapphire Orb + Crisp Numeric Bars
  drawGlassOrb(41.5, hy + 14.5, 10.2, h.hp / h.maxHp, h.lagHp / h.maxHp, "#ff4b5c", "#8f0e22", "#ff9ea8");
  drawGlassOrb(64.5, hy + 14.5, 10.2, h.mp / h.maxMp, h.mp / h.maxMp, "#3da2ff", "#123882", "#9be8ff");

  // Compact readout bars beside the orbs
  const rx0 = 78;
  ctx.fillStyle = "#f2eafc"; ctx.font = uiFont(7.0, true);
  ctx.fillText(CLASSES[h.classId].name, rx0, hy + 8.5);

  // HP Bar
  roundRectPath(rx0, hy + 10.5, 58, 6.2, 1.5);
  ctx.fillStyle = "#241019"; ctx.fill();
  ctx.fillStyle = "#ffd9a0"; ctx.fillRect(rx0 + 0.5, hy + 11, Math.round(57 * (h.lagHp / h.maxHp)), 5.2);
  ctx.fillStyle = linearGrad(rx0, hy + 11, rx0, hy + 16, [[0, "#ff5464"], [1, "#b81c2e"]], "#e53946");
  ctx.fillRect(rx0 + 0.5, hy + 11, Math.round(57 * (h.hp / h.maxHp)), 5.2);
  ctx.font = monoFont(5.5, true);
  const hpTxt = `${Math.ceil(h.hp)}/${h.maxHp}`;
  ctx.fillStyle = "#10050c"; ctx.fillText(hpTxt, rx0 + 3.4, hy + 15.6);
  ctx.fillStyle = "#fff"; ctx.fillText(hpTxt, rx0 + 3, hy + 15.2);

  // MP Bar
  roundRectPath(rx0, hy + 18, 58, 6.2, 1.5);
  ctx.fillStyle = "#101a2e"; ctx.fill();
  ctx.fillStyle = linearGrad(rx0, hy + 18.5, rx0, hy + 23.5, [[0, "#4ab4ff"], [1, "#1c58bd"]], "#2f8cff");
  ctx.fillRect(rx0 + 0.5, hy + 18.5, Math.round(57 * (h.mp / h.maxMp)), 5.2);
  const mpTxt = `${Math.floor(h.mp)}/${h.maxMp}`;
  ctx.fillStyle = "#080e1a"; ctx.fillText(mpTxt, rx0 + 3.4, hy + 23.1);
  ctx.fillStyle = "#fff"; ctx.fillText(mpTxt, rx0 + 3, hy + 22.7);

  // Ornate Skill Hotkeys with Graphical ARPG Icons & Radial Cooldown Sweep (Center)
  const isDnf = settings.keyScheme === "dnf";
  const slots = [];
  const GRAB_META = {
    swordsman: { label: "锁刃", col: "#ff2450" },
    striker:   { label: "背摔", col: "#ffd347" },
    ranger:    { label: "踏射", col: "#ff6b35" },
    mage:      { label: "斗篷", col: "#c084fc" },
  };
  const gMeta = GRAB_META[h.classId] || GRAB_META.swordsman;
  if (isDnf) {
    // Authentic DNF 6-skill quickbar + Z Grab slot: A S D F G H Z
    for (const [slot, key, altKey] of [
      ["launcher", "A", "Q"],
      ["talent",   "S", "W"],
      ["weapon",   "D", "E"],
      ["weapon2",  "F", "R"],
      ["relic",    "G", "T"],
      ["awaken",   "H", "Y"],
    ]) {
      const id = h.slots[slot], sk = SKILLS[id];
      slots.push({
        kind: slot, skillId: id,
        label: sk.short || sk.icon, key, altKey,
        cd: h.cds[id], maxCd: skillCooldown(h, slot), mp: skillCost(h, id), col: sk.color,
        link: 0,
        isAwaken: slot === "awaken",
      });
    }
    slots.push({ kind: "grab", skillId: `grab_${h.classId}`, label: gMeta.label, key: "Z", cd: h.grabCd || 0, maxCd: 5.0, mp: 10, col: gMeta.col, link: 0 });
  } else {
    slots.push({ kind: "attack", skillId: `atk_${h.classId}`, label: CLASSES[h.classId]?.atkIcon || "普攻", key: "J", cd: 0, maxCd: 1, mp: 0, col: CLASSES[h.classId]?.accent || "#f0e8ff" });
    for (const [slot, key] of [["launcher", "K"], ["weapon", "U"], ["relic", "I"], ["awaken", "O"]]) {
      const cast = activeSlot(h, slot), id = h.slots[cast], sk = SKILLS[id];
      slots.push({
        kind: slot, skillId: id,
        label: sk.short || sk.icon, key, cd: h.cds[id], maxCd: skillCooldown(h, cast), mp: skillCost(h, id), col: sk.color,
        link: cast !== slot ? h.links[slot] / LINK_WINDOW : 0,
        isAwaken: slot === "awaken",
      });
    }
    slots.push({ kind: "grab", skillId: `grab_${h.classId}`, label: gMeta.label, key: "G", cd: h.grabCd || 0, maxCd: 5.0, mp: 10, col: gMeta.col, link: 0 });
  }
  const sx0 = isDnf ? 139 : 141;
  const sw = isDnf ? 29 : 33;
  const pitch = isDnf ? 31 : 35.5;
  slots.forEach((s, idx) => {
    const x = sx0 + idx * pitch;
    const y = hy + 3.5;
    const cx = x + sw * 0.5;
    const ready = s.cd <= 0 && h.mp >= s.mp;
    roundRectPath(x, y, sw, 22, 3);
    ctx.fillStyle = "#100c1a";
    ctx.fill();

    // Hand-painted 4x4 DNF skill icon artwork (with graceful procedural vector fallback)
    const painted = drawPaintedSkillIcon(s.skillId, s.kind, h.classId, x, y, sw, 22, s.col, ready);
    if (!painted) {
      if (ready) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 0.22;
        ctx.fillStyle = radialGrad(cx, y + 9, 1, cx, y + 9, 13, [[0, s.col], [1, "rgba(0,0,0,0)"]], s.col);
        ctx.fillRect(x + 1, y + 1, sw - 2, 19);
        ctx.restore();
      }
      drawSkillIcon(s.kind, h.classId, cx, y + 9.2, s.col, ready);
    }

    // Ornate metallic DNF bevel border (gold-rimmed for Awakening & chain-links, subtle class highlight when ready)
    roundRectPath(x, y, sw, 22, 3);
    ctx.lineWidth = s.link ? 1.35 : s.isAwaken && ready ? 1.15 : ready ? 0.9 : 0.65;
    ctx.strokeStyle = s.link
      ? "#ffd347"
      : s.isAwaken && ready
        ? linearGrad(x, y, x, y + 22, [[0, "#fff0a8"], [0.5, "#ffd347"], [1, s.col]], "#ffd347")
        : ready
          ? linearGrad(x, y, x, y + 22, [[0, "#d8b468"], [0.55, s.col], [1, "#5c4228"]], s.col)
          : "#423956";
    ctx.stroke();

    if (s.link) {
      ctx.fillStyle = "#ffd347";
      ctx.fillRect(x + 1.5, y + 1.1, Math.round((sw - 3) * s.link), 2.1);
    }

    // Top-left DNF miniature hotkey cap pill (A S D F G H Z) — leaves icon focal artwork unobstructed!
    roundRectPath(x + 1.3, y + 1.3, 7.6, 6.8, 1.5);
    ctx.fillStyle = "rgba(8, 6, 16, 0.84)";
    ctx.fill();
    ctx.strokeStyle = ready ? "rgba(255, 224, 148, 0.55)" : "rgba(120, 110, 145, 0.35)";
    ctx.lineWidth = 0.45;
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.fillStyle = ready ? "#fff2c6" : "#8e84a8";
    ctx.font = monoFont(5.2, true);
    ctx.fillText(s.key, x + 5.1, y + 6.4);

    if (s.altKey) {
      ctx.textAlign = "right";
      ctx.lineWidth = 1.4; ctx.lineJoin = "round"; ctx.strokeStyle = "rgba(8, 6, 16, 0.9)";
      ctx.font = monoFont(4.6, true);
      ctx.strokeText(s.altKey, x + sw - 2.0, y + 6.0);
      ctx.fillStyle = "rgba(220, 212, 240, 0.72)";
      ctx.fillText(s.altKey, x + sw - 2.0, y + 6.0);
    }

    // Bottom skill short name (left-aligned) & MP cost (right-aligned) with crisp dark outline
    ctx.lineWidth = 1.6; ctx.lineJoin = "round"; ctx.strokeStyle = "rgba(6, 4, 14, 0.96)";
    ctx.textAlign = s.mp > 0 ? "left" : "center";
    ctx.font = uiFont(5.3, true);
    const lblX = s.mp > 0 ? x + 2.2 : cx;
    const lblTxt = s.label.slice(0, 2);
    ctx.strokeText(lblTxt, lblX, y + 20.1);
    ctx.fillStyle = ready ? "#f6f0ff" : "#867c9c";
    ctx.fillText(lblTxt, lblX, y + 20.1);

    if (s.mp > 0) {
      ctx.textAlign = "right";
      ctx.font = monoFont(5.1, true);
      ctx.strokeText(`${s.mp}`, x + sw - 2.0, y + 20.1);
      ctx.fillStyle = h.mp >= s.mp ? "#78ccff" : "#ff6b7a";
      ctx.fillText(`${s.mp}`, x + sw - 2.0, y + 20.1);
    }
    ctx.textAlign = "left";

    // Radial pie-sweep cooldown overlay
    if (s.cd > 0) {
      const frac = Math.min(1, s.cd / Math.max(0.01, s.maxCd));
      ctx.save();
      roundRectPath(x + 0.6, y + 0.6, sw - 1.2, 20.8, 2.5);
      ctx.clip();
      ctx.fillStyle = "rgba(6, 4, 14, 0.76)";
      ctx.beginPath();
      ctx.moveTo(cx, y + 11);
      ctx.arc(cx, y + 11, 24, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
      ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.lineWidth = 2.0; ctx.lineJoin = "round"; ctx.strokeStyle = "rgba(6, 4, 14, 0.96)";
      ctx.font = monoFont(8.2, true);
      ctx.textAlign = "center";
      const cdStr = s.cd >= 100 ? `${s.cd}` : s.cd.toFixed(1);
      ctx.strokeText(cdStr, cx, y + 14.3);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(cdStr, cx, y + 14.3);
      ctx.textAlign = "left";
    }
  });

  // Potions (Right side of HUD)
  const px0 = 358;
  drawDnfPanel(px0, hy + 3.5, 55, 22, { border: "#9c3448", fillTop: "rgba(44, 18, 28, 0.94)", fillBot: "rgba(22, 10, 16, 0.96)", r: 3 });
  if (IMG.props.hp) {
    setSmooth(true);
    ctx.drawImage(IMG.props.hp.img, px0 + 4, hy + 6, 11, 16);
  }
  ctx.fillStyle = "#ff8a96"; ctx.font = monoFont(7.4, true);
  ctx.fillText(`[1] x${h.hpPots}`, px0 + 17.5, hy + 17.2);

  drawDnfPanel(px0 + 60, hy + 3.5, 56, 22, { border: "#3369b0", fillTop: "rgba(18, 28, 52, 0.94)", fillBot: "rgba(10, 16, 30, 0.96)", r: 3 });
  if (IMG.props.mp) {
    setSmooth(true);
    ctx.drawImage(IMG.props.mp.img, px0 + 64, hy + 6, 10, 16);
  }
  ctx.fillStyle = "#82cbff"; ctx.font = monoFont(7.4, true);
  ctx.fillText(`[2] x${h.mpPots}`, px0 + 77.5, hy + 17.2);

  // Full-width gleaming DNF EXP Ribbon Bar along the very bottom edge (y: 267..270)
  const need = expNeeded(curLv);
  const expFrac = Math.min(1, (game.progress.exp || 0) / Math.max(1, need));
  ctx.fillStyle = "#120d1c"; ctx.fillRect(0, H - 3.2, W, 3.2);
  ctx.fillStyle = linearGrad(0, H - 3, W, H - 3, [[0, "#b87a14"], [0.5, "#ffd859"], [1, "#ff9e2c"]], "#d4a024");
  ctx.fillRect(0, H - 2.8, Math.round(W * expFrac), 2.4);
  ctx.fillStyle = "rgba(8, 5, 14, 0.55)";
  for (let t = 1; t < 10; t++) ctx.fillRect(Math.round((W * t) / 10), H - 3.2, 0.8, 3.2);

  // Dramatic Stage / Boss Entrance Banner
  if (game.bannerTimer > 0) {
    const a = Math.min(1, game.bannerTimer * 1.5);
    const isBossWarn = r.boss && !game.roomCleared;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = linearGrad(0, 72, 0, 118, [
      [0, "rgba(10, 6, 18, 0)"],
      [0.14, isBossWarn ? "rgba(42, 6, 14, 0.9)" : "rgba(12, 8, 22, 0.86)"],
      [0.86, isBossWarn ? "rgba(32, 4, 12, 0.9)" : "rgba(12, 8, 22, 0.86)"],
      [1, "rgba(10, 6, 18, 0)"],
    ], "rgba(12, 8, 20, 0.85)");
    ctx.fillRect(0, 72, W, 46);
    const lineCol = isBossWarn ? "#ff384c" : "#ffd347";
    ctx.fillStyle = linearGrad(0, 0, W, 0, [[0, "rgba(0,0,0,0)"], [0.2, lineCol], [0.8, lineCol], [1, "rgba(0,0,0,0)"]], lineCol);
    ctx.fillRect(0, 76, W, 1.4);
    ctx.fillRect(0, 113, W, 1.4);
    if (isBossWarn) {
      const bKey = r.area === 2 ? "frost_boss" : "boss";
      drawPortraitCircle(bKey, W / 2 - 110, 95, 16, "#ff4757", "#ff4757");
    }
    ctx.textAlign = "center";
    ctx.font = `italic ${uiFont(15.5, true)}`;
    ctx.lineWidth = 2.0; ctx.lineJoin = "round"; ctx.strokeStyle = "rgba(12, 4, 16, 0.95)";
    ctx.strokeText(game.bannerText, W / 2, 95.5);
    ctx.fillStyle = isBossWarn ? "#ff6878" : "#ffe070";
    ctx.fillText(game.bannerText, W / 2, 95.5);
    ctx.fillStyle = "#e6def6";
    ctx.font = uiFont(8.2, false);
    ctx.fillText(game.bannerSub, W / 2, 108.5);
    ctx.textAlign = "left";
    ctx.restore();
  }

  // Dramatic Boss Entrance & Phase-2 Enrage Dialogue Box
  const bs = game.bossSpeech;
  if (bs && !game.cutIn) {
    const enter = Math.min(1, bs.age / 0.18);
    const exit = bs.age > bs.dur - 0.35 ? Math.max(0, (bs.dur - bs.age) / 0.35) : 1;
    const bx = 92, by = 198, bw = 296, bh = 32;
    ctx.save();
    ctx.globalAlpha = enter * exit;
    drawDnfPanel(bx, by + (1 - enter) * 10, bw, bh, { border: bs.color, fillTop: "rgba(22, 10, 24, 0.94)", fillBot: "rgba(10, 6, 16, 0.96)", r: 5, lineWidth: 1.1 });
    drawPortraitCircle(bs.bossType, bx + 18, by + 16 + (1 - enter) * 10, 12, bs.color, bs.color);
    ctx.textAlign = "left";
    ctx.fillStyle = bs.color; ctx.font = uiFont(7.2, true);
    ctx.fillText(bs.name, bx + 36, by + 12 + (1 - enter) * 10);
    ctx.fillStyle = "#fff4df"; ctx.font = uiFont(8.0, true);
    ctx.fillText(bs.text, bx + 36, by + 24.5 + (1 - enter) * 10);
    ctx.restore();
  }

  // Awakening Cut-In & Epic Shine Drop Banner rendered right on top of the HUD!
  renderAwakeningCutIn();
  if (game.epicShine && !game.cutIn) {
    const es = game.epicShine;
    const enter = Math.min(1, es.age / 0.14);
    const exit = es.age > es.dur - 0.35 ? Math.max(0, (es.dur - es.age) / 0.35) : 1;
    const a = enter * exit;
    const by = 64, bh = 54;
    ctx.save();
    ctx.globalAlpha = a;
    // Radiant golden sky-beam backdrop across the screen
    ctx.fillStyle = linearGrad(0, by, 0, by + bh, [
      [0, "rgba(16, 10, 4, 0)"],
      [0.16, "rgba(38, 22, 6, 0.90)"],
      [0.84, "rgba(38, 22, 6, 0.90)"],
      [1, "rgba(16, 10, 4, 0)"],
    ], "rgba(34, 20, 6, 0.9)");
    ctx.fillRect(0, by, W, bh);

    // Sweeping additive golden rays (100% deterministic)
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = a * 0.45;
    for (let i = 0; i < 8; i++) {
      const rx = ((i * 78 + es.age * 190) % (W + 120)) - 60;
      ctx.fillStyle = i % 2 === 0 ? "#ffd347" : "#fff4b8";
      ctx.beginPath();
      ctx.moveTo(rx, by + 4); ctx.lineTo(rx + 22, by + 4);
      ctx.lineTo(rx + 4, by + bh - 4); ctx.lineTo(rx - 18, by + bh - 4);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();

    // Blazing horizontal gold trims
    ctx.fillStyle = linearGrad(0, 0, W, 0, [[0, "rgba(0,0,0,0)"], [0.18, "#ffd347"], [0.5, "#ffffff"], [0.82, "#ffd347"], [1, "rgba(0,0,0,0)"]], "#ffd347");
    ctx.fillRect(0, by + 5, W, 1.5);
    ctx.fillRect(0, by + bh - 6.5, W, 1.5);

    ctx.textAlign = "center";
    ctx.font = `italic ${monoFont(8.0, true)}`;
    ctx.fillStyle = "#fff4b8";
    ctx.fillText("★  EPIC SHINE · 史诗闪光  ★", W / 2, by + 18.5);
    ctx.font = `italic ${uiFont(14.5, true)}`;
    ctx.lineWidth = 2.4; ctx.lineJoin = "round"; ctx.strokeStyle = "rgba(18, 8, 4, 0.95)";
    ctx.strokeText(es.title, W / 2, by + 35.5);
    ctx.fillStyle = linearGrad(W / 2, by + 20, W / 2, by + 38, [[0, "#ffffff"], [0.45, "#ffe575"], [1, "#ff9924"]], "#ffd347");
    ctx.fillText(es.title, W / 2, by + 35.5);
    ctx.fillStyle = "#ffe8b3"; ctx.font = uiFont(7.2, false);
    ctx.fillText(es.sub, W / 2, by + 46.5);
    ctx.textAlign = "left";
    ctx.restore();
  }
}

export function renderOverlay() {
  if (game.mode === "title") {
    const selectedId = currentClassId();
    const selectedCls = CLASSES[selectedId] || CLASSES.swordsman;

    // Rich dark atmospheric backdrop over live animated HD background
    ctx.fillStyle = linearGrad(0, 0, 0, H, [
      [0, "rgba(8, 5, 16, 0.86)"],
      [0.5, "rgba(12, 8, 22, 0.72)"],
      [1, "rgba(6, 4, 12, 0.9)"],
    ], "rgba(8, 6, 14, 0.78)");
    ctx.fillRect(0, 0, W, H);

    // Subtle class-colored ambient aura behind title
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = radialGrad(W / 2, 120, 10, W / 2, 120, 220, [
      [0, selectedCls.accent || "#ffd347"], [1, "rgba(0,0,0,0)"],
    ], selectedCls.accent || "#ffd347");
    ctx.fillRect(0, 0, W, H);
    ctx.restore();

    ctx.textAlign = "center";
    ctx.fillStyle = "#ff5e6c";
    ctx.font = monoFont(7.2, true);
    ctx.fillText("PURE DNF ARCADE · HD AWAKENING EDITION", W / 2, 14.5);

    ctx.font = `italic ${uiFont(16, true)}`;
    ctx.lineWidth = 2.2; ctx.lineJoin = "round"; ctx.strokeStyle = "rgba(12, 4, 16, 0.95)";
    ctx.strokeText("暗影地下城 · 纯正 DNF 街机版", W / 2, 34);
    ctx.fillStyle = linearGrad(W / 2, 18, W / 2, 36, [[0, "#ffffff"], [0.45, "#ffe47a"], [1, "#e89e24"]], "#ffd347");
    ctx.fillText("暗影地下城 · 纯正 DNF 街机版", W / 2, 34);

    const IDLE_PREVIEW_SEQ = ["idle0", "idle0", "idle1", "idle2", "idle2", "idle3"];
    const frameKey = IDLE_PREVIEW_SEQ[Math.floor(game.time * 3.0) % IDLE_PREVIEW_SEQ.length];
    const statLabels = [["攻", "atk"], ["速", "spd"], ["距", "rng"]];
    for (let i = 0; i < TITLE_LAYOUT.cards.length; i++) {
      const card = TITLE_LAYOUT.cards[i];
      const cls = CLASSES[card.id];
      const selected = card.id === selectedId;
      const saved = charProgress(card.id);
      const hasSaved = hasCharProgress(card.id);
      const cx = card.x + card.w / 2;
      const port = IMG.portraits?.[card.id]?.img;

      ctx.save();
      // Outer golden halo on selected class card
      if (selected) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 0.24 + 0.08 * Math.sin(game.time * 5);
        ctx.fillStyle = radialGrad(cx, card.y + card.h * 0.45, 10, cx, card.y + card.h * 0.45, 86, [
          [0, cls.accent || "#ffd347"], [1, "rgba(0,0,0,0)"],
        ], cls.accent || "#ffd347");
        ctx.fillRect(card.x - 10, card.y - 8, card.w + 20, card.h + 16);
        ctx.restore();
      }

      // Clipped card interior with HD Anime Portrait showcase
      roundRectPath(card.x, card.y, card.w, card.h, 4);
      ctx.fillStyle = selected ? "rgba(22, 16, 36, 0.96)" : "rgba(14, 11, 24, 0.92)";
      ctx.fill();
      ctx.save();
      ctx.clip();

      if (port) {
        setSmooth(true);
        ctx.globalAlpha = selected ? 0.95 : 0.56;
        const pSize = card.w * 1.06;
        ctx.drawImage(port, card.x - (pSize - card.w) * 0.5, card.y - 4, pSize, pSize);
        ctx.globalAlpha = 1;
        // Seamless dark vignette fading from portrait into lower info section
        ctx.fillStyle = linearGrad(0, card.y + 42, 0, card.y + 104, [
          [0, "rgba(12, 8, 22, 0)"],
          [0.55, "rgba(14, 10, 26, 0.78)"],
          [1, "rgba(14, 10, 26, 0.98)"],
        ], "rgba(14, 10, 26, 0.9)");
        ctx.fillRect(card.x, card.y + 42, card.w, card.h - 42);
      }

      // Animated Scale2x combat sprite preview tucked on the right side of the portrait
      const sp = IMG[cls.sprites]?.[frameKey] || IMG[cls.sprites]?.idle0;
      if (sp) {
        const feetX = card.x + card.w - 23;
        const feetY = card.y + 79;
        ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
        ctx.beginPath(); ctx.ellipse(feetX, feetY, 13, 3.6, 0, 0, Math.PI * 2); ctx.fill();
        const sc = Math.min(0.58, 42 / Math.max(1, sp.h), 46 / Math.max(1, sp.w));
        setSmooth(true);
        ctx.drawImage(sp.img, feetX - sp.ax * sc, feetY - sp.ay * sc, sp.w * sc, sp.h * sc);
      }

      // Top dark bar for [1..4] and LV tag legibility
      ctx.fillStyle = linearGrad(0, card.y, 0, card.y + 20, [[0, "rgba(8, 5, 16, 0.85)"], [1, "rgba(8, 5, 16, 0)"]], "rgba(8, 5, 16, 0.6)");
      ctx.fillRect(card.x, card.y, card.w, 20);
      if (selected) {
        ctx.fillStyle = linearGrad(card.x, card.y, card.x + card.w, card.y, [[0, cls.accent || "#ffd347"], [0.5, "#ffe985"], [1, cls.accent || "#ffd347"]], "#ffd347");
        ctx.fillRect(card.x, card.y, card.w, 2.2);
      }
      ctx.restore();

      // Ornate card border
      roundRectPath(card.x, card.y, card.w, card.h, 4);
      ctx.strokeStyle = selected ? "#ffd347" : "#4b4066";
      ctx.lineWidth = selected ? 1.4 : 0.7;
      ctx.stroke();

      ctx.textAlign = "left";
      ctx.fillStyle = selected ? "#ffd347" : "#a89ec2";
      ctx.font = monoFont(7.2, true);
      ctx.fillText(`[${i + 1}]`, card.x + 6, card.y + 13.5);
      if (hasSaved && saved) {
        ctx.textAlign = "right";
        ctx.fillStyle = "#9fe8ff";
        ctx.fillText(`LV.${level(saved)}`, card.x + card.w - 6, card.y + 13.5);
      } else if (selected) {
        ctx.textAlign = "right";
        ctx.fillStyle = "#ffd347";
        ctx.font = uiFont(7.0, true);
        ctx.fillText("已选择", card.x + card.w - 6, card.y + 13.5);
      }

      ctx.textAlign = "center";
      ctx.font = uiFont(9.8, true);
      ctx.lineWidth = 1.6; ctx.lineJoin = "round"; ctx.strokeStyle = "rgba(8, 4, 14, 0.92)";
      ctx.strokeText(cls.name, cx, card.y + 90);
      ctx.fillStyle = selected ? "#ffe275" : "#f2ebff";
      ctx.fillText(cls.name, cx, card.y + 90);
      ctx.fillStyle = cls.accent || "#ff8590";
      ctx.font = uiFont(6.8, true);
      ctx.fillText(cls.role || "", cx, card.y + 100.5);

      const stats = cls.stats || { atk: 4, spd: 4, rng: 4 };
      ctx.textAlign = "left";
      for (let s = 0; s < statLabels.length; s++) {
        const [lbl, key] = statLabels[s];
        const sy = card.y + 109 + s * 10;
        ctx.fillStyle = "#c0b6d6";
        ctx.font = uiFont(6.7, false);
        ctx.fillText(lbl, card.x + 8, sy + 6);
        roundRectPath(card.x + 22, sy + 1, 80, 5, 1.5);
        ctx.fillStyle = "#221b33"; ctx.fill();
        const fw = Math.round(80 * (Math.min(5, stats[key]) / 5));
        roundRectPath(card.x + 22, sy + 1, fw, 5, 1.5);
        ctx.fillStyle = selected
          ? linearGrad(card.x + 22, 0, card.x + 102, 0, [[0, cls.accent || "#e03c48"], [1, "#ffd347"]], cls.accent || "#e03c48")
          : "#6a5d8a";
        ctx.fill();
      }

      ctx.textAlign = "center";
      ctx.fillStyle = hasSaved ? "#ffd347" : "#a398ba";
      ctx.font = uiFont(6.6, false);
      const foot = hasSaved && saved
        ? `金币 ${saved.gold} · 通关 ${saved.clears}`
        : "无体力畅爽连招";
      ctx.fillText(foot, cx, card.y + 146);
      ctx.restore();
    }

    ctx.textAlign = "center";
    ctx.fillStyle = selectedCls.accent || "#ffd347";
    ctx.font = uiFont(7.8, true);
    ctx.fillText(`✦ ${selectedCls.name}特性：${selectedCls.tip || selectedCls.role}`, W / 2, 211);

    // Ornate Start CTA Button with animated golden shimmer
    const btn = TITLE_LAYOUT.startBtn;
    const pulse = 0.88 + 0.12 * Math.sin(game.time * 5.2);
    ctx.save();
    ctx.globalAlpha = pulse;
    roundRectPath(btn.x, btn.y, btn.w, btn.h, 5);
    ctx.fillStyle = linearGrad(btn.x, btn.y, btn.x, btn.y + btn.h, [
      [0, selectedCls.accent || "#e63946"],
      [1, "#6e1022"],
    ], selectedCls.accent || "#d93644");
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = "#ffd347";
    ctx.stroke();

    // Animated specular sweep across the CTA button
    ctx.save();
    ctx.clip();
    const sweepX = btn.x - 40 + ((game.time * 95) % (btn.w + 80));
    ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
    ctx.beginPath();
    ctx.moveTo(sweepX, btn.y);
    ctx.lineTo(sweepX + 22, btn.y);
    ctx.lineTo(sweepX + 8, btn.y + btn.h);
    ctx.lineTo(sweepX - 14, btn.y + btn.h);
    ctx.closePath(); ctx.fill();
    ctx.restore();

    ctx.fillStyle = "#fff";
    ctx.font = uiFont(10.2, true);
    const cta = hasProgress()
      ? `以「${selectedCls.name}」继续冒险 (ENTER)`
      : `以「${selectedCls.name}」开始刷图 (ENTER)`;
    ctx.fillText(cta, W / 2, btn.y + 17.8);
    ctx.restore();

    ctx.fillStyle = "#aca3c2";
    ctx.font = uiFont(6.7, false);
    const keyHint = settings.keyScheme === "dnf"
      ? "←/→或1-4选职业 · 方向键移动 · X普攻 · C跳 · Space后跳 · ASDFGH放技能 · F找NPC · B背包 · N音乐"
      : "←/→或1-4选职业 · WASD移动 · J攻 · Space跳 · L/↓+跳后跳 · K/U连按变招 · I/O技能 · F强化 · B装备 · N音乐";
    ctx.fillText(keyHint, W / 2, 261.5);
    ctx.textAlign = "left";
  }
  else if (game.mode === "pause") {
    ctx.fillStyle = "rgba(6, 4, 14, 0.72)";
    ctx.fillRect(0, 0, W, H);
    drawDnfPanel(140, 100, 200, 62, { border: "#ffd347", r: 5 });
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffd347"; ctx.font = uiFont(16.5, true);
    ctx.fillText("PAUSED · 已暂停", W / 2, 126);
    ctx.fillStyle = "#ddd4ec"; ctx.font = uiFont(9.2, false);
    ctx.fillText("按 P 或 ESC 继续战斗", W / 2, 146);
    ctx.textAlign = "left";
  }
  else if (game.mode === "revive") {
    ctx.fillStyle = "rgba(6, 3, 12, 0.80)";
    ctx.fillRect(0, 0, W, H);
    drawDnfPanel(104, 66, 272, 136, { border: "#ffd347", r: 5, lineWidth: 1.3 });
    ctx.textAlign = "center";
    ctx.font = uiFont(16.5, true);
    ctx.lineWidth = 1.8; ctx.lineJoin = "round"; ctx.strokeStyle = "rgba(16, 8, 22, 0.92)";
    ctx.strokeText("使用复活币原地复活!", W / 2, 95);
    ctx.fillStyle = "#ffd347";
    ctx.fillText("使用复活币原地复活!", W / 2, 95);
    ctx.fillStyle = "#9fe8ff"; ctx.font = uiFont(10.5, true);
    ctx.fillText(`当前剩余复活币：${game.tokens} 枚`, W / 2, 117);
    ctx.fillStyle = "#ddd4ec"; ctx.font = uiFont(8.5, false);
    ctx.fillText("消耗 1 枚原地满血满蓝复活，震飞周围敌人并无敌 2 秒", W / 2, 137);
    roundRectPath(148, 150, 184, 22, 4);
    ctx.fillStyle = linearGrad(148, 150, 148, 172, [[0, "#e63946"], [1, "#8f1524"]], "#d93644");
    ctx.fill();
    ctx.lineWidth = 1; ctx.strokeStyle = "#ffd347"; ctx.stroke();
    ctx.fillStyle = "#fff"; ctx.font = uiFont(9.5, true);
    ctx.fillText("按 ENTER 或点击 立即复活", W / 2, 164.5);
    ctx.fillStyle = "#a59cba"; ctx.font = uiFont(7.6, false);
    ctx.fillText("按 ESC 返回城镇（金币与经验全部保留）", W / 2, 187.5);
    ctx.textAlign = "left";
  }
  else if (game.mode === "gameover") {
    ctx.fillStyle = "rgba(8, 3, 8, 0.84)";
    ctx.fillRect(0, 0, W, H);
    drawDnfPanel(100, 82, 280, 108, { border: "#e03c48", r: 5, lineWidth: 1.3 });
    ctx.textAlign = "center";
    ctx.font = uiFont(20, true);
    ctx.lineWidth = 2.2; ctx.lineJoin = "round"; ctx.strokeStyle = "rgba(18, 4, 8, 0.95)";
    ctx.strokeText("挑战失败 · 复活币已用尽", W / 2, 114);
    ctx.fillStyle = "#ff4f5e";
    ctx.fillText("挑战失败 · 复活币已用尽", W / 2, 114);
    ctx.font = uiFont(9.2, false);
    ctx.fillStyle = "#ffd347";
    ctx.fillText(`持有金币 ${game.progress.gold} · LV.${level(game.progress)}（所有金币与经验全部保留）`, W / 2, 140);
    ctx.fillStyle = "#ddd4ec";
    ctx.fillText("按 ENTER 或点击 返回赛丽亚旅馆", W / 2, 166);
    ctx.textAlign = "left";
  }
  else if (game.mode === "victory") {
    ctx.fillStyle = "rgba(6, 4, 14, 0.86)";
    ctx.fillRect(0, 0, W, H);
    drawDnfPanel(34, 14, 412, 244, { border: "#ffd347", r: 6, lineWidth: 1.4 });

    const diff = currentDifficulty(game.progress);
    ctx.textAlign = "center";
    ctx.fillStyle = linearGrad(W / 2, 20, W / 2, 42, [[0, "#ffffff"], [0.5, "#ffe47a"], [1, "#e89e24"]], "#ffd347");
    ctx.font = `italic ${uiFont(15.5, true)}`;
    ctx.fillText(`DUNGEON CLEAR · 地下城通关 [${diff.name}]`, W / 2, 36);

    const rankScore = 50 + Math.min(30, game.maxCombo * 1.4) + Math.max(0, 25 - game.hitsTaken * 3 - game.deaths * 8) + (game.runTime < 120 ? 15 : 5);
    const rank = rankScore >= 95 ? "SSS" : rankScore >= 82 ? "SS" : rankScore >= 68 ? "S" : rankScore >= 50 ? "A" : "B";
    ctx.font = `italic ${monoFont(28, true)}`;
    ctx.lineWidth = 2.4; ctx.lineJoin = "round"; ctx.strokeStyle = "rgba(18, 6, 18, 0.92)";
    ctx.strokeText(rank, 404, 72);
    ctx.fillStyle = linearGrad(0, 48, 0, 76, [[0, "#fff2a8"], [0.5, "#ff7846"], [1, "#e02446"]], "#ff5e6c");
    ctx.fillText(rank, 404, 72);
    ctx.fillStyle = "#ffd347"; ctx.font = uiFont(6.8, true);
    ctx.fillText("通关评级", 404, 83);

    // Compact summary strip
    const vCls = CLASSES[game.hero?.classId] || CLASSES.swordsman;
    ctx.textAlign = "left";
    ctx.fillStyle = "#ebe2f8"; ctx.font = uiFont(8.0, false);
    ctx.fillText(`用时 ${game.runTime.toFixed(1)}s  ·  最高连击 ${game.maxCombo} HIT  ·  击杀 ${game.kills} 只  ·  LV.${level(game.progress)}`, 54, 57);
    ctx.fillStyle = "#ffd347"; ctx.font = uiFont(8.0, true);
    ctx.fillText(`总分 ${game.score}  |  金币 ${game.progress.gold} G  |  ★ 史诗战利品: ${vCls.epicName || "[史诗] 赤炎魔剑"}`, 54, 72);

    // Signature DNF 4-Card Victory Flip!
    const vc = game.victoryCards;
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffe68a"; ctx.font = uiFont(8.2, true);
    ctx.fillText(vc?.notice || "点击或按 1-4 翻开通关奖励牌！", W / 2, 102);

    if (vc) {
      const canPayBonus = vc.freeLeft === 0 && !vc.paidUsed;
      for (let i = 0; i < VICTORY_LAYOUT.cards.length; i++) {
        const box = VICTORY_LAYOUT.cards[i];
        const card = vc.cards[i];
        const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
        const flipScale = card.flipped ? Math.max(0.06, Math.abs(Math.cos((1 - card.flipT) * Math.PI))) : 1;
        const showFront = card.flipped && card.flipT >= 0.5;
        // Spring overshoot scale upon revealing front face
        const revealP = showFront ? Math.min(1, (card.flipT - 0.5) * 2) : 0;
        const popY = showFront ? 1 + Math.sin(revealP * Math.PI) * 0.14 : (card.flipped ? 1 + Math.sin(card.flipT * Math.PI) * 0.08 : 1);
        const hoverPulse = !card.flipped && (vc.freeLeft > 0 || canPayBonus) ? Math.sin(game.time * 5 + i) * 1.4 : 0;

        ctx.save();
        ctx.translate(cx, cy + hoverPulse);
        if (showFront && revealP < 0.95) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha = (1 - revealP) * 0.62;
          ctx.fillStyle = radialGrad(0, 0, 4, 0, 0, box.w * 0.85, [[0, "#ffffff"], [0.45, card.color], [1, "rgba(0,0,0,0)"]], card.color);
          ctx.beginPath(); ctx.arc(0, 0, box.w * 0.85, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
        ctx.scale(flipScale * popY, popY);
        const rx = -box.w / 2, ry = -box.h / 2;
        if (showFront) {
          drawDnfPanel(rx, ry, box.w, box.h, {
            border: card.color,
            fillTop: "rgba(34, 24, 52, 0.96)",
            fillBot: "rgba(16, 11, 28, 0.98)",
            r: 5, lineWidth: 1.3,
          });
          // Diagonal metallic sweep sheen across newly flipped reward card
          if (revealP > 0.05 && revealP < 0.92) {
            ctx.save();
            roundRectPath(rx, ry, box.w, box.h, 5);
            ctx.clip();
            const sweepX = rx - 20 + revealP * (box.w + 48);
            ctx.fillStyle = "rgba(255, 250, 224, 0.34)";
            ctx.beginPath();
            ctx.moveTo(sweepX, ry); ctx.lineTo(sweepX + 16, ry);
            ctx.lineTo(sweepX - 4, ry + box.h); ctx.lineTo(sweepX - 20, ry + box.h);
            ctx.closePath(); ctx.fill();
            ctx.restore();
          }
          ctx.fillStyle = card.color;
          ctx.font = monoFont(7.2, true);
          ctx.fillText("★ REWARD ★", 0, ry + 16);
          ctx.fillStyle = "#ffffff";
          ctx.font = uiFont(8.2, true);
          ctx.fillText(card.title.slice(0, 8), 0, 2);
          ctx.fillStyle = card.color;
          ctx.font = uiFont(6.8, true);
          ctx.fillText(card.sub.slice(0, 12), 0, 18);
          ctx.fillStyle = "#9fe8a8";
          ctx.font = uiFont(6.4, false);
          ctx.fillText("已收入背包", 0, ry + box.h - 10);
        } else {
          const isGoldOffer = canPayBonus;
          drawDnfPanel(rx, ry, box.w, box.h, {
            border: isGoldOffer ? "#ffd347" : "#7c65a8",
            fillTop: isGoldOffer ? "rgba(62, 42, 16, 0.95)" : "rgba(32, 22, 54, 0.95)",
            fillBot: "rgba(14, 10, 24, 0.98)",
            r: 5, lineWidth: 1.2,
          });
          // Ornate card back emblem
          ctx.strokeStyle = isGoldOffer ? "rgba(255, 211, 71, 0.55)" : "rgba(180, 152, 232, 0.45)";
          ctx.lineWidth = 0.8;
          ctx.strokeRect(rx + 6, ry + 6, box.w - 12, box.h - 12);
          ctx.fillStyle = isGoldOffer ? "#ffd347" : "#c7b8e8";
          ctx.font = monoFont(18, true);
          ctx.fillText("?", 0, 4);
          ctx.font = monoFont(7.4, true);
          ctx.fillStyle = "#ffe275";
          ctx.fillText(`[${i + 1}] ${isGoldOffer ? "300G加翻" : "免费翻牌"}`, 0, ry + box.h - 12);
        }
        ctx.restore();
      }
    }

    const btn = VICTORY_LAYOUT.backBtn;
    roundRectPath(btn.x, btn.y, btn.w, btn.h, 4);
    ctx.fillStyle = linearGrad(btn.x, btn.y, btn.x, btn.y + btn.h, [[0, "#e63946"], [1, "#8f1524"]], "#d93644");
    ctx.fill();
    ctx.lineWidth = 1; ctx.strokeStyle = "#ffd347"; ctx.stroke();
    ctx.fillStyle = "#fff"; ctx.font = uiFont(9.2, true);
    ctx.fillText("返回赛丽亚旅馆 (ENTER)", W / 2, btn.y + 14.5);
    ctx.textAlign = "left";
  }
}
