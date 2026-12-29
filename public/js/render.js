import { isArcane, isUnderfoot, renderArcane, renderBlinkMote, renderBroomTrail, renderFrozen, renderMeteor, renderStaffGlow, renderWard } from "./arcane.js";
import { IMG, SLASH_FRAMES, SLASH_FRAME_COUNT, SLASH_KINDS, SLASH_SIZE } from "./assets.js";
import { isBlade, renderBlade, renderBladeIdle, renderBladeTrail } from "./blade.js";
import { FLOOR_BOT, FLOOR_TOP, H, W } from "./config.js";
import { CLASSES } from "./data/classes.js";
import { ROOMS } from "./data/rooms.js";
import { ACTIONS, ATTACKS } from "./data/skills.js";
import { renderHUD, renderOverlay } from "./hud.js";
import { renderCoatTails, renderGunTwirl, renderHaste } from "./gunfire.js";
import { beginFrame, ctx, monoFont, uiFont } from "./screen.js";
import { renderProjectile } from "./projectiles.js";
import { game } from "./state.js";
import { isBehind, isStrike, renderSkyBolt, renderSprintArcs, renderStrike } from "./strikes.js";

const hurtGrad = ctx.createRadialGradient(W / 2, H / 2, 110, W / 2, H / 2, 285);
hurtGrad.addColorStop(0, "rgba(200, 10, 30, 0)");
hurtGrad.addColorStop(1, "rgba(200, 10, 30, 0.45)");

function drawSprite(sp, wx, wz, wh, facing, opts = {}) {
  if (!sp) return;
  const sx = Math.round(wx - game.camX + (opts.jitterX || 0));
  const sy = Math.round(wz - wh);
  const src = opts.flash ? sp.flash : opts.ghost ? sp[opts.ghost] : opts.gold ? sp.gold : sp.img;
  const pad = opts.gold ? 1 : 0;

  ctx.save();
  if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
  ctx.translate(sx, sy);
  if (facing < 0) ctx.scale(-1, 1);
  if (opts.rot) { ctx.translate(0, -sp.h / 2); ctx.rotate(opts.rot); ctx.translate(0, sp.h / 2); }
  if (opts.squash) ctx.scale(1 + opts.squash, 1 - opts.squash);
  ctx.drawImage(src, Math.round(-sp.ax - pad), Math.round(-sp.ay - pad));
  if (opts.tint > 0 && !opts.flash) {
    ctx.globalAlpha *= opts.tint;
    ctx.drawImage(sp.redTint, Math.round(-sp.ax), Math.round(-sp.ay));
  }
  if (opts.cold > 0 && !opts.flash) {
    ctx.globalAlpha *= opts.cold;
    ctx.drawImage(sp[opts.coldTint || "coldTint"], Math.round(-sp.ax), Math.round(-sp.ay));
  }
  ctx.restore();
}

// How each class carries itself. `walk` frames at `fps`; a sprint always opens into full strides.
// pose() adjusts { rot, lift, squash, glow, shift, turned, hidden } on top of the sprite.
const GAITS = {
  blade: {
    walk: ["run0", "run1", "run2", "run3"], fps: 10, trail: renderBladeTrail, idle: renderBladeIdle,
    pose(h, pose, { dodge }) {
      if (h.state === "dodge" && h.dodge.rolling) {
        pose.rot = Math.min(1, h.stateTime / dodge.dur) * Math.PI * 2;
        pose.lift = -Math.sin(pose.rot / 2) * 14;
      } else if (h.state === "run" && h.sprinting) {
        pose.rot = 0.11;
      }
    },
  },
  boxer: {
    walk: ["idle0", "run1", "idle0", "run3"], fps: 9, dodge: "run0", trail: renderSprintArcs,
    pose(h, pose, { dodge, airRun }) {
      if (h.state === "dodge") {
        // Thunder step: slides low and long, and turns to lightning exactly while it cannot be hit
        pose.rot = h.dodge.rolling ? 0.2 : -0.2;
        pose.squash = 0.16 * (1 - h.stateTime / dodge.dur);
      } else if (h.state === "idle") pose.lift = Math.abs(Math.sin(game.time * 7)) * 2.4; // light on the toes
      else if (h.state === "run" && h.sprinting) pose.rot = 0.17;
      else if (h.state === "run") pose.lift = Math.abs(Math.sin(h.animTimer * 9 * Math.PI / 2)) * 4;
      // A sprinting jump goes into a front flip, finished well before landing
      else if (h.state === "jump" && h.airSpeed === airRun && !h.airSwings) pose.rot = Math.max(0, Math.min(1, (h.stateTime - 0.1) / 0.38)) * Math.PI * 2;
    },
  },
  gunslinger: {
    walk: ["idle0", "run1", "idle1", "run3"], fps: 7, trail: renderCoatTails, idle: renderGunTwirl,
    pose(h, pose, { dodge, airRun }) {
      const flash = game.slashes.findLast((s) => s.kind === "muzzle" && s.owner === h);
      if (flash) pose.shift = -flash.dir * 4 * flash.life / flash.maxLife; // recoil
      if (h.state === "dodge") {
        const t = Math.min(1, h.stateTime / dodge.dur);
        if (h.dodge.rolling) { pose.turned = Math.floor(t * 4) % 2 === 1; pose.rot = 0.15; pose.squash = 0.1 * (1 - t); } // whirls past
        else { pose.rot = -t * Math.PI * 2; pose.lift = Math.sin(t * Math.PI) * 20; } // backflip
      } else if (h.state === "run" && h.sprinting) pose.rot = 0.12;
      else if (h.state === "run") pose.rot = Math.sin(h.animTimer * 7 * Math.PI / 2) * 0.04 - 0.03; // unhurried, leaning back
      // A sprinting jump turns twice around itself, coat flying
      else if (h.state === "jump" && h.airSpeed >= airRun && !h.airSwings) pose.turned = h.stateTime > 0.1 && h.stateTime < 0.42 && Math.floor((h.stateTime - 0.1) / 0.08) % 2 === 0;
      else if (h.state === "air_atk") pose.rot = 0.18; // aims down at the floor
      // Braced to shoot: lowers the guns from above a goblin's head to its face, so that level shots visibly connect
      else if (["atk1", "atk2"].includes(heroFrame(h))) { pose.rot = 0.09; pose.squash = 0.08; }
      else if (heroFrame(h) === "dash") pose.squash = 0.14;
    },
  },
  witch: {
    walk: ["run0", "run1", "run2", "run3"], fps: 10, dodge: "dash", flies: true, trail: renderBroomTrail, idle: renderStaffGlow,
    pose(h, pose, { dodge }) {
      if (h.state === "dodge") {
        const t = h.stateTime / dodge.dur;
        pose.hidden = t > 0.12 && t < 0.78; // blinks: gone between the two flashes
        pose.squash = pose.hidden ? 0 : -0.25 * (t < 0.5 ? t / 0.12 : (1 - t) / 0.22); // drawn out thin at both ends
        pose.lift = 4;
      } else if (h.state === "run") {
        pose.lift = 4 + Math.sin(h.animTimer * 6) * 2.5; // hovers
        pose.rot = (h.sprinting ? 0.12 : 0.02) + Math.sign(h.vz) * 0.07; // noses into the turn
      } else if (gliding(h)) pose.rot = Math.max(-0.3, Math.min(0.3, h.vh / 700)); // climbs, tips over, dives
    },
  },
};
// A sprinting jump stays on the broom until the first shot
const gliding = (h) => h.state === "jump" && h.airSpeed >= CLASSES[h.classId].airRun && !h.airSwings;
const gaitOf = (h) => GAITS[CLASSES[h.classId].look?.gait];

