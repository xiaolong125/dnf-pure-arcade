import { loadAllAssets } from "./assets.js";
import { sfx } from "./audio.js";
import { bgm } from "./bgm.js";
import { H, STEP, W } from "./config.js";
import { joinCoopRoom, tickCoop } from "./coop.js";
import { DIFFICULTIES, currentDifficulty } from "./data/difficulty.js";
import { ROOMS } from "./data/rooms.js";
import { applyLoadout } from "./equipment.js";
import { buffer, resetJoy, syncTouchUI, updateBgmBtn, updateMuteBtn } from "./input.js";
import { closeMenu, openMenu, toggleMenu } from "./menu.js";
import { heroFrame, render } from "./render.js";
import { currentClassId, loadSave, writeSave } from "./save.js";
import { syncScreen } from "./screen.js";
import { game } from "./state.js";
import { createHero, loadRoom, nearAnvil, nearNorton, nearSeria, openCharacterSelect, startRun, tick } from "./world.js";

let lastTs = 0, acc = 0;

function syncBgm() {
  if (game.mode === "title") {
    bgm.setTrack("title", 1);
    bgm.setDuck(1);
  } else if (game.mode === "victory") {
    bgm.setTrack("victory", 1);
    bgm.setDuck(1);
  } else if (game.mode === "gameover") {
    bgm.setTrack(null, 1);
  } else if (game.mode === "play" || game.mode === "menu" || game.mode === "pause" || game.mode === "revive") {
    const r = ROOMS[game.roomIdx] || ROOMS[0];
    if (r.safe) {
      bgm.setTrack("camp", 1);
    } else if (r.boss || (r.tower && (game.tower?.floor || 0) % 5 === 0)) {
      const boss = game.enemies.find((e) => (e.type === "boss" || e.type === "frost_boss") && e.hp > 0);
      bgm.setTrack(r.area === 2 || boss?.type === "frost_boss" ? "frost_boss" : "boss", boss?.enraged ? 1.1 : 1);
    } else {
      bgm.setTrack(r.area === 2 ? "frost_dungeon" : "dungeon", 1);
    }
    bgm.setDuck(game.mode === "play" ? 1 : 0.42);
  }
  bgm.update();
}

function loop(ts) {
  if (!lastTs) lastTs = ts;
  let dt = Math.min(0.05, (ts - lastTs) / 1000);
  if (Math.abs(dt - STEP) < 0.0025) dt = STEP;
  lastTs = ts;
  acc += dt;
  while (acc >= STEP) {
    tick(STEP);
    tickCoop(STEP, game.hero ? heroFrame(game.hero) : "idle0");
    acc -= STEP;
  }
  syncBgm();
  render();
  syncTouchUI();
  const atAnvil = game.mode === "play" && nearAnvil();
  const atSeria = game.mode === "play" && nearSeria() && !atAnvil;
  const atNorton = game.mode === "play" && nearNorton() && !atAnvil && !atSeria;
  interactBtn.hidden = !(atAnvil || atSeria || atNorton);
  if (atSeria) interactBtn.innerHTML = "<kbd>F</kbd> 赛丽亚 · 商店 / 任务";
  else if (atNorton) interactBtn.innerHTML = "<kbd>F</kbd> 诺顿 · 装备分解机";
  else if (atAnvil) interactBtn.innerHTML = "<kbd>F</kbd> 凯丽 · 武器强化台";
  if (diffPillEl && game.progress) {
    const d = currentDifficulty(game.progress);
    const label = `难度: ${d.name}`;
    if (diffPillEl.textContent !== label) {
      diffPillEl.textContent = label;
      diffPillEl.style.color = d.color;
      diffPillEl.style.borderColor = d.color;
    }
  }
  requestAnimationFrame(loop);
}

let fsMode = false;
let usedNativeFs = false;

function syncLandscapeRotation() {
  const vw = window.innerWidth || document.documentElement?.clientWidth || 0;
  const vh = window.innerHeight || document.documentElement?.clientHeight || 0;
  const isTouch = ("ontouchstart" in window) || (navigator.maxTouchPoints > 0) || !!window.matchMedia?.("(pointer: coarse)")?.matches;
  const needRotate = fsMode && vh > vw && vw > 0 && (isTouch || vw <= 900);
  document.body.classList.toggle("rotated-landscape", needRotate);
  const canvasEl = document.getElementById("game");
  if (fsMode && canvasEl && vw > 0 && vh > 0) {
    const availW = needRotate ? vh : vw;
    const availH = needRotate ? vw : vh;
    const scale = Math.min(availW / W, availH / H);
    canvasEl.style.width = `${Math.floor(W * scale)}px`;
    canvasEl.style.height = `${Math.floor(H * scale)}px`;
  } else if (canvasEl) {
    canvasEl.style.width = "";
    canvasEl.style.height = "";
  }
  syncScreen();
  resetJoy();
}

