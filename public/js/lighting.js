// HD-2D Dynamic 2.5D Lighting, Directional Shadows, Ground Mist & Hand-Painted Foreground Parallax.
// 100% deterministic (never calls Math.random) so combat RNG & replay hashes stay bit-exact.
import { IMG } from "./assets.js";
import { FLOOR_BOT, FLOOR_TOP, H, W } from "./config.js";
import { PLATE_LIGHTING } from "./data/lighting.js";
import { ctx, linearGrad, radialGrad, setSmooth } from "./screen.js";
import { game } from "./state.js";

const MAX_DYNAMIC_LIGHTS = 14;
const MIST_CELLS = 32;
const mistVel = new Float32Array(MIST_CELLS);
const mistLift = new Float32Array(MIST_CELLS);
const mistNextVel = new Float32Array(MIST_CELLS);
const mistNextLift = new Float32Array(MIST_CELLS);

// Inject a localized combat/movement impulse into the 2.5D ground mist advection field (100% deterministic)
export function disturbMist(wx, wz, vx = 0, power = 0.8) {
  if (!Number.isFinite(wx)) return;
  const sx = wx - (game.camX || 0);
  const norm = sx / Math.max(1, W);
  const center = norm * MIST_CELLS;
  const p = Math.max(0.1, Math.min(2.2, power));
  for (let i = 0; i < MIST_CELLS; i++) {
    const d = (i + 0.5) - center;
    const g = Math.exp(-(d * d) / 4.2);
    if (g < 0.03) continue;
    const pushDir = Math.abs(vx) > 8 ? Math.sign(vx) : (d >= 0 ? 1 : -1);
    mistVel[i] = Math.max(-2.4, Math.min(2.4, mistVel[i] + pushDir * g * p * 0.95));
    mistLift[i] = Math.max(-1.6, Math.min(2.2, mistLift[i] + g * p * 1.1));
  }
}

// Semi-Lagrangian 1D advection + viscous damping so combat slashes, sprints & shockwaves part and swirl floor fog
export function updateMist(dt) {
  if (!Number.isFinite(dt) || dt <= 0) return;
  const h = game.hero;
  if (h && (h.state === "run" || h.state === "dodge") && h.h < 22) {
    const speed = Math.abs(h.vx || 0);
    if (h.sprinting || h.state === "dodge" || speed > 80) {
      disturbMist(h.x, h.z, h.vx || h.facing * 90, (h.sprinting || h.state === "dodge") ? 0.28 : 0.12);
    }
  }
  const damp = Math.pow(0.09, dt);
  for (let i = 0; i < MIST_CELLS; i++) {
    const prevIdx = Math.max(0, Math.min(MIST_CELLS - 1, i - mistVel[i] * dt * 5.5));
    const i0 = Math.floor(prevIdx);
    const i1 = Math.min(MIST_CELLS - 1, i0 + 1);
    const frac = prevIdx - i0;
    const advV = mistVel[i0] * (1 - frac) + mistVel[i1] * frac;
    const advL = mistLift[i0] * (1 - frac) + mistLift[i1] * frac;
    const leftV = mistVel[Math.max(0, i - 1)], rightV = mistVel[Math.min(MIST_CELLS - 1, i + 1)];
    const leftL = mistLift[Math.max(0, i - 1)], rightL = mistLift[Math.min(MIST_CELLS - 1, i + 1)];
    mistNextVel[i] = (advV * 0.72 + (leftV + rightV) * 0.14) * damp;
    mistNextLift[i] = (advL * 0.72 + (leftL + rightL) * 0.14) * damp;
  }
  mistVel.set(mistNextVel);
  mistLift.set(mistNextLift);
}

export function resetMist() {
  mistVel.fill(0);
  mistLift.fill(0);
}

export function mistEnergy() {
  let e = 0;
  for (let i = 0; i < MIST_CELLS; i++) e += Math.abs(mistVel[i]) + Math.abs(mistLift[i]);
  return e;
}

function pushDyn(list, x, z, r, strength, color, tintKey = "gold") {
  if (list.length >= MAX_DYNAMIC_LIGHTS || strength <= 0.05) return;
  list.push({ x, z, r, strength, color, tintKey });
}