// Looks only, hitboxes never read it
export function heroPose(h) {
  const cls = CLASSES[h.classId], gait = gaitOf(h), pose = { rot: 0, lift: 0, squash: 0, glow: 0, shift: 0, turned: false };
  if (gait) {
    gait.pose(h, pose, cls);
    if (h.state === "dodge" && h.stateTime >= cls.dodge.iFrom && h.stateTime <= cls.dodge.iTo) pose.glow = 0.6;
  } else if (h.state === "dodge" && h.dodge.rolling) {
    // Forward roll: one full turn over the dodge. Backsteps stay upright.
    pose.rot = Math.min(1, h.stateTime / cls.dodge.dur) * Math.PI * 2;
    pose.lift = -Math.sin(pose.rot / 2) * 14; // the tucked body turns lower than standing height
  }
  return pose;
}

// Where a point of the current sprite ([ahead, up] from the feet) ends up on screen, same steps as drawSprite
export function onSprite(h, [ahead, up]) {
  const { rot, squash, lift } = heroPose(h), mid = getHeroSprite().h / 2;
  const x = ahead * (1 + squash), y = mid - up * (1 - squash);
  return [x * Math.cos(rot) - y * Math.sin(rot), mid - x * Math.sin(rot) - y * Math.cos(rot) + lift];
}

