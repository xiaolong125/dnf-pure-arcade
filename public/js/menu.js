import { sfx } from "./audio.js";
import { BGM_META, BGM_TRACKS, bgm } from "./bgm.js";
import { CLASSES } from "./data/classes.js";
import { EQUIP_SLOTS, RARITY } from "./data/items.js";
import { ROOMS } from "./data/rooms.js";
import { SKILLS } from "./data/skills.js";
import { applyLoadout, computeStats, equip, itemSkill, skillCooldown, skillCost } from "./equipment.js";
import { releaseInput } from "./input.js";
import { collectionStats, isUnlocked } from "./loot.js";
import { FORGE_ATK, MAX_FORGE, buyForge, canEquip, expNeeded, forgeCost, level } from "./progress.js";
import { exportSave, importSave, resetCurrent, writeSave } from "./save.js";
import { game } from "./state.js";
import { startRun, travelTo } from "./world.js";

const panel = document.getElementById("menu");
const SLOT_IDS = Object.keys(EQUIP_SLOTS);
const view = { atTown: false, page: "equip", slot: "weapon", index: 0, note: "" };

const PAGES = {
  equip: { name: "装备", rows: equipRows, footer: equipFooter },
  forge: { name: "凯丽强化", rows: forgeRows, footer: forgeFooter },
  travel: { name: "城镇传送", rows: travelRows, footer: () => "随时直达任意城镇或雪域前哨，状态自动补满。" },
  music: { name: "音乐包", rows: musicRows, footer: musicFooter },
  save: { name: "存档与模式", rows: saveRows, footer: () => "进度自动保存在当前浏览器中，建议定期导出备份。" },
};
const pageIds = () => (view.atTown ? Object.keys(PAGES) : ["equip"]);

const plusOf = (id) => (game.progress.forged[id] ? ` +${game.progress.forged[id]}` : "");

function options(slot) {
  const { classId } = game.hero;
  const ids = Object.keys(EQUIP_SLOTS[slot].items).filter((id) => canEquip(classId, slot, id));
  return canEquip(classId, slot, null) ? [null, ...ids] : ids;
}
const canChangeGear = () => !!ROOMS[game.roomIdx].safe;

function forgeRows() {
  const p = game.progress, h = game.hero;
  return options("weapon").map((id) => {
    const item = EQUIP_SLOTS.weapon.items[id], full = (p.forged[id] || 0) >= MAX_FORGE, cost = forgeCost(p, id);
    const locked = !isUnlocked(p, id);
    const atk = computeStats(h.classId, { ...h.loadout, weapon: id }, p).atk;
    return {
      cls: h.loadout.weapon === id ? "worn" : full || locked || p.gold < cost ? "off" : "",
      html: `<b style="color:${RARITY[item.rarity].color}">${locked ? "🔒 " : ""}${item.name}${plusOf(id)}</b><i>${locked ? "未获得" : full ? "已满级" : `${cost} 金币`}</i><span>攻击 ${full ? atk : `${atk} → ${atk + FORGE_ATK}`}（100% 成功，不碎武器）</span>`,
      act: () => {
        if (locked) return "刷宝模式下需先掉落解锁这把武器";
        if (full) return "这把武器已强化至满级";
        if (!buyForge(h.classId, p, id)) return `金币不足，还差 ${cost - p.gold}`;
        applyLoadout(h);
        return `强化成功！${item.name} 强化至 +${p.forged[id]}`;
      },
    };
  });
}

function forgeFooter() {
  const p = game.progress;
  return `等级 <em>LV.${level(p)}</em>（EXP ${p.exp}/${expNeeded(level(p))}）　持有 <em>${p.gold}</em> 金币　每级强化攻击 +${FORGE_ATK}，最高 +${MAX_FORGE}`;
}

