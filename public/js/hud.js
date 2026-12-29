import { IMG } from "./assets.js";
import { H, W } from "./config.js";
import { CLASSES } from "./data/classes.js";
import { ROOMS } from "./data/rooms.js";
import { SKILLS } from "./data/skills.js";
import { LINK_WINDOW, activeSlot, skillCooldown, skillCost } from "./equipment.js";
import { currentHint } from "./hints.js";
import { expNeeded, level } from "./progress.js";
import { charProgress, currentClassId, hasCharProgress, hasProgress } from "./save.js";
import { ctx, monoFont, uiFont } from "./screen.js";
import { game } from "./state.js";

export const CLASS_ORDER = ["swordsman", "striker", "ranger", "mage"];

export const TITLE_LAYOUT = {
  cards: CLASS_ORDER.map((id, i) => ({ id, x: 7 + i * 118, y: 44, w: 112, h: 152 })),
  startBtn: { x: 118, y: 222, w: 244, h: 28 },
};

export function renderHUD() {
  const h = game.hero;
  const r = ROOMS[game.roomIdx];

  // Top-left Room Info + Gold + Resurrection Tokens
  ctx.fillStyle = "rgba(12, 10, 18, 0.8)";
  ctx.fillRect(6, 6, 148, 30);
  ctx.strokeStyle = "#4c3e68"; ctx.lineWidth = 0.6;
  ctx.strokeRect(6.3, 6.3, 147.4, 29.4);
  ctx.fillStyle = "#f5c249";
  ctx.font = uiFont(8.4, true);
  ctx.fillText(`${r.title} ${r.name.slice(0, 7)}`, 10, 15.6);
  ctx.fillStyle = "#ffd347";
  ctx.font = monoFont(7.2, true);
  ctx.fillText(`金币 ${game.progress.gold}`, 10, 25.2);
  ctx.fillStyle = game.tokens > 0 ? "#9fe8ff" : "#ff6b6b";
  ctx.fillText(`复活币 x${game.tokens}`, 82, 25.2);
  ctx.fillStyle = "#b8aecf";
  ctx.font = monoFont(6.5, false);
  ctx.fillText(`SCORE ${game.score}`, 10, 33.4);

  // Top-right minimap (5 rooms of current area)
  const area = r.area || 1;
  const areaRooms = ROOMS.map((rm, idx) => ({ rm, idx })).filter(({ rm }) => (rm.area || 1) === area);
  const mx = W - 6 - areaRooms.length * 20, my = 8;
  ctx.lineWidth = 0.6;
  for (let i = 0; i < areaRooms.length; i++) {
    const { rm, idx } = areaRooms[i];
    const rx = mx + i * 20;
    ctx.fillStyle = idx < game.roomIdx ? "#397a54" : idx === game.roomIdx ? (area === 2 ? "#3b82f6" : "#e03c48") : "#242033";
    ctx.fillRect(rx, my, 14, 12);
    ctx.strokeStyle = idx === game.roomIdx ? "#ffd347" : "#5a4d75";
    ctx.strokeRect(rx + 0.3, my + 0.3, 13.4, 11.4);
    ctx.fillStyle = "#fff"; ctx.font = monoFont(7.4, true);
    ctx.textAlign = "center";
    ctx.fillText(rm.label, rx + 7, my + 8.8);
    ctx.textAlign = "left";
    if (i < areaRooms.length - 1) {
      ctx.fillStyle = "#6c5f87";
      ctx.fillRect(rx + 14, my + 5, 6, 2);
    }
  }

  // Active Enemy / Boss Multi-Bar HP Gauge + Golden Stagger Gauge
  const boss = game.enemies.find(e => e.type === "boss" || e.type === "frost_boss");
  const target = boss || (game.lastTargetTimer > 0 && game.lastTarget && game.lastTarget.hp > 0 ? game.lastTarget : null);
  if (target) {
    const targetIsBoss = target.type === "boss" || target.type === "frost_boss";
    const hasPoise = target.maxStagger > 0;
    const bw = targetIsBoss ? 196 : 148;
    const bx = Math.round((W - bw) / 2);
    const by = 8;
    const boxH = hasPoise ? 28 : 22;
    ctx.fillStyle = "rgba(10, 8, 16, 0.86)";
    ctx.fillRect(bx - 4, by - 2, bw + 8, boxH);
    ctx.lineWidth = 0.7;
    ctx.strokeStyle = target.staggeredT > 0 ? "#ffd347" : targetIsBoss ? (target.type === "frost_boss" ? "#58d5ff" : "#ff4757") : "#584b70";
    ctx.strokeRect(bx - 3.6, by - 1.6, bw + 7.2, boxH - 0.8);

    ctx.fillStyle = targetIsBoss ? "#ffd347" : "#f0eaf8";
    ctx.font = uiFont(7.8, true);
    ctx.fillText(target.staggeredT > 0 ? `${target.name} · 破防!` : target.name, bx, by + 6.8);

    const bars = target.bars || 1;
    const barHp = target.maxHp / bars;
    const remBars = Math.ceil(target.hp / barHp);
    const curFrac = target.hp <= 0 ? 0 : ((target.hp - (remBars - 1) * barHp) / barHp);
    const palette = ["#e03546", "#f5a623", "#49c964", "#3d9cff", "#b35cff"];

    ctx.fillStyle = "#221a2a";
    ctx.fillRect(bx, by + 10, bw, 7);
    if (remBars > 1) {
      ctx.fillStyle = palette[(remBars - 2) % palette.length];
      ctx.fillRect(bx, by + 10, bw, 7);
    }
    if (remBars >= 1) {
      const lagFrac = Math.min(1, ((target.lagHp ?? target.hp) - (remBars - 1) * barHp) / barHp);
      ctx.fillStyle = "#fff0c8";
      ctx.fillRect(bx, by + 10, Math.round(bw * lagFrac), 7);
      ctx.fillStyle = palette[(remBars - 1) % palette.length];
      ctx.fillRect(bx, by + 10, Math.round(bw * curFrac), 7);
    }
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.fillRect(bx, by + 10, bw, 2);
    if (bars > 1) {
      ctx.fillStyle = "#ffd347"; ctx.font = monoFont(7.6, true);
      ctx.textAlign = "right";
      ctx.fillText(`x${Math.max(0, remBars)}`, bx + bw, by + 6.8);
      ctx.textAlign = "left";
    }
    if (hasPoise) {
      ctx.fillStyle = "#1c1522";
      ctx.fillRect(bx, by + 19, bw, 4);
      const frac = target.staggeredT > 0 ? Math.max(0, target.staggeredT / 2.5) : Math.min(1, (target.stagger || 0) / target.maxStagger);
      const flash = target.staggeredT > 0 && Math.floor(game.time * 14) % 2 === 0;
      ctx.fillStyle = target.staggeredT > 0 ? (flash ? "#ffffff" : "#ffd347") : "#f5a623";
      ctx.fillRect(bx, by + 19, Math.round(bw * frac), 4);
      ctx.fillStyle = "rgba(255,255,255,0.28)";
      ctx.fillRect(bx, by + 19, Math.round(bw * frac), 1);
    }
    const badges = [];
    if (target.staggeredT > 0) badges.push([`破防 ${target.staggeredT.toFixed(1)}s`, "#ffd347"]);
    if (target.enraged) badges.push(["狂暴", "#ff4757"]);
    if (target.status?.freeze > 0) badges.push([`冻结 ${target.status.freeze.toFixed(1)}s`, "#8cf0ff"]);
    if (target.status?.root > 0) badges.push([`困住 ${target.status.root.toFixed(1)}s`, "#8fe08a"]);
    if (target.status?.burn > 0) badges.push([`灼烧 ${target.status.burn.toFixed(0)}s`, "#ff8c2e"]);
    if (target.status?.slow > 0) badges.push([`减速 ${target.status.slow.toFixed(0)}s`, "#58d5ff"]);
    if (target.superArmor) badges.push(["霸体", "#ffcf40"]);
    if (badges.length) {
      let sx = bx;
      const sy = by + boxH + 1;
      ctx.font = uiFont(6.5, true);
      ctx.lineWidth = 0.6;
      for (const [txt, col] of badges) {
        const w = txt.length * 6 + 6;
        ctx.fillStyle = "rgba(10, 8, 16, 0.86)";
        ctx.fillRect(sx, sy, w, 10);
        ctx.strokeStyle = col;
        ctx.strokeRect(sx + 0.3, sy + 0.3, w - 0.6, 9.4);
        ctx.fillStyle = col;
        ctx.fillText(txt, sx + 3, sy + 7.5);
        sx += w + 3;
      }
    }
  } else if (r.safe) {
    const tip = CLASSES[h.classId]?.tip || "F 凯丽强化/换装 · L 完美闪避重置冷却";
    const tw = Math.min(256, tip.length * 7 + 20);
    const tx = Math.round((W - tw) / 2);
    const ty = (typeof document !== "undefined" && document.body?.classList?.contains("fs-mode")) ? 25 : 7;
    ctx.fillStyle = "rgba(10, 8, 16, 0.78)";
    ctx.fillRect(tx, ty, tw, 15);
    ctx.lineWidth = 0.6;
    ctx.strokeStyle = "#483a63";
    ctx.strokeRect(tx + 0.3, ty + 0.3, tw - 0.6, 14.4);
    ctx.fillStyle = CLASSES[h.classId]?.accent || "#ffd347";
    ctx.font = uiFont(6.9, true);
    ctx.textAlign = "center";
    ctx.fillText(`✦ ${tip}`, W / 2, ty + 10);
    if (r.key === "camp" && !currentHint()) {
      const drill = game.maxCombo >= 5
        ? "★ 连招热身完成！向右进「暗影地牢」，或向左进「寒霜古墓」"
        : "木桩练招: [J]三连 → 连按[K/U]变招 · [L]闪避";
      const dw = Math.min(276, drill.length * 7 + 16);
      const dx = Math.round((W - dw) / 2);
      ctx.fillStyle = "rgba(10, 8, 16, 0.74)";
      ctx.fillRect(dx, ty + 16, dw, 13);
      ctx.fillStyle = game.maxCombo >= 5 ? "#9fe08a" : "#e5dcf8";
      ctx.fillText(drill, W / 2, ty + 24.8);
    }
    ctx.textAlign = "left";
  }

  const hint = currentHint();
  if (hint) {
    ctx.fillStyle = "rgba(12, 10, 18, 0.86)"; ctx.fillRect(160, 53, 224, 16);
    ctx.lineWidth = 0.7;
    ctx.strokeStyle = "#ffd347"; ctx.strokeRect(160.3, 53.3, 223.4, 15.4);
    ctx.fillStyle = "#ffe9a8"; ctx.font = uiFont(8.2, true); ctx.textAlign = "center";
    ctx.fillText(hint.text(document.body.classList.contains("touch-on")), 272, 64);
    ctx.textAlign = "left";
  }

  // DNF-style Combo Counter (Top-Right below minimap)
  if (game.combo >= 2) {
    const cx = W - 92, cy = 42;
    const rank = game.combo >= 30 ? "SSS · UNSTOPPABLE!" : game.combo >= 18 ? "SS · SICK!!" : game.combo >= 10 ? "S · AWESOME!" : game.combo >= 5 ? "A · GREAT!" : "B · GOOD!";
    const comboSz = 18 + Math.round(game.comboPop / 0.14 * 9);
    ctx.font = monoFont(comboSz, true);
    ctx.lineWidth = 2.2; ctx.lineJoin = "round"; ctx.strokeStyle = "rgba(14, 6, 18, 0.9)";
    ctx.strokeText(`${game.combo}`, cx, cy);
    ctx.fillStyle = "#ffd347";
    ctx.fillText(`${game.combo}`, cx, cy);
    ctx.fillStyle = "#ff5e6c";
    ctx.font = monoFont(8.5, true);
    ctx.fillText("HIT!", cx + 32, cy - 2);
    ctx.fillStyle = "#fff0a8";
    ctx.font = monoFont(7.2, true);
    ctx.fillText(rank, cx, cy + 10);
    ctx.fillStyle = "#2b2238";
    ctx.fillRect(cx, cy + 13, 76, 3);
    ctx.fillStyle = "#ff5e6c";
    ctx.fillRect(cx, cy + 13, Math.round(76 * (game.comboTimer / 2.6)), 3);
  }

  const hasNextInArea = game.roomIdx < ROOMS.length - 1 && (ROOMS[game.roomIdx + 1]?.area || 1) === area;
  if (game.roomCleared && hasNextInArea) {
    if (Math.floor(game.time * 4) % 2 === 0) {
      ctx.fillStyle = "rgba(12, 10, 20, 0.84)";
      ctx.fillRect(W - 96, 102, 86, 22);
      ctx.lineWidth = 0.8;
      ctx.strokeStyle = "#ffd347"; ctx.strokeRect(W - 95.6, 102.4, 85.2, 21.2);
      ctx.fillStyle = "#ffd347"; ctx.font = monoFont(10, true);
      ctx.textAlign = "center";
      ctx.fillText("GO NEXT →", W - 53, 116.5);
      ctx.textAlign = "left";
    }
  }

  // ========================
  // BOTTOM HUD BAR (y: 242..270)
  // ========================
  const hy = H - 28;
  ctx.fillStyle = "rgba(12, 10, 18, 0.94)";
  ctx.fillRect(0, hy, W, 28);
  ctx.fillStyle = "#483a63";
  ctx.fillRect(0, hy, W, 0.8);

  const curLv = level(game.progress);
  ctx.fillStyle = "#f2eafc"; ctx.font = uiFont(7.6, true);
  ctx.fillText(`${CLASSES[h.classId].name} LV.${curLv}`, 8, hy + 8);

  const BUFFS = { lifesteal: ["吸血", "#ff5e6c"], stone: ["霸体", "#ffcf40"], haste: ["急速", "#ff8ae0"] };
  let bx0 = 8;
  for (const k in BUFFS) {
    if (!(h.buffs[k] > 0)) continue;
    ctx.fillStyle = "rgba(12, 10, 18, 0.84)"; ctx.fillRect(bx0, hy - 13, 44, 11);
    ctx.fillStyle = BUFFS[k][1]; ctx.font = uiFont(7.2, true);
    ctx.fillText(`${BUFFS[k][0]} ${h.buffs[k].toFixed(1)}`, bx0 + 3, hy - 5.2);
    bx0 += 47;
  }

  // HP
  ctx.fillStyle = "#28141c"; ctx.fillRect(8, hy + 10, 112, 6);
  ctx.fillStyle = "#ffd9a0"; ctx.fillRect(8, hy + 10, Math.round(112 * (h.lagHp / h.maxHp)), 6);
  ctx.fillStyle = "#e53946"; ctx.fillRect(8, hy + 10, Math.round(112 * (h.hp / h.maxHp)), 6);
  ctx.fillStyle = "rgba(255,255,255,0.22)"; ctx.fillRect(8, hy + 10, Math.round(112 * (h.hp / h.maxHp)), 2);
  ctx.font = monoFont(6.1, true);
  const hpTxt = `HP ${Math.ceil(h.hp)}/${h.maxHp}`;
  ctx.fillStyle = "#100712"; ctx.fillText(hpTxt, 11.5, hy + 15.4);
  ctx.fillStyle = "#fff"; ctx.fillText(hpTxt, 11, hy + 14.9);

  // MP
  ctx.fillStyle = "#141d2e"; ctx.fillRect(8, hy + 17, 112, 6);
  ctx.fillStyle = "#2f8cff"; ctx.fillRect(8, hy + 17, Math.round(112 * (h.mp / h.maxMp)), 6);
  ctx.fillStyle = "rgba(255,255,255,0.22)"; ctx.fillRect(8, hy + 17, Math.round(112 * (h.mp / h.maxMp)), 2);
  const mpTxt = `MP ${Math.floor(h.mp)}/${h.maxMp}`;
  ctx.fillStyle = "#080f1a"; ctx.fillText(mpTxt, 11.5, hy + 22.4);
  ctx.fillStyle = "#fff"; ctx.fillText(mpTxt, 11, hy + 21.9);

  // DNF EXP Progress Bar (replaces stamina bar)
  const need = expNeeded(curLv);
  const expFrac = Math.min(1, (game.progress.exp || 0) / Math.max(1, need));
  ctx.fillStyle = "#1e162e"; ctx.fillRect(8, hy + 24, 112, 3);
  ctx.fillStyle = "#d4a024"; ctx.fillRect(8, hy + 24, Math.round(112 * expFrac), 3);

  // Skill Hotkeys (Center)
  const slots = [{ label: CLASSES[h.classId]?.atkIcon || "斩", key: "J", cd: 0, maxCd: 1, mp: 0, col: "#e0e0e0" }];
  for (const [slot, key] of [["launcher", "K"], ["weapon", "U"], ["relic", "I"], ["awaken", "O"]]) {
    const cast = activeSlot(h, slot), id = h.slots[cast], sk = SKILLS[id];
    slots.push({ label: sk.icon, key, cd: h.cds[id], maxCd: skillCooldown(h, cast), mp: skillCost(h, id), col: sk.color,
      link: cast !== slot ? h.links[slot] / LINK_WINDOW : 0 });
  }
  const sx0 = 132, pitch = 43;
  slots.forEach((s, idx) => {
    const x = sx0 + idx * pitch;
    const y = hy + 3;
    const ready = s.cd <= 0 && h.mp >= s.mp;
    ctx.fillStyle = ready ? "#241d33" : "#15121f";
    ctx.fillRect(x, y, 38, 22);
    ctx.lineWidth = s.link ? 0.9 : 0.6;
    ctx.strokeStyle = s.link ? "#ffd347" : ready ? s.col : "#463d59";
    ctx.strokeRect(x + 0.3, y + 0.3, 37.4, 21.4);
    if (s.link) { ctx.fillStyle = "#ffd347"; ctx.fillRect(x + 1, y + 1, Math.round(36 * s.link), 2); }

    ctx.textAlign = "center";
    ctx.fillStyle = ready ? s.col : "#6f6782";
    ctx.font = uiFont(8.8, true);
    ctx.fillText(s.label, x + 19, y + 11.6);
    ctx.textAlign = "left";
    ctx.fillStyle = "#d9d0eb"; ctx.font = monoFont(6.5, true);
    ctx.fillText(s.key, x + 3.5, y + 19.8);
    if (s.mp > 0) {
      ctx.textAlign = "right";
      ctx.fillStyle = "#66b8ff";
      ctx.fillText(`${s.mp}`, x + 34.5, y + 19.8);
      ctx.textAlign = "left";
    }
    if (s.cd > 0) {
      const ch = Math.round(22 * (s.cd / s.maxCd));
      ctx.fillStyle = "rgba(8, 6, 14, 0.72)";
      ctx.fillRect(x + 1, y + 22 - ch, 36, ch);
      ctx.fillStyle = "#fff"; ctx.font = monoFont(8.4, true);
      ctx.textAlign = "center";
      ctx.fillText(s.cd >= 100 ? `${s.cd}` : s.cd.toFixed(1), x + 19, y + 14);
      ctx.textAlign = "left";
    }
  });

  // Potions (Right side of HUD)
  const px0 = 352;
  ctx.lineWidth = 0.6;
  ctx.fillStyle = "#241724"; ctx.fillRect(px0, hy + 3, 56, 22);
  ctx.strokeStyle = "#8a2f40"; ctx.strokeRect(px0 + 0.3, hy + 3.3, 55.4, 21.4);
  if (IMG.props.hp) ctx.drawImage(IMG.props.hp.img, px0 + 4, hy + 5, 11, 16);
  ctx.fillStyle = "#ff8590"; ctx.font = monoFont(7.6, true);
  ctx.fillText(`[1] x${h.hpPots}`, px0 + 18, hy + 16.8);

  ctx.fillStyle = "#161d2e"; ctx.fillRect(px0 + 62, hy + 3, 56, 22);
  ctx.strokeStyle = "#2e5c99"; ctx.strokeRect(px0 + 62.3, hy + 3.3, 55.4, 21.4);
  if (IMG.props.mp) ctx.drawImage(IMG.props.mp.img, px0 + 66, hy + 5, 10, 16);
  ctx.fillStyle = "#7cc4ff"; ctx.font = monoFont(7.6, true);
  ctx.fillText(`[2] x${h.mpPots}`, px0 + 80, hy + 16.8);

  if (game.bannerTimer > 0) {
    const a = Math.min(1, game.bannerTimer * 1.5);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = "rgba(10, 6, 16, 0.82)";
    ctx.fillRect(0, 74, W, 42);
    ctx.fillStyle = r.boss && !game.roomCleared ? "#ff3c4d" : "#ffd347";
    ctx.fillRect(0, 74, W, 1.5);
    ctx.fillRect(0, 114.5, W, 1.5);
    ctx.textAlign = "center";
    ctx.font = uiFont(15, true);
    ctx.lineWidth = 1.6; ctx.lineJoin = "round"; ctx.strokeStyle = "rgba(12, 6, 16, 0.9)";
    ctx.strokeText(game.bannerText, W / 2, 95);
    ctx.fillText(game.bannerText, W / 2, 95);
    ctx.fillStyle = "#e3daf2";
    ctx.font = uiFont(8.4, false);
    ctx.fillText(game.bannerSub, W / 2, 108);
    ctx.textAlign = "left";
    ctx.restore();
  }
}

