import { sfx } from "./audio.js";
import { bgm } from "./bgm.js";
import { H, W } from "./config.js";
import { CLASSES } from "./data/classes.js";
import { skillIconCss } from "./data/icons.js";
import { SKILLS } from "./data/skills.js";
import { LINK_WINDOW, activeSlot, skillCooldown, skillCost } from "./equipment.js";
import { CLASS_ORDER, TITLE_LAYOUT, VICTORY_LAYOUT } from "./hud.js";
import { handleMenuKey, openMenu } from "./menu.js";
import { currentClassId } from "./save.js";
import { canvas } from "./screen.js";
import { settings } from "./settings.js";
import { game } from "./state.js";
import { voice } from "./voice.js";
import { continueFromOverlay, flipVictoryCard, nearAnvil, nearNorton, nearSeria, selectClass, startRun } from "./world.js";

const isOverlay = () => ["title", "revive", "victory", "gameover"].includes(game.mode);
export const isRotatedLandscape = () => document.body.classList.contains("rotated-landscape");

function canvasPointFromClient(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const rw = rect.width || 1, rh = rect.height || 1;
  if (isRotatedLandscape()) {
    const right = rect.right ?? (rect.left + rw);
    return {
      x: ((clientY - rect.top) / rh) * W,
      y: ((right - clientX) / rw) * H,
    };
  }
  return {
    x: ((clientX - rect.left) / rw) * W,
    y: ((clientY - rect.top) / rh) * H,
  };
}

function handleCanvasTap(clientX, clientY) {
  if (game.mode === "title") {
    if (typeof clientX === "number" && typeof clientY === "number") {
      const pt = canvasPointFromClient(clientX, clientY);
      for (const card of TITLE_LAYOUT.cards) {
        if (pt.x >= card.x && pt.x <= card.x + card.w && pt.y >= card.y && pt.y <= card.y + card.h) {
          if (card.id !== currentClassId()) {
            selectClass(card.id);
            sfx.coin();
            return;
          }
          continueFromOverlay();
          return;
        }
      }
    }
    continueFromOverlay();
    return;
  }
  if (game.mode === "victory" && typeof clientX === "number" && typeof clientY === "number") {
    const pt = canvasPointFromClient(clientX, clientY);
    for (let i = 0; i < VICTORY_LAYOUT.cards.length; i++) {
      const c = VICTORY_LAYOUT.cards[i];
      if (pt.x >= c.x && pt.x <= c.x + c.w && pt.y >= c.y && pt.y <= c.y + c.h) {
        flipVictoryCard(i);
        return;
      }
    }
    const b = VICTORY_LAYOUT.backBtn;
    if (pt.x >= b.x && pt.x <= b.x + b.w && pt.y >= b.y && pt.y <= b.y + b.h) {
      continueFromOverlay();
    }
    return;
  }
  if (isOverlay()) continueFromOverlay();
}

export const keys = {};
export const buffer = {};
let lastDirTap = { dir: 0, time: -99 };
export const held = { dashTap: false, attack: false, attackTime: 0 };
export const touchStick = { active: false, id: null, ix: 0, iz: 0, sprint: false };

const ACTION_MAP_WASD = {
  KeyJ: "attack", KeyX: "attack",
  Space: "jump", KeyC: "jump",
  KeyK: "launcher", KeyZ: "launcher",
  KeyU: "weapon", KeyQ: "weapon",
  KeyI: "relic", KeyE: "relic",
  KeyO: "awaken", KeyR: "awaken",
  KeyL: "dodge", KeyV: "dodge",
  KeyG: "grab",
  KeyF: "interact",
  Digit1: "use_hp", Digit2: "use_mp",
};

// Authentic DNF PC keyboard layout: Arrow keys move, X attack, C jump, Space backstep,
// A S D F G H & Q W E R T Y cast all 6 skills directly!
const ACTION_MAP_DNF = {
  KeyX: "attack", KeyJ: "attack",
  KeyC: "jump",
  Space: "dodge", KeyV: "dodge", KeyL: "dodge",
  KeyA: "launcher", KeyQ: "launcher",
  KeyS: "talent", KeyW: "talent",
  KeyD: "weapon", KeyE: "weapon",
  KeyF: "weapon2", KeyR: "weapon2",
  KeyG: "relic", KeyT: "relic",
  KeyH: "awaken", KeyY: "awaken",
  KeyZ: "grab",
  Enter: "interact",
  Digit1: "use_hp", Digit2: "use_mp",
};

