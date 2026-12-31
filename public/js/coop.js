// Serverless P2P Co-op Module (Trystero WebRTC P2P + BroadcastChannel local-tab fallback).
// Zero startup cost for solo play: only connects when player creates or joins a 4-char room code.
// Syncs partner position, class frame, HP bar, and cooperative enemy damage across peers in the same room.

import { CLASSES } from "./data/classes.js";
import { ROOMS } from "./data/rooms.js";
import { addCallout, addPopup, burstParticles, registerCombo } from "./fx.js";
import { game } from "./state.js";

const APP_ID = "dnf-pure-arcade-p2p-v1";
const SYNC_INTERVAL = 0.05; // 20Hz lightweight state packets
const PEER_TIMEOUT = 6.5;

const coop = {
  active: false,
  roomCode: "",
  transport: "idle", // "idle" | "trystero" | "local"
  selfId: `p_${Math.floor(Math.random() * 1e9).toString(36)}`,
  peers: new Map(), // peerId -> { id, name, classId, roomKey, x, z, h, tx, tz, th, facing, frame, hp, maxHp, lastSeen }
  sendTimer: 0,
  bc: null,
  room: null,
  sendState: null,
  sendHit: null,
  statusMsg: "",
};

export function generateRoomCode(seed = null) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  let v = seed !== null ? Math.abs(Math.floor(Number(seed) || 1)) : null;
  for (let i = 0; i < 4; i++) {
    if (v !== null) {
      v = (v * 1103515245 + 12345) & 0x7fffffff;
      code += chars[v % chars.length];
    } else {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
  }
  return code;
}

