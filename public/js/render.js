import { isArcane, isUnderfoot, renderArcane, renderBlinkMote, renderBroomTrail, renderFrozen, renderMeteor, renderStaffGlow, renderWard } from "./arcane.js";
import { IMG, SLASH_FRAMES, SLASH_FRAME_COUNT, SLASH_KINDS, SLASH_SIZE } from "./assets.js";
import { isBlade, renderBlade, renderBladeIdle, renderBladeTrail } from "./blade.js";
import { FLOOR_BOT, FLOOR_TOP, H, W } from "./config.js";
import { CLASSES } from "./data/classes.js";
import { WEAPONS } from "./data/items.js";
import { TITLE_MAP } from "./data/progression.js";
import { ROOMS } from "./data/rooms.js";
import { ACTIONS, ATTACKS } from "./data/skills.js";
import { renderCoatTails, renderGunTwirl, renderHaste } from "./gunfire.js";
import { renderHUD, renderOverlay } from "./hud.js";
import { renderProjectile } from "./projectiles.js";
import { beginFrame, ctx, linearGrad, monoFont, radialGrad, roundRectPath, setSmooth, uiFont } from "./screen.js";
import { game } from "./state.js";
import { isBehind, isStrike, renderSkyBolt, renderSprintArcs, renderStrike } from "./strikes.js";

const hurtGrad = ctx.createRadialGradient(W / 2, H / 2, 110, W / 2, H / 2, 285);
hurtGrad.addColorStop(0, "rgba(200, 10, 30, 0)");
hurtGrad.addColorStop(1, "rgba(200, 10, 30, 0.48)");

const vignetteGrad = ctx.createRadialGradient(W / 2, H * 0.52, W * 0.34, W / 2, H * 0.5, W * 0.64);
vignetteGrad.addColorStop(0, "rgba(6, 4, 12, 0)");
vignetteGrad.addColorStop(0.72, "rgba(6, 4, 12, 0.14)");
vignetteGrad.addColorStop(1, "rgba(4, 2, 10, 0.44)");

function drawSprite(sp, wx, wz, wh, facing, opts = {}) {
  if (!sp) return;
  const sx = wx - game.camX + (opts.jitterX || 0);
  const sy = wz - wh;
  const src = opts.flash ? sp.flash : opts.ghost ? sp[opts.ghost] : opts.gold ? sp.gold : sp.img;
  const pad = opts.gold ? 1 : 0;

  ctx.save();
  setSmooth(true);
  if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
  ctx.translate(sx, sy);
  if (facing < 0) ctx.scale(-1, 1);
  if (opts.rot) { ctx.translate(0, -sp.h / 2); ctx.rotate(opts.rot); ctx.translate(0, sp.h / 2); }
  if (opts.squash) ctx.scale(1 + opts.squash, 1 - opts.squash);
  ctx.drawImage(src, -sp.ax - pad, -sp.ay - pad, sp.w + pad * 2, sp.h + pad * 2);
  if (opts.tint > 0 && !opts.flash) {
    ctx.globalAlpha *= opts.tint;
    ctx.drawImage(sp.redTint, -sp.ax, -sp.ay, sp.w, sp.h);
  }
  if (opts.cold > 0 && !opts.flash) {
    ctx.globalAlpha *= opts.cold;
    ctx.drawImage(sp[opts.coldTint || "coldTint"], -sp.ax, -sp.ay, sp.w, sp.h);
  }
  ctx.restore();
}

// How each class carries itself. `walk` frames at `fps`; a sprint always opens into full strides.
// pose() adjusts { rot, lift, squash, glow, shift, turned, hidden } on top of the sprite.
const GAITS = {
  blade: {
    walk: ["run0", "run1", "run2", "run3"], fps: 10, trail: renderBladeTrail, idle: renderBladeIdle,
    pose(h, pose, { dodge }) {
      if (h.state === "dodge") {
        const t = Math.min(1, h.stateTime / dodge.dur);
        pose.rot = -0.16 * Math.sin(t * Math.PI);
        pose.squash = t > 0.82 ? 0.1 : 0;
      } else if (h.state === "run" && h.sprinting) {
        pose.rot = 0.11;
      }
    },
  },
  boxer: {
    walk: ["idle0", "run1", "idle0", "run3"], fps: 9, trail: renderSprintArcs,
    pose(h, pose, { dodge, airRun }) {
      if (h.state === "dodge") {
        const t = Math.min(1, h.stateTime / dodge.dur);
        pose.rot = -0.2 * Math.sin(t * Math.PI);
        pose.squash = 0.12 * (1 - t);
      } else if (h.state === "idle") pose.lift = Math.abs(Math.sin(game.time * 7)) * 2.4;
      else if (h.state === "run" && h.sprinting) pose.rot = 0.17;
      else if (h.state === "run") pose.lift = Math.abs(Math.sin(h.animTimer * 9 * Math.PI / 2)) * 4;
      else if (h.state === "jump" && h.airSpeed === airRun && !h.airSwings) pose.rot = Math.max(0, Math.min(1, (h.stateTime - 0.1) / 0.38)) * Math.PI * 2;
    },
  },
  gunslinger: {
    walk: ["idle0", "run1", "idle1", "run3"], fps: 7, trail: renderCoatTails, idle: renderGunTwirl,
    pose(h, pose, { dodge, airRun }) {
      const flash = game.slashes.findLast((s) => s.kind === "muzzle" && s.owner === h);
      if (flash) pose.shift = -flash.dir * 4 * flash.life / flash.maxLife;
      if (h.state === "dodge") {
        const t = Math.min(1, h.stateTime / dodge.dur);
        pose.rot = -t * Math.PI * 2;
        pose.lift = Math.sin(t * Math.PI) * 12;
      } else if (h.state === "run" && h.sprinting) pose.rot = 0.12;
      else if (h.state === "run") pose.rot = Math.sin(h.animTimer * 7 * Math.PI / 2) * 0.04 - 0.03;
      else if (h.state === "jump" && h.airSpeed >= airRun && !h.airSwings) pose.turned = h.stateTime > 0.1 && h.stateTime < 0.42 && Math.floor((h.stateTime - 0.1) / 0.08) % 2 === 0;
      else if (h.state === "air_atk") pose.rot = 0.18;
      else if (["atk1", "atk2"].includes(heroFrame(h))) { pose.rot = 0.09; pose.squash = 0.08; }
      else if (heroFrame(h) === "dash") pose.squash = 0.14;
    },
  },
  witch: {
    walk: ["run0", "run1", "run2", "run3"], fps: 10, dodge: "dash", flies: true, trail: renderBroomTrail, idle: renderStaffGlow,
    pose(h, pose, { dodge }) {
      if (h.state === "dodge") {
        const t = Math.min(1, h.stateTime / dodge.dur);
        pose.rot = -0.22 * Math.sin(t * Math.PI);
        pose.lift = 3;
      } else if (h.state === "run") {
        pose.lift = 4 + Math.sin(h.animTimer * 6) * 2.5;
        pose.rot = (h.sprinting ? 0.12 : 0.02) + Math.sign(h.vz) * 0.07;
      } else if (gliding(h)) pose.rot = Math.max(-0.3, Math.min(0.3, h.vh / 700));
    },
  },
};
const gliding = (h) => h.state === "jump" && h.airSpeed >= CLASSES[h.classId].airRun && !h.airSwings;
const gaitOf = (h) => GAITS[CLASSES[h.classId].look?.gait];

// Looks only, hitboxes never read it
export function heroPose(h) {
  const cls = CLASSES[h.classId], gait = gaitOf(h), pose = { rot: 0, lift: 0, squash: 0, glow: 0, shift: 0, turned: false };
  if (gait) {
    gait.pose(h, pose, cls);
    if (h.state === "dodge" && h.stateTime >= cls.dodge.iFrom && h.stateTime <= cls.dodge.iTo) pose.glow = 0.6;
  } else if (h.state === "dodge" && h.dodge.rolling) {
    pose.rot = Math.min(1, h.stateTime / cls.dodge.dur) * Math.PI * 2;
    pose.lift = -Math.sin(pose.rot / 2) * 14;
  }
  return pose;
}

export function onSprite(h, [ahead, up]) {
  const { rot, squash, lift } = heroPose(h), mid = getHeroSprite().h / 2;
  const x = ahead * (1 + squash), y = mid - up * (1 - squash);
  return [x * Math.cos(rot) - y * Math.sin(rot), mid - x * Math.sin(rot) - y * Math.cos(rot) + lift];
}

export function heroFrame(h) {
  const { air } = CLASSES[h.classId], gait = gaitOf(h);
  if (h.state === "hurt") return "hurt";
  if (h.state === "dodge" && gait?.dodge && gait.flies) return gait.dodge;
  if (gait?.flies && gliding(h)) return "run1";
  if (h.state === "jump" || h.state === "dodge") return "jump";
  if (h.state === "air_atk") return air.sprites?.[h.airSwings - 1] || "atk2";
  const act = ACTIONS[h.state];
  if (act) {
    const s = act.sprite;
    if (typeof s === "string") return s;
    if (s.phases) return (s.phases.find(([until]) => h.stateTime < until) || s.phases[s.phases.length - 1])[1];
    if (s.cycle) return s.cycle[Math.floor(h.stateTime / s.every) % s.cycle.length];
    if (s.rise) return h.vh < 0 ? s.rise : s.fall;
    return h.stateTime < s.until ? s.first : s.then;
  }
  if (h.state === "run") {
    if (gait && !h.sprinting) return gait.walk[Math.floor(h.animTimer * gait.fps) % 4];
    return "run" + Math.floor(h.animTimer * (h.sprinting ? 14 : 10)) % 4;
  }
  return Math.floor(game.time * 2.1) % 2 === 0 ? "idle0" : "idle1";
}
export const getHeroSprite = () => IMG[CLASSES[game.hero.classId].sprites][heroFrame(game.hero)];

// Light source metadata aligned to each HD 1280x720 plate (in 480x270 logical space)
const SCENE_LIGHTS = {
  town_plate: {
    torches: [35, 170, 310, 444], torchY: 92, flameScale: 0.72,
    shafts: [105, 239, 374], shaftCol: "rgba(255, 224, 148, 0.14)",
  },
  plate: {
    torches: [59, 178, 300, 420], torchY: 85, flameScale: 1.0,
    shafts: [118, 240, 360], shaftCol: "rgba(130, 140, 225, 0.08)",
  },
  throne_plate: {
    torches: [19, 95, 170, 310, 385, 461], torchY: 114, flameScale: 1.15,
    shafts: [60, 240, 420], shaftCol: "rgba(255, 92, 46, 0.11)",
    singleSpan: true,
  },
  frost_plate: {
    torches: [22, 145, 240, 335, 453], torchY: 88, flameScale: 0.8,
    shafts: [88, 194, 294, 396], shaftCol: "rgba(140, 224, 255, 0.13)",
  },
};