// Name of the sprite the hero shows right now
export function heroFrame(h) {
  const { air } = CLASSES[h.classId], gait = gaitOf(h);
  if (h.state === "hurt") return "hurt";
  if (h.state === "dodge" && gait?.dodge && (h.dodge.rolling || gait.flies)) return gait.dodge;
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

function renderBackground(room) {
  // Seamless horizontal tiling of the room's 480x270 ASF Hi-bit dungeon plate
  // round(), like the sprites: floor() made props jitter 1px against the floor while panning
  const plateImg = (IMG.scene[room.plate || "plate"] || IMG.scene.plate).img;
  const ox = Math.round(-game.camX) % W;
  ctx.drawImage(plateImg, ox, 0);
  if (ox < 0) ctx.drawImage(plateImg, ox + W, 0);

  // Room atmospheric tint
  if (room.tint) {
    ctx.fillStyle = room.tint;
    ctx.fillRect(0, 0, W, H);
  }

  // Animated flickering pixel torch flames at the 4 sconce columns (repeats every 480px)
  const torchXs = room.area === 2 ? [60, 180, 300, 420] : [34, 169, 310, 446];
  const torchBaseY = room.area === 2 ? 105 : 79;
  const [cOut, cMid, cCore] = room.torchColor;
  for (let tile = 0; tile <= 1; tile++) {
    for (let ti = 0; ti < torchXs.length; ti++) {
      const tx = Math.round(torchXs[ti] + tile * W - game.camX);
      if (tx < -24 || tx > W + 24) continue;
      const flick = Math.sin(game.time * 16 + ti * 2.1) * 1.6;
      const ty = Math.round(torchBaseY + flick * 0.5);
      // Warm glow halo
      ctx.save();
      ctx.globalAlpha = 0.14 + Math.sin(game.time * 11 + ti) * 0.03;
      ctx.fillStyle = cMid;
      ctx.beginPath(); ctx.arc(tx, ty + 4, 24, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      // Crisp pixel flame tip
      ctx.fillStyle = cOut;
      ctx.fillRect(tx - 4, ty - 3, 8, 8);
      ctx.fillRect(tx - 2, ty - 7 - Math.round(Math.abs(flick)), 4, 5);
      ctx.fillStyle = cMid;
      ctx.fillRect(tx - 3, ty - 1, 6, 6);
      ctx.fillRect(tx - 1, ty - 5, 2, 4);
      ctx.fillStyle = cCore;
      ctx.fillRect(tx - 1, ty + 1, 2, 3);
    }
  }

  // Right-side glowing room portal when room is cleared (within same area)!
  const nextSameArea = game.roomIdx < ROOMS.length - 1 && (ROOMS[game.roomIdx + 1]?.area || 1) === (room.area || 1);
  if (game.roomCleared && nextSameArea) {
    const px = Math.round(room.width - 20 - game.camX);
    if (px < W + 30) {
      const pulse = 0.5 + 0.5 * Math.sin(game.time * 7);
      ctx.save();
      ctx.globalAlpha = 0.35 + pulse * 0.25;
      ctx.fillStyle = "#58d5ff";
      ctx.fillRect(px - 10, FLOOR_TOP - 28, 22, FLOOR_BOT - FLOOR_TOP + 22);
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = "#d8f8ff";
      ctx.fillRect(px - 4, FLOOR_TOP - 18, 10, FLOOR_BOT - FLOOR_TOP + 6);
      ctx.restore();
    }
  }
  // Left-side Frost Crypt / Camp Rift portal
  if (room.leftPortal && game.roomCleared) {
    const lx = Math.round(14 - game.camX);
    if (lx > -30) {
      const pulse = 0.5 + 0.5 * Math.sin(game.time * 6 + 1.2);
      const col = room.area === 2 ? "#ff9b42" : "#6ee7ff";
      const core = room.area === 2 ? "#fff0c2" : "#e6fbff";
      ctx.save();
      ctx.globalAlpha = 0.32 + pulse * 0.24;
      ctx.fillStyle = col;
      ctx.fillRect(lx - 10, FLOOR_TOP - 24, 20, FLOOR_BOT - FLOOR_TOP + 18);
      ctx.globalAlpha = 0.82;
      ctx.fillStyle = core;
      ctx.fillRect(lx - 4, FLOOR_TOP - 14, 8, FLOOR_BOT - FLOOR_TOP + 4);
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = "rgba(10, 8, 20, 0.84)";
      ctx.fillRect(lx + 10, FLOOR_TOP - 26, 56, 13);
      ctx.lineWidth = 0.6;
      ctx.strokeStyle = col; ctx.strokeRect(lx + 10.3, FLOOR_TOP - 25.7, 55.4, 12.4);
      ctx.fillStyle = col; ctx.font = uiFont(6.8, true);
      ctx.fillText(room.leftLabel || "← 传送门", lx + 14, FLOOR_TOP - 17);
      ctx.restore();
    }
  }
}

function renderShadow(wx, wz, rx, ry, hAir = 0) {
  const sx = Math.round(wx - game.camX);
  const sy = Math.round(wz);
  const shrink = Math.max(0.45, 1 - hAir / 160);
  ctx.save();
  ctx.fillStyle = "rgba(8, 6, 14, 0.52)";
  ctx.beginPath();
  ctx.ellipse(sx, sy, Math.round(rx * shrink), Math.round(ry * shrink), 0, 0, Math.PI * 2);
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
  ctx.save();
  ctx.translate(Math.round(o.x + sl.facing * k.ox - game.camX), Math.round(o.z - o.h - k.oy));
  if (sl.facing < 0) ctx.scale(-1, 1);
  ctx.drawImage(frame, -SLASH_SIZE / 2, -SLASH_SIZE / 2);
  // Additive second pass = cheap bloom
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = 0.45 * (1 - t);
  ctx.drawImage(frame, -SLASH_SIZE / 2, -SLASH_SIZE / 2);
  ctx.restore();
}

function renderShockGround(s) {
  ctx.save();
  ctx.translate(Math.round(s.x - game.camX), s.z);
  const fade = 1 - s.age / s.dur;
  const path = () => {
    ctx.beginPath();
    for (const pts of s.cracks) {
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    }
    ctx.stroke();
  };
  ctx.globalAlpha = Math.min(1, fade * 1.6);
  ctx.strokeStyle = "#12080e"; ctx.lineWidth = 3; path();
  ctx.globalAlpha = Math.max(0, 1 - s.age / 0.6);
  ctx.strokeStyle = s.age < 0.12 ? s.pal[0] : s.pal[1]; ctx.lineWidth = 1.5; path();
  const t = s.age / 0.32;
  if (t < 1) {
    const rad = s.radius * (0.3 + 0.8 * (1 - (1 - t) * (1 - t)));
    ctx.globalAlpha = 1 - t;
    ctx.strokeStyle = s.pal[2]; ctx.lineWidth = 1 + 5 * (1 - t);
    ctx.beginPath(); ctx.ellipse(0, 0, rad, rad * 0.36, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = s.pal[3]; ctx.lineWidth = 1 + 2 * (1 - t);
    ctx.beginPath(); ctx.ellipse(0, 0, rad * 0.82, rad * 0.29, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

// Tapered shards thrown up by the shockwave
function renderShockSpikes(s) {
  const t = s.age / 0.26;
  if (t >= 1) return;
  const x0 = Math.round(s.x - game.camX);
  const grow = t < 0.25 ? t / 0.25 : 1 - (t - 0.25) / 0.75;
  for (let k = -3; k <= 3; k++) {
    const sh = Math.round(grow * s.radius * (0.62 - Math.abs(k) * 0.12));
    const bx = x0 + Math.round(k * s.radius * 0.17);
    const lean = k * 0.22;
    for (let y = 0; y < sh; y += 2) {
      const w = Math.max(1, Math.round(7 * (1 - y / sh)));
      const x = bx + Math.round(y * lean) - (w >> 1);
      ctx.fillStyle = s.pal[2]; ctx.fillRect(x, s.z - y - 2, w, 2);
      if (w > 3) { ctx.fillStyle = s.pal[3]; ctx.fillRect(x + 2, s.z - y - 2, w - 4, 2); }
    }
  }
}

function renderImpact(im) {
  const t = 1 - im.life / im.maxLife;
  const len = (im.big ? 30 : 18) * (0.55 + 0.45 * Math.sin(Math.min(1, t * 1.6) * Math.PI / 2));
  const thick = (im.big ? 7 : 4.5) * (1 - t);
  ctx.save();
  ctx.translate(Math.round(im.x - game.camX), Math.round(im.z - im.h));
  ctx.rotate(im.rot);
  ctx.globalCompositeOperation = "lighter";
  for (const [col, m] of [[im.color, 1], ["#ffffff", 0.6]]) {
    const l = len * m, w = thick * m;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(l, 0); ctx.lineTo(w, w); ctx.lineTo(0, l * 0.6); ctx.lineTo(-w, w);
    ctx.lineTo(-l, 0); ctx.lineTo(-w, -w); ctx.lineTo(0, -l * 0.6); ctx.lineTo(w, -w);
    ctx.fill();
  }
  ctx.restore();
}

function renderBossTelegraphs() {
  for (const e of game.enemies) {
    if (!e.telegraph) continue;
    const tg = e.telegraph;
    const blink = 0.25 + 0.10 * Math.sin(game.time * 28);
    const fill = Math.min(1, e.stateTime / tg.dur); // fills up exactly when the hit lands
    ctx.save();
    if (tg.kind === "smash") {
      const sx = Math.round(tg.x - game.camX);
      ctx.fillStyle = `rgba(255, 45, 65, ${blink})`;
      ctx.beginPath(); ctx.ellipse(sx, tg.z, tg.rx, tg.rz, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(sx, tg.z, tg.rx * fill, tg.rz * fill, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(255, 210, 75, 0.85)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(sx, tg.z, tg.rx, tg.rz, 0, 0, Math.PI * 2); ctx.stroke();
    } else if (tg.kind === "frost_rain" && tg.spots) {
      for (const sp of tg.spots) {
        const sx = Math.round(sp.x - game.camX);
        ctx.fillStyle = `rgba(72, 198, 255, ${blink})`;
        ctx.beginPath(); ctx.ellipse(sx, sp.z, sp.rx, sp.rz, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(sx, sp.z, sp.rx * fill, sp.rz * fill, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "rgba(216, 250, 255, 0.9)"; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse(sx, sp.z, sp.rx, sp.rz, 0, 0, Math.PI * 2); ctx.stroke();
      }
    } else if (tg.kind === "lane") {
      const xStart = Math.round(tg.x0 - game.camX);
      const len = 210 * tg.dir;
      const rx = Math.min(xStart, xStart + len);
      ctx.fillStyle = `rgba(255, 45, 65, ${blink})`;
      ctx.fillRect(rx, tg.z - 18, Math.abs(len), 36);
      ctx.fillRect(tg.dir > 0 ? xStart : xStart + len * fill, tg.z - 18, Math.abs(len) * fill, 36);
      ctx.strokeStyle = "rgba(255, 210, 75, 0.85)"; ctx.lineWidth = 1.5;
      ctx.strokeRect(rx, tg.z - 18, Math.abs(len), 36);
    }
    ctx.restore();
  }
}

function renderTrainingDummy(p) {
  const sx = Math.round(p.x - game.camX), sy = Math.round(p.z);
  const wobble = p.shakeT > 0 ? Math.sin(p.shakeT * 52) * 0.26 * (p.wobbleDir || 1) * (p.shakeT / 0.22) : 0;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(wobble);
  // Wooden base & post
  ctx.fillStyle = p.flash > 0 ? "#ffffff" : "#4b2e1e";
  ctx.fillRect(-10, -4, 20, 4);
  ctx.fillRect(-3, -44, 6, 42);
  // Crossbeam arms
  ctx.fillStyle = p.flash > 0 ? "#ffffff" : "#6b432b";
  ctx.fillRect(-17, -34, 34, 5);
  // Straw torso & head
  ctx.fillStyle = p.flash > 0 ? "#ffffff" : "#c99b52";
  ctx.fillRect(-9, -38, 18, 22);
  ctx.fillRect(-6, -50, 12, 11);
  ctx.fillStyle = p.flash > 0 ? "#ffffff" : "#9c6d2c";
  ctx.fillRect(-9, -29, 18, 2);
  ctx.fillRect(-9, -22, 18, 2);
  // Red/white bullseye on chest
  if (p.flash <= 0) {
    ctx.fillStyle = "#e03c48";
    ctx.fillRect(-5, -34, 10, 10);
    ctx.fillStyle = "#fff4d6";
    ctx.fillRect(-3, -32, 6, 6);
    ctx.fillStyle = "#e03c48";
    ctx.fillRect(-1, -30, 2, 2);
  }
  ctx.restore();
  // Label
  ctx.fillStyle = "rgba(12, 8, 20, 0.78)";
  ctx.fillRect(sx - 22, sy - 64, 44, 10);
  ctx.fillStyle = "#ffd347";
  ctx.font = uiFont(6.8, true);
  ctx.textAlign = "center";
  ctx.fillText("训练木桩", sx, sy - 56.5);
  ctx.textAlign = "left";
}

function renderHitboxes() {
  if (!game.debugHitbox) return;
  ctx.save();
  ctx.lineWidth = 1;
  // Hero hurtbox (green)
  if (game.hero) {
    const h = game.hero, hx = Math.round(h.x - game.camX);
    ctx.strokeStyle = "#4ade80";
    ctx.strokeRect(hx - 14.5, Math.round(h.z - h.h - 56.5), 29, 56);
    ctx.beginPath(); ctx.ellipse(hx, Math.round(h.z), 14, 7, 0, 0, Math.PI * 2); ctx.stroke();
  }
  // Enemy hurtboxes (cyan)
  ctx.strokeStyle = "#38bdf8";
  for (const e of game.enemies) {
    if (e.hp <= 0) continue;
    const ex = Math.round(e.x - game.camX);
    const rw = e.type === "boss" || e.type === "frost_boss" ? 34 : 16;
    const rh = e.type === "boss" || e.type === "frost_boss" ? 86 : 52;
    ctx.strokeRect(ex - rw + 0.5, Math.round(e.z - e.h - rh) + 0.5, rw * 2 - 1, rh - 1);
    ctx.beginPath(); ctx.ellipse(ex, Math.round(e.z), rw, 10, 0, 0, Math.PI * 2); ctx.stroke();
  }
  // Projectiles (yellow)
  ctx.strokeStyle = "#facc15";
  for (const p of [...game.projectiles, ...game.enemyProjectiles]) {
    const px = Math.round(p.x - game.camX), py = Math.round(p.z - (p.h || 24));
    ctx.beginPath(); ctx.arc(px, py, p.rx || 12, 0, Math.PI * 2); ctx.stroke();
  }
  // Active attack hitboxes (red / orange)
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

function renderTownAnvil(x, z) {
  const sx = Math.round(x - game.camX), t = game.time;
  const pulse = 0.65 + 0.35 * Math.sin(t * 5);
  ctx.save();
  // Magical Seria / Kiri Reinforcement Circle on floor
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = 0.22 * pulse;
  ctx.fillStyle = "#58b8ff";
  ctx.beginPath(); ctx.ellipse(sx, z, 36, 12, 0, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 0.65 * pulse;
  ctx.strokeStyle = "#ffd347"; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.ellipse(sx, z, 28, 9, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
  // Glowing Kiri Forge Pedestal & Floating Crystal
  ctx.fillStyle = "#241d33"; ctx.fillRect(sx - 14, z - 6, 28, 8);
  ctx.fillStyle = "#483a63"; ctx.fillRect(sx - 10, z - 18, 20, 12);
  ctx.fillStyle = "#7a679e"; ctx.fillRect(sx - 12, z - 22, 24, 5);
  ctx.fillStyle = "#ffd347"; ctx.fillRect(sx - 12, z - 22, 24, 1);
  const floatY = Math.round(Math.sin(t * 4) * 3);
  ctx.fillStyle = "#3d9cff"; ctx.fillRect(sx - 4, z - 38 + floatY, 8, 12);
  ctx.fillStyle = "#9be8ff"; ctx.fillRect(sx - 2, z - 41 + floatY, 4, 16);
  ctx.fillStyle = "#ffffff"; ctx.fillRect(sx - 1, z - 37 + floatY, 2, 8);
  ctx.fillStyle = "rgba(12, 8, 20, 0.82)";
  ctx.fillRect(sx - 26, z - 56, 52, 10);
  ctx.fillStyle = "#ffd347"; ctx.font = uiFont(6.8, true);
  ctx.textAlign = "center";
  ctx.fillText("凯丽强化台", sx, z - 48.5);
  ctx.textAlign = "left";
}

function renderPillars() {
  const pal = CLASSES[game.hero?.classId]?.pillarPal || ["#7a0c34", "#ff2e5c", "#ff9ab4", "#fff5e6"];
  for (const p of game.pillars) {
    const sx = Math.round(p.x - game.camX);
    const sy = Math.round(p.z);
    if (CLASSES[game.hero?.classId]?.look?.skyBolts) { renderSkyBolt(p, sx, sy); continue; }
    if (CLASSES[game.hero?.classId]?.look?.meteors) { renderMeteor(p, sx, sy); continue; }
    ctx.save();
    if (p.delay > 0) {
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = pal[1];
      ctx.beginPath(); ctx.ellipse(sx, sy, 20, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      continue;
    }
    const t = p.age / p.dur;
    const height = 168 * Math.min(1, 0.35 + p.age / 0.08);
    const base = 40 * (t < 0.35 ? 1 : 1 - (t - 0.35) / 0.65);
    const seed = Math.floor(game.time * 30);
    ctx.globalAlpha = Math.min(1, (1 - t) * 1.8);
    for (const [col, m] of [[pal[0], 1], [pal[1], 0.72], [pal[2], 0.42], [pal[3], 0.2]]) {
      ctx.fillStyle = col;
      for (let y = 0; y < height; y += 4) {
        const taper = 1 - Math.pow(y / height, 2.4);
        const n = ((y * 31 + seed * 57 + Math.round(p.x) * 7) % 11) / 11;
        const w = Math.round(base * m * taper * (0.78 + n * 0.4));
        if (w > 0) ctx.fillRect(sx - (w >> 1), sy - y - 4, w, 4);
      }
    }
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = (1 - t) * 0.3;
    ctx.fillStyle = pal[1];
    ctx.beginPath(); ctx.ellipse(sx, sy, 34 + t * 22, 12 + t * 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1 - t;
    ctx.strokeStyle = pal[2]; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(sx, sy, 22 + t * 26, 8 + t * 9, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
}

export function render() {
  beginFrame();
  if (game.mode === "loading" || !IMG.scene?.plate) {
    ctx.fillStyle = "#0e0c16"; ctx.fillRect(0, 0, W, H);
    const { loaded, total } = game.loadProgress || { loaded: 0, total: 1 };
    const frac = total > 0 ? Math.min(1, loaded / total) : 0;
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffd347"; ctx.font = uiFont(10.5, true);
    ctx.fillText("Loading Hi-bit Dungeon Assets...", W / 2, 118);
    ctx.fillStyle = "#221a30"; ctx.fillRect(140, 128, 200, 10);
    ctx.fillStyle = "#e03c48"; ctx.fillRect(141, 129, Math.round(198 * frac), 8);
    ctx.lineWidth = 0.6;
    ctx.strokeStyle = "#6c5b8e"; ctx.strokeRect(140.3, 128.3, 199.4, 9.4);
    ctx.fillStyle = "#b8aecf"; ctx.font = monoFont(7.8, false);
    ctx.fillText(`${loaded} / ${total || "..."}`, W / 2, 152);
    ctx.textAlign = "left";
    return;
  }

  const room = ROOMS[game.roomIdx];
  // Underlay: the shaken frame leaves an uncovered strip at the edges, which would
  // otherwise show smeared pixels from the previous frame.
  if (game.shakeX || game.shakeY) renderBackground(room);
  ctx.save();
  ctx.translate(game.shakeX, game.shakeY);
  renderBackground(room);

  // Awakening dramatic dim overlay behind actors
  if (game.dimAlpha > 0) {
    ctx.fillStyle = `rgba(12, 4, 16, ${game.dimAlpha})`;
    ctx.fillRect(-20, -20, W + 40, H + 40);
  }

  for (const s of game.shocks) renderShockGround(s);
  renderBossTelegraphs();
  const ghost = CLASSES[game.hero?.classId]?.look?.ghost || "redTint";
  for (const g of game.ghosts) {
    drawSprite(g.sp, g.x, g.z, g.h, g.facing, { ghost, rot: g.rot, alpha: 0.5 * g.life / g.maxLife });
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
          renderShadow(p.x, p.z, 12, 5, 0);
          renderTrainingDummy(p);
          return;
        }
        renderShadow(p.x, p.z, 13, 5, 0);
        const jx = p.shakeT > 0 ? Math.sin(game.time * 70) * 2 : 0;
        drawSprite(IMG.props[p.kind], p.x, p.z, 0, 1, { flash: p.flash > 0, jitterX: jx });
      },
    });
  }

  if (room.anvil) drawables.push({ z: room.anvil.z, draw: () => renderTownAnvil(room.anvil.x, room.anvil.z) });

  for (const pk of game.pickups) {
    drawables.push({
      z: pk.z,
      draw: () => {
        const bob = pk.h <= 0 ? Math.sin(game.time * 5 + pk.x) * 2 + 2 : pk.h;
        renderShadow(pk.x, pk.z, pk.kind === "epic" ? 12 : 6, 3, bob);
        const sx = Math.round(pk.x - game.camX);
        const sy = Math.round(pk.z - bob);

        if (pk.kind === "coin") {
          const spinW = Math.max(2, Math.round(Math.abs(Math.cos(game.time * 8 + pk.x)) * 7));
          ctx.fillStyle = "#b87a14"; ctx.fillRect(sx - (spinW >> 1) - 1, sy - 9, spinW + 2, 9);
          ctx.fillStyle = "#ffd347"; ctx.fillRect(sx - (spinW >> 1), sy - 8, spinW, 7);
          ctx.fillStyle = "#fff8cc"; ctx.fillRect(sx - Math.max(1, spinW >> 2), sy - 7, Math.max(1, spinW >> 1), 3);
        } else if (pk.kind === "loot") {
          // DNF-style rarity vertical loot beam (silver / sky-blue / gold)
          const col = pk.rarity === "epic" ? "#ffd347" : pk.rarity === "rare" ? "#4cc3ff" : "#dcd6eb";
          const core = pk.rarity === "epic" ? "#fff4ad" : pk.rarity === "rare" ? "#d6f5ff" : "#ffffff";
          const pulse = 0.65 + 0.35 * Math.sin(game.time * 7 + pk.x);
          const beamW = pk.rarity === "epic" ? 28 : pk.rarity === "rare" ? 20 : 14;
          ctx.save();
          ctx.globalAlpha = 0.24 * pulse;
          ctx.fillStyle = col;
          ctx.fillRect(sx - beamW / 2, 0, beamW, pk.z + 2);
          ctx.globalAlpha = 0.52 * pulse;
          ctx.fillStyle = core;
          ctx.fillRect(sx - Math.max(2, beamW / 5), 0, Math.max(4, beamW / 2.5), pk.z + 1);
          ctx.globalAlpha = 0.85;
          ctx.strokeStyle = col; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.ellipse(sx, pk.z, 13 + Math.sin(game.time * 6) * 2, 4.5, 0, 0, Math.PI * 2); ctx.stroke();
          ctx.restore();
          // Glowing orb / chest icon
          ctx.fillStyle = col; ctx.fillRect(sx - 4, sy - 9, 8, 8);
          ctx.fillStyle = core; ctx.fillRect(sx - 2, sy - 7, 4, 4);
          if (pk.label) {
            const lw = Math.max(66, pk.label.length * 7 + 10);
            ctx.fillStyle = "rgba(12, 8, 20, 0.88)";
            ctx.fillRect(sx - lw / 2, sy - 27, lw, 12);
            ctx.lineWidth = 0.6;
            ctx.strokeStyle = col; ctx.strokeRect(sx - lw / 2 + 0.3, sy - 26.7, lw - 0.6, 11.4);
            ctx.fillStyle = col; ctx.font = uiFont(6.8, true);
            ctx.textAlign = "center";
            ctx.fillText(pk.label, sx, sy - 18.8);
            ctx.textAlign = "left";
          }
        } else if (pk.kind === "epic") {
          // Golden loot beam
          const pulse = 0.65 + 0.35 * Math.sin(game.time * 8);
          ctx.save();
          ctx.globalAlpha = 0.28 * pulse;
          ctx.fillStyle = "#ffbe2e";
          ctx.fillRect(sx - 18, 0, 36, pk.z + 4);
          ctx.globalAlpha = 0.55 * pulse;
          ctx.fillStyle = "#fff199";
          ctx.fillRect(sx - 7, 0, 14, pk.z + 2);
          ctx.globalAlpha = 0.85;
          ctx.strokeStyle = "#ffd347"; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.ellipse(sx, pk.z, 18 + Math.sin(game.time * 6) * 3, 6, 0, 0, Math.PI * 2); ctx.stroke();
          ctx.restore();
          drawSprite(IMG.props.epic, pk.x, pk.z, bob + 4, 1);
          // Floating Epic Nameplate
          ctx.fillStyle = "rgba(12, 8, 20, 0.88)";
          ctx.fillRect(sx - 38, sy - 46, 76, 13);
          ctx.lineWidth = 0.7;
          ctx.strokeStyle = "#ffd347"; ctx.strokeRect(sx - 37.6, sy - 45.6, 75.2, 12.2);
          ctx.fillStyle = "#ffd347"; ctx.font = uiFont(7.4, true);
          ctx.textAlign = "center";
          ctx.fillText(pk.label, sx, sy - 37);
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
        const rx = isBoss ? 30 : (e.type === "skeleton" || e.type === "frost_knight") ? 18 : 14;
        renderShadow(e.x, e.z, rx, Math.round(rx * 0.34), e.h);
        const jx = e.shakeT > 0 ? Math.round(Math.sin(game.time * 85) * 3) : 0;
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
        // Launched mobs tip backwards; staggered bosses/elites hunch down with dizzy stars
        const rot = e.state === "staggered" ? 0.14
          : isBoss ? 0
          : e.state === "dead" ? -1.35 * (1 - e.deadTimer / 0.55)
          : e.state === "hurt" ? -0.65 * Math.min(1, e.h / 36) : 0;
        const winding = e.state === "windup" || e.state === "cast" || e.state === "roar" || e.state === "rush_windup"
          || e.state === "magma_windup" || e.state === "leap_windup" || e.state === "axe_windup"
          || e.state === "shot_windup" || e.state === "lance_windup" || e.state === "frost_cast" || e.state === "frost_wave_windup";
        const alpha = e.state === "dead" ? Math.max(0, e.deadTimer / 0.55) : 1;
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
          const sx = Math.round(e.x - game.camX);
          const sy = Math.round(e.z - e.h - sp.h * 0.88);
          for (let k = 0; k < 3; k++) {
            const a = game.time * 7 + (k * Math.PI * 2) / 3;
            const px = Math.round(sx + Math.cos(a) * 16);
            const py = Math.round(sy + Math.sin(a) * 5);
            ctx.fillStyle = "#ffd347";
            ctx.fillRect(px - 2, py, 5, 1);
            ctx.fillRect(px, py - 2, 1, 5);
          }
        }
        if (e.foe && e.hp > 0) {
          const fx = Math.round(e.x - game.camX), fy = Math.round(e.z - e.h - sp.h - 10);
          ctx.textAlign = "center"; ctx.font = uiFont(7.6, true);
          ctx.lineWidth = 1.2; ctx.lineJoin = "round"; ctx.strokeStyle = "rgba(14, 6, 18, 0.9)";
          ctx.strokeText(e.name, fx, fy);
          ctx.fillStyle = "#ff8590";
          ctx.fillText(e.name, fx, fy);
          ctx.textAlign = "left";
        }
        // Small overhead HP bar + crisp status pips (burn / slow / freeze / root / armor / staggered) for non-boss mobs
        if (!isBoss && e.hp > 0 && (e.hp < e.maxHp || e.status.burn > 0 || e.status.slow > 0 || e.status.freeze > 0 || e.status.root > 0 || e.staggeredT > 0)) {
          const sx = Math.round(e.x - game.camX);
          const sy = Math.round(e.z - e.h - sp.h - 6);
          ctx.fillStyle = "#160e1c"; ctx.fillRect(sx - 16, sy, 32, 4);
          ctx.fillStyle = e.elite ? "#ffaa2b" : "#e53946";
          ctx.fillRect(sx - 15, sy + 1, Math.round(30 * (e.hp / e.maxHp)), 2);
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
              const bx = sx - 16 + ti * 11, by = sy - 9;
              ctx.fillStyle = "rgba(12, 8, 20, 0.88)";
              ctx.fillRect(bx, by, 10, 8);
              ctx.fillStyle = col;
              ctx.fillText(ch, bx + 5, by + 6.5);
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
        // Blinks for its last second as a warning
        const fading = a.life < 1 && Math.floor(game.time * 12) % 2 === 0;
        drawSprite(a.state === "attack" ? IMG.skeleton.atk : IMG.skeleton.idle, a.x, a.z, bob, a.facing,
          { flash: a.flash > 0, cold: 0.5, alpha: fading ? 0.35 : 0.9 });
      },
    });
  }
  for (const p of game.projectiles) {
    drawables.push({ z: p.z, draw: () => renderProjectile(p) });
    if (p.front) drawables.push({ z: p.z + 0.5, draw: () => renderProjectile(p, true) }); // the half that passes in front of the hero
  }
  for (const ep of game.enemyProjectiles) {
    drawables.push({
      z: ep.z,
      draw: () => {
        const sx = Math.round(ep.x - game.camX), sy = Math.round(ep.z - ep.h);
        renderShadow(ep.x, ep.z, ep.kind === "enemyMagma" ? 16 : 9, 4, ep.h);
        ctx.save();
        ctx.translate(sx, sy);
        if (ep.kind === "enemyAxe") {
          ctx.rotate(ep.age * 20 * ep.dir);
          ctx.fillStyle = "#4c3626"; ctx.fillRect(-10, -2, 20, 4);
          ctx.fillStyle = "#c8d2e2"; ctx.fillRect(3, -10, 7, 20);
          ctx.fillStyle = "#ffffff"; ctx.fillRect(8, -8, 2, 16);
          ctx.fillStyle = "#a45cff"; ctx.fillRect(4, -2, 3, 4);
        } else if (ep.kind === "enemyIceArrow") {
          if (ep.dir < 0) ctx.scale(-1, 1);
          ctx.fillStyle = "#2b6cb0"; ctx.fillRect(-14, -3, 24, 6);
          ctx.fillStyle = "#7ee8ff"; ctx.fillRect(-10, -2, 22, 4);
          ctx.fillStyle = "#ffffff"; ctx.fillRect(4, -4, 8, 8);
          ctx.fillRect(10, -2, 5, 4);
        } else {
          // Blazing Magma Wave crest
          if (ep.dir < 0) ctx.scale(-1, 1);
          ctx.fillStyle = "#5c1410"; ctx.fillRect(-18, -10, 36, 18);
          ctx.fillStyle = "#ff4724"; ctx.fillRect(-14, -14, 28, 20);
          ctx.fillStyle = "#ffaa2b"; ctx.fillRect(-8, -11, 18, 13);
          ctx.fillStyle = "#fff5b8"; ctx.fillRect(-2, -7, 10, 6);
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
        renderShadow(h.x, h.z, 19, 6, h.h);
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
      },
    });
  }

  drawables.sort((a, b) => a.z - b.z);
  for (const d of drawables) d.draw();

  // Slashes, shock spikes & Awakening Pillars
  for (const s of game.shocks) renderShockSpikes(s);
  for (const sl of game.slashes) if (!isBehind(sl.kind) && !isUnderfoot(sl.kind)) renderSlash(sl);
  renderPillars();

  // Particles (color-batched to minimize fillStyle state switches)
  if (game.particles.length) {
    const byColor = new Map();
    for (const pt of game.particles) {
      let arr = byColor.get(pt.color);
      if (!arr) { arr = []; byColor.set(pt.color, arr); }
      arr.push(pt);
    }
    ctx.save();
    for (const [col, list] of byColor) {
      ctx.fillStyle = col;
      for (const pt of list) {
        const sx = Math.round(pt.x - game.camX);
        const sy = Math.round(pt.z - pt.h);
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillRect(sx, sy, pt.size, pt.size);
        if (pt.streak) {
          for (let i = 1; i <= 5; i++) {
            const w = i < 3 ? 2 : 1;
            ctx.fillRect(Math.round(sx - pt.vx * 0.008 * i), Math.round(sy - pt.vh * 0.008 * i), w, w);
          }
        }
      }
    }
    ctx.restore();
  }
  for (const im of game.impacts) renderImpact(im);
  renderHitboxes();

  // Ambient dust motes
  ctx.fillStyle = "#ffe5ad";
  for (const m of game.motes) {
    ctx.globalAlpha = m.a * 0.45;
    ctx.fillRect(Math.round(m.x), Math.round(m.y), 1, 1);
  }
  ctx.globalAlpha = 1;

  // Damage & event popups
  for (const pp of game.popups) {
    const sx = Math.round(pp.x - game.camX);
    const sy = Math.round(pp.y);
    ctx.save();
    ctx.globalAlpha = Math.min(1, (pp.life / pp.maxLife) * 1.6);
    ctx.textAlign = "center";
    const punch = 1 + 0.7 * Math.max(0, 1 - (pp.maxLife - pp.life) / 0.1);
    const sz = Math.round(9.5 * pp.scale * punch);
    ctx.font = monoFont(sz, true);
    ctx.lineWidth = Math.max(1.2, sz * 0.16);
    ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(14, 6, 18, 0.92)";
    ctx.strokeText(pp.text, sx, sy);
    ctx.fillStyle = pp.color;
    ctx.fillText(pp.text, sx, sy);
    ctx.restore();
  }

  ctx.restore();

  if (game.hurtVig > 0) {
    ctx.globalAlpha = game.hurtVig;
    ctx.fillStyle = hurtGrad;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }
  if (game.screenFlash > 0) {
    ctx.fillStyle = `rgba(255, 236, 214, ${game.screenFlash})`;
    ctx.fillRect(0, 0, W, H);
  }

  if (game.hero && ["play", "pause", "menu", "revive"].includes(game.mode)) renderHUD();
  renderOverlay();
}