function actionForCode(code) {
  if (settings.keyScheme === "dnf") {
    if (code === "KeyF" && game.mode === "play" && (nearAnvil() || nearSeria() || nearNorton())) return "interact";
    return ACTION_MAP_DNF[code] || null;
  }
  return ACTION_MAP_WASD[code] || null;
}

export const BUFFER_WINDOW = {
  attack: 0.14,
  jump: 0.16,
  interact: 0.16,
  use_hp: 0.20,
  use_mp: 0.20,
  dodge: 0.22,
  grab: 0.26,
  launcher: 0.26,
  talent: 0.28,
  weapon: 0.28,
  weapon2: 0.28,
  relic: 0.28,
  awaken: 0.30,
};

export function queueAction(act) {
  buffer[act] = BUFFER_WINDOW[act] ?? 0.14;
}

window.addEventListener("keydown", (e) => {
  if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
    e.preventDefault();
  }
  sfx.unlock();
  if (e.code === "KeyM" && !e.repeat) {
    sfx.muted = !sfx.muted;
    updateMuteBtn();
    return;
  }
  if (e.code === "KeyN" && !e.repeat) {
    bgm.toggleMute();
    updateBgmBtn();
    return;
  }
  if (game.mode === "menu") {
    e.preventDefault();
    if (!e.repeat || e.code.startsWith("Arrow")) handleMenuKey(e.code);
    return;
  }
  if (game.mode === "revive" && !e.repeat) {
    if (e.code === "Escape") { startRun(); return; }
    if (e.code === "Enter" || e.code === "Space" || e.code === "KeyJ") { continueFromOverlay(); return; }
    return;
  }
  if ((e.code === "KeyB" || e.code === "Tab") && game.mode === "play") {
    e.preventDefault();
    if (!e.repeat) openMenu(false);
    return;
  }
  if (e.code === "KeyP" || e.code === "Escape") {
    if (!e.repeat && (game.mode === "play" || game.mode === "pause")) {
      game.mode = game.mode === "play" ? "pause" : "play";
    }
    return;
  }
  if (game.mode === "title" && !e.repeat) {
    const idx = CLASS_ORDER.indexOf(currentClassId());
    if (e.code === "ArrowLeft" || e.code === "KeyA") {
      selectClass(CLASS_ORDER[(idx - 1 + CLASS_ORDER.length) % CLASS_ORDER.length]);
      sfx.coin();
      return;
    }
    if (e.code === "ArrowRight" || e.code === "KeyD") {
      selectClass(CLASS_ORDER[(idx + 1) % CLASS_ORDER.length]);
      sfx.coin();
      return;
    }
    if (e.code === "Digit1" || e.code === "Digit2" || e.code === "Digit3" || e.code === "Digit4") {
      const pick = CLASS_ORDER[Number(e.code.slice(-1)) - 1];
      if (pick) { selectClass(pick); sfx.coin(); }
      return;
    }
    if (e.code === "Enter" || e.code === "Space" || e.code === "KeyJ") {
      continueFromOverlay();
      return;
    }
  }
  if (game.mode === "victory" && !e.repeat) {
    if (e.code === "Digit1" || e.code === "Digit2" || e.code === "Digit3" || e.code === "Digit4") {
      flipVictoryCard(Number(e.code.slice(-1)) - 1);
      return;
    }
  }
  if (e.code === "Enter" && !e.repeat) {
    if (isOverlay()) { continueFromOverlay(); return; }
  }

  if (!e.repeat) {
    const now = performance.now() / 1000;
    const isDnf = settings.keyScheme === "dnf";
    const rightKey = e.code === "ArrowRight" || (!isDnf && e.code === "KeyD");
    const leftKey = e.code === "ArrowLeft" || (!isDnf && e.code === "KeyA");
    if (rightKey) {
      if (lastDirTap.dir === 1 && now - lastDirTap.time < 0.26) held.dashTap = true;
      lastDirTap = { dir: 1, time: now };
    } else if (leftKey) {
      if (lastDirTap.dir === -1 && now - lastDirTap.time < 0.26) held.dashTap = true;
      lastDirTap = { dir: -1, time: now };
    }
    const act = actionForCode(e.code);
    if (act) queueAction(act);
  }
  keys[e.code] = true;
});

window.addEventListener("keyup", (e) => {
  keys[e.code] = false;
  const isDnf = settings.keyScheme === "dnf";
  const anyHoriz = keys.ArrowLeft || keys.ArrowRight || (!isDnf && (keys.KeyA || keys.KeyD));
  if (!anyHoriz) held.dashTap = false;
});

export function releaseInput() {
  for (const k in keys) keys[k] = false;
  for (const k in buffer) buffer[k] = 0;
  held.dashTap = false;
  held.attack = false;
}
window.addEventListener("blur", releaseInput);