function equipRows() {
  const h = game.hero, slot = view.slot;
  return options(slot).map((id) => {
    const item = EQUIP_SLOTS[slot].items[id];
    const act = () => {
      if (!canChangeGear()) return "战斗中不能换装，请回到城镇或补给室";
      equip(h, slot, id);
      return "";
    };
    const cls = h.loadout[slot] === id ? "worn" : "";
    if (!item) return { cls, act, html: "<b>不装备</b>" };
    if (!isUnlocked(game.progress, id)) {
      const r = RARITY[item.rarity];
      return { cls: "off", act: () => "刷宝模式下需打怪、开宝箱或击败 Boss 掉落解锁", html: `<b>🔒 ${item.name}</b><i style="color:${r.color}">${r.name} · 未获得</i><span>打怪、精英、宝箱或 Boss 掉落解锁（可在城镇→存档切换自由试玩）</span>` };
    }
    const r = RARITY[item.rarity], { key } = EQUIP_SLOTS[slot];
    const skillLine = (k, sk) => (sk ? `<span class="skill"><kbd>${k}</kbd> ${sk.name}：${sk.desc}</span>` : "");
    const atk = item.atk ? ` · 攻击 ${item.atk > 0 ? "+" : ""}${item.atk}` : "";
    return { cls, act, html: `<b style="color:${r.color}">${item.name}${plusOf(id)}</b><i>${r.name}${atk}</i>
      ${skillLine(key, SKILLS[itemSkill(item, h.classId)])}${skillLine("再按", SKILLS[item.skill2])}
      ${item.desc ? `<span>${item.desc}</span>` : ""}` };
  });
}

function equipFooter() {
  const h = game.hero;
  const next = computeStats(h.classId, { ...h.loadout, [view.slot]: options(view.slot)[view.index] }, game.progress);
  const diff = (a, b) => (a === b ? `${a}` : `${a} → <em>${b}</em>`);
  const skill = (slot) => `${SKILLS[h.slots[slot]].name}（${skillCost(h, h.slots[slot])} 蓝 / ${skillCooldown(h, slot).toFixed(1)} 秒）`;
  const col = collectionStats(h.classId, game.progress);
  const modeTag = game.progress.lootMode ? "刷宝解锁" : "全装试玩";
  return `生命 ${diff(h.maxHp, next.maxHp)}　攻击 ${diff(h.atk, next.atk)}　图鉴 <em>${col.count}/${col.total}</em>（${modeTag}）<br>U ${skill("weapon")} → ${skill("weapon2")}　I ${skill("relic")}<br>职业技：K ${skill("launcher")} → ${skill("talent")}　O ${skill("awaken")}`;
}

function travelRows() {
  const here = ROOMS[game.roomIdx].key;
  const hubs = ROOMS.filter((r) => r.key === "camp" || r.key === "frost_camp");
  return hubs.map((r) => ({
    cls: r.key === here ? "worn" : "",
    html: `<b>${r.name}</b><span>${r.area === 2 ? "第二区域 · 寒霜古墓入口" : "第一区域 · 暗影地牢入口"}</span>`,
    act: () => {
      if (r.key === here) return "你已经在这里了";
      closeMenu();
      travelTo(r.key);
      return "";
    },
  }));
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));