// Collect active combat & interactive dynamic light emitters for this frame
export function collectDynamicLights() {
  const list = [];

  for (const p of game.pillars) {
    if (p.delay > 0) continue;
    const left = Math.max(0, 1 - p.age / Math.max(0.01, p.dur));
    const cls = game.hero?.classId;
    if (cls === "striker") pushDyn(list, p.x, p.z, 92, 0.85 * left, "#66ccff", "coldTint");
    else if (cls === "mage") pushDyn(list, p.x, p.z, 108, 0.92 * left, "#ffb84d", "gold");
    else pushDyn(list, p.x, p.z, 96, 0.88 * left, "#ff3c54", "redTint");
  }

  for (const sl of game.slashes) {
    const fade = Math.min(1, (sl.life / Math.max(0.01, sl.maxLife)) * 1.4);
    const sx = sl.owner && !sl.kind.startsWith("blood") && sl.kind !== "inchBlast" && sl.kind !== "firePillar" && sl.kind !== "iceSpikes" && sl.kind !== "frostRing" && sl.kind !== "nova" ? sl.owner.x : sl.x;
    const sz = sl.owner && !sl.kind.startsWith("blood") && sl.kind !== "inchBlast" && sl.kind !== "firePillar" && sl.kind !== "iceSpikes" && sl.kind !== "frostRing" && sl.kind !== "nova" ? sl.owner.z : sl.z;
    if (sl.kind === "outrageBreak" || sl.kind === "bloodRupture" || sl.kind === "bloodAwaken" || sl.kind === "bloodMountain") {
      pushDyn(list, sx + (sl.facing || 1) * 28, sz, 118, 0.95 * fade, "#ff4838", "redTint");
    } else if (sl.kind === "bloodCross" || sl.kind === "bloodVortex" || sl.kind === "bloodSwordThrust") {
      pushDyn(list, sx + (sl.facing || 1) * 44, sz, 88, 0.72 * fade, "#ff2e52", "redTint");
    } else if (sl.kind === "dragon" || sl.kind === "inchBlast" || sl.kind === "cyclone") {
      pushDyn(list, sx + (sl.facing || 1) * 28, sz, 90, 0.75 * fade, "#58c8ff", "coldTint");
    } else if (sl.kind === "bigBlast" || sl.kind === "blast" || sl.kind === "firePillar") {
      pushDyn(list, sx, sz, 92, 0.78 * fade, "#ff8c34", "gold");
    } else if (sl.kind === "drum" || sl.kind === "pierced") {
      pushDyn(list, sx, sz, 84, 0.68 * fade, "#ff68c8", "violetTint");
    } else if (sl.kind === "iceSpikes" || sl.kind === "frostRing") {
      pushDyn(list, sx, sz, 92, 0.72 * fade, "#7ce8ff", "coldTint");
    } else if (sl.kind === "nova") {
      pushDyn(list, sx, sz, 98, 0.85 * fade, sl.pal === "fire" ? "#ff8c34" : "#b86cff", sl.pal === "fire" ? "gold" : "violetTint");
    }
  }

  for (const pr of game.projectiles) {
    if (pr.kind === "singularity") pushDyn(list, pr.x, pr.z, 96, 0.75, "#b068ff", "violetTint");
    else if (pr.kind === "fireTornado" || pr.kind === "fireball") pushDyn(list, pr.x, pr.z, 78, 0.65, "#ff7c32", "gold");
    else if (pr.kind === "bloodCrossWave") pushDyn(list, pr.x, pr.z, 72, 0.62, "#ff2e4c", "redTint");
    else if (pr.kind === "blizzard") pushDyn(list, pr.x, pr.z, 92, 0.58, "#7ce8ff", "coldTint");
  }

  for (const p of game.props) {
    if (!p.alive) continue;
    if (p.kind === "hell_pillar") pushDyn(list, p.x, p.z, 90, 0.65, "#e879f9", "violetTint");
    else if (p.kind === "boss_core") pushDyn(list, p.x, p.z, 72, 0.68, "#ff6438", "redTint");
    else if (p.kind === "shrine_fairy") pushDyn(list, p.x, p.z, 68, 0.52, "#7ef0a6", "coldTint");
    else if (p.kind === "ice_shelter") pushDyn(list, p.x, p.z, 76, 0.56, "#7ce8ff", "coldTint");
  }

  for (const e of game.enemies) {
    if (e.hp <= 0) continue;
    if (e.type === "boss" && e.enraged) pushDyn(list, e.x, e.z, 86, 0.55, "#ff4834", "redTint");
    else if (e.type === "frost_boss") pushDyn(list, e.x, e.z, 84, e.enraged ? 0.62 : 0.40, "#68dcff", "coldTint");
  }

  return list;
}