export function normalizeRoomCode(raw) {
  return String(raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
}

function syncRemoteArray() {
  game.remoteHeroes = [...coop.peers.values()];
}

export function applyRemoteHeroState(peerId, data) {
  if (!peerId || peerId === coop.selfId || !data || typeof data !== "object") return false;
  const now = game.time || 0;
  let peer = coop.peers.get(peerId);
  const isNew = !peer;
  if (!peer) {
    peer = {
      id: peerId,
      name: String(data.name || "队友").slice(0, 12),
      classId: CLASSES[data.classId] ? data.classId : "swordsman",
      roomKey: String(data.roomKey || "camp"),
      x: Number.isFinite(data.x) ? data.x : 120,
      z: Number.isFinite(data.z) ? data.z : 210,
      h: Number.isFinite(data.h) ? data.h : 0,
      tx: Number.isFinite(data.x) ? data.x : 120,
      tz: Number.isFinite(data.z) ? data.z : 210,
      th: Number.isFinite(data.h) ? data.h : 0,
      facing: data.facing < 0 ? -1 : 1,
      frame: String(data.frame || "idle0"),
      hp: Number.isFinite(data.hp) ? data.hp : 100,
      maxHp: Number.isFinite(data.maxHp) ? Math.max(1, data.maxHp) : 100,
      lastSeen: now,
    };
    coop.peers.set(peerId, peer);
    addCallout("PARTY JOIN!", `${peer.name} 加入联机房间 ${coop.roomCode}`, "#58d5ff");
  } else {
    peer.name = String(data.name || peer.name).slice(0, 12);
    if (CLASSES[data.classId]) peer.classId = data.classId;
    if (data.roomKey) peer.roomKey = String(data.roomKey);
    if (Number.isFinite(data.x)) peer.tx = data.x;
    if (Number.isFinite(data.z)) peer.tz = data.z;
    if (Number.isFinite(data.h)) peer.th = data.h;
    peer.facing = data.facing < 0 ? -1 : 1;
    if (data.frame) peer.frame = String(data.frame);
    if (Number.isFinite(data.hp)) peer.hp = data.hp;
    if (Number.isFinite(data.maxHp)) peer.maxHp = Math.max(1, data.maxHp);
    peer.lastSeen = now;
  }
  syncRemoteArray();
  return isNew;
}

export function applyRemoteHit(data) {
  if (!data || !game.hero || game.mode !== "play") return false;
  const room = ROOMS[game.roomIdx];
  if (!room || data.roomKey !== room.key) return false;
  const dmg = Math.max(1, Math.min(99999, Math.round(Number(data.dmg) || 0)));
  if (!dmg) return false;

  // Apply cooperative damage to the closest living enemy near the relayed impact point
  let best = null;
  let bestD = Infinity;
  for (const e of game.enemies) {
    if (e.hp <= 0) continue;
    const d = Math.hypot((e.x || 0) - (data.x || 0), ((e.z || 0) - (data.z || 0)) * 1.4);
    if (d < bestD && d < 120) {
      bestD = d;
      best = e;
    }
  }
  if (!best) return false;
  best.hp = Math.max(1, best.hp - Math.round(dmg * 0.65)); // keep local finisher clean, still chunk HP visibly
  best.flash = 0.06;
  best.shakeT = 0.12;
  registerCombo(1);
  addPopup(best.x, best.z - (best.h || 0) - 44, `队友 ${dmg}`, data.color || "#58d5ff", 0.92);
  burstParticles(best.x, best.z, (best.h || 0) + 24, 6, data.color || "#58d5ff", 105);
  return true;
}

export function removeRemotePeer(peerId) {
  if (!coop.peers.has(peerId)) return;
  const p = coop.peers.get(peerId);
  coop.peers.delete(peerId);
  syncRemoteArray();
  addCallout("PARTY LEFT", `${p?.name || "队友"} 离开了房间`, "#9a91ad");
}

export function serializeLocalHero(frame = "idle0") {
  const h = game.hero;
  const r = ROOMS[game.roomIdx];
  if (!h || !r) return null;
  const clsName = CLASSES[h.classId]?.name || "冒险家";
  return {
    id: coop.selfId,
    name: clsName,
    classId: h.classId,
    roomKey: r.key,
    x: Math.round(h.x * 10) / 10,
    z: Math.round(h.z * 10) / 10,
    h: Math.round(h.h * 10) / 10,
    facing: h.facing,
    frame,
    hp: Math.round(h.hp),
    maxHp: Math.round(h.maxHp),
  };
}

export async function joinCoopRoom(rawCode) {
  const code = normalizeRoomCode(rawCode) || generateRoomCode();
  leaveCoopRoom();
  coop.active = true;
  coop.roomCode = code;
  coop.transport = "local";
  coop.statusMsg = `已连接房间 ${code}（本地/局域网通道就绪，正在连接 P2P 网络…）`;

  // 1. Always open BroadcastChannel for instant local multi-tab testing/LAN play
  if (typeof BroadcastChannel === "function") {
    try {
      const bc = new BroadcastChannel(`${APP_ID}:${code}`);
      bc.onmessage = (ev) => {
        const msg = ev?.data;
        if (!msg || msg.from === coop.selfId) return;
        if (msg.type === "state") applyRemoteHeroState(msg.from, msg.payload);
        else if (msg.type === "hit") applyRemoteHit(msg.payload);
        else if (msg.type === "leave") removeRemotePeer(msg.from);
      };
      coop.bc = bc;
    } catch {}
  }

  // 2. Attempt serverless WebRTC P2P via Trystero (dynamically loaded only over HTTP/HTTPS)
  if (typeof location !== "undefined" && location?.protocol?.startsWith("http")) {
    try {
      const mod = await import("https://esm.sh/trystero@0.20.1/torrent");
      if (!coop.active || coop.roomCode !== code) return getCoopStatus();
      const room = mod.joinRoom({ appId: APP_ID }, code);
      const [sendState, getState] = room.makeAction("state");
      const [sendHit, getHit] = room.makeAction("hit");
      getState((payload, peerId) => applyRemoteHeroState(peerId, payload));
      getHit((payload) => applyRemoteHit(payload));
      room.onPeerLeave((peerId) => removeRemotePeer(peerId));
      coop.room = room;
      coop.sendState = sendState;
      coop.sendHit = sendHit;
      coop.transport = "trystero";
      coop.statusMsg = `P2P 联机已就绪 · 房间号 ${code}（发给朋友即可直接组队）`;
    } catch {
      if (coop.active && coop.roomCode === code) {
        coop.statusMsg = `房间 ${code} 已开启（同浏览器多标签即时联机模式）`;
      }
    }
  } else {
    coop.statusMsg = `房间 ${code} 已就绪`;
  }

  return getCoopStatus();
}

export function createCoopRoom(seed = null) {
  return joinCoopRoom(generateRoomCode(seed));
}

export function leaveCoopRoom() {
  if (coop.bc) {
    try { coop.bc.postMessage({ type: "leave", from: coop.selfId }); coop.bc.close(); } catch {}
    coop.bc = null;
  }
  if (coop.room) {
    try { coop.room.leave(); } catch {}
    coop.room = null;
  }
  coop.sendState = null;
  coop.sendHit = null;
  coop.active = false;
  coop.roomCode = "";
  coop.transport = "idle";
  coop.statusMsg = "";
  coop.peers.clear();
  syncRemoteArray();
}

export function broadcastCoopHit(enemy, dmg, color = "#58d5ff") {
  if (!coop.active || !enemy) return;
  const room = ROOMS[game.roomIdx];
  if (!room) return;
  const payload = {
    roomKey: room.key,
    dmg: Math.round(dmg),
    x: Math.round(enemy.x),
    z: Math.round(enemy.z),
    color,
  };
  if (coop.sendHit) {
    try { coop.sendHit(payload); } catch {}
  }
  if (coop.bc) {
    try { coop.bc.postMessage({ type: "hit", from: coop.selfId, payload }); } catch {}
  }
}

export function tickCoop(dt, frameName = "idle0") {
  if (!coop.active) return;
  const now = game.time || 0;
  // Smoothly interpolate remote partners & expire disconnected peers
  let changed = false;
  const lerp = Math.min(1, dt * 14);
  for (const [id, p] of coop.peers) {
    if (now - p.lastSeen > PEER_TIMEOUT) {
      coop.peers.delete(id);
      changed = true;
      continue;
    }
    p.x += (p.tx - p.x) * lerp;
    p.z += (p.tz - p.z) * lerp;
    p.h += (p.th - p.h) * lerp;
  }
  if (changed) syncRemoteArray();

  coop.sendTimer += dt;
  if (coop.sendTimer >= SYNC_INTERVAL) {
    coop.sendTimer = 0;
    const snap = serializeLocalHero(frameName);
    if (!snap) return;
    if (coop.sendState) {
      try { coop.sendState(snap); } catch {}
    }
    if (coop.bc) {
      try { coop.bc.postMessage({ type: "state", from: coop.selfId, payload: snap }); } catch {}
    }
  }
}

export function getCoopStatus() {
  return {
    active: coop.active,
    roomCode: coop.roomCode,
    transport: coop.transport,
    peerCount: coop.peers.size,
    statusMsg: coop.statusMsg,
  };
}