canvas.addEventListener("mousedown", (e) => {
  sfx.unlock();
  handleCanvasTap(e?.clientX, e?.clientY);
});

canvas.addEventListener("touchstart", (e) => {
  e.preventDefault();
  sfx.unlock();
  enableTouchUI();
  const t = e.changedTouches?.[0];
  handleCanvasTap(t?.clientX, t?.clientY);
}, { passive: false });

function enableTouchUI() {
  if (!document.body.classList.contains("touch-on")) {
    document.body.classList.add("touch-on");
  }
}

if (("ontouchstart" in window) || navigator.maxTouchPoints > 0 || window.matchMedia("(pointer: coarse)").matches) {
  enableTouchUI();
}
window.addEventListener("touchstart", () => { sfx.unlock(); enableTouchUI(); }, { passive: true, once: true });

const joyZone = document.getElementById("joy-zone");
const joyBase = document.getElementById("joy-base");
const joyKnob = document.getElementById("joy-knob");
const JOY_MAX = 44;
const joyAnchor = { active: false, cx: 0, cy: 0 };

// Pure analog joystick vector solver (deadzone + radial clamp + sprint ring threshold)
export function computeJoystickVector(dx, dy, maxDist = JOY_MAX) {
  const dist = Math.hypot(dx, dy);
  const clamped = Math.min(maxDist, dist);
  const ang = Math.atan2(dy, dx);
  const kx = dist > 0 ? Math.cos(ang) * clamped : 0;
  const ky = dist > 0 ? Math.sin(ang) * clamped : 0;
  if (dist < 7) {
    return { ix: 0, iz: 0, sprint: false, kx, ky };
  }
  const mag = Math.min(1, (dist - 7) / Math.max(1, maxDist - 7));
  const ax = (dx / dist) * mag;
  const az = (dy / dist) * mag;
  return {
    ix: Math.abs(ax) < 0.08 ? 0 : ax,
    iz: Math.abs(az) < 0.08 ? 0 : az,
    sprint: dist >= maxDist * 0.78,
    kx,
    ky,
  };
}

// Dynamic nipplejs-style floating anchor: snaps joystick base to finger touchdown inside #joy-zone
function anchorJoyAt(clientX, clientY) {
  const zRect = joyZone?.getBoundingClientRect?.();
  const bRect = joyBase?.getBoundingClientRect?.();
  if (!zRect || !bRect || zRect.width <= 0 || zRect.height <= 0) {
    joyAnchor.active = false;
    return;
  }
  const restCx = bRect.left + bRect.width / 2;
  const restCy = bRect.top + bRect.height / 2;
  // Clamp floating anchor inside #joy-zone with comfortable margin so thumb stays on-screen
  const pad = Math.min(58, Math.min(zRect.width, zRect.height) * 0.34);
  const clampedX = Math.max(zRect.left + pad, Math.min(zRect.right - pad, clientX));
  const clampedY = Math.max(zRect.top + pad, Math.min(zRect.bottom - pad, clientY));
  joyAnchor.active = true;
  joyAnchor.cx = clampedX;
  joyAnchor.cy = clampedY;
  const rawOffX = clampedX - restCx;
  const rawOffY = clampedY - restCy;
  const offX = isRotatedLandscape() ? rawOffY : rawOffX;
  const offY = isRotatedLandscape() ? -rawOffX : rawOffY;
  if (joyBase?.style) {
    joyBase.style.transform = `translate(${offX.toFixed(1)}px, ${offY.toFixed(1)}px)`;
    joyBase.classList.add("floating");
  }
}

function updateJoyFromPoint(clientX, clientY) {
  let cx, cy;
  if (joyAnchor.active) {
    cx = joyAnchor.cx;
    cy = joyAnchor.cy;
  } else {
    const rect = joyBase.getBoundingClientRect();
    cx = rect.left + rect.width / 2;
    cy = rect.top + rect.height / 2;
  }
  const rawDx = clientX - cx;
  const rawDy = clientY - cy;
  const dx = isRotatedLandscape() ? rawDy : rawDx;
  const dy = isRotatedLandscape() ? -rawDx : rawDy;
  const vec = computeJoystickVector(dx, dy, JOY_MAX);
  joyKnob.style.transform = `translate(${vec.kx.toFixed(1)}px, ${vec.ky.toFixed(1)}px)`;
  touchStick.ix = vec.ix;
  touchStick.iz = vec.iz;
  touchStick.sprint = vec.sprint;
  joyBase.classList.toggle("sprint", touchStick.sprint);
}