function enterLandscapeFullscreen() {
  fsMode = true;
  usedNativeFs = false;
  document.body.classList.add("fs-mode");
  syncLandscapeRotation();
  const rootEl = document.documentElement;
  const reqFs = rootEl?.requestFullscreen || rootEl?.webkitRequestFullscreen;
  if (reqFs) {
    try {
      Promise.resolve(reqFs.call(rootEl))
        .then(() => {
          usedNativeFs = !!(document.fullscreenElement || document.webkitFullscreenElement);
          try {
            Promise.resolve(window.screen?.orientation?.lock?.("landscape"))
              .catch(() => {})
              .finally(() => { if (fsMode) syncLandscapeRotation(); });
          } catch {}
        })
        .catch(() => { usedNativeFs = false; })
        .finally(() => { if (fsMode) syncLandscapeRotation(); });
    } catch {
      usedNativeFs = false;
    }
  } else {
    try {
      Promise.resolve(window.screen?.orientation?.lock?.("landscape"))
        .catch(() => {})
        .finally(() => { if (fsMode) syncLandscapeRotation(); });
    } catch {}
  }
}

async function exitLandscapeFullscreen() {
  fsMode = false;
  usedNativeFs = false;
  document.body.classList.remove("fs-mode");
  document.body.classList.remove("rotated-landscape");
  const canvasEl = document.getElementById("game");
  if (canvasEl) { canvasEl.style.width = ""; canvasEl.style.height = ""; }
  syncScreen();
  try { window.screen?.orientation?.unlock?.(); } catch {}
  if (document.fullscreenElement || document.webkitFullscreenElement) {
    try { await (document.exitFullscreen || document.webkitExitFullscreen)?.call(document); } catch {}
  }
  resetJoy();
}

function toggleLandscapeFullscreen(e) {
  sfx.unlock();
  e?.currentTarget?.blur?.();
  if (fsMode) exitLandscapeFullscreen();
  else enterLandscapeFullscreen();
}

const bindBtn = (id, fn) => {
  const el = document.getElementById(id);
  if (el) el.onclick = (e) => { e?.currentTarget?.blur?.(); fn(e); };
};

const doToggleTouch = () => { sfx.unlock(); document.body.classList.toggle("touch-on"); };
const doToggleBgm = () => { sfx.unlock(); bgm.toggleMute(); updateBgmBtn(); };
const doToggleMute = () => { sfx.unlock(); sfx.muted = !sfx.muted; updateMuteBtn(); };
const doToggleEquip = () => { sfx.unlock(); toggleMenu(); };
const doOpenShopOrQuest = () => {
  sfx.unlock();
  if (game.mode === "menu") closeMenu();
  else if (game.mode === "play") openMenu(!!ROOMS[game.roomIdx]?.safe, ROOMS[game.roomIdx]?.safe ? "shop" : "quests");
};
const doOpenDungeonMap = () => {
  sfx.unlock();
  if (game.mode === "menu") closeMenu();
  else if (game.mode === "play") openMenu(true, "dungeon");
};
const doOpenDifficulty = () => {
  sfx.unlock();
  if (game.mode === "play") openMenu(true, "dungeon");
};
const helpModal = document.getElementById("help-modal");
const doToggleHelp = () => {
  if (!helpModal) return;
  helpModal.hidden = !helpModal.hidden;
};
const doRestart = () => { sfx.unlock(); if (game.mode === "title") return; closeMenu(); startRun(); };
const doSelectHero = () => { sfx.unlock(); writeSave(); closeMenu(); openCharacterSelect(); };

bindBtn("btn-touch", doToggleTouch);
bindBtn("fs-touch", doToggleTouch);
bindBtn("btn-bgm", doToggleBgm);
bindBtn("fs-bgm", doToggleBgm);
bindBtn("btn-mute", doToggleMute);
bindBtn("fs-mute", doToggleMute);
updateBgmBtn();
updateMuteBtn();
bindBtn("btn-equip", doToggleEquip);
bindBtn("fs-equip", doToggleEquip);
bindBtn("btn-dungeon", doOpenDungeonMap);
bindBtn("fs-dungeon", doOpenDungeonMap);
bindBtn("btn-shop", doOpenShopOrQuest);
bindBtn("fs-shop", doOpenShopOrQuest);
const diffPillEl = document.getElementById("btn-diff");
bindBtn("btn-diff", doOpenDifficulty);
bindBtn("btn-help", doToggleHelp);
bindBtn("help-close", doToggleHelp);
if (helpModal) {
  helpModal.addEventListener("click", (e) => { if (e.target === helpModal) helpModal.hidden = true; });
}
bindBtn("btn-restart", doRestart);
bindBtn("fs-restart", doRestart);
bindBtn("btn-select", doSelectHero);
bindBtn("fs-select", doSelectHero);
bindBtn("btn-full", toggleLandscapeFullscreen);
bindBtn("mobile-land-btn", () => { sfx.unlock(); enterLandscapeFullscreen(); });
bindBtn("fs-exit", () => { sfx.unlock(); exitLandscapeFullscreen(); });