function musicRows() {
  const rows = BGM_TRACKS.map((id) => {
    const meta = BGM_META[id] || { name: id, hint: "" };
    const src = bgm.trackSource(id);
    const badgeColor = src.kind === "custom" ? "#f4c96b" : src.kind === "folder" ? "#7cd6ff" : "#9ba3b4";
    const badgeText = src.kind === "custom" ? `自定义 · ${src.name}` : src.kind === "folder" ? `本地目录 · ${src.name}` : "内置合成";
    const playing = bgm.previewId === id;
    return {
      cls: playing || src.kind !== "synth" ? "worn" : "",
      html: `<b>${playing ? "▶ " : ""}${meta.name}</b><i style="color:${badgeColor}">${esc(badgeText)}</i><span>${meta.hint}　·　点击选择本地 MP3 / OGG / WAV（自动记住）</span>`,
      act: () => {
        sfx.unlock();
        const input = document.createElement("input");
        input.type = "file";
        input.accept = "audio/*,.mp3,.ogg,.m4a,.wav,.flac";
        input.onchange = async () => {
          const file = input.files?.[0];
          if (!file) return;
          await bgm.setCustomTrack(id, file, file.name);
          bgm.setMuted(false);
          bgm.setPreview(id);
          view.note = `已导入并试听「${meta.name}」：${file.name}`;
          draw();
        };
        input.click();
        return "";
      },
    };
  });
  if (bgm.previewId) {
    rows.push({
      html: `<b>⏹ 停止试听</b><span>切回当前城镇背景音乐</span>`,
      act: () => { bgm.setPreview(null); return "已切回当前场景音乐"; },
    });
  }
  rows.push({
    html: `<b>清空全部自定义音乐</b><span>清除浏览器内已选的 MP3，恢复本地目录或内置合成音乐</span>`,
    act: () => {
      if (!bgm.customTracks.size) return "当前没有已导入的浏览器自定义音乐";
      if (!confirm("确定清空所有在菜单中导入的自定义 MP3 吗？")) return "";
      bgm.setPreview(null);
      bgm.clearAllCustomTracks().then(() => {
        view.note = "已清空自定义音乐，恢复默认音源";
        draw();
      });
      return "正在清空…";
    },
  });
  return rows;
}

function musicFooter() {
  const customCnt = BGM_TRACKS.filter((id) => bgm.trackSource(id).kind !== "synth").length;
  return `已替换 <em>${customCnt}/${BGM_TRACKS.length}</em> 首场景音乐　也可将 MP3 直接放入 <em>public/assets/bgm/</em>（title/camp/dungeon/frost_dungeon/boss/frost_boss/victory.mp3）`;
}

function saveRows() {
  const p = game.progress, h = game.hero;
  const col = collectionStats(h.classId, p);
  return [
    { html: `<b>装备获取模式：${p.lootMode ? "刷宝解锁模式" : "全装试玩模式"}</b><span>当前已收集图鉴 ${col.count}/${col.total}；点击切换为「${p.lootMode ? "全装试玩" : "刷宝解锁（未掉落装备锁定）"}」</span>`, act: () => {
      p.lootMode = !p.lootMode;
      if (p.lootMode) {
        const def = CLASSES[h.classId].loadout;
        for (const slot in p.loadout) {
          if (p.loadout[slot] && !isUnlocked(p, p.loadout[slot])) p.loadout[slot] = def[slot];
        }
        applyLoadout(h);
      }
      return p.lootMode ? "已切换为「刷宝解锁模式」：通过打怪/宝箱/Boss 爆装解锁！" : "已切换为「全装试玩模式」：全部装备自由搭配";
    } },
    { html: "<b>导出存档</b><span>下载 JSON 备份文件</span>", act: () => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([exportSave()], { type: "application/json" }));
      a.download = "dnf-pure-arcade-save.json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      return "已导出";
    } },
    { html: "<b>导入存档</b><span>用备份文件覆盖当前进度</span>", act: () => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = ".json,application/json";
      input.onchange = async () => {
        const file = input.files[0];
        if (!file || !confirm("导入会覆盖当前全部进度，确定吗？")) return;
        try {
          importSave(await file.text());
          closeMenu();
          startRun();
        } catch (err) {
          view.note = `导入失败，当前进度未改动：${err.message}`;
          draw();
        }
      };
      input.click();
      return "";
    } },
    { html: "<b>重置当前角色</b><span>清空等级、金币与强化，从 LV.1 重新开始</span>", act: () => {
      if (!confirm("确定要清空当前角色的全部进度吗？")) return "";
      resetCurrent();
      closeMenu();
      startRun();
      return "";
    } },
  ];
}