function drawSoftFlame(tx, ty, flick, scale, cOut, cMid, cCore) {
  const s = scale;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  // Soft radial light halo around wall sconce
  const haloR = (26 + Math.sin(flick * 1.4) * 3) * s;
  ctx.fillStyle = radialGrad(tx, ty, 1, tx, ty, haloR, [
    [0, cCore],
    [0.25, cMid],
    [0.65, cOut],
    [1, "rgba(0,0,0,0)"],
  ], cMid);
  ctx.globalAlpha = 0.28 + Math.sin(flick * 1.7) * 0.05;
  ctx.beginPath(); ctx.arc(tx, ty, haloR, 0, Math.PI * 2); ctx.fill();

  // Organic multi-layered flame teardrop
  const sway = Math.sin(flick * 2.2) * 1.6 * s;
  const tall = (11 + Math.abs(Math.sin(flick * 2.8)) * 3.5) * s;
  ctx.globalAlpha = 0.82;
  ctx.fillStyle = cOut;
  ctx.beginPath();
  ctx.moveTo(tx - 4.2 * s, ty + 2 * s);
  ctx.quadraticCurveTo(tx - 5 * s, ty - tall * 0.45, tx + sway, ty - tall);
  ctx.quadraticCurveTo(tx + 5 * s, ty - tall * 0.45, tx + 4.2 * s, ty + 2 * s);
  ctx.closePath(); ctx.fill();

  ctx.globalAlpha = 0.9;
  ctx.fillStyle = cMid;
  ctx.beginPath();
  ctx.moveTo(tx - 2.6 * s, ty + 1.5 * s);
  ctx.quadraticCurveTo(tx - 3 * s, ty - tall * 0.38, tx + sway * 0.6, ty - tall * 0.72);
  ctx.quadraticCurveTo(tx + 3 * s, ty - tall * 0.38, tx + 2.6 * s, ty + 1.5 * s);
  ctx.closePath(); ctx.fill();

  ctx.fillStyle = cCore;
  ctx.beginPath();
  ctx.ellipse(tx, ty - 0.8 * s, 1.5 * s, 2.4 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function renderPortalGate(px, col, core, label, isLeft, isTownGate = false) {
  const pulse = 0.5 + 0.5 * Math.sin(game.time * 4.8 + (isLeft ? 1.4 : 0));
  const baseY = FLOOR_TOP + 54; // carved steps rest naturally on the 2.5D floor lane
  const sp = isTownGate ? IMG.props?.portal_town : IMG.props?.portal_dungeon;
  const cx = px;
  const cy = baseY - 43;

  ctx.save();
  // Grounded shadow + glowing arcane floor light pool spilling out of the doorway
  ctx.fillStyle = radialGrad(cx, baseY - 2, 2, cx, baseY - 2, 34, [
    [0, "rgba(4, 2, 10, 0.55)"], [0.7, "rgba(4, 2, 10, 0.28)"], [1, "rgba(4, 2, 10, 0)"],
  ], "rgba(4, 2, 10, 0.4)");
  ctx.beginPath(); ctx.ellipse(cx, baseY - 1, 34, 10, 0, 0, Math.PI * 2); ctx.fill();

  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = 0.34 + pulse * 0.22;
  ctx.fillStyle = radialGrad(cx, baseY + 2, 2, cx, baseY + 2, 40, [
    [0, core], [0.42, col], [1, "rgba(0,0,0,0)"],
  ], col);
  ctx.beginPath(); ctx.ellipse(cx, baseY + 2, 40, 12, 0, 0, Math.PI * 2); ctx.fill();

  // Rotating magic rune ring in front of the threshold
  ctx.strokeStyle = col;
  ctx.lineWidth = 1.0;
  ctx.globalAlpha = 0.62 + pulse * 0.25;
  ctx.beginPath(); ctx.ellipse(cx, baseY + 2, 24 + pulse * 2.5, 7.5 + pulse * 0.8, 0, game.time * 1.4, game.time * 1.4 + 4.8); ctx.stroke();
  ctx.restore();

  // Sculpted HD stone portal archway angled inward toward the center of the room
  if (sp) {
    ctx.save();
    setSmooth(true);
    ctx.translate(cx, baseY);
    if (!isLeft) ctx.scale(-1, 1);
    ctx.drawImage(sp.img, -sp.ax, -sp.ay, sp.w, sp.h);
    ctx.restore();
  }

  // Live shimmering energy vortex pulse + rising arcane motes inside the archway opening
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = 0.22 + pulse * 0.18;
  ctx.fillStyle = radialGrad(cx, cy, 2, cx, cy, 28, [
    [0, core], [0.5, col], [1, "rgba(0,0,0,0)"],
  ], col);
  ctx.beginPath(); ctx.ellipse(cx, cy, 16, 30, 0, 0, Math.PI * 2); ctx.fill();

  ctx.strokeStyle = core;
  ctx.lineWidth = 0.9;
  for (let i = 0; i < 2; i++) {
    const a = game.time * 2.8 + i * Math.PI;
    ctx.globalAlpha = 0.42 + 0.22 * Math.sin(a);
    ctx.beginPath();
    ctx.ellipse(cx, cy, 9 + Math.sin(a) * 2.5, 22, Math.sin(a) * 0.1, a, a + 2.2);
    ctx.stroke();
  }

  for (let i = 0; i < 6; i++) {
    const k = (game.time * 0.75 + i / 6) % 1;
    const mx = cx + Math.sin(k * 8 + i * 2.1) * 11;
    const my = baseY - 12 - k * 66;
    ctx.globalAlpha = Math.sin(k * Math.PI) * 0.85;
    ctx.fillStyle = i % 2 === 0 ? core : col;
    ctx.beginPath(); ctx.arc(mx, my, 1.2 * (1 - k * 0.35), 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  if (label) {
    ctx.save();
    const lw = Math.max(58, label.length * 7.4 + 14);
    const clampedX = Math.max(4, Math.min(W - lw - 4, cx - lw / 2));
    const by = baseY - 101 + Math.sin(game.time * 3.2) * 1.8;
    roundRectPath(clampedX, by, lw, 13.5, 3);
    ctx.fillStyle = "rgba(10, 8, 22, 0.9)"; ctx.fill();
    ctx.lineWidth = 0.85; ctx.strokeStyle = col; ctx.stroke();
    ctx.fillStyle = core; ctx.font = uiFont(6.9, true);
    ctx.textAlign = "center";
    ctx.fillText(label, clampedX + lw / 2, by + 9.4);
    ctx.textAlign = "left";
    ctx.restore();
  }
}

function renderBackground(room) {
  const plateKey = room.plate || "plate";
  const plateImg = (IMG.scene[plateKey] || IMG.scene.plate).img;
  const cfg = SCENE_LIGHTS[plateKey] || SCENE_LIGHTS.plate;

  setSmooth(true);
  if (cfg.singleSpan) {
    // Wide boss throne room: stretch/pan smoothly across room width so the Obsidian Throne stays centered with no seam
    const spanW = Math.max(W, room.width);
    const ox = -game.camX * ((spanW - W) / Math.max(1, room.width - W));
    ctx.drawImage(plateImg, ox, 0, spanW, H);
  } else {
    const ox = (-game.camX) % W;
    ctx.drawImage(plateImg, ox, 0, W, H);
    if (ox < 0) ctx.drawImage(plateImg, ox + W, 0, W, H);
  }

  // Subtle room atmospheric tint
  if (room.tint) {
    ctx.fillStyle = room.tint;
    ctx.fillRect(0, 0, W, H);
  }

  // Volumetric diagonal light shafts (god rays) drifting slowly from windows/arches
  if (cfg.shafts) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const tiles = cfg.singleSpan ? 1 : 2;
    for (let tile = 0; tile < tiles; tile++) {
      for (let i = 0; i < cfg.shafts.length; i++) {
        const sx = cfg.shafts[i] + tile * W - game.camX * (cfg.singleSpan ? 0.9 : 1);
        if (sx < -90 || sx > W + 90) continue;
        const sway = Math.sin(game.time * 0.75 + i * 1.9) * 6;
        const pulse = 0.75 + 0.25 * Math.sin(game.time * 1.2 + i * 2.4);
        const topW = 24, botW = 64;
        const grad = linearGrad(sx, 28, sx + 38, 224, [
          [0, cfg.shaftCol],
          [0.55, cfg.shaftCol],
          [1, "rgba(0,0,0,0)"],
        ], cfg.shaftCol);
        ctx.globalAlpha = pulse;
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(sx - topW * 0.5, 22);
        ctx.lineTo(sx + topW * 0.5, 22);
        ctx.lineTo(sx + 44 + sway + botW * 0.5, 228);
        ctx.lineTo(sx + 44 + sway - botW * 0.5, 228);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // Animated HD flickering sconces / lanterns + projected floor light pools
  const [cOut, cMid, cCore] = room.torchColor;
  const tiles = cfg.singleSpan ? 1 : 2;
  const spanScale = cfg.singleSpan ? Math.max(W, room.width) / W : 1;
  for (let tile = 0; tile < tiles; tile++) {
    for (let ti = 0; ti < cfg.torches.length; ti++) {
      const tx = cfg.torches[ti] * spanScale + tile * W - game.camX;
      if (tx < -40 || tx > W + 40) continue;
      const phase = game.time * 7.5 + ti * 2.3;
      drawSoftFlame(tx, cfg.torchY, phase, cfg.flameScale, cOut, cMid, cCore);

      // Flickering specular floor bounce light pool directly below each sconce
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = (0.12 + Math.sin(phase * 1.3) * 0.035) * cfg.flameScale;
      const poolY = FLOOR_TOP + 22;
      ctx.fillStyle = radialGrad(tx, poolY, 2, tx, poolY, 44, [
        [0, cMid], [0.5, cOut], [1, "rgba(0,0,0,0)"],
      ], cOut);
      ctx.beginPath(); ctx.ellipse(tx, poolY, 44, 15, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  // Subtle floor depth shadow band near bottom edge so HUD & combat lane pop
  ctx.fillStyle = linearGrad(0, FLOOR_BOT - 12, 0, H, [
    [0, "rgba(6, 4, 12, 0)"],
    [1, "rgba(6, 4, 14, 0.36)"],
  ], "rgba(6, 4, 12, 0)");
  ctx.fillRect(0, FLOOR_BOT - 12, W, H - FLOOR_BOT + 12);

  // Right-side glowing dimensional portal when room is cleared (within same area)
  const nextRoom = ROOMS[game.roomIdx + 1];
  const nextSameArea = game.roomIdx < ROOMS.length - 1 && (nextRoom?.area || 1) === (room.area || 1);
  if (game.roomCleared && nextSameArea) {
    const px = room.width - 34 - game.camX;
    if (px < W + 48) {
      const nextBoss = !!nextRoom?.boss;
      const col = nextBoss ? "#ff5263" : "#48c9ff";
      const core = nextBoss ? "#ffe8cc" : "#e8fbff";
      const lbl = room.key === "camp" ? "暗影地牢 →"
        : room.key === "frost_camp" ? "冰封长廊 →"
        : nextBoss ? "领主殿 →"
        : "下一区域 →";
      renderPortalGate(px, col, core, lbl, false, false);
    }
  }
  // Left-side Frost Crypt / Camp Rift portal
  if (room.leftPortal && game.roomCleared) {
    const lx = 34 - game.camX;
    if (lx > -48) {
      const toTown = room.area === 2;
      const col = toTown ? "#ffbe44" : "#58d5ff";
      const core = toTown ? "#fff6d6" : "#e8fbff";
      renderPortalGate(lx, col, core, room.leftLabel || "← 传送门", true, toTown);
    }
  }
}

function renderShadow(wx, wz, rx, ry, hAir = 0) {
  const sx = wx - game.camX;
  const sy = wz;
  const shrink = Math.max(0.42, 1 - hAir / 160);
  const erx = Math.max(4, rx * shrink * 1.18);
  const ery = Math.max(2, ry * shrink * 1.18);
  ctx.save();
  ctx.fillStyle = radialGrad(sx, sy, 0, sx, sy, erx, [
    [0, "rgba(5, 3, 10, 0.62)"],
    [0.58, "rgba(6, 4, 12, 0.38)"],
    [1, "rgba(6, 4, 12, 0)"],
  ], "rgba(6, 4, 12, 0.45)");
  ctx.beginPath();
  ctx.ellipse(sx, sy, erx, ery, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function renderSlash(sl) {
  if (isArcane(sl.kind)) return renderArcane(sl);
  if (isBlade(sl.kind)) return renderBlade(sl);
  if (isStrike(sl.kind)) return renderStrike(sl);
  const k = SLASH_KINDS[sl.kind], o = sl.owner;
  const t = 1 - sl.life / sl.maxLife;
  const frame = SLASH_FRAMES[sl.kind][Math.min(SLASH_FRAME_COUNT - 1, Math.floor(t * SLASH_FRAME_COUNT))];
  const sx = o.x + sl.facing * k.ox - game.camX;
  const sy = o.z - o.h - k.oy;
  ctx.save();
  setSmooth(true);
  ctx.translate(sx, sy);
  if (sl.facing < 0) ctx.scale(-1, 1);
  // Subtle dynamic combat light pool cast by the slash energy (linked to weapon & enchant tint)
  const cMid = k.pal[2];
  const weaponTint = (o === game.hero) ? (o.enchant?.color || o.vfxColor) : null;
  const glowCol = weaponTint || `rgb(${cMid[0]},${cMid[1]},${cMid[2]})`;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = (weaponTint ? 0.28 : 0.22) * (1 - t);
  ctx.fillStyle = radialGrad(0, 0, 4, 0, 0, k.r * 1.18, [
    [0, glowCol],
    [1, "rgba(0,0,0,0)"],
  ], glowCol);
  ctx.beginPath(); ctx.arc(0, 0, k.r * 1.18, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  ctx.drawImage(frame, -SLASH_SIZE / 2, -SLASH_SIZE / 2, SLASH_SIZE, SLASH_SIZE);
  // Additive bloom second pass for vibrant DNF blade glow
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = 0.52 * (1 - t * 0.7);
  ctx.drawImage(frame, -SLASH_SIZE / 2, -SLASH_SIZE / 2, SLASH_SIZE, SLASH_SIZE);
  ctx.restore();
}

function renderShockGround(s) {
  ctx.save();
  ctx.translate(s.x - game.camX, s.z);
  const fade = 1 - s.age / s.dur;

  // Dynamic ground impact glow
  if (s.age < 0.45) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.34 * (1 - s.age / 0.45);
    ctx.fillStyle = radialGrad(0, 0, 2, 0, 0, s.radius * 1.2, [
      [0, s.pal[0]], [0.45, s.pal[2]], [1, "rgba(0,0,0,0)"],
    ], s.pal[2]);
    ctx.beginPath(); ctx.ellipse(0, 0, s.radius * 1.2, s.radius * 0.44, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  const path = () => {
    ctx.beginPath();
    for (const pts of s.cracks) {
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    }
    ctx.stroke();
  };
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.globalAlpha = Math.min(1, fade * 1.6);
  ctx.strokeStyle = "#10060c"; ctx.lineWidth = 3.2; path();
  ctx.globalAlpha = Math.max(0, 1 - s.age / 0.65);
  ctx.strokeStyle = s.age < 0.14 ? s.pal[0] : s.pal[1]; ctx.lineWidth = 1.5; path();
  const t = s.age / 0.32;
  if (t < 1) {
    const rad = s.radius * (0.28 + 0.84 * (1 - (1 - t) * (1 - t)));
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = (1 - t) * 0.92;
    ctx.strokeStyle = s.pal[2]; ctx.lineWidth = 1.2 + 4.8 * (1 - t);
    ctx.beginPath(); ctx.ellipse(0, 0, rad, rad * 0.36, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = s.pal[3]; ctx.lineWidth = 0.8 + 2.2 * (1 - t);
    ctx.beginPath(); ctx.ellipse(0, 0, rad * 0.82, rad * 0.29, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

// Smooth tapered energy shards thrown up by shockwaves
function renderShockSpikes(s) {
  const t = s.age / 0.28;
  if (t >= 1) return;
  const x0 = s.x - game.camX;
  const grow = t < 0.25 ? t / 0.25 : 1 - (t - 0.25) / 0.75;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = Math.min(1, grow * 1.3);
  for (let k = -3; k <= 3; k++) {
    const sh = grow * s.radius * (0.64 - Math.abs(k) * 0.11);
    const bx = x0 + k * s.radius * 0.17;
    const tipX = bx + sh * k * 0.22;
    const tipY = s.z - sh;
    const bw = 4.2 * (1 - Math.abs(k) * 0.1);
    ctx.fillStyle = s.pal[2];
    ctx.beginPath();
    ctx.moveTo(bx - bw, s.z);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(bx + bw, s.z);
    ctx.closePath(); ctx.fill();

    ctx.fillStyle = s.pal[3];
    ctx.beginPath();
    ctx.moveTo(bx - bw * 0.45, s.z);
    ctx.lineTo(tipX, tipY + sh * 0.14);
    ctx.lineTo(bx + bw * 0.45, s.z);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function renderImpact(im) {
  const t = 1 - im.life / im.maxLife;
  const len = (im.big ? 36 : 21) * (0.52 + 0.55 * Math.sin(Math.min(1, t * 1.6) * Math.PI / 2));
  const thick = (im.big ? 6.5 : 4.0) * (1 - t);
  ctx.save();
  ctx.translate(im.x - game.camX, im.z - im.h);
  ctx.globalCompositeOperation = "lighter";

  // Additive radial burst flash
  const glowR = (im.big ? 30 : 18) * (0.6 + t * 0.8);
  ctx.globalAlpha = (1 - t) * (im.big ? 0.65 : 0.45);
  ctx.fillStyle = radialGrad(0, 0, 1, 0, 0, glowR, [
    [0, "#ffffff"], [0.35, im.color], [1, "rgba(0,0,0,0)"],
  ], im.color);
  ctx.beginPath(); ctx.arc(0, 0, glowR, 0, Math.PI * 2); ctx.fill();

  // Kinetic shock ring
  if (im.big) {
    ctx.globalAlpha = (1 - t) * 0.85;
    ctx.strokeStyle = im.color;
    ctx.lineWidth = 2.2 * (1 - t);
    ctx.beginPath(); ctx.arc(0, 0, 8 + t * 28, 0, Math.PI * 2); ctx.stroke();
  }

  // Razor-sharp DNF 4-point star flare
  ctx.globalAlpha = 1 - t * 0.35;
  ctx.rotate(im.rot);
  for (const [col, m] of [[im.color, 1], ["#ffffff", 0.58]]) {
    const l = len * m, w = thick * m;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(l, 0); ctx.lineTo(w * 0.7, w * 0.7); ctx.lineTo(0, l * 0.68); ctx.lineTo(-w * 0.7, w * 0.7);
    ctx.lineTo(-l, 0); ctx.lineTo(-w * 0.7, -w * 0.7); ctx.lineTo(0, -l * 0.68); ctx.lineTo(w * 0.7, -w * 0.7);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function renderBossTelegraphs() {
  for (const e of game.enemies) {
    if (!e.telegraph) continue;
    const tg = e.telegraph;
    const blink = 0.24 + 0.12 * Math.sin(game.time * 26);
    const fill = Math.min(1, e.stateTime / tg.dur);
    ctx.save();
    if (tg.kind === "smash") {
      const sx = tg.x - game.camX;
      ctx.fillStyle = `rgba(255, 42, 62, ${blink})`;
      ctx.beginPath(); ctx.ellipse(sx, tg.z, tg.rx, tg.rz, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `rgba(255, 110, 56, ${0.26 + fill * 0.26})`;
      ctx.beginPath(); ctx.ellipse(sx, tg.z, tg.rx * fill, tg.rz * fill, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(255, 214, 78, 0.92)"; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.ellipse(sx, tg.z, tg.rx, tg.rz, 0, 0, Math.PI * 2); ctx.stroke();
    } else if (tg.kind === "frost_rain" && tg.spots) {
      for (const sp of tg.spots) {
        const sx = sp.x - game.camX;
        ctx.fillStyle = `rgba(62, 194, 255, ${blink})`;
        ctx.beginPath(); ctx.ellipse(sx, sp.z, sp.rx, sp.rz, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = `rgba(170, 240, 255, ${0.25 + fill * 0.28})`;
        ctx.beginPath(); ctx.ellipse(sx, sp.z, sp.rx * fill, sp.rz * fill, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "rgba(220, 252, 255, 0.92)"; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.ellipse(sx, sp.z, sp.rx, sp.rz, 0, 0, Math.PI * 2); ctx.stroke();
      }
    } else if (tg.kind === "lane") {
      const xStart = tg.x0 - game.camX;
      const len = 210 * tg.dir;
      const rx = Math.min(xStart, xStart + len);
      ctx.fillStyle = `rgba(255, 42, 62, ${blink})`;
      ctx.fillRect(rx, tg.z - 18, Math.abs(len), 36);
      ctx.fillStyle = `rgba(255, 118, 52, ${0.24 + fill * 0.28})`;
      ctx.fillRect(tg.dir > 0 ? xStart : xStart + len * fill, tg.z - 18, Math.abs(len) * fill, 36);
      ctx.strokeStyle = "rgba(255, 214, 78, 0.9)"; ctx.lineWidth = 1.4;
      ctx.strokeRect(rx, tg.z - 18, Math.abs(len), 36);
    }
    ctx.restore();
  }
}

function renderHellPillar(p) {
  const sx = p.x - game.camX + (p.shakeT > 0 ? Math.sin(game.time * 75) * 2.5 : 0);
  const sy = p.z;
  const t = game.time;
  const pulse = 0.7 + 0.3 * Math.sin(t * 6.5);

  ctx.save();
  // Ground swirling demonic summon circle
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = radialGrad(sx, sy, 2, sx, sy, 42, [
    [0, "rgba(232, 121, 249, 0.55)"], [0.55, "rgba(147, 51, 234, 0.28)"], [1, "rgba(0,0,0,0)"],
  ], "rgba(168, 85, 247, 0.35)");
  ctx.beginPath(); ctx.ellipse(sx, sy, 42, 13, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#e879f9"; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.ellipse(sx, sy, 32, 10, 0, t * 2, t * 2 + 4.8); ctx.stroke();

  // Tall glowing obsidian-violet Hell Pillar monolith
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = p.flash > 0 ? "#ffffff" : linearGrad(sx - 12, sy - 76, sx + 12, sy, [
    [0, "#3b0764"], [0.45, "#581c87"], [1, "#1e1033"],
  ], "#3b0764");
  ctx.beginPath();
  ctx.moveTo(sx - 13, sy);
  ctx.lineTo(sx - 9, sy - 68);
  ctx.lineTo(sx, sy - 80);
  ctx.lineTo(sx + 9, sy - 68);
  ctx.lineTo(sx + 13, sy);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#e879f9"; ctx.lineWidth = 1.1; ctx.stroke();

  // Glowing golden-violet runes & energy beam straight up
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = 0.45 * pulse;
  ctx.fillStyle = linearGrad(sx - 10, 0, sx + 10, 0, [
    [0, "rgba(0,0,0,0)"], [0.5, "#e879f9"], [1, "rgba(0,0,0,0)"],
  ], "#e879f9");
  ctx.fillRect(sx - 10, 0, 20, sy - 20);
  ctx.globalAlpha = 0.9 * pulse;
  ctx.fillStyle = "#ffd347";
  ctx.beginPath(); ctx.arc(sx, sy - 42, 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // Floating nameplate
  ctx.save();
  roundRectPath(sx - 44, sy - 96, 88, 12.5, 3);
  ctx.fillStyle = "rgba(18, 6, 32, 0.92)"; ctx.fill();
  ctx.strokeStyle = "#e879f9"; ctx.lineWidth = 0.9; ctx.stroke();
  ctx.fillStyle = "#f5d0fe"; ctx.font = uiFont(6.6, true);
  ctx.textAlign = "center";
  ctx.fillText(`✦ 深渊派对柱 (${p.hp}/3)`, sx, sy - 87.5);
  ctx.textAlign = "left";
  ctx.restore();
}

function renderTrainingDummy(p) {
  const sx = p.x - game.camX, sy = p.z;
  const wobble = p.shakeT > 0 ? Math.sin(p.shakeT * 52) * 0.24 * (p.wobbleDir || 1) * (p.shakeT / 0.22) : 0;
  const sp = IMG.props?.dummy;

  // Subtle floor practice ring around training post
  ctx.save();
  ctx.strokeStyle = "rgba(255, 211, 71, 0.28)";
  ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.ellipse(sx, sy + 1, 22, 7.5, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(wobble);
  if (sp) {
    setSmooth(true);
    ctx.drawImage(p.flash > 0 ? sp.flash : sp.img, -sp.ax, -sp.ay, sp.w, sp.h);
  }
  ctx.restore();

  // Floating gothic nameplate cleanly positioned above helmet
  ctx.save();
  roundRectPath(sx - 23, sy - 80, 46, 11.5, 2.5);
  ctx.fillStyle = "rgba(12, 8, 22, 0.88)"; ctx.fill();
  ctx.strokeStyle = "rgba(255, 211, 71, 0.78)"; ctx.lineWidth = 0.75; ctx.stroke();
  ctx.fillStyle = "#ffd347"; ctx.font = uiFont(6.6, true);
  ctx.textAlign = "center";
  ctx.fillText("训练木桩", sx, sy - 72);
  ctx.textAlign = "left";
  ctx.restore();
}

// Authentic DNF glowing weapon aura (rendered directly over the weapon blade/gauntlets/guns/staff with additive glow)
// Scales across Weapon Rarity, Enchantment Element, and Kiri Reinforcement (+1..+12) — 100% deterministic (zero Math.random).
function renderWeaponAura(h, pose, facing) {
  const wid = h.loadout?.weapon;
  const wDef = wid ? WEAPONS[wid] : null;
  const forgeLv = game.progress?.forged?.[wid] || 0;
  const encCol = h.enchant?.color || null;

  // Classic DNF Reinforcement tiers: +12 Gold, +10 Pink, +7 Cyan, +4 Sky, +1 Silver; fallback to Enchant or Weapon theme color
  const forgeCol = forgeLv >= 12 ? "#ffd347"
    : forgeLv >= 10 ? "#ff7ae6"
    : forgeLv >= 7 ? "#58d5ff"
    : forgeLv >= 4 ? "#8ce6ff"
    : forgeLv >= 1 ? "#e6f4ff"
    : null;
  const glowCol = forgeCol || encCol || wDef?.vfxColor || CLASSES[h.classId]?.accent || "#ffd347";
  const rarBoost = wDef?.rarity === "epic" ? 0.32 : wDef?.rarity === "rare" ? 0.18 : 0.06;
  const forgeBoost = Math.min(0.55, forgeLv * 0.055);
  const encBoost = encCol ? 0.22 : 0;
  const power = Math.min(1, 0.36 + rarBoost + forgeBoost + encBoost);

  const t = game.time;
  const pulse = 0.78 + 0.22 * Math.sin(t * 7.2);
  const bx = h.x + (pose.shift || 0) * h.facing - game.camX;
  const by = h.z - h.h - (pose.lift || 0);
  const f = facing;

  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  if (h.classId === "swordsman") {
    // Pixel-exact greatsword blade alignment: idle0 blade runs from hilt (+10, -53) up-back to tip (-28, -79)!
    const swinging = h.state in ATTACKS || h.state === "air_atk" || (h.state in ACTIONS && h.state !== "idle" && h.state !== "run" && h.state !== "jump" && h.state !== "dodge");
    const running = h.state === "run";
    const x1 = swinging ? bx + 8 * f : running ? bx - 2 * f : bx + 9 * f;
    const y1 = swinging ? by - 42 : running ? by - 44 : by - 53;
    const x2 = swinging ? bx + 42 * f : running ? bx - 32 * f : bx - 27 * f;
    const y2 = swinging ? by - 48 : running ? by - 66 : by - 79;
    const mx = (x1 + x2) * 0.5, my = (y1 + y2) * 0.5;
    // Soft outer blade energy sheath wrapping the full greatsword
    ctx.lineCap = "round";
    ctx.globalAlpha = 0.54 * power * pulse;
    ctx.strokeStyle = glowCol;
    ctx.lineWidth = 10 + power * 6;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    // Vivid mid-blade aura
    ctx.globalAlpha = 0.8 * power * pulse;
    ctx.strokeStyle = glowCol;
    ctx.lineWidth = 4.6 + power * 2.4;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    // Bright inner blade edge gleam
    ctx.globalAlpha = 0.86 * power * pulse;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.6 + power * 1.1;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    // Radiant radial bloom around blade body & tip
    ctx.globalAlpha = 0.52 * power * pulse;
    ctx.fillStyle = radialGrad(mx, my, 1, mx, my, 24 + power * 12, [
      [0, "#ffffff"], [0.35, glowCol], [1, "rgba(0,0,0,0)"],
    ], glowCol);
    ctx.beginPath(); ctx.arc(mx, my, 24 + power * 12, 0, Math.PI * 2); ctx.fill();
    // Sweeping shimmer star sliding from hilt to blade tip
    const k = (t * 1.45) % 1;
    const sx = x1 + (x2 - x1) * k, sy = y1 + (y2 - y1) * k;
    ctx.globalAlpha = Math.sin(k * Math.PI) * 0.95 * power;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(sx, sy, 2.5 + power * 1.2, 0, Math.PI * 2); ctx.fill();
  } else if (h.classId === "striker") {
    // Glowing twin gauntlets / thunder fists
    for (const [ox, oy, rad] of [[18 * f, -44, 13], [-10 * f, -40, 10]]) {
      const fx = bx + ox, fy = by + oy;
      ctx.globalAlpha = 0.52 * power * pulse;
      ctx.fillStyle = radialGrad(fx, fy, 1, fx, fy, rad + power * 8, [
        [0, "#ffffff"], [0.4, glowCol], [1, "rgba(0,0,0,0)"],
      ], glowCol);
      ctx.beginPath(); ctx.arc(fx, fy, rad + power * 8, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.78 * power;
      ctx.strokeStyle = glowCol; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(fx, fy, 5 + Math.sin(t * 9 + ox) * 1.6, 0, Math.PI * 2); ctx.stroke();
    }
  } else if (h.classId === "ranger") {
    // Twin glowing revolver / cannon muzzles
    for (const [ox, oy] of [[24 * f, -46], [-12 * f, -42]]) {
      const gx = bx + ox, gy = by + oy;
      ctx.globalAlpha = 0.54 * power * pulse;
      ctx.fillStyle = radialGrad(gx, gy, 1, gx, gy, 12 + power * 7, [
        [0, "#ffffff"], [0.42, glowCol], [1, "rgba(0,0,0,0)"],
      ], glowCol);
      ctx.beginPath(); ctx.arc(gx, gy, 12 + power * 7, 0, Math.PI * 2); ctx.fill();
    }
  } else {
    // Mage staff tip crystal orb + starflare
    const cx = bx + 24 * f, cy = by - 62;
    ctx.globalAlpha = 0.58 * power * pulse;
    ctx.fillStyle = radialGrad(cx, cy, 1, cx, cy, 16 + power * 9, [
      [0, "#ffffff"], [0.38, glowCol], [1, "rgba(0,0,0,0)"],
    ], glowCol);
    ctx.beginPath(); ctx.arc(cx, cy, 16 + power * 9, 0, Math.PI * 2); ctx.fill();
    // Crisp 4-point astral starflare
    const sr = 5.5 + power * 5.5 * pulse;
    ctx.globalAlpha = 0.88 * power;
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx - sr, cy); ctx.lineTo(cx + sr, cy);
    ctx.moveTo(cx, cy - sr); ctx.lineTo(cx, cy + sr);
    ctx.stroke();
  }

  // Rising reinforcement / epic sparks around weapon (visible for Rare/Epic/+1+ weapons)
  if (forgeLv >= 1 || wDef?.rarity !== "common" || encCol) {
    const cnt = forgeLv >= 10 ? 5 : forgeLv >= 4 || wDef?.rarity === "epic" ? 4 : 2;
    for (let i = 0; i < cnt; i++) {
      const k = (t * 0.95 + i / cnt) % 1;
      const px = bx + Math.cos(t * 3.1 + i * 2.1) * (14 + power * 7) - 6 * f;
      const py = by - 46 - k * 34;
      ctx.globalAlpha = Math.sin(k * Math.PI) * 0.88 * power;
      ctx.fillStyle = i % 2 === 0 ? "#ffffff" : glowCol;
      ctx.beginPath(); ctx.arc(px, py, 1.4 + power * 0.8, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

function renderHitboxes() {
  if (!game.debugHitbox) return;
  ctx.save();
  ctx.lineWidth = 1;
  if (game.hero) {
    const h = game.hero, hx = Math.round(h.x - game.camX);
    ctx.strokeStyle = "#4ade80";
    ctx.strokeRect(hx - 14.5, Math.round(h.z - h.h - 56.5), 29, 56);
    ctx.beginPath(); ctx.ellipse(hx, Math.round(h.z), 14, 7, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.strokeStyle = "#38bdf8";
  for (const e of game.enemies) {
    if (e.hp <= 0) continue;
    const ex = Math.round(e.x - game.camX);
    const rw = e.type === "boss" || e.type === "frost_boss" ? 34 : 16;
    const rh = e.type === "boss" || e.type === "frost_boss" ? 86 : 52;
    ctx.strokeRect(ex - rw + 0.5, Math.round(e.z - e.h - rh) + 0.5, rw * 2 - 1, rh - 1);
    ctx.beginPath(); ctx.ellipse(ex, Math.round(e.z), rw, 10, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.strokeStyle = "#facc15";
  for (const p of [...game.projectiles, ...game.enemyProjectiles]) {
    const px = Math.round(p.x - game.camX), py = Math.round(p.z - (p.h || 24));
    ctx.beginPath(); ctx.arc(px, py, p.rx || 12, 0, Math.PI * 2); ctx.stroke();
  }
  for (const hb of game.hitboxFlashes) {
    ctx.globalAlpha = Math.min(0.65, hb.life * 5);
    ctx.fillStyle = hb.color;
    ctx.strokeStyle = "#ffffff";
    if (hb.kind === "rect") {
      const rx = Math.round(hb.xMin - game.camX), rw = Math.max(2, Math.round(hb.xMax - hb.xMin));
      ctx.fillRect(rx, Math.round(hb.z - hb.zTol), rw, Math.round(hb.zTol * 2));
      ctx.strokeRect(rx + 0.5, Math.round(hb.z - hb.zTol) + 0.5, rw - 1, Math.round(hb.zTol * 2) - 1);
    } else if (hb.kind === "ellipse") {
      ctx.beginPath();
      ctx.ellipse(Math.round(hb.x - game.camX), Math.round(hb.z), hb.rx, hb.rz, 0, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    }
  }
  ctx.restore();
}

// Warm animated Seria Kirmin NPC in Town & Frost Outpost
const SERIA_LINES = [
  "欢迎回到赛丽亚旅馆~",
  "按 F 可逛杂货铺、开装备罐与领任务！",
  "刷图前记得带足红蓝药水哦~",
  "听说王者与深渊难度更容易出史诗！",
];

function renderSeriaNpc(npc) {
  const sx = npc.x - game.camX, sz = npc.z, t = game.time;
  const sp = IMG.props?.seria;
  const heroNear = !!game.hero && Math.abs(game.hero.x - npc.x) <= 46 && Math.abs(game.hero.z - npc.z) <= 36;
  const breathe = 1 + Math.sin(t * 2.5) * 0.012;

  renderShadow(npc.x, sz + 1, 16, 5.5, 0);
  // Soft warm sanctuary halo under Seria
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = heroNear ? 0.36 : 0.18;
  ctx.fillStyle = radialGrad(sx, sz, 2, sx, sz, 30, [
    [0, "#ffe8a6"], [0.5, "#78d0ff"], [1, "rgba(0,0,0,0)"],
  ], "#ffe8a6");
  ctx.beginPath(); ctx.ellipse(sx, sz, 30, 9.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  if (sp) {
    ctx.save();
    setSmooth(true);
    ctx.translate(sx, sz);
    ctx.scale(1, breathe);
    ctx.drawImage(sp.img, -sp.ax, -sp.ay, sp.w, sp.h);
    ctx.restore();
  }

  // Nameplate cleanly above head
  ctx.save();
  const lbl = heroNear ? "[F] 赛丽亚 · 商店" : "赛丽亚";
  const lw = heroNear ? 68 : 38;
  roundRectPath(sx - lw / 2, sz - 86, lw, 11.5, 2.5);
  ctx.fillStyle = "rgba(12, 8, 22, 0.88)"; ctx.fill();
  ctx.strokeStyle = heroNear ? "#ffe275" : "#82cbff"; ctx.lineWidth = heroNear ? 0.95 : 0.7; ctx.stroke();
  ctx.fillStyle = heroNear ? "#fff0a8" : "#c8ecff"; ctx.font = uiFont(6.6, true);
  ctx.textAlign = "center";
  ctx.fillText(lbl, sx, sz - 78);

  // Subtle periodic warm greeting speech bubble when idle near or cycling calmly
  const cycle = t % 12;
  if (heroNear || cycle < 4.5) {
    const line = SERIA_LINES[Math.floor(t / 12) % SERIA_LINES.length];
    const bw = Math.min(138, line.length * 6.8 + 14);
    const bx = Math.max(6, Math.min(W - bw - 6, sx - bw / 2));
    const by = sz - 103;
    const fade = heroNear ? 0.95 : Math.min(1, cycle * 2.5) * Math.min(1, (4.5 - cycle) * 2);
    ctx.globalAlpha = Math.max(0, fade);
    roundRectPath(bx, by, bw, 13.5, 4);
    ctx.fillStyle = "rgba(22, 18, 36, 0.92)"; ctx.fill();
    ctx.strokeStyle = "rgba(255, 224, 140, 0.75)"; ctx.lineWidth = 0.7; ctx.stroke();
    ctx.fillStyle = "#fff4d6"; ctx.font = uiFont(6.4, false);
    ctx.fillText(line, bx + bw / 2, by + 9.2);
  }
  ctx.textAlign = "left";
  ctx.restore();
}

// Detailed HD DNF Kiri Reinforcement Machine (凯丽强化台)
function renderTownAnvil(x, z) {
  const sx = x - game.camX, t = game.time;
  const pulse = 0.68 + 0.32 * Math.sin(t * 4.4);
  const heroNear = !!game.hero && Math.abs(game.hero.x - x) <= 48 && Math.abs(game.hero.z - z) <= 36;
  const sp = IMG.props?.anvil;

  // Grounded contact shadow + rotating arcane reinforcement magic circle
  renderShadow(x, z + 1, 22, 7.5, 0);
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = radialGrad(sx, z, 2, sx, z, heroNear ? 44 : 36, [
    [0, heroNear ? "rgba(120, 232, 255, 0.45)" : "rgba(86, 198, 255, 0.32)"],
    [0.55, "rgba(56, 134, 255, 0.14)"],
    [1, "rgba(0, 0, 0, 0)"],
  ], "rgba(88, 184, 255, 0.2)");
  ctx.beginPath(); ctx.ellipse(sx, z, heroNear ? 44 : 36, heroNear ? 14 : 11.5, 0, 0, Math.PI * 2); ctx.fill();

  ctx.globalAlpha = (heroNear ? 0.88 : 0.6) * pulse;
  ctx.strokeStyle = "#ffd347"; ctx.lineWidth = heroNear ? 1.2 : 0.9;
  ctx.beginPath(); ctx.ellipse(sx, z, 30, 9.5, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = "#7ce8ff"; ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.ellipse(sx, z, 23, 7.2, 0, t * 1.5, t * 1.5 + 4.6); ctx.stroke();
  ctx.restore();

  // Hand-painted HD Kiri Reinforcement Machine sprite
  if (sp) {
    ctx.save();
    setSmooth(true);
    ctx.drawImage(sp.img, sx - sp.ax, z - sp.ay, sp.w, sp.h);
    ctx.restore();
  }

  // Live animated energy core glow, floating crystal halo & ascending enchantment motes
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = (0.34 + 0.18 * pulse) * (heroNear ? 1.2 : 1);
  ctx.fillStyle = radialGrad(sx, z - 40, 1, sx, z - 40, 18, [
    [0, "rgba(220, 252, 255, 0.9)"], [0.45, "rgba(72, 198, 255, 0.45)"], [1, "rgba(0,0,0,0)"],
  ], "rgba(88, 198, 255, 0.4)");
  ctx.beginPath(); ctx.arc(sx, z - 40, 18, 0, Math.PI * 2); ctx.fill();

  const crystalY = z - 66 + Math.sin(t * 3.6) * 1.5;
  ctx.fillStyle = radialGrad(sx, crystalY, 1, sx, crystalY, 13, [
    [0, "rgba(225, 252, 255, 0.9)"], [0.5, "rgba(80, 206, 255, 0.4)"], [1, "rgba(0,0,0,0)"],
  ], "rgba(88, 198, 255, 0.4)");
  ctx.beginPath(); ctx.arc(sx, crystalY, 13, 0, Math.PI * 2); ctx.fill();

  for (let i = 0; i < 5; i++) {
    const k = (t * 0.85 + i * 0.2) % 1;
    const mx = sx + Math.cos(t * 2.8 + i * 1.4) * 13;
    const my = z - 24 - k * 46;
    ctx.globalAlpha = Math.sin(k * Math.PI) * 0.85;
    ctx.fillStyle = i % 2 ? "#ffd347" : "#9be8ff";
    ctx.beginPath(); ctx.arc(mx, my, 1.15, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  // Ornate nameplate cleanly above the hovering top crystal
  ctx.save();
  const lbl = heroNear ? "[F] 凯丽强化台" : "凯丽强化台";
  const lw = heroNear ? 66 : 54;
  roundRectPath(sx - lw / 2, z - 89, lw, 12, 3);
  ctx.fillStyle = "rgba(12, 8, 22, 0.9)"; ctx.fill();
  ctx.strokeStyle = heroNear ? "#ffe275" : "#d4a64a"; ctx.lineWidth = heroNear ? 1.0 : 0.75; ctx.stroke();
  ctx.fillStyle = heroNear ? "#fff0a8" : "#ffd347"; ctx.font = uiFont(6.8, true);
  ctx.textAlign = "center";
  ctx.fillText(lbl, sx, z - 80.6);
  ctx.textAlign = "left";
  ctx.restore();
}

function renderPillars() {
  const pal = CLASSES[game.hero?.classId]?.pillarPal || ["#7a0c34", "#ff2e5c", "#ff9ab4", "#fff5e6"];
  for (const p of game.pillars) {
    const sx = p.x - game.camX;
    const sy = p.z;
    if (CLASSES[game.hero?.classId]?.look?.skyBolts) { renderSkyBolt(p, Math.round(sx), Math.round(sy)); continue; }
    if (CLASSES[game.hero?.classId]?.look?.meteors) { renderMeteor(p, Math.round(sx), Math.round(sy)); continue; }
    ctx.save();
    if (p.delay > 0) {
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = radialGrad(sx, sy, 2, sx, sy, 24, [[0, pal[2]], [0.6, pal[1]], [1, "rgba(0,0,0,0)"]], pal[1]);
      ctx.beginPath(); ctx.ellipse(sx, sy, 24, 8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = pal[3]; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(sx, sy, 18, 6, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
      continue;
    }
    const t = p.age / p.dur;
    const height = 180 * Math.min(1, 0.35 + p.age / 0.08);
    const base = 42 * (t < 0.35 ? 1 : 1 - (t - 0.35) / 0.65);
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = Math.min(1, (1 - t) * 1.65);

    // Smooth luminous vertical energy pillar layers
    for (const [col, m, op] of [[pal[0], 1.15, 0.5], [pal[1], 0.82, 0.75], [pal[2], 0.48, 0.9], [pal[3], 0.22, 1]]) {
      ctx.globalAlpha = Math.min(1, (1 - t) * 1.65) * op;
      const bw = base * m * 0.5;
      ctx.fillStyle = linearGrad(sx, sy, sx, sy - height, [[0, col], [0.75, col], [1, "rgba(0,0,0,0)"]], col);
      ctx.beginPath();
      ctx.moveTo(sx - bw, sy);
      ctx.quadraticCurveTo(sx - bw * 0.75, sy - height * 0.55, sx, sy - height);
      ctx.quadraticCurveTo(sx + bw * 0.75, sy - height * 0.55, sx + bw, sy);
      ctx.closePath(); ctx.fill();
    }

    // Ground glow & expanding shockwave rings
    ctx.globalAlpha = (1 - t) * 0.45;
    ctx.fillStyle = radialGrad(sx, sy, 2, sx, sy, 44 + t * 24, [[0, pal[3]], [0.4, pal[1]], [1, "rgba(0,0,0,0)"]], pal[1]);
    ctx.beginPath(); ctx.ellipse(sx, sy, 44 + t * 24, 15 + t * 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1 - t;
    ctx.strokeStyle = pal[2]; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(sx, sy, 22 + t * 30, 8 + t * 10, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
}

// Deterministic ambient environment particles (snow in Frost Crypt, embers in Boss Throne, sunlit dust in Town)
function renderAtmosphere(room) {
  const plate = room.plate || "plate";
  ctx.save();
  if (room.area === 2) {
    // Layered parallax falling snowflakes
    for (let i = 0; i < 28; i++) {
      const layer = i % 3;
      const speedY = 14 + layer * 10;
      const speedX = -10 - layer * 7;
      const px = ((i * 53.7 + game.time * speedX - game.camX * (0.25 + layer * 0.25)) % (W + 20) + (W + 20)) % (W + 20) - 10;
      const py = ((i * 37.3 + game.time * speedY) % (H - 22));
      const r = 0.75 + layer * 0.45;
      ctx.globalAlpha = 0.28 + layer * 0.18;
      ctx.fillStyle = layer === 2 ? "#ffffff" : "#bceeff";
      ctx.beginPath(); ctx.arc(px + Math.sin(game.time * 2 + i) * 3, py, r, 0, Math.PI * 2); ctx.fill();
    }
  } else if (plate === "throne_plate") {
    // Rising glowing magma ash sparks
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 22; i++) {
      const speedY = 18 + (i % 4) * 9;
      const px = ((i * 41.3 + Math.sin(game.time * 1.6 + i) * 14 - game.camX * 0.6) % W + W) % W;
      const py = H - 24 - ((i * 29.1 + game.time * speedY) % (H - 36));
      const life = Math.sin(((H - 24 - py) / (H - 36)) * Math.PI);
      ctx.globalAlpha = life * 0.72;
      ctx.fillStyle = i % 3 === 0 ? "#fff0a8" : "#ff6b2b";
      ctx.beginPath(); ctx.arc(px, py, i % 3 === 0 ? 1.4 : 1.0, 0, Math.PI * 2); ctx.fill();
    }
  } else {
    // Warm sunlit / dungeon floating dust motes
    const col = plate === "town_plate" ? "#ffe9a8" : "#d8c8ff";
    for (const m of game.motes) {
      ctx.globalAlpha = m.a * (plate === "town_plate" ? 0.55 : 0.36);
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(m.x, m.y, 1.0, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

export function render() {
  beginFrame();
  if (game.mode === "loading" || !IMG.scene?.plate) {
    ctx.fillStyle = "#0b0914"; ctx.fillRect(0, 0, W, H);
    const { loaded, total } = game.loadProgress || { loaded: 0, total: 1 };
    const frac = total > 0 ? Math.min(1, loaded / total) : 0;
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffd347"; ctx.font = uiFont(11, true);
    ctx.fillText("正在载入暗影地下城 HD 高清资源...", W / 2, 116);
    roundRectPath(136, 128, 208, 10, 4);
    ctx.fillStyle = "#1d162c"; ctx.fill();
    ctx.strokeStyle = "#8a6d3b"; ctx.lineWidth = 0.8; ctx.stroke();
    roundRectPath(137.5, 129.5, Math.max(4, 205 * frac), 7, 3);
    ctx.fillStyle = linearGrad(137, 129, 342, 129, [[0, "#b81d32"], [0.6, "#ff4757"], [1, "#ffd347"]], "#e03c48");
    ctx.fill();
    ctx.fillStyle = "#b8aecf"; ctx.font = monoFont(7.8, false);
    ctx.fillText(`${loaded} / ${total || "..."}`, W / 2, 152);
    ctx.textAlign = "left";
    return;
  }

  const room = ROOMS[game.roomIdx];
  if (game.shakeX || game.shakeY) renderBackground(room);
  ctx.save();
  ctx.translate(game.shakeX, game.shakeY);
  renderBackground(room);

  // Awakening dramatic dim overlay behind actors
  if (game.dimAlpha > 0) {
    ctx.fillStyle = `rgba(10, 4, 18, ${game.dimAlpha})`;
    ctx.fillRect(-20, -20, W + 40, H + 40);
  }

  for (const s of game.shocks) renderShockGround(s);
  renderBossTelegraphs();
  const ghost = CLASSES[game.hero?.classId]?.look?.ghost || "redTint";
  for (const g of game.ghosts) {
    drawSprite(g.sp, g.x, g.z, g.h, g.facing, { ghost, rot: g.rot, alpha: 0.48 * g.life / g.maxLife });
  }

  for (const sl of game.slashes) if (isBehind(sl.kind) || isUnderfoot(sl.kind)) renderSlash(sl);

  // Build Y-sorted (2.5D Z-depth sorted) render list
  const drawables = [];

  for (const p of game.props) {
    if (!p.alive) continue;
    drawables.push({
      z: p.z,
      draw: () => {
        if (p.kind === "dummy") {
          renderShadow(p.x, p.z, 13, 5, 0);
          renderTrainingDummy(p);
          return;
        }
        if (p.kind === "hell_pillar") {
          renderShadow(p.x, p.z, 22, 7.5, 0);
          renderHellPillar(p);
          return;
        }
        renderShadow(p.x, p.z, 14, 5, 0);
        const jx = p.shakeT > 0 ? Math.sin(game.time * 70) * 2 : 0;
        drawSprite(IMG.props[p.kind], p.x, p.z, 0, 1, { flash: p.flash > 0, jitterX: jx });
      },
    });
  }

  if (room.anvil) drawables.push({ z: room.anvil.z, draw: () => renderTownAnvil(room.anvil.x, room.anvil.z) });
  if (room.npc) drawables.push({ z: room.npc.z, draw: () => renderSeriaNpc(room.npc) });

  for (const pk of game.pickups) {
    drawables.push({
      z: pk.z,
      draw: () => {
        const bob = pk.h <= 0 ? Math.sin(game.time * 5 + pk.x) * 2 + 2 : pk.h;
        renderShadow(pk.x, pk.z, pk.kind === "epic" ? 13 : 6.5, 3, bob);
        const sx = pk.x - game.camX;
        const sy = pk.z - bob;

        if (pk.kind === "coin") {
          const spinW = Math.max(1.8, Math.abs(Math.cos(game.time * 8 + pk.x)) * 4.2);
          ctx.fillStyle = "#a3650d";
          ctx.beginPath(); ctx.ellipse(sx, sy - 4.5, spinW + 0.8, 4.6, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = "#ffd347";
          ctx.beginPath(); ctx.ellipse(sx, sy - 4.5, spinW, 3.8, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = "#fff8d2";
          ctx.beginPath(); ctx.ellipse(sx - spinW * 0.2, sy - 5.5, Math.max(0.6, spinW * 0.4), 1.6, 0, 0, Math.PI * 2); ctx.fill();
        } else if (pk.kind === "loot") {
          const col = pk.rarity === "epic" ? "#ffd347" : pk.rarity === "rare" ? "#4cc3ff" : "#dcd6eb";
          const core = pk.rarity === "epic" ? "#fff6bf" : pk.rarity === "rare" ? "#dcf7ff" : "#ffffff";
          const pulse = 0.68 + 0.32 * Math.sin(game.time * 7 + pk.x);
          const beamW = pk.rarity === "epic" ? 30 : pk.rarity === "rare" ? 22 : 14;
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha = 0.36 * pulse;
          ctx.fillStyle = linearGrad(sx - beamW / 2, 0, sx + beamW / 2, 0, [
            [0, "rgba(0,0,0,0)"], [0.35, col], [0.5, core], [0.65, col], [1, "rgba(0,0,0,0)"],
          ], col);
          ctx.fillRect(sx - beamW / 2, 0, beamW, pk.z + 2);
          ctx.globalAlpha = 0.85;
          ctx.strokeStyle = col; ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.ellipse(sx, pk.z, 13 + Math.sin(game.time * 6) * 2, 4.5, 0, 0, Math.PI * 2); ctx.stroke();
          ctx.restore();

          // Luminous faceted loot orb
          ctx.fillStyle = col;
          ctx.beginPath(); ctx.arc(sx, sy - 5, 4.5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = core;
          ctx.beginPath(); ctx.arc(sx - 1, sy - 6, 2.2, 0, Math.PI * 2); ctx.fill();
          if (pk.label) {
            const lw = Math.max(68, pk.label.length * 7.2 + 12);
            roundRectPath(sx - lw / 2, sy - 27, lw, 12.5, 2.5);
            ctx.fillStyle = "rgba(10, 7, 18, 0.88)"; ctx.fill();
            ctx.lineWidth = 0.7; ctx.strokeStyle = col; ctx.stroke();
            ctx.fillStyle = col; ctx.font = uiFont(6.8, true);
            ctx.textAlign = "center";
            ctx.fillText(pk.label, sx, sy - 18.6);
            ctx.textAlign = "left";
          }
        } else if (pk.kind === "epic") {
          const pulse = 0.7 + 0.3 * Math.sin(game.time * 8);
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha = 0.45 * pulse;
          ctx.fillStyle = linearGrad(sx - 24, 0, sx + 24, 0, [
            [0, "rgba(0,0,0,0)"], [0.3, "#ffaa1e"], [0.5, "#fff8c2"], [0.7, "#ffaa1e"], [1, "rgba(0,0,0,0)"],
          ], "#ffbe2e");
          ctx.fillRect(sx - 24, 0, 48, pk.z + 4);
          ctx.globalAlpha = 0.9;
          ctx.strokeStyle = "#ffd347"; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.ellipse(sx, pk.z, 20 + Math.sin(game.time * 6) * 3, 6.5, 0, 0, Math.PI * 2); ctx.stroke();
          ctx.restore();
          drawSprite(IMG.props.epic, pk.x, pk.z, bob + 4, 1);
          const lw = Math.max(82, (pk.label?.length || 8) * 7.6 + 14);
          roundRectPath(sx - lw / 2, sy - 47, lw, 13.5, 3);
          ctx.fillStyle = "rgba(14, 8, 22, 0.92)"; ctx.fill();
          ctx.lineWidth = 0.9; ctx.strokeStyle = "#ffd347"; ctx.stroke();
          ctx.fillStyle = "#ffd347"; ctx.font = uiFont(7.4, true);
          ctx.textAlign = "center";
          ctx.fillText(pk.label, sx, sy - 37.8);
          ctx.textAlign = "left";
        } else {
          drawSprite(IMG.props[pk.kind], pk.x, pk.z, bob, 1);
        }
      },
    });
  }

  for (const e of game.enemies) {
    drawables.push({
      z: e.z,
      draw: () => {
        const isBoss = e.type === "boss" || e.type === "frost_boss";
        const rx = isBoss ? 32 : (e.type === "skeleton" || e.type === "frost_knight") ? 19 : 15;
        renderShadow(e.x, e.z, rx, rx * 0.34, e.h);
        const jx = e.shakeT > 0 ? Math.sin(game.time * 85) * 3 : 0;
        const bob = (e.state === "chase" && e.h <= 0) ? Math.abs(Math.sin(game.time * (e.type === "goblin" ? 13 : 9))) * 2.5 : 0;
        const stride = e.state === "chase" && Math.floor(game.time * (e.type === "goblin" ? 8 : 6.5)) % 2 === 1;
        let sp;
        if (isBoss) {
          const grp = IMG[e.type];
          sp = (e.state === "roar" || e.state === "magma_windup" || e.state === "leap_windup" || e.state === "frost_cast" || e.state === "frost_wave_windup") ? grp.roar
            : (e.state === "smash" || e.state === "leap_air") ? grp.smash
            : (e.state === "rush" || e.state === "rush_windup") ? grp.rush
            : grp.idle;
        } else {
          const grp = IMG[e.type] || IMG.goblin;
          const attacking = e.state === "windup" || e.state === "attack" || e.state === "cast"
            || e.state === "axe_windup" || e.state === "shot_windup" || e.state === "lance_windup" || e.state === "lance_dash";
          if ((e.state === "hurt" || e.state === "dead") && grp.hurt) sp = grp.hurt;
          else if (attacking) sp = grp.atk;
          else if (stride && grp.walk) sp = grp.walk;
          else sp = grp.idle;
        }
        const rot = e.state === "staggered" ? 0.14
          : isBoss ? 0
          : e.state === "dead" ? -1.35 * (1 - e.deadTimer / 0.55)
          : e.state === "hurt" ? -0.65 * Math.min(1, e.h / 36) : 0;
        const winding = e.state === "windup" || e.state === "cast" || e.state === "roar" || e.state === "rush_windup"
          || e.state === "magma_windup" || e.state === "leap_windup" || e.state === "axe_windup"
          || e.state === "shot_windup" || e.state === "lance_windup" || e.state === "frost_cast" || e.state === "frost_wave_windup";
        const alpha = e.state === "dead" ? Math.max(0, e.deadTimer / 0.55) : 1;

        // Subtle boss / elite aura ring on ground
        if ((isBoss || e.elite) && e.hp > 0) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          const auraCol = e.type === "frost_boss" ? "rgba(82, 212, 255, 0.32)" : e.enraged ? "rgba(255, 56, 66, 0.45)" : "rgba(255, 166, 48, 0.25)";
          const ar = isBoss ? 38 : 22;
          ctx.fillStyle = radialGrad(e.x - game.camX, e.z, 2, e.x - game.camX, e.z, ar, [
            [0, auraCol], [1, "rgba(0,0,0,0)"],
          ], auraCol);
          ctx.beginPath(); ctx.ellipse(e.x - game.camX, e.z, ar, ar * 0.34, 0, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }

        drawSprite(sp, e.x, e.z, e.h + bob, e.facing, {
          flash: e.flash > 0,
          gold: e.superArmor && e.flash <= 0,
          jitterX: jx,
          alpha,
          rot,
          squash: e.state === "staggered" ? 0.12 : 0,
          cold: e.status.slow > 0 ? 0.35 : 0,
          tint: winding ? Math.min(0.28, e.stateTime * 0.8) : 0,
        });
        if (e.status.freeze > 0 && e.state !== "dead") renderFrozen(Math.round(e.x - game.camX), Math.round(e.z - e.h), sp.w, sp.h);
        if (e.state === "staggered" && e.hp > 0) {
          const sx = e.x - game.camX;
          const sy = e.z - e.h - sp.h * 0.88;
          for (let k = 0; k < 3; k++) {
            const a = game.time * 7 + (k * Math.PI * 2) / 3;
            const px = sx + Math.cos(a) * 16;
            const py = sy + Math.sin(a) * 5;
            ctx.fillStyle = "#ffd347";
            ctx.beginPath(); ctx.arc(px, py, 2.2, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = "#ffffff";
            ctx.beginPath(); ctx.arc(px, py, 1, 0, Math.PI * 2); ctx.fill();
          }
        }
        if (e.foe && e.hp > 0) {
          const fx = e.x - game.camX, fy = e.z - e.h - sp.h - 10;
          ctx.textAlign = "center"; ctx.font = uiFont(7.6, true);
          ctx.lineWidth = 1.4; ctx.lineJoin = "round"; ctx.strokeStyle = "rgba(14, 6, 18, 0.92)";
          ctx.strokeText(e.name, fx, fy);
          ctx.fillStyle = "#ff8590";
          ctx.fillText(e.name, fx, fy);
          ctx.textAlign = "left";
        }
        if (!isBoss && e.hp > 0 && (e.hp < e.maxHp || e.status.burn > 0 || e.status.slow > 0 || e.status.freeze > 0 || e.status.root > 0 || e.staggeredT > 0)) {
          const sx = e.x - game.camX;
          const sy = e.z - e.h - sp.h - 7;
          roundRectPath(sx - 17, sy, 34, 4.5, 1.5);
          ctx.fillStyle = "rgba(14, 10, 22, 0.9)"; ctx.fill();
          ctx.strokeStyle = "rgba(255,255,255,0.18)"; ctx.lineWidth = 0.5; ctx.stroke();
          ctx.fillStyle = e.elite ? "#ffaa2b" : "#e53946";
          ctx.fillRect(sx - 16, sy + 1, Math.max(0, 32 * (e.hp / e.maxHp)), 2.5);
          const tags = [];
          if (e.status.freeze > 0) tags.push(["冻", "#8cf0ff"]);
          if (e.status.root > 0) tags.push(["缚", "#8fe08a"]);
          if (e.status.burn > 0) tags.push(["炎", "#ff7836"]);
          if (e.status.slow > 0) tags.push(["寒", "#58d5ff"]);
          if (e.staggeredT > 0) tags.push(["破", "#ffd347"]);
          else if (e.superArmor || e.stoneT > 0) tags.push(["霸", "#ffcf40"]);
          if (tags.length) {
            ctx.font = uiFont(6.4, true);
            ctx.textAlign = "center";
            tags.forEach(([ch, col], ti) => {
              const bx = sx - 16 + ti * 11, by = sy - 9.5;
              roundRectPath(bx, by, 10, 8.5, 2);
              ctx.fillStyle = "rgba(12, 8, 20, 0.9)"; ctx.fill();
              ctx.strokeStyle = col; ctx.lineWidth = 0.5; ctx.stroke();
              ctx.fillStyle = col;
              ctx.fillText(ch, bx + 5, by + 6.6);
            });
            ctx.textAlign = "left";
          }
        }
      },
    });
  }

  for (const a of game.allies) {
    drawables.push({
      z: a.z,
      draw: () => {
        renderShadow(a.x, a.z, 17, 6, 0);
        const bob = a.state === "chase" ? Math.abs(Math.sin(game.time * 9)) * 2.5 : 0;
        const fading = a.life < 1 && Math.floor(game.time * 12) % 2 === 0;
        drawSprite(a.state === "attack" ? IMG.skeleton.atk : IMG.skeleton.idle, a.x, a.z, bob, a.facing,
          { flash: a.flash > 0, cold: 0.5, alpha: fading ? 0.35 : 0.9 });
      },
    });
  }
  for (const p of game.projectiles) {
    drawables.push({ z: p.z, draw: () => renderProjectile(p) });
    if (p.front) drawables.push({ z: p.z + 0.5, draw: () => renderProjectile(p, true) });
  }
  for (const ep of game.enemyProjectiles) {
    drawables.push({
      z: ep.z,
      draw: () => {
        const sx = ep.x - game.camX, sy = ep.z - ep.h;
        renderShadow(ep.x, ep.z, ep.kind === "enemyMagma" ? 16 : 9, 4, ep.h);
        ctx.save();
        ctx.translate(sx, sy);
        if (ep.kind === "enemyAxe") {
          ctx.rotate(ep.age * 20 * ep.dir);
          ctx.fillStyle = "#4c3626"; roundRectPath(-10, -2, 20, 4, 1); ctx.fill();
          ctx.fillStyle = linearGrad(2, -11, 10, 11, [[0, "#ffffff"], [0.5, "#b8c6de"], [1, "#6d7a96"]], "#c8d2e2");
          ctx.beginPath(); ctx.moveTo(2, -11); ctx.quadraticCurveTo(12, 0, 2, 11); ctx.lineTo(1, 0); ctx.closePath(); ctx.fill();
          ctx.fillStyle = "#c06eff"; ctx.beginPath(); ctx.arc(4, 0, 2.2, 0, Math.PI * 2); ctx.fill();
        } else if (ep.kind === "enemyIceArrow") {
          if (ep.dir < 0) ctx.scale(-1, 1);
          ctx.globalCompositeOperation = "lighter";
          ctx.fillStyle = radialGrad(6, 0, 1, 6, 0, 14, [[0, "#ffffff"], [0.4, "#5cd8ff"], [1, "rgba(0,0,0,0)"]], "#5cd8ff");
          ctx.beginPath(); ctx.arc(6, 0, 14, 0, Math.PI * 2); ctx.fill();
          ctx.globalCompositeOperation = "source-over";
          ctx.fillStyle = "#2b6cb0"; ctx.beginPath(); ctx.moveTo(-14, -2); ctx.lineTo(14, 0); ctx.lineTo(-14, 2); ctx.closePath(); ctx.fill();
          ctx.fillStyle = "#9beeff"; ctx.beginPath(); ctx.moveTo(-10, -1.5); ctx.lineTo(16, 0); ctx.lineTo(-10, 1.5); ctx.closePath(); ctx.fill();
          ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.moveTo(2, -3.5); ctx.lineTo(16, 0); ctx.lineTo(2, 3.5); ctx.closePath(); ctx.fill();
        } else {
          if (ep.dir < 0) ctx.scale(-1, 1);
          ctx.globalCompositeOperation = "lighter";
          ctx.fillStyle = radialGrad(0, -4, 2, 0, -4, 24, [[0, "#fff2a6"], [0.45, "#ff5024"], [1, "rgba(0,0,0,0)"]], "#ff5024");
          ctx.beginPath(); ctx.arc(0, -4, 24, 0, Math.PI * 2); ctx.fill();
          ctx.globalCompositeOperation = "source-over";
          ctx.fillStyle = "#6e1610"; ctx.beginPath(); ctx.moveTo(-18, 6); ctx.quadraticCurveTo(0, -18, 18, 6); ctx.closePath(); ctx.fill();
          ctx.fillStyle = "#ff5024"; ctx.beginPath(); ctx.moveTo(-13, 5); ctx.quadraticCurveTo(2, -14, 14, 5); ctx.closePath(); ctx.fill();
          ctx.fillStyle = "#ffe680"; ctx.beginPath(); ctx.moveTo(-6, 3); ctx.quadraticCurveTo(3, -8, 8, 3); ctx.closePath(); ctx.fill();
        }
        ctx.restore();
      },
    });
  }

  if (game.hero) {
    const h = game.hero;
    drawables.push({
      z: h.z,
      draw: () => {
        renderShadow(h.x, h.z, 20, 6.5, h.h);
        // Subtle class-colored / weapon-linked ground presence glow + DNF +7/+10/+12 weapon reinforcement aura!
        const accent = h.enchant?.color || h.vfxColor || CLASSES[h.classId]?.accent || "#ffd347";
        const forgeLv = game.progress?.forged?.[h.loadout?.weapon] || 0;
        const wDef = h.loadout?.weapon ? WEAPONS[h.loadout.weapon] : null;
        const forgeCol = forgeLv >= 12 ? "#ffd347" : forgeLv >= 10 ? "#ff7ae6" : forgeLv >= 7 ? "#58d5ff" : forgeLv >= 4 ? "#8ce6ff" : null;
        const auraCol = forgeCol || (wDef?.rarity === "epic" ? (wDef.vfxColor || "#ffd347") : accent);
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = h.sprinting || h.buffs.haste > 0 ? 0.34 : (forgeLv >= 1 || wDef?.rarity !== "common" ? 0.28 : 0.18);
        ctx.fillStyle = radialGrad(h.x - game.camX, h.z, 1, h.x - game.camX, h.z, 26, [
          [0, auraCol], [1, "rgba(0,0,0,0)"],
        ], auraCol);
        ctx.beginPath(); ctx.ellipse(h.x - game.camX, h.z, 26, 8.5, 0, 0, Math.PI * 2); ctx.fill();
        if (forgeCol || wDef?.rarity === "epic") {
          const pulse = 0.65 + 0.35 * Math.sin(game.time * 6);
          ctx.globalAlpha = (forgeCol ? 0.3 : 0.2) * pulse;
          ctx.fillStyle = radialGrad(h.x - game.camX, h.z - h.h - 32, 3, h.x - game.camX, h.z - h.h - 32, 36, [
            [0, "#ffffff"], [0.4, auraCol], [1, "rgba(0,0,0,0)"],
          ], auraCol);
          ctx.beginPath(); ctx.arc(h.x - game.camX, h.z - h.h - 32, 36, 0, Math.PI * 2); ctx.fill();
          ctx.globalAlpha = 0.72 * pulse;
          ctx.strokeStyle = auraCol; ctx.lineWidth = 1.1;
          ctx.beginPath(); ctx.ellipse(h.x - game.camX, h.z, 22 + pulse * 3, 7, 0, game.time * 2.4, game.time * 2.4 + 4.2); ctx.stroke();
        }
        ctx.restore();

        const blink = h.invuln > 0 && Math.floor(game.time * 22) % 2 === 0 && !h.state.endsWith("awaken");
        const swingPop = h.state in ATTACKS && h.stateTime < 0.06 ? 0.06 : 0;
        const spin = ACTIONS[h.state]?.spin;
        const pose = heroPose(h), gait = gaitOf(h);
        const facing = pose.turned || (spin && Math.floor(h.stateTime / spin) % 2) ? -h.facing : h.facing;
        if (h.buffs.haste > 0) renderHaste(h);
        if (gait && ((h.state === "run" && (h.sprinting || gait.flies)) || (gait.flies && gliding(h)))) gait.trail(h);
        if (pose.hidden) return renderBlinkMote(h);
        drawSprite(getHeroSprite(), h.x + pose.shift * h.facing, h.z, h.h + pose.lift, facing, {
          rot: pose.rot,
          cold: pose.glow, coldTint: CLASSES[h.classId].look?.ghost,
          flash: h.flash > 0,
          gold: (h.superArmor || h.buffs.stone > 0) && h.flash <= 0,
          alpha: blink ? 0.55 : 1,
          squash: h.landT > 0 ? h.landT * 1.4 : pose.squash || swingPop,
        });
        if (h.state === "idle") gait?.idle?.(h);
        if (h.buffs.ward > 0) renderWard(h);
        renderWeaponAura(h, pose, facing);

        // Weapon Enchantment orbiting elemental motes (deterministic, no Math.random)
        if (h.enchant) {
          const sx = h.x - game.camX, sy = h.z - h.h - 28;
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          for (let i = 0; i < 3; i++) {
            const a = game.time * 3.8 + (i * Math.PI * 2) / 3;
            const ox = sx + Math.cos(a) * 19;
            const oy = sy + Math.sin(a) * 7.5 + Math.sin(game.time * 5 + i) * 2.5;
            ctx.globalAlpha = 0.65 + 0.25 * Math.sin(game.time * 6 + i * 2);
            ctx.fillStyle = radialGrad(ox, oy, 0.5, ox, oy, 5.5, [
              [0, "#ffffff"], [0.45, h.enchant.color], [1, "rgba(0,0,0,0)"],
            ], h.enchant.color);
            ctx.beginPath(); ctx.arc(ox, oy, 5.5, 0, Math.PI * 2); ctx.fill();
          }
          ctx.restore();
        }

        // Overhead glowing DNF Title badge above hero
        const titleDef = game.progress?.title ? TITLE_MAP[game.progress.title] : null;
        if (titleDef && game.mode !== "title") {
          const sx = h.x - game.camX;
          const ty = h.z - h.h - 86 + Math.sin(game.time * 3.2) * 1.4;
          const txt = `【${titleDef.name}】`;
          const pulse = 0.72 + 0.28 * Math.sin(game.time * 4.4);
          ctx.save();
          ctx.font = uiFont(6.8, true);
          const tw = Math.max(46, txt.length * 6.9 + 8);
          roundRectPath(sx - tw / 2, ty - 8.5, tw, 11.5, 3);
          ctx.fillStyle = "rgba(10, 8, 22, 0.84)";
          ctx.fill();
          ctx.strokeStyle = titleDef.color;
          ctx.globalAlpha = 0.7 + 0.3 * pulse;
          ctx.lineWidth = 0.85;
          ctx.stroke();
          ctx.globalAlpha = 1;
          ctx.textAlign = "center";
          ctx.fillStyle = titleDef.color;
          ctx.fillText(txt, sx, ty - 0.5);
          ctx.textAlign = "left";
          ctx.restore();
        }
      },
    });
  }

  drawables.sort((a, b) => a.z - b.z);
  for (const d of drawables) d.draw();

  // Slashes, shock spikes & Awakening Pillars
  for (const s of game.shocks) renderShockSpikes(s);
  for (const sl of game.slashes) if (!isBehind(sl.kind) && !isUnderfoot(sl.kind)) renderSlash(sl);
  renderPillars();

  // Smooth luminous particles with crisp velocity streaks
  if (game.particles.length) {
    const byColor = new Map();
    for (const pt of game.particles) {
      let arr = byColor.get(pt.color);
      if (!arr) { arr = []; byColor.set(pt.color, arr); }
      arr.push(pt);
    }
    ctx.save();
    ctx.lineCap = "round";
    for (const [col, list] of byColor) {
      ctx.fillStyle = col;
      ctx.strokeStyle = col;
      for (const pt of list) {
        const sx = pt.x - game.camX;
        const sy = pt.z - pt.h;
        const a = Math.max(0, pt.life / pt.maxLife);
        ctx.globalAlpha = a;
        if (pt.streak) {
          ctx.lineWidth = Math.max(1.1, pt.size * 0.85 * a);
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx - pt.vx * 0.042, sy - pt.vh * 0.042);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(sx, sy, Math.max(0.8, pt.size * 0.55), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }
  for (const im of game.impacts) renderImpact(im);
  renderHitboxes();

  // Ambient weather & environment particles
  renderAtmosphere(room);

  // Stylized DNF Arcade Damage & Event Popups
  for (const pp of game.popups) {
    const sx = pp.x - game.camX;
    const sy = pp.y;
    const age = pp.maxLife - pp.life;
    const isCrit = typeof pp.text === "string" && (pp.text.startsWith("CRIT") || pp.text.includes("破防") || pp.text.includes("LEVEL"));
    ctx.save();
    ctx.globalAlpha = Math.min(1, (pp.life / pp.maxLife) * 1.65);
    ctx.textAlign = "center";
    const punch = 1 + (isCrit ? 0.85 : 0.58) * Math.max(0, 1 - age / 0.11);
    const sz = Math.round((isCrit ? 10.2 : 9.4) * pp.scale * punch);
    ctx.font = `${isCrit ? "italic " : ""}${monoFont(sz, true)}`;
    ctx.lineWidth = Math.max(1.6, sz * 0.2);
    ctx.lineJoin = "round";
    // Crisp dark drop shadow + thick contour
    ctx.strokeStyle = "rgba(10, 4, 16, 0.94)";
    ctx.strokeText(pp.text, sx + 0.6, sy + 0.8);
    ctx.strokeText(pp.text, sx, sy);
    if (isCrit) {
      ctx.fillStyle = linearGrad(sx, sy - sz, sx, sy + 2, [
        [0, "#ffffff"], [0.35, "#ffe466"], [0.8, "#ff7b24"], [1, "#ff2e4c"],
      ], pp.color);
    } else if (pp.color === "#ffffff") {
      ctx.fillStyle = linearGrad(sx, sy - sz, sx, sy + 2, [
        [0, "#ffffff"], [0.65, "#fff4d4"], [1, "#ffd27a"],
      ], "#ffffff");
    } else {
      ctx.fillStyle = pp.color;
    }
    ctx.fillText(pp.text, sx, sy);
    ctx.restore();
  }

  ctx.restore();

  // Soft cinematic dungeon vignette
  ctx.fillStyle = vignetteGrad;
  ctx.fillRect(0, 0, W, H);

  if (game.hurtVig > 0) {
    ctx.globalAlpha = game.hurtVig;
    ctx.fillStyle = hurtGrad;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }
  if (game.screenFlash > 0) {
    ctx.fillStyle = `rgba(255, 240, 220, ${game.screenFlash})`;
    ctx.fillRect(0, 0, W, H);
  }

  // Classic DNF room-transition dark curtain fade
  if (game.roomFade > 0) {
    ctx.save();
    ctx.fillStyle = `rgba(6, 4, 12, ${Math.min(1, game.roomFade * 1.15)})`;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  if (game.hero && ["play", "pause", "menu", "revive"].includes(game.mode)) renderHUD();
  renderOverlay();
}