// Sample net static + dynamic lighting at a world foot position (wx, wz).
// Returns { intensity (0..1), dirX (-1..1, pointing from light toward actor), tintKey, color }.
export function sampleLightAt(wx, wz, room, dynLights = []) {
  const plateKey = room?.plate || "plate";
  const cfg = PLATE_LIGHTING[plateKey] || PLATE_LIGHTING.plate;
  const t = game.time;
  let totalW = 0;
  let dirSum = 0;
  let maxContrib = 0;
  let bestTint = cfg.rimTint || "gold";
  let bestColor = "#ffcf70";

  // Static plate emitters (tiled or singleSpan)
  const spanScale = cfg.singleSpan ? Math.max(W, room?.width || W) / W : 1;
  const baseTile = cfg.singleSpan ? 0 : Math.floor(wx / W);
  const tileMin = cfg.singleSpan ? 0 : baseTile - 1;
  const tileMax = cfg.singleSpan ? 0 : baseTile + 1;

  for (let tile = tileMin; tile <= tileMax; tile++) {
    for (let i = 0; i < cfg.lights.length; i++) {
      const l = cfg.lights[i];
      const lx = l.x * spanScale + tile * W;
      const dx = wx - lx;
      const dz = (wz - FLOOR_TOP) * 0.45;
      const dist = Math.hypot(dx, dz);
      const rad = l.r * 1.45;
      if (dist >= rad) continue;
      const flick = 1 - l.depth * (0.5 + 0.5 * Math.sin(Math.PI * 2 * (l.hz * t + l.phase)));
      const falloff = 1 - dist / rad;
      const w = falloff * falloff * l.strength * flick;
      totalW += w;
      dirSum += (dx / Math.max(12, dist)) * w;
      if (w > maxContrib) {
        maxContrib = w;
        bestColor = l.color;
        bestTint = l.kind === "lava" ? "redTint" : (l.kind === "crystal" ? "coldTint" : (cfg.rimTint || "gold"));
      }
    }
  }

  // Dynamic combat emitters
  for (let i = 0; i < dynLights.length; i++) {
    const dl = dynLights[i];
    const dx = wx - dl.x;
    const dz = (wz - dl.z) * 1.35;
    const dist = Math.hypot(dx, dz);
    if (dist >= dl.r) continue;
    const falloff = 1 - dist / dl.r;
    const w = falloff * falloff * dl.strength;
    totalW += w;
    dirSum += (dx / Math.max(10, dist)) * w * 1.25;
    if (w > maxContrib) {
      maxContrib = w;
      bestColor = dl.color;
      bestTint = dl.tintKey || "gold";
    }
  }

  const intensity = Math.min(1, totalW);
  const dirX = totalW > 0.01 ? Math.max(-1, Math.min(1, dirSum / totalW)) : 0;
  return { intensity, dirX, tintKey: bestTint, color: bestColor };
}