function openPage(page) {
  if (view.page === "music" && page !== "music") bgm.setPreview(null);
  view.page = page;
  view.note = "";
  view.index = Math.max(0, PAGES[page].rows().findIndex((r) => r.cls === "worn"));
}
function openSlot(slot) {
  view.slot = slot;
  openPage("equip");
}

export function openMenu(atTown) {
  if (game.mode !== "play") return;
  game.mode = "menu";
  view.atTown = atTown;
  releaseInput();
  openPage(atTown ? "forge" : "equip");
  panel.hidden = false;
  draw();
}

export function closeMenu() {
  if (game.mode !== "menu") return;
  bgm.setPreview(null);
  game.mode = "play";
  panel.hidden = true;
}

export function toggleMenu() {
  if (game.mode === "menu") closeMenu(); else openMenu(canChangeGear());
}

function choose(index) {
  view.index = index;
  view.note = PAGES[view.page].rows()[index].act();
  if (game.mode !== "menu") return;
  writeSave();
  draw();
}

const cycle = (list, item, d) => list[(list.indexOf(item) + d + list.length) % list.length];

export function handleMenuKey(code) {
  const count = PAGES[view.page].rows().length;
  const sideways = (d) => (view.page === "equip" ? openSlot(cycle(SLOT_IDS, view.slot, d)) : openPage(cycle(pageIds(), view.page, d)));
  if (code === "KeyB" || code === "Escape" || code === "KeyF") return closeMenu();
  if (code === "Tab") openPage(cycle(pageIds(), view.page, 1));
  else if (code === "ArrowLeft" || code === "KeyA") sideways(-1);
  else if (code === "ArrowRight" || code === "KeyD") sideways(1);
  else if (code === "ArrowUp" || code === "KeyW") view.index = (view.index + count - 1) % count;
  else if (code === "ArrowDown" || code === "KeyS") view.index = (view.index + 1) % count;
  else if (code === "Enter" || code === "Space" || code === "KeyJ") return choose(view.index);
  else return;
  draw();
}

function draw() {
  const h = game.hero, page = PAGES[view.page], rows = page.rows();
  const tabs = pageIds().map((id) => `<button data-page="${id}" class="${id === view.page ? "on" : ""}">${PAGES[id].name}</button>`).join("");
  const slots = view.page !== "equip" ? "" : `<nav>${SLOT_IDS.map((s) => {
    const worn = EQUIP_SLOTS[s].items[h.loadout[s]];
    return `<button data-slot="${s}" class="${s === view.slot ? "on" : ""}"><small>${EQUIP_SLOTS[s].name}</small>${worn ? worn.name : "空"}</button>`;
  }).join("")}</nav>`;
  panel.innerHTML = `<div class="box">
    <header><div class="tabs">${tabs}</div><button class="btn" data-close>关闭 (B)</button></header>
    ${slots}
    <div class="list">${rows.map((r, i) => `<button class="item ${r.cls || ""}${i === view.index ? " cursor" : ""}" data-i="${i}">${r.html}</button>`).join("")}</div>
    <footer>${view.note || game.saveNotice ? `<strong></strong>` : ""}${page.footer()}<small>${pageIds().length > 1 ? "Tab 换页　" : ""}方向键选择　Enter 确认　B 关闭</small></footer>
  </div>`;
  const note = panel.querySelector("footer strong");
  if (note) note.textContent = view.note || game.saveNotice;
  panel.querySelector(".cursor")?.scrollIntoView({ block: "nearest" });
}

panel.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) { if (e.target === panel) closeMenu(); return; }
  if (b.dataset.close !== undefined) closeMenu();
  else if (b.dataset.page) { openPage(b.dataset.page); draw(); }
  else if (b.dataset.slot) { openSlot(b.dataset.slot); draw(); }
  else choose(+b.dataset.i);
});