const onFsChange = () => {
  if (fsMode && usedNativeFs && !document.fullscreenElement && !document.webkitFullscreenElement) {
    exitLandscapeFullscreen();
  } else if (fsMode) {
    syncLandscapeRotation();
  }
};
document.addEventListener("fullscreenchange", onFsChange);
document.addEventListener("webkitfullscreenchange", onFsChange);
window.addEventListener("resize", () => { if (fsMode) syncLandscapeRotation(); });
window.addEventListener("orientationchange", () => { if (fsMode) setTimeout(syncLandscapeRotation, 120); });

const interactBtn = document.getElementById("interact");
interactBtn.onclick = () => { buffer.interact = 0.16; interactBtn.blur?.(); };
document.addEventListener("visibilitychange", () => {
  bgm.setHidden(!!document.hidden);
  if (document.hidden) writeSave();
});
window.addEventListener("pagehide", writeSave);

window.addEventListener("error", () => { game.errorCount += 1; });

const URL_PARAMS = new URLSearchParams(globalThis.location?.search || "");
game.debugHitbox = URL_PARAMS.get("hitbox") === "1";

// Register PWA Service Worker for instant cached reload & offline play (HTTP/HTTPS only)
if (typeof location !== "undefined" && location?.protocol?.startsWith("http") && typeof navigator !== "undefined" && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}

// Auto-join P2P co-op room if opened from an invite link (?room=XXXX)
const INVITE_ROOM = URL_PARAMS.get("room");
if (INVITE_ROOM) {
  joinCoopRoom(INVITE_ROOM).catch(() => {});
}

if (URL_PARAMS.get("debug") === "1") {
  window.__GAME_DEBUG__ = {
    getState: () => ({
      mode: game.mode,
      classId: currentClassId(),
      bgmTrack: bgm.trackId,
      bgmSource: bgm.trackSource(bgm.trackId),
      bgmMuted: bgm.muted,
      fsMode,
      rotatedLandscape: document.body.classList.contains("rotated-landscape"),
      roomIdx: game.roomIdx,
      waveIdx: game.waveIdx,
      roomCleared: game.roomCleared,
      score: game.score,
      tokens: game.tokens,
      progress: structuredClone(game.progress),
      combo: game.combo,
      maxCombo: game.maxCombo,
      kills: game.kills,
      errorCount: game.errorCount,
      hero: game.hero ? {
        classId: game.hero.classId,
        x: Math.round(game.hero.x), z: Math.round(game.hero.z), h: Math.round(game.hero.h),
        hp: Math.round(game.hero.hp), mp: Math.round(game.hero.mp),
        slots: game.hero.slots, atk: game.hero.atk, maxHp: game.hero.maxHp,
        state: game.hero.state, facing: game.hero.facing,
      } : null,
      enemies: game.enemies.map(e => ({ id: e.id, type: e.type, x: Math.round(e.x), z: Math.round(e.z), hp: e.hp, state: e.state })),
      propsAlive: game.props.filter(p => p.alive).length,
      pickupsCount: game.pickups.length,
    }),
    jumpRoom: (idx) => { if (game.mode === "play" && ROOMS[idx]) loadRoom(idx); },
    toggleHitbox: (flag) => { game.debugHitbox = flag ?? !game.debugHitbox; },
    grantGold: (n) => { if (game.progress) { game.progress.gold += n; writeSave(); } },
    killAll: () => { for (const e of game.enemies) if (e.hp > 1) e.hp = 1; },
    demoHell: () => {
      game.hellMode = true; game.hellCleared = false;
      loadRoom(2);
      game.enemies = []; game.waveIdx = 99;
      game.hellPillarSpawned = true; game.hellPillarBroken = true; game.hellSquadSpawned = false;
    },
    demoEquipSet: () => {
      if (!game.hero || !game.progress) return;
      for (const id of ["crimson_sword", "blood_grail", "thorn_mail", "desperate_ring"]) {
        if (!game.progress.unlocked.includes(id)) game.progress.unlocked.push(id);
      }
      game.hero.loadout = { weapon: "crimson_sword", relic: "blood_grail", armor: "thorn_mail", ring: "desperate_ring" };
      game.progress.loadout = { ...game.hero.loadout };
      game.progress.sp = { ...(game.progress.sp || {}), skill_mastery: 3, awaken_mastery: 3 };
      applyLoadout(game.hero);
    },
    clearRoom: () => { game.enemies = []; game.waveIdx = 99; },
    triggerBossPhase: (idx, frac) => {
      loadRoom(idx);
      const b = game.enemies.find((e) => e.type === "boss" || e.type === "frost_boss");
      if (b) { b.hp = Math.round(b.maxHp * frac); b.state = "idle"; }
    },
  };
}

bgm.initLocalPack();
loadAllAssets(() => { if (game.mode === "loading") render(); }).then(() => {
  loadSave();
  game.hero = createHero();
  game.mode = "title";
  requestAnimationFrame(loop);
}).catch(err => {
  game.errorCount += 1;
  console.error("Asset load failed:", err);
});