// Render dynamic colored combat bounce light pools projected onto the 2.5D stone floor
export function renderCombatFloorLights(dynLights, visW = W) {
  if (!dynLights || dynLights.length === 0) return;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < dynLights.length; i++) {
    const dl = dynLights[i];
    const sx = dl.x - game.camX;
    if (sx < -dl.r || sx > visW + dl.r) continue;
    const sy = Math.max(FLOOR_TOP - 4, Math.min(FLOOR_BOT + 10, dl.z));
    ctx.globalAlpha = Math.min(0.32, dl.strength * 0.28);
    ctx.fillStyle = radialGrad(sx, sy, 2, sx, sy, dl.r, [
      [0, dl.color],
      [0.45, dl.color],
      [1, "rgba(0,0,0,0)"],
    ], dl.color);
    ctx.beginPath();
    ctx.ellipse(sx, sy, dl.r, dl.r * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// Deterministic interactive ground mist along the rear floor border (parts & swirls around sprints, slashes & blasts)
export function renderGroundMist(room, plateKey, visW = W) {
  const cfg = PLATE_LIGHTING[plateKey] || PLATE_LIGHTING.plate;
  if (!cfg.mist) return;
  const { color, y, h, speed } = cfg.mist;
  const t = game.time;
  ctx.save();
  // Two counter-drifting soft mist ribbons coupled to the advected combat mist velocity field
  for (let layer = 0; layer < 2; layer++) {
    const parallax = layer === 0 ? 0.62 : 0.84;
    const drift = t * speed * (layer === 0 ? 1 : -0.72) - game.camX * parallax;
    const span = 140;
    const start = Math.floor((-drift - span) / span) * span;
    const ly = y + layer * 14;
    const lh = h + layer * 10;
    for (let wx = start; wx < -drift + visW + span; wx += span) {
      const baseSx = wx + drift;
      const cellIdx = Math.max(0, Math.min(MIST_CELLS - 1, Math.floor(((baseSx + span * 0.5) / Math.max(1, visW)) * MIST_CELLS)));
      const vel = mistVel[cellIdx] || 0;
      const lift = mistLift[cellIdx] || 0;
      const sx = baseSx + vel * (layer === 0 ? 16 : 24);
      const cy = ly + lh * 0.5 - lift * (layer === 0 ? 8 : 13);
      const stretchX = 1 + Math.min(0.45, Math.abs(vel) * 0.22);
      const stretchY = 1 + Math.min(0.45, Math.abs(lift) * 0.25);
      const pulse = (0.72 + 0.28 * Math.sin(t * 0.55 + wx * 0.02 + layer * 2.1)) * Math.max(0.35, 1 - Math.abs(lift) * 0.22);
      ctx.globalAlpha = pulse;
      const rx = span * 0.66 * stretchX;
      const ry = lh * 0.54 * stretchY;
      ctx.fillStyle = radialGrad(sx + span * 0.5, cy, 4, sx + span * 0.5, cy, rx, [
        [0, color],
        [0.65, color],
        [1, "rgba(0,0,0,0)"],
      ], color);
      ctx.beginPath();
      ctx.ellipse(sx + span * 0.5, cy, rx, ry, vel * 0.08, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// Subtle HD-2D light-catching directional rim sheen on an actor sprite when standing in warm/cool light
export function renderActorLightRim(sp, wx, wz, wh, facing, light, opts = {}) {
  if (!sp || !light || light.intensity < 0.20 || opts.flash) return;
  const tintCanvas = sp[light.tintKey] || sp.gold;
  if (!tintCanvas) return;
  const sx = wx - game.camX + (opts.jitterX || 0);
  const sy = wz - wh;
  // Offset slightly toward the dominant light source (-dirX because dirX points light -> actor)
  const rimOffX = -light.dirX * 1.45;
  const alpha = Math.min(0.24, (light.intensity - 0.16) * 0.28) * (opts.alpha ?? 1);
  if (alpha <= 0.015) return;

  ctx.save();
  setSmooth(true);
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = alpha;
  ctx.translate(sx + rimOffX, sy - 0.6);
  if (facing < 0) ctx.scale(-1, 1);
  if (opts.rot) { ctx.translate(0, -sp.h / 2); ctx.rotate(opts.rot); ctx.translate(0, sp.h / 2); }
  if (opts.squash) ctx.scale(1 + opts.squash, 1 - opts.squash);
  ctx.drawImage(tintCanvas, -sp.ax, -sp.ay, sp.w, sp.h);
  ctx.restore();
}

// Hand-painted HD foreground parallax border strip gliding across the top rim at 1.28x camX.
// Returns true if the HD hand-painted strip rendered, false to fall back to procedural trim.
export function renderHandPaintedForeground(room, plateKey) {
  const cfg = PLATE_LIGHTING[plateKey] || PLATE_LIGHTING.plate;
  const sp = cfg.fgKey ? IMG.scene?.[cfg.fgKey] : null;
  if (!sp?.img) return false;

  const fgShift = -(game.camX * 1.28);
  const tileW = sp.w || W;
  const tileH = sp.h || 78;
  const ox = ((fgShift % tileW) + tileW) % tileW - tileW;

  ctx.save();
  setSmooth(true);
  ctx.globalAlpha = plateKey === "town_plate" ? 0.88 : 0.92;
  for (let x = ox; x < W + 4; x += tileW) {
    ctx.drawImage(sp.img, x, -2, tileW, tileH);
  }
  // Subtle depth-of-field edge dark fade at very top border so HUD readability stays crisp
  ctx.globalAlpha = 1;
  ctx.fillStyle = linearGrad(0, 0, 0, 26, [
    [0, "rgba(6, 4, 14, 0.34)"],
    [1, "rgba(6, 4, 14, 0)"],
  ], "rgba(6, 4, 14, 0.2)");
  ctx.fillRect(0, 0, W, 26);
  ctx.restore();
  return true;
}