export function renderOverlay() {
  if (game.mode === "title") {
    const selectedId = currentClassId();
    const selectedCls = CLASSES[selectedId] || CLASSES.swordsman;

    ctx.fillStyle = "rgba(8, 6, 14, 0.72)";
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = "center";
    ctx.fillStyle = "#e03c48";
    ctx.font = monoFont(7.2, true);
    ctx.fillText("PURE DNF ARCADE · HI-BIT HD EDITION", W / 2, 15.5);

    ctx.font = uiFont(15.5, true);
    ctx.fillStyle = "#180a10";
    ctx.fillText("暗影地下城 · 纯正 DNF 街机版", W / 2 + 0.8, 34.8);
    ctx.fillStyle = "#ffd347";
    ctx.fillText("暗影地下城 · 纯正 DNF 街机版", W / 2, 34);

    const frameKey = Math.floor(game.time * 4) % 2 === 0 ? "idle0" : "idle1";
    const statLabels = [["攻", "atk"], ["速", "spd"], ["距", "rng"]];
    for (let i = 0; i < TITLE_LAYOUT.cards.length; i++) {
      const card = TITLE_LAYOUT.cards[i];
      const cls = CLASSES[card.id];
      const selected = card.id === selectedId;
      const saved = charProgress(card.id);
      const hasSaved = hasCharProgress(card.id);
      const cx = card.x + card.w / 2;

      ctx.fillStyle = selected ? (cls.accentBg || "rgba(42, 20, 32, 0.94)") : "rgba(16, 13, 26, 0.9)";
      ctx.fillRect(card.x, card.y, card.w, card.h);
      ctx.strokeStyle = selected ? "#ffd347" : "#443a5c";
      ctx.lineWidth = selected ? 1.2 : 0.6;
      ctx.strokeRect(card.x + 0.4, card.y + 0.4, card.w - 0.8, card.h - 0.8);
      ctx.lineWidth = 0.6;

      if (selected) {
        ctx.fillStyle = cls.accent || "#e03c48";
        ctx.fillRect(card.x + 2, card.y + 2, card.w - 4, 2.5);
      }

      ctx.textAlign = "left";
      ctx.fillStyle = selected ? "#ffd347" : "#8a80a3";
      ctx.font = monoFont(7.4, true);
      ctx.fillText(`[${i + 1}]`, card.x + 6, card.y + 14.5);
      if (hasSaved && saved) {
        ctx.textAlign = "right";
        ctx.fillStyle = "#9fe8ff";
        ctx.fillText(`LV.${level(saved)}`, card.x + card.w - 6, card.y + 14.5);
      } else if (selected) {
        ctx.textAlign = "right";
        ctx.fillStyle = "#ffd347";
        ctx.font = uiFont(7.2, true);
        ctx.fillText("已选择", card.x + card.w - 6, card.y + 14.5);
      }

      ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
      ctx.beginPath();
      ctx.ellipse(cx, card.y + 72, 19, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      const sp = IMG[cls.sprites]?.[frameKey] || IMG[cls.sprites]?.idle0;
      if (sp) {
        const feetY = card.y + 73;
        const sc = Math.min(1, 58 / Math.max(1, sp.h), 92 / Math.max(1, sp.w));
        const dw = Math.round(sp.w * sc);
        const dh = Math.round(sp.h * sc);
        ctx.drawImage(sp.img, Math.round(cx - sp.ax * sc), Math.round(feetY - sp.ay * sc), dw, dh);
      }

      ctx.textAlign = "center";
      ctx.fillStyle = selected ? "#ffd347" : "#f0e8fc";
      ctx.font = uiFont(9.6, true);
      ctx.fillText(cls.name, cx, card.y + 90);
      ctx.fillStyle = cls.accent || "#ff8590";
      ctx.font = uiFont(6.8, true);
      ctx.fillText(cls.role || "", cx, card.y + 100.5);

      const stats = cls.stats || { atk: 4, spd: 4, rng: 4 };
      ctx.textAlign = "left";
      for (let s = 0; s < statLabels.length; s++) {
        const [lbl, key] = statLabels[s];
        const sy = card.y + 109 + s * 10;
        ctx.fillStyle = "#b7adc9";
        ctx.font = uiFont(6.8, false);
        ctx.fillText(lbl, card.x + 8, sy + 6);
        ctx.fillStyle = "#261f36";
        ctx.fillRect(card.x + 22, sy + 1, 80, 5);
        ctx.fillStyle = selected ? (cls.accent || "#e03c48") : "#6a5d8a";
        ctx.fillRect(card.x + 22, sy + 1, Math.round(80 * (Math.min(5, stats[key]) / 5)), 5);
      }

      ctx.textAlign = "center";
      ctx.fillStyle = hasSaved ? "#ffd347" : "#9c92b3";
      ctx.font = uiFont(6.6, false);
      const foot = hasSaved && saved
        ? `金币 ${saved.gold} · 通关 ${saved.clears}`
        : "无体力畅爽连招";
      ctx.fillText(foot, cx, card.y + 146);
    }

    ctx.textAlign = "center";
    ctx.fillStyle = selectedCls.accent || "#ffd347";
    ctx.font = uiFont(7.8, true);
    ctx.fillText(`✦ ${selectedCls.name}特性：${selectedCls.tip || selectedCls.role}`, W / 2, 211);

    const btn = TITLE_LAYOUT.startBtn;
    const pulse = 0.82 + 0.18 * Math.sin(game.time * 5.5);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = selectedCls.accent || "#d93644";
    ctx.fillRect(btn.x, btn.y, btn.w, btn.h);
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = "#ffd347";
    ctx.strokeRect(btn.x + 0.4, btn.y + 0.4, btn.w - 0.8, btn.h - 0.8);
    ctx.fillStyle = "#fff";
    ctx.font = uiFont(10, true);
    const cta = hasProgress()
      ? `以「${selectedCls.name}」继续冒险 (ENTER)`
      : `以「${selectedCls.name}」开始刷图 (ENTER)`;
    ctx.fillText(cta, W / 2, btn.y + 17.5);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#a59cba";
    ctx.font = uiFont(6.7, false);
    ctx.fillText("←/→或1-4选职业 · WASD移动 · J攻 · Space跳 · L闪避 · K/U连按变招 · I/O技能 · F强化 · B装备 · N音乐", W / 2, 261.5);
    ctx.textAlign = "left";
  }
  else if (game.mode === "pause") {
    ctx.fillStyle = "rgba(8, 6, 14, 0.68)";
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffd347"; ctx.font = uiFont(17, true);
    ctx.fillText("PAUSED · 已暂停", W / 2, 124);
    ctx.fillStyle = "#ddd4ec"; ctx.font = uiFont(9.5, false);
    ctx.fillText("按 P 或 ESC 继续战斗", W / 2, 144);
    ctx.textAlign = "left";
  }
  else if (game.mode === "revive") {
    ctx.fillStyle = "rgba(8, 4, 12, 0.78)";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "rgba(22, 16, 36, 0.95)";
    ctx.fillRect(108, 68, 264, 132);
    ctx.strokeStyle = "#ffd347";
    ctx.lineWidth = 1.2;
    ctx.strokeRect(108, 68, 264, 132);
    ctx.lineWidth = 0.6;
    ctx.textAlign = "center";
    ctx.font = uiFont(16.5, true);
    ctx.lineWidth = 1.6; ctx.lineJoin = "round"; ctx.strokeStyle = "rgba(16, 8, 22, 0.92)";
    ctx.strokeText("使用复活币原地复活!", W / 2, 96);
    ctx.fillStyle = "#ffd347";
    ctx.fillText("使用复活币原地复活!", W / 2, 96);
    ctx.fillStyle = "#9fe8ff"; ctx.font = uiFont(10.5, true);
    ctx.fillText(`当前剩余复活币：${game.tokens} 枚`, W / 2, 118);
    ctx.fillStyle = "#ddd4ec"; ctx.font = uiFont(8.5, false);
    ctx.fillText("消耗 1 枚原地满血满蓝复活，震飞周围敌人并无敌 2 秒", W / 2, 138);
    ctx.fillStyle = "#d93644";
    ctx.fillRect(148, 150, 184, 22);
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = "#ffd347";
    ctx.strokeRect(148.4, 150.4, 183.2, 21.2);
    ctx.fillStyle = "#fff"; ctx.font = uiFont(9.5, true);
    ctx.fillText("按 ENTER 或点击 立即复活", W / 2, 164.5);
    ctx.fillStyle = "#a59cba"; ctx.font = uiFont(7.6, false);
    ctx.fillText("按 ESC 返回城镇（金币与经验全部保留）", W / 2, 187.5);
    ctx.textAlign = "left";
  }
  else if (game.mode === "gameover") {
    ctx.fillStyle = "rgba(8, 4, 8, 0.8)";
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = "center";
    ctx.font = uiFont(22, true);
    ctx.lineWidth = 2; ctx.lineJoin = "round"; ctx.strokeStyle = "rgba(18, 4, 8, 0.95)";
    ctx.strokeText("挑战失败 · 复活币已用尽", W / 2, 114);
    ctx.fillStyle = "#e03c48";
    ctx.fillText("挑战失败 · 复活币已用尽", W / 2, 114);
    ctx.font = uiFont(9.5, false);
    ctx.fillStyle = "#ffd347";
    ctx.fillText(`持有金币 ${game.progress.gold} · LV.${level(game.progress)}（所有金币与经验全部保留）`, W / 2, 140);
    ctx.fillStyle = "#ddd4ec";
    ctx.fillText("按 ENTER 或点击 返回赛丽亚旅馆", W / 2, 168);
    ctx.textAlign = "left";
  }
  else if (game.mode === "victory") {
    ctx.fillStyle = "rgba(8, 6, 14, 0.8)";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "rgba(20, 16, 32, 0.95)";
    ctx.fillRect(92, 42, 296, 184);
    ctx.strokeStyle = "#ffd347";
    ctx.lineWidth = 1.2;
    ctx.strokeRect(92, 42, 296, 184);
    ctx.lineWidth = 0.6;

    ctx.textAlign = "center";
    ctx.fillStyle = "#ffd347";
    ctx.font = uiFont(16, true);
    ctx.fillText("DUNGEON CLEAR · 地下城通关!", W / 2, 68);

    const rankScore = 50 + Math.min(30, game.maxCombo * 1.4) + Math.max(0, 25 - game.hitsTaken * 3 - game.deaths * 8) + (game.runTime < 120 ? 15 : 5);
    const rank = rankScore >= 95 ? "SSS" : rankScore >= 82 ? "SS" : rankScore >= 68 ? "S" : rankScore >= 50 ? "A" : "B";
    ctx.font = monoFont(28, true);
    ctx.lineWidth = 2; ctx.lineJoin = "round"; ctx.strokeStyle = "rgba(18, 6, 18, 0.9)";
    ctx.strokeText(rank, W / 2 + 95, 118);
    ctx.fillStyle = "#ff5e6c";
    ctx.fillText(rank, W / 2 + 95, 118);
    ctx.fillStyle = "#ffd347"; ctx.font = uiFont(7.8, true);
    ctx.fillText("通关评级", W / 2 + 95, 130);

    ctx.textAlign = "left";
    ctx.fillStyle = "#ebe2f8"; ctx.font = uiFont(9.2, false);
    ctx.fillText(`通关用时:  ${game.runTime.toFixed(1)} 秒`, 114, 98);
    ctx.fillText(`最高连击:  ${game.maxCombo} HIT`, 114, 116);
    ctx.fillText(`击杀怪物:  ${game.kills} 只`, 114, 134);
    ctx.fillText(`角色等级:  LV.${level(game.progress)} · 复活 ${game.deaths} 次`, 114, 152);
    ctx.fillStyle = "#ffd347";
    ctx.fillText(`总得分:    ${game.score}  |  金币 ${game.progress.gold}`, 114, 170);
    const vCls = CLASSES[game.hero?.classId] || CLASSES.swordsman;
    ctx.fillStyle = "#ffcf40";
    ctx.fillText(`★ 史诗战利品: ${vCls.epicName || "[史诗] 赤炎魔剑"}`, 114, 186);

    ctx.textAlign = "center";
    ctx.fillStyle = "#d93644";
    ctx.fillRect(164, 196, 152, 22);
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = "#ffd347";
    ctx.strokeRect(164.4, 196.4, 151.2, 21.2);
    ctx.fillStyle = "#fff"; ctx.font = uiFont(9.5, true);
    ctx.fillText("按 ENTER 或点击 返回城镇", W / 2, 210.5);
    ctx.textAlign = "left";
  }
}