export function resetJoy() {
  touchStick.active = false;
  touchStick.id = null;
  touchStick.ix = 0; touchStick.iz = 0; touchStick.sprint = false;
  joyAnchor.active = false;
  joyKnob.style.transform = "translate(0px, 0px)";
  if (joyBase?.style) joyBase.style.transform = "";
  joyBase.classList.remove("sprint");
  joyBase.classList.remove("floating");
}

joyZone.addEventListener("touchstart", (e) => {
  e.preventDefault();
  sfx.unlock();
  if (touchStick.active) return;
  const t = e.changedTouches[0];
  touchStick.active = true;
  touchStick.id = t.identifier;
  anchorJoyAt(t.clientX, t.clientY);
  updateJoyFromPoint(t.clientX, t.clientY);
}, { passive: false });

joyZone.addEventListener("touchmove", (e) => {
  e.preventDefault();
  if (!touchStick.active) return;
  for (const t of e.changedTouches) {
    if (t.identifier === touchStick.id) { updateJoyFromPoint(t.clientX, t.clientY); break; }
  }
}, { passive: false });

const endJoy = (e) => {
  for (const t of e.changedTouches) {
    if (t.identifier === touchStick.id) { resetJoy(); break; }
  }
};
joyZone.addEventListener("touchend", endJoy, { passive: false });
joyZone.addEventListener("touchcancel", endJoy, { passive: false });

let joyMouseDown = false;
joyZone.addEventListener("mousedown", (e) => {
  sfx.unlock(); joyMouseDown = true; touchStick.active = true;
  anchorJoyAt(e.clientX, e.clientY);
  updateJoyFromPoint(e.clientX, e.clientY);
});
window.addEventListener("mousemove", (e) => { if (joyMouseDown) updateJoyFromPoint(e.clientX, e.clientY); });
window.addEventListener("mouseup", () => { if (joyMouseDown) { joyMouseDown = false; resetJoy(); } });

document.querySelectorAll("#touch-ui .tbtn").forEach((btn) => {
  const act = btn.dataset.act;
  const press = (e) => {
    e.preventDefault();
    sfx.unlock();
    if (isOverlay()) { continueFromOverlay(); return; }
    btn.classList.add("active");
    queueAction(act);
    if (act === "attack") held.attack = true;
  };
  const release = (e) => {
    e.preventDefault();
    btn.classList.remove("active");
    if (act === "attack") held.attack = false;
  };
  btn.addEventListener("touchstart", press, { passive: false });
  btn.addEventListener("touchend", release, { passive: false });
  btn.addEventListener("touchcancel", release, { passive: false });
  btn.addEventListener("mousedown", press);
  btn.addEventListener("mouseup", release);
  btn.addEventListener("mouseleave", release);
});

const touchCache = { inPlay: null, atk: null, hpTxt: null, hpOff: null, mpTxt: null, mpOff: null, dodgeCd: null, slots: {} };

export function syncTouchUI() {
  const inPlay = game.mode === "play";
  if (touchCache.inPlay !== inPlay) {
    touchCache.inPlay = inPlay;
    document.body.classList.toggle("in-play", inPlay);
  }
  if (!game.hero || !document.body.classList.contains("touch-on")) return;
  const h = game.hero;
  const atkIcon = CLASSES[h.classId]?.atkIcon || "斩";
  if (touchCache.atk !== atkIcon) {
    touchCache.atk = atkIcon;
    const atkBtn = document.getElementById("tb-atk");
    const lbl = atkBtn?.querySelector(".tbtn-lbl");
    if (lbl) lbl.textContent = atkIcon;
    else if (atkBtn) atkBtn.textContent = atkIcon;
  }
  const hpTxt = `红瓶x${h.hpPots}`, hpOff = h.hpPots <= 0;
  if (touchCache.hpTxt !== hpTxt || touchCache.hpOff !== hpOff) {
    const el = document.getElementById("tb-hp");
    if (el) {
      if (touchCache.hpTxt !== hpTxt) el.textContent = hpTxt;
      if (touchCache.hpOff !== hpOff) el.classList.toggle("disabled", hpOff);
    }
    touchCache.hpTxt = hpTxt; touchCache.hpOff = hpOff;
  }
  const mpTxt = `蓝瓶x${h.mpPots}`, mpOff = h.mpPots <= 0;
  if (touchCache.mpTxt !== mpTxt || touchCache.mpOff !== mpOff) {
    const el = document.getElementById("tb-mp");
    if (el) {
      if (touchCache.mpTxt !== mpTxt) el.textContent = mpTxt;
      if (touchCache.mpOff !== mpOff) el.classList.toggle("disabled", mpOff);
    }
    touchCache.mpTxt = mpTxt; touchCache.mpOff = mpOff;
  }
  const dOff = h.dodgeCd > 0;
  if (touchCache.dodgeCd !== dOff) {
    touchCache.dodgeCd = dOff;
    document.getElementById("tb-dodge")?.classList.toggle("disabled", dOff);
  }
  const atkKey = `atk_${h.classId}`;
  if (touchCache.atkKey !== atkKey) {
    touchCache.atkKey = atkKey;
    const atkEl = document.getElementById("tb-atk");
    const css = skillIconCss(atkKey, h.classId, "attack");
    if (atkEl && css) {
      atkEl.classList.add("has-art");
      atkEl.style.cssText = css;
    }
  }
  for (const slot in h.slots) {
    const id = h.slots[slot];
    if (!id || !SKILLS[id]) continue;
    // Highlight follow-up combo skill (talent / weapon2) with a golden ring when linked!
    const linked = (slot === "talent" && h.links.launcher > 0) || (slot === "weapon2" && h.links.weapon > 0);
    const linkLeft = slot === "talent" ? h.links.launcher : h.links.weapon;
    const shadow = linked ? `0 0 0 ${(2 + 5 * linkLeft / LINK_WINDOW).toFixed(1)}px #ffd347` : "";
    const cd = h.cds[id];
    const maxCd = Math.max(0.01, skillCooldown(h, slot));
    const onCd = cd > 0;
    const cdDeg = onCd ? Math.round((cd / maxCd) * 360) : 0;
    const disabled = !onCd && h.mp < skillCost(h, id);
    const short = SKILLS[id].short;
    const cdTxt = onCd ? (cd >= 100 ? `${cd}` : cd.toFixed(1)) : "";
    const prev = touchCache.slots[slot];
    if (prev && prev.id === id && prev.short === short && prev.onCd === onCd && prev.disabled === disabled && prev.cdTxt === cdTxt && prev.shadow === shadow && prev.cdDeg === cdDeg) continue;
    const el = document.getElementById("tb-" + slot);
    if (!el) continue;
    if (!prev || prev.id !== id) {
      const css = skillIconCss(id, h.classId, slot);
      if (css) {
        el.classList.add("has-art");
        el.style.cssText = css;
      }
    }
    if (!prev || prev.shadow !== shadow) el.style.boxShadow = shadow;
    if (!prev || prev.short !== short) {
      const lbl = el.querySelector(".tbtn-lbl");
      if (lbl) lbl.textContent = short;
      else if (el.firstChild) el.firstChild.nodeValue = short;
    }
    if (!prev || prev.onCd !== onCd) el.classList.toggle("on-cd", onCd);
    if (!prev || prev.disabled !== disabled) el.classList.toggle("disabled", disabled);
    if (onCd) {
      const span = el.querySelector(".cd-txt");
      if (span) {
        if (!prev || prev.cdTxt !== cdTxt) span.textContent = cdTxt;
        if (!prev || prev.cdDeg !== cdDeg) span.style.background = `conic-gradient(rgba(8,5,16,0.82) ${cdDeg}deg, rgba(8,5,16,0.22) ${cdDeg}deg)`;
      }
    }
    touchCache.slots[slot] = { id, short, onCd, disabled, cdTxt, shadow, cdDeg };
  }
}

export function consumeBuffer(act) {
  if (buffer[act] > 0) { buffer[act] = 0; return true; }
  return false;
}

export function tickBuffers(dt) {
  for (const k in buffer) {
    if (buffer[k] > 0) buffer[k] = Math.max(0, buffer[k] - dt);
  }
}

export function updateMuteBtn() {
  voice.muted = sfx.muted;
  const icon = sfx.muted ? "🔇" : "🔊";
  const lbl = sfx.muted ? " 静音" : " 音效";
  const btn = document.getElementById("btn-mute");
  if (btn) btn.innerHTML = `${icon}<span class="btn-lbl">${lbl}</span>`;
  const fsBtn = document.getElementById("fs-mute");
  if (fsBtn) fsBtn.textContent = icon;
}

export function updateBgmBtn() {
  const icon = bgm.muted ? "🔕" : "🎵";
  const lbl = bgm.muted ? " 关乐" : " 音乐";
  const btn = document.getElementById("btn-bgm");
  if (btn) btn.innerHTML = `${icon}<span class="btn-lbl">${lbl}</span>`;
  const fsBtn = document.getElementById("fs-bgm");
  if (fsBtn) fsBtn.textContent = icon;
}
