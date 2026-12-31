import { sfx } from "./audio.js";
import { BGM_META, BGM_TRACKS, bgm } from "./bgm.js";
import { awardExp } from "./combat.js";
import { createCoopRoom, getCoopStatus, joinCoopRoom, leaveCoopRoom } from "./coop.js";
import { CLASSES } from "./data/classes.js";
import { DIFFICULTIES, DIFFICULTY_ORDER, currentDifficulty } from "./data/difficulty.js";
import { skillIconCss } from "./data/icons.js";
import { EQUIP_SLOTS, RARITY, SETS } from "./data/items.js";
import { ENCHANT_CARDS, ENCHANT_CARD_IDS, SP_NODES, TITLES, TITLE_MAP, isTitleUnlocked } from "./data/progression.js";
import { ROOMS } from "./data/rooms.js";
import { SKILLS } from "./data/skills.js";
import { applyLoadout, computeStats, equip, itemSkill, skillCooldown, skillCost } from "./equipment.js";
import { releaseInput } from "./input.js";
import { allClassItems, collectLoot, collectionStats, findLootItem, isUnlocked } from "./loot.js";
import {
  DISMANTLE_YIELD, FORGE_ATK, MAX_BAG_ITEMS, MAX_FORGE, MAX_POTS, MAX_TOKENS,
  applyEnchant, buyForge, canEquip, dismantleBagIndex, dismantleByRarities, equipTitle, expNeeded, forgeCost, freeSp, grantCard, level, resetSp, spentSp, totalSp, upgradeSp,
} from "./progress.js";
import { QUESTS, activeQuest, claimQuest, questState } from "./quests.js";
import { exportSave, exportSaveCode, importSave, importSaveCode, resetCurrent, writeSave } from "./save.js";
import { saveSettings, settings } from "./settings.js";
import { game } from "./state.js";
import { voice, VOICE_CLIPS, VOICE_META } from "./voice.js";
import { forgeTierStyle, getWeaponStageLook, mountWeaponStage, setWeaponStageLook, triggerWeaponStageSurge, unmountWeaponStage } from "./weaponStage.js";
import { launchDungeon, startLabyrinth, startRun, startTower, travelTo } from "./world.js";

const panel = document.getElementById("menu");
const SLOT_IDS = Object.keys(EQUIP_SLOTS);
const view = { atTown: false, context: "char", page: "equip", slot: "weapon", index: 0, note: "", ceremony: null };
let ceremonyTimer = null;

function isInteractiveBrowser() {
  return typeof window !== "undefined" && typeof setTimeout === "function" && (window.innerWidth || 0) > 0;
}

function clearCeremony() {
  if (ceremonyTimer) { clearInterval(ceremonyTimer); ceremonyTimer = null; }
  view.ceremony = null;
}

function startCeremony(spec) {
  if (!isInteractiveBrowser()) return;
  clearCeremony();
  view.ceremony = { ...spec, pct: 0, step: 0, done: false };
  const totalSteps = spec.steps || 12;
  const intervalMs = Math.max(35, Math.round((spec.durationMs || 840) / totalSteps));
  ceremonyTimer = setInterval(() => {
    if (!view.ceremony || game.mode !== "menu") { clearCeremony(); return; }
    view.ceremony.step += 1;
    view.ceremony.pct = Math.min(100, Math.round((view.ceremony.step / totalSteps) * 100));
    if (view.ceremony.kind === "forge" && view.ceremony.step % 3 === 1 && view.ceremony.step < totalSteps) {
      sfx.forgeTick(Math.floor(view.ceremony.step / 3));
      triggerWeaponStageSurge(0.55 + (view.ceremony.step / totalSteps) * 0.35);
    } else if (view.ceremony.kind === "pot" && view.ceremony.step < totalSteps) {
      sfx.cardFlip();
    }
    if (view.ceremony.step >= totalSteps) {
      clearInterval(ceremonyTimer);
      ceremonyTimer = null;
      view.ceremony.done = true;
      view.ceremony.pct = 100;
      if (view.ceremony.kind === "forge") triggerWeaponStageSurge(1.0);
      if (spec.onDoneSfx) spec.onDoneSfx();
    }
    draw();
  }, intervalMs);
}

const PAGES = {
  equip: { name: "人物与背包", rows: equipRows, footer: equipFooter },
  dungeon: { name: "地下城选图", rows: dungeonRows, footer: dungeonFooter },
  dismantle: { name: "诺顿分解", rows: dismantleRows, footer: dismantleFooter },
  skills: { name: "SP 技能树", rows: skillTreeRows, footer: skillTreeFooter },
  titles: { name: "称号与附魔", rows: titleEnchantRows, footer: titleEnchantFooter },
  quests: { name: "冒险任务", rows: questRows, footer: questFooter },
  shop: { name: "赛丽亚商店", rows: shopRows, footer: shopFooter },
  difficulty: { name: "副本难度", rows: difficultyRows, footer: () => "提升难度会提高怪物血量与攻击，并大幅提升金币、经验与史诗掉率。" },
  forge: { name: "凯丽强化", rows: forgeRows, footer: forgeFooter },
  travel: { name: "城镇传送", rows: travelRows, footer: () => "随时直达任意城镇或雪域前哨，状态自动补满。" },
  music: { name: "音乐包", rows: musicRows, footer: musicFooter },
  voice: { name: "语音包", rows: voicePackRows, footer: voicePackFooter },
  save: { name: "设置与存档", rows: saveRows, footer: () => "支持调节音量/键盘方案/震屏/Z轴吸附，或一键复制存档码在手机与电脑间迁移。" },
};
// Context-focused DNF NPC & Character menus instead of one overflowing 13-tab admin dashboard!
const CONTEXT_TABS = {
  seria:   { title: "赛丽亚旅馆 · 服务台", tabs: ["shop", "quests", "equip"] },
  kiri:    { title: "凯丽强化工坊",       tabs: ["forge", "titles", "equip"] },
  norton:  { title: "诺顿炼金分解机",     tabs: ["dismantle", "equip"] },
  dungeon: { title: "阿拉德 · 地下城地图", tabs: ["dungeon", "difficulty", "travel"] },
  audio:   { title: "音频与语音自定义",   tabs: ["music", "voice", "save"] },
  char:    { title: "冒险家档案",         tabs: ["equip", "skills", "titles", "quests", "save"] },
};
function contextForPage(p) {
  if (p === "shop") return "seria";
  if (p === "forge") return "kiri";
  if (p === "dismantle") return "norton";
  if (p === "dungeon" || p === "difficulty" || p === "travel") return "dungeon";
  if (p === "music" || p === "voice") return "audio";
  return "char";
}
const pageIds = () => (CONTEXT_TABS[view.context]?.tabs || CONTEXT_TABS.char.tabs);

const plusOf = (id) => (game.progress.forged[id] ? ` +${game.progress.forged[id]}` : "");
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));

function options(slot) {
  const { classId } = game.hero;
  const ids = Object.keys(EQUIP_SLOTS[slot].items).filter((id) => canEquip(classId, slot, id));
  return canEquip(classId, slot, null) ? [null, ...ids] : ids;
}
const canChangeGear = () => !!ROOMS[game.roomIdx].safe;

// Crisp themed SVG icons for DNF equipment slots & inventory grid
function itemSvg(slot, id, color = "#d8d0ea") {
  if (!id) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="#6f6687" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="7" stroke-dasharray="3 3"/><path d="M9 12h6"/></svg>`;
  }
  if (slot === "weapon") {
    if (id.includes("revolver") || id.includes("pistol") || id.includes("shotgun") || id.includes("cannon")) {
      return `<svg viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10h15l2 2-2 2h-7l-2 6H6l1.5-6H4z"/><circle cx="11.5" cy="12" r="1.4" fill="${color}"/></svg>`;
    }
    if (id.includes("gauntlet") || id.includes("greaves") || id.includes("gloves") || id.includes("claw")) {
      return `<svg viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 11V6a2 2 0 0 1 4 0v2m0-1a2 2 0 0 1 4 0v1m0 0a2 2 0 0 1 4 0v5a6 6 0 0 1-6 6h-2a5 5 0 0 1-5-5v-3z"/><path d="M7 14h10"/></svg>`;
    }
    if (id.includes("staff") || id.includes("wand") || id.includes("grimoire") || id.includes("orb")) {
      return `<svg viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 20L15 10"/><path d="M14 4a5.5 5.5 0 1 0 6 6 4 4 0 1 1-6-6z" fill="${color}" fill-opacity="0.22"/></svg>`;
    }
    return `<svg viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M19 4l-4 1-8.5 8.5 4 4L19 9l1-5z" fill="${color}" fill-opacity="0.18"/><path d="M6.5 13.5L4 16l4 4 2.5-2.5M4 20l2.5-2.5"/></svg>`;
  }
  if (slot === "relic") {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="12,3 20,12 12,21 4,12" fill="${color}" fill-opacity="0.2"/><circle cx="12" cy="12" r="2.6" fill="${color}"/></svg>`;
  }
  if (slot === "armor") {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v5c0 5-3.2 8.4-7 10-3.8-1.6-7-5-7-10V6l7-3z" fill="${color}" fill-opacity="0.2"/><path d="M12 7v9M8.5 10.5h7"/></svg>`;
  }
  return `<svg viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13.5" r="6.2"/><polygon points="12,3 15.5,7 12,9.5 8.5,7" fill="${color}" fill-opacity="0.35"/></svg>`;
}

// DNF-style Fame / Combat Power score for the Character Sheet header
export function combatPower(stats, p) {
  const m = stats.mods;
  const bonus = 1 + m.skillDmg + m.back * 0.5 + m.air * 0.5 + m.weaponCd * 0.7 + m.mpCost * 0.4 + m.dodgeCd * 0.4 + m.lowHp * 0.4 + m.thorns * 0.15
    + (m.crit || 0) * 0.8 + (m.dmgReduce || 0) * 0.7 + (m.awakenDmg || 0) * 0.35 + (stats.enchant?.dmgBonus || 0) * 1.1;
  const forgePts = Object.values(p?.forged || {}).reduce((s, v) => s + v * 35, 0);
  return Math.round((stats.atk * 28 + stats.maxHp * 1.4 + stats.maxMp * 1.8) * bonus + forgePts);
}

function dungeonRows() {
  return [
    { act: () => { closeMenu(); launchDungeon(1, false); return ""; } },
    { act: () => { closeMenu(); launchDungeon(2, false); return ""; } },
    { act: () => { closeMenu(); startTower(1); return ""; } },
    { act: () => { closeMenu(); startLabyrinth(); return ""; } },
  ];
}

function dungeonFooter() {
  const p = game.progress;
  const d = currentDifficulty(p);
  const co = getCoopStatus();
  const coopTxt = co.active ? `　P2P联机 <em>#${co.roomCode} (${co.peerCount + 1}人)</em>` : "";
  return `当前难度 <em>${d.name}</em>（收益 ×${d.rewardMul.toFixed(1)}）　深渊派对邀请函 <em>x${p.hellTickets || 0}</em>　绝望之塔最高纪录 <em>第 ${p.bestTowerFloor || 0} 层</em>${coopTxt}`;
}

function renderDungeonMap() {
  const p = game.progress;
  const curDiff = currentDifficulty(p).id;
  const tickets = p.hellTickets || 0;
  const bestFloor = p.bestTowerFloor || 0;
  const co = getCoopStatus();

  const diffBtns = DIFFICULTY_ORDER.map((id) => {
    const d = DIFFICULTIES[id];
    const on = curDiff === id;
    return `<button class="dmap-diff${on ? " on" : ""}" data-diff="${id}" style="${on ? `border-color:${d.color};color:${d.color}` : ""}">
      <b>${d.name}</b><small>×${d.rewardMul.toFixed(1)}</small>
    </button>`;
  }).join("");

  const coopBar = co.active
    ? `<div class="coop-bar">
        <div class="coop-info">🌐 P2P 好友组队已开启 · 房间号 <span class="coop-code">${esc(co.roomCode)}</span> · 在线 <b>${co.peerCount + 1}</b> 人（${co.transport === "trystero" ? "WebRTC P2P" : "本地直连"}）</div>
        <div class="coop-actions">
          <button class="btn" data-coop-copy="${esc(co.roomCode)}">📋 复制邀请链接</button>
          <button class="btn" data-coop-leave="1">退出房间</button>
        </div>
      </div>`
    : `<div class="coop-bar">
        <div class="coop-info">🌐 <b>P2P 好友联机刷图</b>（免服务器 · 发房间号给朋友即可同屏打 Boss）</div>
        <div class="coop-actions">
          <button class="btn primary" data-coop-create="1">创建房间</button>
          <input id="coop-code-in" type="text" maxlength="8" placeholder="输入房间号" />
          <button class="btn" data-coop-join="1">加入</button>
        </div>
      </div>`;

  return `<div class="dmap">
    <div class="dmap-head">
      <div class="dmap-diffs"><span class="dmap-lbl">难度选择</span>${diffBtns}</div>
      <div class="dmap-ticket">🔥 深渊派对邀请函 <b>x${tickets}</b></div>
    </div>
    ${coopBar}
    <div class="dmap-grid cols-4">
      <article class="dmap-card">
        <div class="dmap-port"><img src="assets/portraits/boss.png" alt="巴尔萨泽"/><span class="dmap-tag">AREA 1 · LV.1+</span></div>
        <h3>暗影地牢 · 领主殿</h3>
        <p>领主：<b>暗影牛头巨兽 · 巴尔萨泽</b><br/>掉落：烈焰牛头领主宝珠 · 史诗武器 · 4选1翻牌</p>
        <div class="dmap-btns">
          <button class="btn primary" data-launch="1:0">普通刷图出击</button>
          <button class="btn hell" data-launch="1:1" ${tickets < 1 ? "disabled" : ""}>🔥 深渊派对 (1票)</button>
        </div>
      </article>
      <article class="dmap-card frost">
        <div class="dmap-port"><img src="assets/portraits/frost_boss.png" alt="弗罗斯特"/><span class="dmap-tag" style="color:#7ee8ff;border-color:#58d5ff">AREA 2 · LV.5+</span></div>
        <h3>寒霜古墓 · 霜龙王座</h3>
        <p>领主：<b>永冻霜骸领主 · 弗罗斯特</b><br/>掉落：永冻霜骸领主宝珠 · 高额金币 · 史诗武器</p>
        <div class="dmap-btns">
          <button class="btn primary" data-launch="2:0">进入寒霜古墓</button>
          <button class="btn hell" data-launch="2:1" ${tickets < 1 ? "disabled" : ""}>🔥 深渊派对 (1票)</button>
        </div>
      </article>
      <article class="dmap-card lab">
        <div class="dmap-port lab-bg"><div class="tower-emblem" style="color:#fbbf24">🧭<br/><small>WFC · 4×3 迷宫</small></div><span class="dmap-tag" style="color:#fbbf24;border-color:#f59e0b">PROCEDURAL · 随机图</span></div>
        <h3>随机异界迷宫 · WFC</h3>
        <p>每次进图由 <b>WFC 拓扑算法</b>实时生成全新 6~8 房网格地图、支线秘库、精灵圣坛与随机词缀领主！</p>
        <div class="dmap-btns">
          <button class="btn primary" data-lab="1">🧭 生成随机迷宫出击</button>
        </div>
      </article>
      <article class="dmap-card tower">
        <div class="dmap-port tower-bg"><div class="tower-emblem">⚔<br/><small>BEST F.${bestFloor}</small></div><span class="dmap-tag" style="color:#f0abfc;border-color:#c084fc">ENDLESS · 爬塔</span></div>
        <h3>亡者峡谷 · 绝望之塔</h3>
        <p>最高纪录：<b>第 ${bestFloor} 层</b>（每层随机词缀）<br/>奖励：每 3 层送深渊邀请函 · 每 5 层领主镇守</p>
        <div class="dmap-btns">
          <button class="btn hell" data-tower="1">⚔ 挑战绝望之塔 (从第 1 层起)</button>
        </div>
      </article>
    </div>
  </div>`;
}

function dismantleRows() {
  const p = game.progress, h = game.hero;
  const bag = p.bag || [];
  const mats = p.mats || (p.mats = { cubes: 0, souls: 0 });
  const counts = { common: 0, rare: 0, epic: 0 };
  for (const e of bag) {
    const f = findLootItem(e.itemId);
    if (f) counts[f.item.rarity] = (counts[f.item.rarity] || 0) + 1;
  }
  const wid = h.loadout.weapon, wItem = EQUIP_SLOTS.weapon.items[wid], wLv = p.forged[wid] || 0;

  const rows = [
    {
      cls: counts.common + counts.rare === 0 ? "off" : "worn",
      html: `<b style="color:#7ef0a6">🔨 一键分解全部普通 + 稀有装备</b><i>共 ${counts.common + counts.rare} 件（白 ${counts.common} / 蓝 ${counts.rare}）</i><span>批量分解多余白蓝装，产出无色小晶块、灵魂与金币（15% 大成功双倍暴击！）</span>`,
      act: () => {
        const res = dismantleByRarities(p, ["common", "rare"]);
        if (!res.count) return "当前背包没有待分解的普通或稀有装备";
        const msg = `分解成功！共分解 ${res.count} 件 → 无色小晶块 +${res.cubes}、史诗灵魂 +${res.souls}、金币 +${res.gold}${res.jackpots ? `（大成功 ×${res.jackpots}！）` : ""}`;
        if (isInteractiveBrowser()) {
          startCeremony({
            kind: "dismantle", durationMs: 620, steps: 10,
            color: res.jackpots ? "#ffd347" : "#7ef0a6",
            title: "诺顿炼金分解机 · 运转中…",
            doneTitle: res.jackpots ? `⚡ 分解大成功 ×${res.jackpots}!!` : "✦ 分解完成！",
            sub: `无色小晶块 +${res.cubes} · 史诗灵魂 +${res.souls} · 金币 +${res.gold}`,
            onDoneSfx: () => (res.jackpots ? sfx.epicBeam() : sfx.forgeSuccess()),
          });
        } else {
          sfx.forgeSuccess();
        }
        return msg;
      },
    },
    {
      cls: bag.length === 0 ? "off" : "",
      html: `<b style="color:#ffd347">⚡ 一键全部分解（含多余史诗）</b><i>共 ${bag.length}/${MAX_BAG_ITEMS} 件（含史诗 ${counts.epic} 件）</i><span>把多余的重复史诗也熔炼成高额「史诗灵魂」，用来保底自选未拥有史诗！</span>`,
      act: () => {
        const res = dismantleByRarities(p, ["common", "rare", "epic"]);
        if (!res.count) return "待分解背包为空（刷图打怪、开宝箱或翻牌获得的重复装备会存放在这里）";
        sfx.epicBeam();
        return `全部分解完成！分解 ${res.count} 件 → 晶块 +${res.cubes}、史诗灵魂 +${res.souls}、金币 +${res.gold}${res.jackpots ? `（大成功 ×${res.jackpots}！）` : ""}`;
      },
    },
    // Material Exchange Shop (Clear Cubes & Epic Souls)
    {
      cls: mats.cubes < 30 ? "off" : "",
      html: `<b style="color:#f0abfc">🔥 晶块兑换：深渊派对邀请函 +1</b><i>30 无色小晶块（持有 ${mats.cubes}）</i><span>多余装备变废为宝！兑换深渊门票去地下城选图刷必出史诗深渊柱</span>`,
      act: () => {
        if (mats.cubes < 30) return `无色小晶块不足（还差 ${30 - mats.cubes} 个，分解装备即可获取）`;
        mats.cubes -= 30;
        p.hellTickets = Math.min(999, (p.hellTickets || 0) + 1);
        sfx.shopBuy();
        return `兑换成功！深渊派对邀请函 +1（当前 x${p.hellTickets}）`;
      },
    },
    {
      cls: mats.cubes < 45 || mats.souls < 2 || wLv >= MAX_FORGE ? "off" : "",
      html: `<b style="color:#58d5ff">✦ 灵魂兑换：凯丽直通强化 +1</b><i>45 晶块 + 2 史诗灵魂</i><span>立即令当前武器「${esc(wItem?.name || "")}」免费强化 +1（当前 +${wLv}）</span>`,
      act: () => {
        if (wLv >= MAX_FORGE) return "当前武器已强化至最高 +12";
        if (mats.cubes < 45 || mats.souls < 2) return `材料不足（需要 45 晶块 + 2 灵魂，当前 ${mats.cubes} 晶块 / ${mats.souls} 灵魂）`;
        mats.cubes -= 45; mats.souls -= 2;
        p.forged[wid] = wLv + 1;
        applyLoadout(h);
        sfx.forgeSuccess();
        return `强化成功！${wItem?.name} 强化至 +${wLv + 1}！`;
      },
    },
    {
      cls: mats.souls < 10 ? "off" : "",
      html: `<b style="color:#ffcf40">👑 史诗灵魂跨界罐（100% 必出本职业史诗）</b><i>10 史诗灵魂（持有 ${mats.souls}）</i><span>优先解锁尚未收集的本职业史诗装备，非酋终极保底！</span>`,
      act: () => {
        if (mats.souls < 10) return `史诗灵魂不足（还差 ${10 - mats.souls} 个，分解稀有/史诗装备获取）`;
        mats.souls -= 10;
        const epics = allClassItems(h.classId).filter((x) => x.item.rarity === "epic");
        const owned = new Set(p.unlocked || []);
        const fresh = epics.filter((x) => !owned.has(x.id));
        const pool = fresh.length ? fresh : epics;
        const pick = pool[Math.floor(Math.random() * pool.length)];
        const res = collectLoot(p, pick.id, { toBag: true });
        if (isInteractiveBrowser()) {
          const reel = pool.map((x) => `[${RARITY[x.item.rarity].name}] ${x.item.name}`);
          startCeremony({
            kind: "pot", durationMs: 880, steps: 12,
            color: res?.rarity?.color || "#ffd347",
            reel,
            title: "🏺 土罐袖珍罐 · 正在摇奖…",
            doneTitle: `★ [${res?.rarity?.name || "稀有"}] ${res?.item?.name || ""} ★`,
            sub: res?.isNew ? "全新装备已收入背包！" : res?.storedInBag ? "重复装备已放入诺顿待分解包" : `重复折算返还 +${res?.bonusGold || 0} 金币`,
            onDoneSfx: () => sfx.epicBeam(),
          });
        } else {
          sfx.epicBeam();
        }
        return res?.isNew
          ? `★ 史诗跨界成功！解锁 [史诗] ${res.item.name}！`
          : `开出 [史诗] ${res.item.name}（已收入待分解背包）`;
      },
    },
  ];

  // List individual items sitting in p.bag for single-click disassembly
  bag.forEach((entry, idx) => {
    const found = findLootItem(entry.itemId);
    if (!found) return;
    const rar = RARITY[found.item.rarity];
    const y = DISMANTLE_YIELD[found.item.rarity] || DISMANTLE_YIELD.common;
    rows.push({
      html: `<b style="color:${rar.color}">[${rar.name}] ${esc(found.item.name)}</b><i>点击分解 → +${y.cubes}晶块${y.souls ? ` +${y.souls}灵魂` : ""} +${y.gold}G</i><span>${EQUIP_SLOTS[found.slot].name} · 多余装备，可点击单独分解</span>`,
      act: () => {
        const res = dismantleBagIndex(p, idx);
        if (!res) return "";
        sfx.breakProp();
        return `分解 [${rar.name}] ${found.item.name} → 晶块 +${res.cubes}${res.souls ? `、灵魂 +${res.souls}` : ""}、金币 +${res.gold}${res.jackpot ? "（大成功双倍！）" : ""}`;
      },
    });
  });
  return rows;
}

function dismantleFooter() {
  const p = game.progress;
  const m = p.mats || { cubes: 0, souls: 0 };
  return `无色小晶块 <em>${m.cubes || 0}</em>　史诗灵魂 <em>${m.souls || 0}</em>　待分解装备 <em>${(p.bag || []).length}/${MAX_BAG_ITEMS}</em>　（刷图重复装备自动存入此处）`;
}

function skillTreeRows() {
  const p = game.progress, h = game.hero;
  const avail = freeSp(p);
  const rows = SP_NODES.map((n) => {
    const cur = p.sp?.[n.id] || 0;
    const full = cur >= n.maxLv;
    const evoOn = n.evoLv && cur >= n.evoLv;
    const dots = "◆".repeat(cur) + "◇".repeat(n.maxLv - cur);
    const evoHtml = n.evoName
      ? ` · <strong style="color:${evoOn ? "#ffd347" : "#8f85a8"}">${evoOn ? "★ 已激活" : `LV.${n.evoLv} 解锁`} ${esc(n.evoName)}：${esc(n.evoDesc)}</strong>`
      : "";
    return {
      cls: full ? "worn" : avail <= 0 ? "off" : "",
      html: `<b style="color:${n.color}">[${n.tag}] ${esc(n.name)} · LV.${cur}/${n.maxLv}</b><i style="color:${full ? "#7ef0a6" : avail > 0 ? "#ffd347" : "#8f88a3"}">${dots} · ${full ? "已满级" : avail > 0 ? "消耗 1 SP 升级" : "SP 不足"}</i><span>每级 ${esc(n.perLv)} · ${esc(n.desc)}${evoHtml}</span>`,
      act: () => {
        if (full) return `${n.name} 已强化至最高级`;
        if (!upgradeSp(p, n.id)) return "可用 SP 不足（每升 1 级获得 2 SP，每次通关获得 1 SP）";
        applyLoadout(h);
        const nowLv = p.sp[n.id];
        const unlockedEvo = n.evoLv && nowLv === n.evoLv;
        if (unlockedEvo) sfx.epicBeam();
        else sfx.forgeSuccess();
        return unlockedEvo
          ? `★ 护石觉醒！「${n.name}」达到 LV.${nowLv}，激活【${n.evoName}】！`
          : `习得「${n.name}」LV.${nowLv}！`;
      },
    };
  });
  rows.push({
    cls: spentSp(p) > 0 ? "" : "off",
    html: `<b style="color:#8fe4ff">↺ 免费洗点（重置全部 SP 技能点）</b><i>已分配 ${spentSp(p)} / 总计 ${totalSp(p)} SP</i><span>100% 全额返还所有已消耗 SP，随时自由切换流派</span>`,
    act: () => {
      if (!resetSp(p)) return "当前尚未分配任何 SP 技能点";
      applyLoadout(h);
      sfx.coin();
      return `已重置全部技能点，返还 ${freeSp(p)} SP！`;
    },
  });
  return rows;
}

function skillTreeFooter() {
  const p = game.progress;
  return `剩余可用 <em>${freeSp(p)} SP</em>（总计 ${totalSp(p)} SP）　每升 1 级获得 2 SP，每次通关额外获得 1 SP`;
}

function titleEnchantRows() {
  const p = game.progress, h = game.hero;
  const wid = h.loadout.weapon;
  const wItem = EQUIP_SLOTS.weapon.items[wid];
  const curEnchant = p.enchants?.[wid] ? ENCHANT_CARDS[p.enchants[wid]] : null;
  const rows = [];

  // Titles section
  for (const t of TITLES) {
    const unlocked = isTitleUnlocked(p, t.id);
    const worn = p.title === t.id;
    rows.push({
      cls: worn ? "worn" : !unlocked ? "off" : "",
      html: `<b style="color:${unlocked ? t.color : "#8a829e"}">${unlocked ? "★" : "🔒"} 称号 · 【${esc(t.name)}】</b><i style="color:${worn ? "#ffd347" : unlocked ? "#7ef0a6" : "#8f88a3"}">${worn ? "已佩戴（点击卸下）" : unlocked ? "点击佩戴" : "未解锁"}</i><span>加成：${esc(t.bonusText)} · 条件：${esc(t.unlockText)}</span>`,
      act: () => {
        if (!unlocked) return `尚未解锁：${t.unlockText}`;
        if (worn) {
          equipTitle(p, null);
          applyLoadout(h);
          return `已卸下称号【${t.name}】`;
        }
        equipTitle(p, t.id);
        applyLoadout(h);
        sfx.questClear();
        return `已佩戴发光称号【${t.name}】！（角色头顶生效）`;
      },
    });
  }

  // Boss Enchantment Cards section
  for (const cid of ENCHANT_CARD_IDS) {
    const c = ENCHANT_CARDS[cid];
    const cnt = p.cards?.[cid] || 0;
    const applied = curEnchant?.id === cid;
    rows.push({
      cls: applied ? "worn" : cnt <= 0 ? "off" : "",
      html: `<b style="color:${c.color}">✦ 附魔宝珠 · ${esc(c.name)} (${c.element})</b><i style="color:${applied ? "#7ef0a6" : cnt > 0 ? "#ffd347" : "#8f88a3"}">持有 x${cnt}${applied ? " · 当前武器已附魔" : cnt > 0 ? ` · 点击附魔到「${esc(wItem?.name || "")}」` : ""}</i><span>${esc(c.desc)} · 获取：${esc(c.source)}</span>`,
      act: () => {
        if (applied) return `「${wItem?.name}」已经附魔了 ${c.name}`;
        if (cnt <= 0) return `尚未持有 ${c.name}（${c.source}）`;
        if (!applyEnchant(h.classId, p, wid, cid)) return "附魔失败";
        applyLoadout(h);
        sfx.epicBeam();
        return `附魔成功！「${wItem?.name}」获得了【${c.element}】魔力！`;
      },
    });
  }
  return rows;
}

function titleEnchantFooter() {
  const p = game.progress, h = game.hero;
  const wid = h.loadout.weapon;
  const wItem = EQUIP_SLOTS.weapon.items[wid];
  const tDef = p.title ? TITLE_MAP[p.title] : null;
  const enc = p.enchants?.[wid] ? ENCHANT_CARDS[p.enchants[wid]] : null;
  return `当前称号：<em>${tDef ? `【${tDef.name}】` : "无"}</em>　当前武器「${esc(wItem?.name || "")}」附魔：<em>${enc ? enc.name : "无"}</em>`;
}

function forgeRows() {
  const p = game.progress, h = game.hero;
  return options("weapon").map((id) => {
    const item = EQUIP_SLOTS.weapon.items[id], full = (p.forged[id] || 0) >= MAX_FORGE, cost = forgeCost(p, id);
    const locked = !isUnlocked(p, id);
    const atk = computeStats(h.classId, { ...h.loadout, weapon: id }, p).atk;
    return {
      id, item, full, cost, locked, atk,
      cls: h.loadout.weapon === id ? "worn" : full || locked || p.gold < cost ? "off" : "",
      html: `<b style="color:${RARITY[item.rarity].color}">${locked ? "🔒 " : ""}${item.name}${plusOf(id)}</b><i>${locked ? "未获得" : full ? "已满级" : `${cost} 金币`}</i><span>攻击 ${full ? atk : `${atk} → ${atk + FORGE_ATK}`}（100% 成功，不碎武器）</span>`,
      act: () => {
        if (locked) return "刷宝模式下需先掉落解锁这把武器";
        if (full) return "这把武器已强化至满级";
        if (!buyForge(h.classId, p, id)) return `金币不足，还差 ${cost - p.gold}`;
        applyLoadout(h);
        const newLv = p.forged[id];
        const tierCol = newLv >= 12 ? "#ffd347" : newLv >= 10 ? "#ff7ae6" : newLv >= 7 ? "#58d5ff" : "#8ce6ff";
        triggerWeaponStageSurge(1.0);
        if (isInteractiveBrowser()) {
          startCeremony({
            kind: "forge", durationMs: newLv >= 10 ? 1050 : 820, steps: 14,
            color: tierCol,
            title: `凯丽强化机 · 注入魔能 (${item.name} → +${newLv})`,
            doneTitle: `★ 强化成功！${item.name} +${newLv} ★`,
            sub: `面板攻击力提升 +${FORGE_ATK}（当前总攻 ${computeStats(h.classId, { ...h.loadout, weapon: id }, p).atk}）`,
            onDoneSfx: () => (newLv >= 10 ? sfx.epicBeam() : sfx.forgeSuccess()),
          });
        } else {
          sfx.forgeSuccess();
        }
        return `强化成功！${item.name} 强化至 +${newLv}`;
      },
    };
  });
}

function renderForgeStudio(rows) {
  const p = game.progress, h = game.hero;
  const sel = rows[view.index] || rows[0];
  const wid = sel?.id || h.loadout.weapon;
  const item = sel?.item || EQUIP_SLOTS.weapon.items[wid];
  const lv = p.forged[wid] || 0;
  const tier = forgeTierStyle(lv, item);
  const rar = RARITY[item?.rarity || "common"];
  const curLook = getWeaponStageLook();
  const canForgeNow = sel && !sel.locked && !sel.full && p.gold >= sel.cost;
  const lookBtns = [
    ["pixel", "像素 Hi-bit"],
    ["forge", "金属镀层"],
    ["aura", "秘境强光"],
  ].map(([id, label]) => `<button class="wlook-btn${curLook === id ? " on" : ""}" data-wlook="${id}">${label}</button>`).join("");

  const previewPills = rows.map((r, i) => {
    const col = RARITY[r.item.rarity].color;
    return `<button class="wselect-pill${i === view.index ? " on" : ""}${r.locked ? " off" : ""}" data-preview="${i}" style="${i === view.index ? `border-color:${col};color:${col}` : ""}">${r.locked ? "🔒" : ""}${esc(r.item.name)}${plusOf(r.id)}</button>`;
  }).join("");

  const listHtml = rows.map((r, i) => `<button class="item ${r.cls || ""}${i === view.index ? " cursor" : ""}" data-i="${i}">${r.html}</button>`).join("");

  return `<div class="forge-studio">
    <section class="wstage-pane">
      <div class="wstage-head">
        <div>
          <b style="color:${rar.color}">[${rar.name}] ${esc(item?.name || "")}${plusOf(wid)}</b>
          <small>${h.loadout.weapon === wid ? "当前装备中" : "强化工坊检视"} · ${sel?.locked ? "未解锁" : `攻击 ${sel?.full ? sel.atk : `${sel?.atk || 0} → ${(sel?.atk || 0) + FORGE_ATK}`}`}</small>
        </div>
        <span class="wstage-tier" style="color:${tier.col};border-color:${tier.col}66">${esc(tier.tier)}</span>
      </div>
      <div class="wstage-frame">
        <canvas class="wstage-canvas" width="384" height="184" data-wstage="${esc(wid)}" data-wlv="${lv}" data-wlocked="${sel?.locked ? "1" : "0"}"></canvas>
        <div class="wstage-looks">${lookBtns}</div>
        <span class="wstage-hint">移动/拖拽检视流光 · +7蓝 / +10粉 / +12炽金</span>
      </div>
      <div class="wstage-pills">${previewPills}</div>
      <div class="wstage-cta">
        <button class="btn primary" data-i="${view.index}" ${canForgeNow ? "" : "disabled"}>${sel?.locked ? "🔒 尚未获得此武器" : sel?.full ? "★ 已达最高 +12 满级" : `🔨 强化至 +${lv + 1}（消耗 ${sel.cost} 金币）`}</button>
      </div>
    </section>
    <div class="list forge-list">${listHtml}</div>
  </div>`;
}

function forgeFooter() {
  const p = game.progress;
  return `等级 <em>LV.${level(p)}</em>（EXP ${p.exp}/${expNeeded(level(p))}）　持有 <em>${p.gold}</em> 金币　每级强化攻击 +${FORGE_ATK}，最高 +${MAX_FORGE}`;
}

function equipRows() {
  const h = game.hero, slot = view.slot;
  return options(slot).map((id) => {
    const item = EQUIP_SLOTS[slot].items[id];
    const unlocked = !item || isUnlocked(game.progress, id);
    const act = () => {
      if (!unlocked) return "刷宝模式下需打怪、开宝箱或击败 Boss 掉落解锁";
      if (!canChangeGear()) return "战斗中不能换装，请回到城镇或补给室";
      equip(h, slot, id);
      return "";
    };
    const cls = h.loadout[slot] === id ? "worn" : !unlocked ? "off" : "";
    return { id, item, unlocked, cls, act };
  });
}

function equipFooter() {
  const col = collectionStats(game.hero.classId, game.progress);
  const modeTag = game.progress.lootMode ? "刷宝解锁" : "全装试玩";
  return `图鉴收集 <em>${col.count}/${col.total}</em>（${modeTag}）　${canChangeGear() ? "安全区：点击或按 Enter 即可换装" : "战斗区：当前仅可查看属性与使用药水，回城镇可换装"}`;
}

function questRows() {
  const p = game.progress;
  return QUESTS.map((q) => {
    const st = questState(q, p);
    const badge = st.claimed ? `<i style="color:#7ef0a6">✓ 已完成</i>`
      : st.ready ? `<i style="color:#ffd347">★ 可领取奖励！</i>`
      : `<i>进度 ${st.cur}/${st.target}</i>`;
    return {
      cls: st.ready ? "worn" : st.claimed ? "off" : "",
      html: `<b style="color:${st.ready ? "#ffd347" : st.claimed ? "#8f88a3" : "#f2ebff"}">${esc(q.title)}</b>${badge}<span>${esc(q.desc)} · 奖励：${q.gold} 金币 + ${q.exp} EXP</span>`,
      act: () => {
        if (st.claimed) return "该任务奖励已领取";
        if (!st.ready) return `任务尚未达成（当前 ${st.cur}/${st.target}）`;
        const res = claimQuest(q.id, p);
        if (!res) return "";
        awardExp(res.exp);
        sfx.questClear();
        return `任务「${q.title}」完成！获得 ${res.gold} 金币与 ${res.exp} 经验！`;
      },
    };
  });
}

function questFooter() {
  const p = game.progress;
  const done = (p.claimedQuests || []).length;
  return `已完成任务 <em>${done}/${QUESTS.length}</em>　持有金币 <em>${p.gold} G</em>　LV.${level(p)}`;
}

function shopRows() {
  const p = game.progress, h = game.hero;
  const wid = h.loadout.weapon, wItem = EQUIP_SLOTS.weapon.items[wid], wLv = p.forged[wid] || 0;
  return [
    {
      cls: h.hpPots >= MAX_POTS || p.gold < 120 ? "off" : "",
      html: `<b style="color:#ff8a96">生命药剂（红瓶）</b><i>120 金币 · 持有 ${h.hpPots}/${MAX_POTS}</i><span>战斗中按 1 立刻回复 45% 最大生命</span>`,
      act: () => {
        if (h.hpPots >= MAX_POTS) return "红瓶已携带满额";
        if (p.gold < 120) return `金币不足，还差 ${120 - p.gold}`;
        p.gold -= 120; h.hpPots += 1; sfx.shopBuy();
        return "购买成功！红瓶 +1";
      },
    },
    {
      cls: h.mpPots >= MAX_POTS || p.gold < 100 ? "off" : "",
      html: `<b style="color:#82cbff">魔法药剂（蓝瓶）</b><i>100 金币 · 持有 ${h.mpPots}/${MAX_POTS}</i><span>战斗中按 2 立刻回复 55% 最大魔力</span>`,
      act: () => {
        if (h.mpPots >= MAX_POTS) return "蓝瓶已携带满额";
        if (p.gold < 100) return `金币不足，还差 ${100 - p.gold}`;
        p.gold -= 100; h.mpPots += 1; sfx.shopBuy();
        return "购买成功！蓝瓶 +1";
      },
    },
    {
      cls: game.tokens >= MAX_TOKENS || p.gold < 350 ? "off" : "",
      html: `<b style="color:#9fe8ff">复活币</b><i>350 金币 · 持有 ${game.tokens}/${MAX_TOKENS}</i><span>阵亡时原地满血满蓝复活并震飞周围敌人</span>`,
      act: () => {
        if (game.tokens >= MAX_TOKENS) return "复活币已达到上限";
        if (p.gold < 350) return `金币不足，还差 ${350 - p.gold}`;
        p.gold -= 350; game.tokens += 1; sfx.shopBuy();
        return "购买成功！复活币 +1";
      },
    },
    {
      cls: game.blessing ? "worn" : p.gold < 400 ? "off" : "",
      html: `<b style="color:#ffe275">神圣祝福药剂</b><i>${game.blessing ? "已生效" : "400 金币"}</i><span>本局刷图全伤害 +15%，持续至通关或返回城镇</span>`,
      act: () => {
        if (game.blessing) return "神圣祝福已经生效中";
        if (p.gold < 400) return `金币不足，还差 ${400 - p.gold}`;
        p.gold -= 400; game.blessing = true; sfx.potion();
        return "饮用成功！本局伤害 +15%！";
      },
    },
    {
      cls: p.gold < 450 ? "off" : "",
      html: `<b style="color:#ffcf40">🏺 土罐 · 随机装备袖珍罐</b><i>450 金币</i><span>DNF 招牌开罐！随机开出本职业稀有或史诗装备（重复自动折算金币）</span>`,
      act: () => {
        if (p.gold < 450) return `金币不足，还差 ${450 - p.gold}`;
        p.gold -= 450;
        const pool = allClassItems(h.classId).filter((x) => x.item.rarity !== "common");
        const owned = new Set(p.unlocked || []);
        const fresh = pool.filter((x) => !owned.has(x.id));
        const src = fresh.length ? fresh : pool;
        const pick = src[Math.floor(Math.random() * src.length)];
        const res = collectLoot(p, pick.id, { toBag: true });
        if (isInteractiveBrowser()) {
          const reel = pool.map((x) => `[${RARITY[x.item.rarity].name}] ${x.item.name}`);
          startCeremony({
            kind: "pot", durationMs: 880, steps: 12,
            color: res?.rarity?.color || "#ffd347",
            reel,
            title: "🏺 土罐袖珍罐 · 正在摇奖…",
            doneTitle: `★ [${res?.rarity?.name || "稀有"}] ${res?.item?.name || ""} ★`,
            sub: res?.isNew ? "全新装备已收入背包！" : res?.storedInBag ? "重复装备已放入诺顿待分解包" : `重复折算返还 +${res?.bonusGold || 0} 金币`,
            onDoneSfx: () => sfx.epicBeam(),
          });
        } else {
          sfx.epicBeam();
        }
        return res?.isNew
          ? `★ 欧皇开罐！获得 [${res.rarity.name}] ${res.item.name}（已收入背包）！`
          : res?.storedInBag
            ? `开出 [${res.rarity.name}] ${res.item.name}（重复，已放入诺顿分解包）`
            : `开出 [${res.rarity.name}] ${res.item.name}（已拥有，折算返还 ${res.bonusGold} 金币）`;
      },
    },
    {
      cls: wLv >= MAX_FORGE || p.gold < 600 ? "off" : "",
      html: `<b style="color:#d66bff">凯丽直通强化券 (+1)</b><i>${wLv >= MAX_FORGE ? "当前武器已满级" : "600 金币"}</i><span>无视阶段费用，立刻令「${esc(wItem?.name || "当前武器")}」强化 +1（当前 +${wLv}）</span>`,
      act: () => {
        if (wLv >= MAX_FORGE) return "当前武器已达最高 +12";
        if (p.gold < 600) return `金币不足，还差 ${600 - p.gold}`;
        p.gold -= 600;
        p.forged[wid] = wLv + 1;
        applyLoadout(h);
        sfx.forgeSuccess();
        return `强化券生效！${wItem?.name} 强化至 +${wLv + 1}！`;
      },
    },
    {
      cls: p.gold < 800 ? "off" : "",
      html: `<b style="color:#c57cff">✦ 暗影魔能宝珠（武器附魔卡）</b><i>800 金币 · 持有 x${p.cards?.shadow_card || 0}</i><span>在「称号与附魔」页附魔武器：赋予暗属性 +8% 伤害与命中回蓝</span>`,
      act: () => {
        if (p.gold < 800) return `金币不足，还差 ${800 - p.gold}`;
        p.gold -= 800;
        grantCard(p, "shadow_card", 1);
        sfx.epicBeam();
        return "购买成功！暗影魔能宝珠 +1（请前往「称号与附魔」页使用）";
      },
    },
    {
      cls: p.gold < 500 ? "off" : "",
      html: `<b style="color:#f0abfc">🔥 深渊派对邀请函</b><i>500 金币 · 持有 x${p.hellTickets || 0}</i><span>在「地下城选图」开启深渊派对，击碎深渊柱击败强敌 100% 闪光出史诗！</span>`,
      act: () => {
        if (p.gold < 500) return `金币不足，还差 ${500 - p.gold}`;
        p.gold -= 500;
        p.hellTickets = Math.min(999, (p.hellTickets || 0) + 1);
        sfx.shopBuy();
        return `购买成功！深渊派对邀请函 +1（当前 x${p.hellTickets}）`;
      },
    },
  ];
}

function shopFooter() {
  const p = game.progress;
  return `欢迎光临赛丽亚旅馆！当前持有 <em>${p.gold} 金币</em>　复活币 <em>x${game.tokens}</em>`;
}

function difficultyRows() {
  const cur = currentDifficulty(game.progress).id;
  const lv = level(game.progress);
  return DIFFICULTY_ORDER.map((id) => {
    const d = DIFFICULTIES[id];
    return {
      cls: cur === id ? "worn" : "",
      html: `<b style="color:${d.color}">${d.name} · ${d.tag}</b><i>推荐 LV.${d.recLv}${lv < d.recLv ? " (越级挑战)" : ""} · 收益 ×${d.rewardMul.toFixed(1)}</i><span>${d.desc}</span>`,
      act: () => {
        game.progress.difficulty = id;
        sfx.coin();
        return `副本难度已切换为「${d.name}」（进入地牢房间生效）`;
      },
    };
  });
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

function voicePackRows() {
  const curCls = game.hero?.classId || "swordsman";
  const ordered = [
    ...VOICE_CLIPS.filter((id) => VOICE_META[id]?.cls === curCls),
    ...VOICE_CLIPS.filter((id) => VOICE_META[id]?.cls !== curCls),
  ];
  const rows = [
    {
      cls: "worn",
      html: `<b style="color:#ffd347">🔊 试听当前职业觉醒 / 必杀语音</b><i>内置日系专业声优 (効果音ラボ)</i><span>点击立刻试听当前职业的日系声优战斗配音（也可直接替换为你本地的 DNF 原版 .ogg / .mp3 语音）</span>`,
      act: () => {
        sfx.unlock();
        voice.attach(sfx.ctx, sfx.out);
        const clipId = `${curCls}_awaken`;
        voice.playClip(clipId, { urgent: true, gain: 1.1 });
        return `正在试听「${VOICE_META[clipId]?.name || clipId}」`;
      },
    },
  ];
  for (const id of ordered) {
    const meta = VOICE_META[id];
    const src = voice.clipSource(id);
    const isCustom = src.kind === "custom";
    const badgeColor = isCustom ? "#f4c96b" : "#7ef0a6";
    const badgeText = isCustom ? `DNF 自定义 · ${src.name}` : src.name;
    rows.push({
      cls: isCustom ? "worn" : "",
      html: `<b>${meta.cls === curCls ? "★ " : ""}${esc(meta.name)}</b><i style="color:${badgeColor}">${esc(badgeText)}</i><span>${esc(meta.hint)}　·　点击导入本地 OGG / MP3 / WAV（永久保存）</span>`,
      act: () => {
        sfx.unlock();
        voice.attach(sfx.ctx, sfx.out);
        const input = document.createElement("input");
        input.type = "file";
        input.accept = "audio/*,.ogg,.mp3,.wav,.m4a,.flac";
        input.onchange = async () => {
          const file = input.files?.[0];
          if (!file) return;
          const ok = await voice.setCustomClip(id, file, file.name);
          if (!ok) {
            view.note = `导入失败：无法解码音频文件 ${file.name}`;
          } else {
            voice.playClip(id, { urgent: true, gain: 1.1 });
            view.note = `已导入并试听「${meta.name}」：${file.name}`;
          }
          draw();
        };
        input.click();
        return "";
      },
    });
  }
  rows.push({
    cls: voice.customClips.size ? "" : "off",
    html: `<b>恢复默认日系声优配音</b><span>清空已导入的自定义语音包，恢复内置日系专业声优战斗语音</span>`,
    act: () => {
      if (!voice.customClips.size) return "当前全部为内置真人战斗呐喊，无需重置";
      if (!confirm("确定清空所有已导入的自定义语音吗？")) return "";
      voice.clearAllCustomClips().then(() => {
        view.note = "已恢复默认真人战斗呐喊";
        draw();
      });
      return "正在恢复…";
    },
  });
  return rows;
}

function voicePackFooter() {
  const customCnt = VOICE_CLIPS.filter((id) => voice.clipSource(id).kind === "custom").length;
  return `已导入自定义语音 <em>${customCnt}/${VOICE_CLIPS.length}</em>　内置音声：ユーフルカ / 効果音ラボ　·　支持导入你自己的 DNF <em>sounds_char_swordman.npk</em> 解包 .ogg！`;
}

function saveRows() {
  const p = game.progress, h = game.hero;
  const col = collectionStats(h.classId, p);
  const vols = [1, 0.75, 0.5, 0.25, 0];
  const nextVol = (v) => vols[(vols.findIndex((x) => Math.abs(x - v) < 0.05) + 1) % vols.length];
  const zLabels = { auto: "自动（仅触屏开启）", on: "始终开启", off: "关闭" };
  const zNext = { auto: "on", on: "off", off: "auto" };

  return [
    {
      html: `<b>🎵 背景音乐音量：${Math.round(settings.bgmVol * 100)}%</b><span>点击切换（100% / 75% / 50% / 25% / 静音）</span>`,
      act: () => {
        settings.bgmVol = nextVol(settings.bgmVol);
        saveSettings();
        bgm.refreshVolume();
        return `背景音乐音量已设为 ${Math.round(settings.bgmVol * 100)}%`;
      },
    },
    {
      html: `<b>🔊 战斗音效音量：${Math.round(settings.sfxVol * 100)}%</b><span>点击切换（100% / 75% / 50% / 25% / 静音）</span>`,
      act: () => {
        settings.sfxVol = nextVol(settings.sfxVol);
        saveSettings();
        if (settings.sfxVol > 0) sfx.coin();
        return `战斗音效音量已设为 ${Math.round(settings.sfxVol * 100)}%`;
      },
    },
    {
      html: `<b>🗣️ 角色技能语音：${Math.round((settings.voiceVol ?? 1) * 100)}%</b><span>释放技能与觉醒时触发角色热血语音（点击切换音量/关闭）</span>`,
      act: () => {
        settings.voiceVol = nextVol(settings.voiceVol ?? 1);
        saveSettings();
        if (settings.voiceVol > 0) voice.playSkill(h.classId, h.slots.weapon, { isAwaken: true, audioCtx: sfx.ctx, audioOut: sfx.out });
        return settings.voiceVol > 0 ? `技能语音音量已设为 ${Math.round(settings.voiceVol * 100)}%` : "已关闭角色技能语音";
      },
    },
    {
      html: `<b>💥 打击震屏效果：${settings.shake ? "开启" : "关闭"}</b><span>重击、觉醒与 Boss 砸地时的画面震动反馈</span>`,
      act: () => {
        settings.shake = !settings.shake;
        saveSettings();
        return settings.shake ? "已开启打击震屏" : "已关闭打击震屏";
      },
    },
    {
      html: `<b>✨ WebGL2 后处理画质：${settings.postFx !== false ? "开启（辉光 + 冲击波色差 + 区域调色）" : "关闭（省电模式）"}</b><span>为觉醒、史诗金光、熔岩热浪与重击添加实时 Bloom 泛光、径向扭曲与电影色彩分级</span>`,
      act: () => {
        settings.postFx = settings.postFx === false;
        saveSettings();
        return settings.postFx ? "已开启 WebGL2 后处理画质" : "已关闭后处理（已切换省电模式）";
      },
    },
    {
      html: `<b>⌨️ 电脑键盘方案：${settings.keyScheme === "dnf" ? "正统 DNF（↑↓←→ 移动 + ASDFGH / QWERTY 技能）" : "WASD 街机（WASD 移动 + JKUIOL 技能）"}</b><span>正统 DNF 模式：↑↓←→ 移动、X 普攻、C 跳跃、Space 后跳、ASDFGH / QWERTY 放全技能</span>`,
      act: () => {
        settings.keyScheme = settings.keyScheme === "dnf" ? "wasd" : "dnf";
        saveSettings();
        return settings.keyScheme === "dnf"
          ? "已切换为「正统 DNF 键位」：↑↓←→ 移动，X 普攻，C 跳，Space 后跳，ASDFGH / QWERTY 技能！"
          : "已切换为「WASD 街机键位」：WASD 移动，J 普攻，Space 跳，L 后跳，KUIO 技能";
      },
    },
    {
      html: `<b>🎯 近战 Z 轴智能吸附：${zLabels[settings.zAssist] || zLabels.auto}</b><span>手游级辅助：普攻时轻微向身前同排敌人对齐，避免摇杆错位打空</span>`,
      act: () => {
        settings.zAssist = zNext[settings.zAssist] || "auto";
        saveSettings();
        return `近战 Z 轴吸附已切换为：${zLabels[settings.zAssist]}`;
      },
    },
    {
      html: `<b>📋 一键复制存档码（手机 ↔ 电脑跨设备同步）</b><span>复制一串 DNF1 存档码，发到微信/备忘录即可在另一台设备粘贴恢复</span>`,
      act: () => {
        const code = exportSaveCode();
        if (navigator.clipboard?.writeText) {
          navigator.clipboard.writeText(code).then(() => {
            view.note = "已复制存档码到剪贴板！在另一台设备粘贴导入即可";
            draw();
          }).catch(() => { prompt("请长按全选复制下方存档码：", code); });
          return "正在复制存档码…";
        }
        prompt("请全选复制下方存档码：", code);
        return "已弹出存档码窗口";
      },
    },
    {
      html: `<b>📥 粘贴导入存档码</b><span>粘贴此前复制的 DNF1 存档码，立即恢复全部角色与装备进度</span>`,
      act: () => {
        const code = prompt("请粘贴 DNF1 存档码（导入将覆盖当前进度）：");
        if (!code) return "";
        try {
          importSaveCode(code);
          closeMenu();
          startRun();
          return "";
        } catch (err) {
          return `存档码无效：${err.message}`;
        }
      },
    },
    {
      html: `<b>🎼 管理自定义音乐包 & DNF 声优语音包</b><span>已内置 7 首立体声场景 BGM 与日配声优，也可导入本地 MP3 / OGG 替换</span>`,
      act: () => {
        view.context = "audio";
        openPage("music");
        return "";
      },
    },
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
    { html: "<b>导出存档文件 (JSON)</b><span>下载本地 JSON 备份文件</span>", act: () => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([exportSave()], { type: "application/json" }));
      a.download = "dnf-pure-arcade-save.json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      return "已导出";
    } },
    { html: "<b>导入存档文件 (JSON)</b><span>用备份文件覆盖当前进度</span>", act: () => {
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

function useMenuPotion(kind) {
  const h = game.hero;
  if (!h) return;
  if (kind === "hp") {
    if (h.hpPots <= 0) { view.note = "红瓶已用完"; return; }
    if (h.hp >= h.maxHp) { view.note = "当前生命已满"; return; }
    h.hpPots -= 1;
    const heal = Math.round(h.maxHp * 0.45);
    h.hp = Math.min(h.maxHp, h.hp + heal);
    h.lagHp = h.hp;
    sfx.potion();
    view.note = `使用了生命药剂，恢复 ${heal} 点 HP`;
  } else if (kind === "mp") {
    if (h.mpPots <= 0) { view.note = "蓝瓶已用完"; return; }
    if (h.mp >= h.maxMp) { view.note = "当前魔力已满"; return; }
    h.mpPots -= 1;
    const rec = Math.round(h.maxMp * 0.55);
    h.mp = Math.min(h.maxMp, h.mp + rec);
    sfx.potion();
    view.note = `使用了魔法药剂，恢复 ${rec} 点 MP`;
  }
}

function openPage(page) {
  clearCeremony();
  unmountWeaponStage();
  if (view.page === "music" && page !== "music") bgm.setPreview(null);
  view.page = page;
  view.note = "";
  view.index = Math.max(0, PAGES[page].rows().findIndex((r) => r.cls === "worn"));
}
function openSlot(slot) {
  view.slot = slot;
  openPage("equip");
}

export function openMenu(atTown, startPage = null) {
  if (game.mode !== "play") return;
  game.mode = "menu";
  view.atTown = atTown || canChangeGear();
  releaseInput();
  const target = startPage || (atTown ? "forge" : "equip");
  view.context = contextForPage(target);
  openPage(target);
  sfx.uiClick();
  panel.hidden = false;
  draw();
}

export function closeMenu() {
  clearCeremony();
  unmountWeaponStage();
  if (game.mode !== "menu") return;
  bgm.setPreview(null);
  game.mode = "play";
  panel.hidden = true;
}

export function toggleMenu() {
  if (game.mode === "menu") closeMenu();
  else openMenu(canChangeGear(), "equip");
}

function choose(index) {
  const rows = PAGES[view.page].rows();
  if (index < 0 || index >= rows.length) return;
  view.index = index;
  view.note = rows[index].act();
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

function renderCharacterAndBag(rows) {
  const h = game.hero, p = game.progress, cls = CLASSES[h.classId];
  const lv = level(p), need = expNeeded(lv);
  const expPct = Math.min(100, Math.round(((p.exp || 0) / Math.max(1, need)) * 100));
  const curStats = computeStats(h.classId, h.loadout, p);
  const selRow = rows[view.index] || rows[0];
  const previewLoadout = selRow && selRow.unlocked ? { ...h.loadout, [view.slot]: selRow.id } : h.loadout;
  const nextStats = computeStats(h.classId, previewLoadout, p);
  const fame = combatPower(curStats, p);

  const fmtDiff = (a, b, suffix = "") => {
    if (a === b) return `<b>${a}${suffix}</b>`;
    const clsName = b > a ? "hi" : "dn";
    return `<b class="${clsName}">${a} → ${b}${suffix}</b>`;
  };
  const pct = (v) => `${Math.round(v * 100)}%`;

  // Left-side paperdoll equipped slot button
  const pdSlot = (slot) => {
    const id = h.loadout[slot];
    const item = id ? EQUIP_SLOTS[slot].items[id] : null;
    const rar = item ? item.rarity : "common";
    const col = item ? RARITY[rar].color : "#7e7496";
    const plus = id && p.forged[id] ? `<span class="plus-tag">+${p.forged[id]}</span>` : "";
    return `<button class="pd-slot rar-${rar}${slot === view.slot ? " on" : ""}" data-slot="${slot}">
      ${plus}
      <small>${EQUIP_SLOTS[slot].name}</small>
      <div class="item-ico">${itemSvg(slot, id, col)}</div>
      <span class="pd-name" style="color:${col}">${item ? esc(item.name) : "未装备"}</span>
    </button>`;
  };

  const m = curStats.mods;
  const modRow = (label, valStr, active) => `<div class="stat-row"><span>${label}</span><b class="${active ? "mod-on" : ""}">${valStr}</b></div>`;
  const skIco = (id, kind = null) => `<i class="sk-ico" style="${skillIconCss(id, h.classId, kind)}"></i>`;
  const skillTag = (slotKey) => {
    const id = h.slots[slotKey], sk = SKILLS[id];
    return `${skIco(id)}${sk.name}(${skillCost(h, id)}蓝/${skillCooldown(h, slotKey).toFixed(1)}s)`;
  };
  const titleDef = p.title ? TITLE_MAP[p.title] : null;
  const encDef = curStats.enchant;

  const charSheetHtml = `<section class="char-sheet">
    <div class="char-head">
      <div class="char-title"><b>${esc(cls.name)}</b><span class="lv-pill">LV.${lv}</span>${titleDef ? `<span class="lv-pill" style="color:${titleDef.color};border-color:${titleDef.color}">【${esc(titleDef.name)}】</span>` : ""}</div>
      <span class="fame-pill">战力 ${fame}</span>
    </div>
    <div class="exp-wrap">
      <div class="exp-bar"><i style="width:${expPct}%"></i></div>
      <div class="exp-meta"><span>EXP ${p.exp} / ${need}</span><span>剩余 SP ${freeSp(p)} · 通关 ${p.clears} 次</span></div>
    </div>
    <div class="paperdoll">
      <div class="pd-col">${pdSlot("weapon")}${pdSlot("armor")}</div>
      <div class="pd-center">
        <img class="pd-port" src="assets/portraits/${esc(h.classId)}.png" alt="${esc(cls.name)}" />
        <div class="pd-grad"></div>
        <div class="pd-role">${esc(cls.role)}${encDef ? ` · <span style="color:${encDef.color}">${encDef.tag}附魔</span>` : ""}</div>
      </div>
      <div class="pd-col">${pdSlot("relic")}${pdSlot("ring")}</div>
    </div>
    <div class="stat-section-title"><span>人物属性面板</span><small style="color:#9c90b8">HP ${Math.ceil(h.hp)}/${h.maxHp} · MP ${Math.floor(h.mp)}/${h.maxMp}</small></div>
    <div class="stat-grid">
      <div class="stat-row"><span>攻击力</span>${fmtDiff(curStats.atk, nextStats.atk)}</div>
      <div class="stat-row"><span>生命上限</span>${fmtDiff(curStats.maxHp, nextStats.maxHp)}</div>
      <div class="stat-row"><span>魔法上限</span><b>${curStats.maxMp}</b></div>
      <div class="stat-row"><span>移速/冲刺</span><b>${Math.round(cls.walk[0] * (1 + (m.moveSpd || 0)))}/${Math.round(cls.run[0] * (1 + (m.moveSpd || 0)))}</b></div>
      ${modRow("暴击率", `${Math.round((0.24 + (m.crit || 0)) * 100)}%`, (m.crit || 0) > 0)}
      ${modRow("技能增伤", `+${(m.skillDmg * 100).toFixed(1)}%`, m.skillDmg > 0)}
      ${modRow("伤害减免", `-${pct(m.dmgReduce || 0)}`, (m.dmgReduce || 0) > 0)}
      ${modRow("武器附魔", encDef ? `${encDef.element}+${pct(encDef.dmgBonus)}` : "无", !!encDef)}
      ${modRow("背击增伤", `+${pct(m.back)}`, m.back > 0)}
      ${modRow("浮空增伤", `+${pct(m.air)}`, m.air > 0)}
      ${modRow("战技减CD", `-${pct((m.weaponCd || 0) + (m.allCd || 0))}`, (m.weaponCd || 0) + (m.allCd || 0) > 0)}
      ${modRow("技能减蓝", `-${pct(m.mpCost)}`, m.mpCost > 0)}
      ${modRow("金币/经验", `+${pct(m.gold)}`, m.gold > 0)}
      ${modRow("击杀回蓝", `+${m.killMp} MP`, m.killMp > 0)}
    </div>
    <div class="skill-strip">
      ${(curStats.activeSets || []).length
        ? curStats.activeSets.map((st) => `<div style="color:${st.color}">★ <b>${esc(st.name)} (${st.count}件)</b>：${esc(st.count >= 3 ? `${st.bonus2} / ${st.bonus3}` : st.bonus2)}</div>`).join("")
        : `<div style="color:#8f85a8">套装效果：装备 2/3 件同系列装备可激活【血狱魔神 / 天雷逐空 / 星辉奥术】套装特效</div>`}
      ${settings.keyScheme === "dnf"
        ? `<div class="sk-line"><kbd>A/Q</kbd> ${skillTag("launcher")}　<kbd>S/W</kbd> ${skIco(h.slots.talent)}${SKILLS[h.slots.talent].name}　<kbd>Z</kbd> ${skIco(`grab_${h.classId}`, "grab")}抓取</div>
           <div class="sk-line"><kbd>D/E</kbd> ${skillTag("weapon")}　<kbd>F/R</kbd> ${skIco(h.slots.weapon2)}${SKILLS[h.slots.weapon2].name}</div>
           <div class="sk-line"><kbd>G/T</kbd> ${skillTag("relic")}　<kbd>H/Y</kbd> ${skillTag("awaken")}</div>`
        : `<div class="sk-line"><kbd>K</kbd> ${skillTag("launcher")} → ${skIco(h.slots.talent)}${SKILLS[h.slots.talent].name}　<kbd>G</kbd> ${skIco(`grab_${h.classId}`, "grab")}抓取</div>
           <div class="sk-line"><kbd>U</kbd> ${skillTag("weapon")} → ${skIco(h.slots.weapon2)}${SKILLS[h.slots.weapon2].name}</div>
           <div class="sk-line"><kbd>I</kbd> ${skillTag("relic")}　<kbd>O</kbd> ${skillTag("awaken")}</div>`}
    </div>
  </section>`;

  // Right-side Backpack Category Tabs
  const navHtml = `<nav>${SLOT_IDS.map((s) => {
    const opts = options(s).filter(Boolean);
    const ownedCnt = opts.filter((id) => isUnlocked(p, id)).length;
    const worn = EQUIP_SLOTS[s].items[h.loadout[s]];
    return `<button data-slot="${s}" class="${s === view.slot ? "on" : ""}"><small>${EQUIP_SLOTS[s].name} (${ownedCnt}/${opts.length})</small>${worn ? esc(worn.name) : "空"}</button>`;
  }).join("")}</nav>`;

  // Right-side Visual Backpack Grid
  const gridHtml = `<div class="bag-grid">${rows.map((r, i) => {
    const item = r.item;
    const rar = item ? item.rarity : "common";
    const col = item ? RARITY[rar].color : "#9a91ad";
    const plus = r.id && p.forged[r.id] ? `<span class="tag-plus">+${p.forged[r.id]}</span>` : "";
    const wornTag = h.loadout[view.slot] === r.id ? `<span class="tag-worn">已装备</span>` : "";
    const subTxt = !item ? "清空此装备栏" : !r.unlocked ? "🔒 未获得" : item.atk ? `攻击 ${item.atk > 0 ? "+" : ""}${item.atk}` : RARITY[rar].name;
    return `<button class="bag-cell rar-${rar} ${r.cls || ""}${i === view.index ? " cursor" : ""}" data-i="${i}">
      <div class="cell-top">
        <div class="item-ico">${itemSvg(view.slot, r.id, r.unlocked ? col : "#6f6687")}</div>
        <div class="cell-meta">
          <b style="color:${r.unlocked ? col : "#8e85a6"}">${!r.unlocked ? "🔒 " : ""}${item ? esc(item.name) : "不装备"}</b>
          <small>${subTxt}</small>
        </div>
      </div>
      <div class="cell-badges">${wornTag}${plus}${item ? `<span class="tag-rar" style="color:${col}">${RARITY[rar].name}</span>` : ""}</div>
    </button>`;
  }).join("")}</div>`;

  // Selected Item Inspector Card
  let inspHtml = "";
  if (selRow) {
    const item = selRow.item;
    const isWorn = h.loadout[view.slot] === selRow.id;
    if (!item) {
      inspHtml = `<div class="inspector">
        <div class="insp-head"><b>卸下当前${EQUIP_SLOTS[view.slot].name}</b>${isWorn ? `<span class="tag-worn">当前</span>` : ""}</div>
        <div class="insp-desc">卸下后将移除该部位附带的词条加成。</div>
        <div class="insp-actions">${canChangeGear() && !isWorn ? `<button class="btn primary" data-i="${view.index}">卸下装备 (Enter)</button>` : ""}</div>
      </div>`;
    } else {
      const rar = RARITY[item.rarity];
      const slotKey = EQUIP_SLOTS[view.slot].key;
      const sk1Id = itemSkill(item, h.classId);
      const sk1 = SKILLS[sk1Id];
      const sk2 = SKILLS[item.skill2];
      const atkDelta = nextStats.atk - curStats.atk;
      const hpDelta = nextStats.maxHp - curStats.maxHp;
      const diffParts = [];
      if (atkDelta !== 0) diffParts.push(`攻击 ${atkDelta > 0 ? `+${atkDelta}` : atkDelta}`);
      if (hpDelta !== 0) diffParts.push(`生命 ${hpDelta > 0 ? `+${hpDelta}` : hpDelta}`);
      const isWeaponPreview = view.slot === "weapon" && selRow.id;
      const wLv = isWeaponPreview ? (p.forged[selRow.id] || 0) : 0;
      const miniStageHtml = isWeaponPreview
        ? `<div class="insp-wstage"><canvas class="wstage-mini" width="208" height="94" data-wstage="${esc(selRow.id)}" data-wlv="${wLv}" data-wlocked="${selRow.unlocked ? "0" : "1"}" data-wcompact="1"></canvas></div>`
        : "";
      inspHtml = `<div class="inspector${isWeaponPreview ? " has-wstage" : ""}">
        ${miniStageHtml}
        <div class="insp-body">
          <div class="insp-head">
            <b style="color:${rar.color}">[${rar.name}] ${esc(item.name)}${plusOf(selRow.id)}</b>
            <span style="font-size:11px;color:${atkDelta >= 0 && hpDelta >= 0 ? "#7ef0a6" : "#ff9aa3"}">${diffParts.length ? `替换预览：${diffParts.join(" · ")}` : isWorn ? "当前穿戴中" : "属性持平"}</span>
          </div>
          ${sk1 ? `<div class="insp-skill">${skIco(sk1Id)}<kbd>${slotKey}</kbd> <b>${sk1.name}</b>：${sk1.desc}</div>` : ""}
          ${sk2 ? `<div class="insp-skill">${skIco(item.skill2)}<kbd>再按</kbd> <b>${sk2.name}</b>：${sk2.desc}</div>` : ""}
          ${item.set && SETS[item.set] ? `<div class="insp-skill" style="border-color:${SETS[item.set].color}44"><b style="color:${SETS[item.set].color}">✦ 套装 · ${esc(SETS[item.set].name)} (${curStats.sets?.[item.set] || 0}/3)</b>：${esc(SETS[item.set].bonus2)}；${esc(SETS[item.set].bonus3)}</div>` : ""}
          <div class="insp-desc">${!selRow.unlocked ? "🔒 刷宝解锁模式：通过击杀怪物、开启宝箱或击败领主掉落解锁。" : esc(item.desc || "佩戴后立刻生效对应技能与属性。")}</div>
          <div class="insp-actions">
            ${canChangeGear() && selRow.unlocked && !isWorn ? `<button class="btn primary" data-i="${view.index}">装备此物品 (Enter)</button>` : ""}
            ${view.atTown && view.slot === "weapon" && selRow.unlocked ? `<button class="btn" data-page="forge">前往凯丽强化 →</button>` : ""}
          </div>
        </div>
      </div>`;
    }
  }

  // Consumables & Currency Pocket Bar
  const bagCnt = (p.bag || []).length;
  const mats = p.mats || { cubes: 0, souls: 0 };
  const pocketHtml = `<div class="pocket-bar">
    <div class="pocket-items">
      <button class="pocket-btn" data-pot="hp" ${h.hpPots <= 0 || h.hp >= h.maxHp ? "disabled" : ""} title="立刻回复 45% HP">
        <img src="assets/props/hp.png" alt="HP"/>红瓶 x${h.hpPots}/${MAX_POTS}
      </button>
      <button class="pocket-btn" data-pot="mp" ${h.mpPots <= 0 || h.mp >= h.maxMp ? "disabled" : ""} title="立刻回复 55% MP">
        <img src="assets/props/mp.png" alt="MP"/>蓝瓶 x${h.mpPots}/${MAX_POTS}
      </button>
      ${view.atTown ? `<button class="pocket-btn" data-page="dismantle" title="前往诺顿分解机分解多余装备">🔨 分解${bagCnt ? ` (${bagCnt})` : ""}</button>` : ""}
    </div>
    <div class="pocket-stat">
      <span>复活币 <em>x${game.tokens}</em></span>
      <span>晶块 <em>${mats.cubes || 0}</em></span>
      <span>灵魂 <em>${mats.souls || 0}</em></span>
      <span>金币 <em>${p.gold} G</em></span>
    </div>
  </div>`;

  return `<div class="char-layout">
    ${charSheetHtml}
    <section class="bag-pane">
      ${navHtml}
      ${gridHtml}
      ${inspHtml}
      ${pocketHtml}
    </section>
  </div>`;
}

function draw() {
  const page = PAGES[view.page], rows = page.rows();
  if (view.index >= rows.length) view.index = Math.max(0, rows.length - 1);
  const readyQuest = activeQuest(game.progress)?.ready;
  const hasSp = freeSp(game.progress) > 0;
  const bagCnt = (game.progress.bag || []).length;
  const tabs = pageIds().map((id) => {
    const dot = (id === "quests" && readyQuest) || (id === "skills" && hasSp)
      ? `<span style="color:#ffd347;margin-left:3px;">●</span>`
      : id === "dismantle" && bagCnt > 0
        ? `<span style="color:#7ef0a6;margin-left:3px;">(${bagCnt})</span>` : "";
    return `<button data-page="${id}" class="${id === view.page ? "on" : ""}">${PAGES[id].name}${dot}</button>`;
  }).join("");
  const body = view.page === "equip"
    ? renderCharacterAndBag(rows)
    : view.page === "dungeon"
      ? renderDungeonMap()
      : view.page === "forge"
        ? renderForgeStudio(rows)
        : `<div class="list">${rows.map((r, i) => `<button class="item ${r.cls || ""}${i === view.index ? " cursor" : ""}" data-i="${i}">${r.html}</button>`).join("")}</div>`;

  const ctxMeta = CONTEXT_TABS[view.context] || CONTEXT_TABS.char;
  const ctxTitle = `<span class="ctx-badge">${esc(ctxMeta.title)}</span>`;
  let ceremonyHtml = "";
  if (view.ceremony) {
    const c = view.ceremony;
    const reelTxt = c.kind === "pot" && !c.done && c.reel?.length
      ? `<div class="cer-reel">${esc(c.reel[c.step % c.reel.length])}</div>`
      : "";
    ceremonyHtml = `<div class="cer-banner${c.done ? " done" : ""}" style="--cer:${c.color || "#ffd347"}">
      <div class="cer-head"><b>${esc(c.done ? c.doneTitle : c.title)}</b><span>${c.pct}%</span></div>
      ${reelTxt}
      <div class="cer-bar"><i style="width:${c.pct}%"></i></div>
      <div class="cer-sub">${c.done ? esc(c.sub) : "魔能共振充能中，请稍候…"}</div>
    </div>`;
  }
  panel.innerHTML = `<div class="box">
    <header>${ctxTitle}<div class="tabs">${tabs}</div><button class="btn" data-close>关闭 (B)</button></header>
    ${ceremonyHtml}
    ${body}
    <footer>${view.note || game.saveNotice ? `<strong></strong>` : ""}${page.footer()}<small>${pageIds().length > 1 ? "Tab 换页　" : ""}方向键选择　Enter 装备/确认　B 关闭</small></footer>
  </div>`;
  const note = panel.querySelector("footer strong");
  if (note) note.textContent = view.note || game.saveNotice;
  panel.querySelector(".cursor")?.scrollIntoView?.({ block: "nearest" });
  const stageCanvas = panel.querySelector?.("[data-wstage]");
  if (stageCanvas) {
    mountWeaponStage(stageCanvas, {
      weaponId: stageCanvas.dataset.wstage,
      forgeLv: Number(stageCanvas.dataset.wlv) || 0,
      locked: stageCanvas.dataset.wlocked === "1",
      compact: stageCanvas.dataset.wcompact === "1",
    });
  } else {
    unmountWeaponStage();
  }
}

panel.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) { if (e.target === panel) closeMenu(); return; }
  if (b.dataset.close !== undefined) closeMenu();
  else if (b.dataset.wlook) {
    sfx.uiClick();
    setWeaponStageLook(b.dataset.wlook);
    draw();
  } else if (b.dataset.preview !== undefined) {
    sfx.uiClick();
    view.index = +b.dataset.preview;
    view.note = "";
    draw();
  } else if (b.dataset.diff) {
    game.progress.difficulty = b.dataset.diff;
    sfx.coin();
    writeSave();
    view.note = `副本难度已切换为「${DIFFICULTIES[b.dataset.diff]?.name || ""}」`;
    draw();
  } else if (b.dataset.launch) {
    const [aStr, hStr] = b.dataset.launch.split(":");
    const area = +aStr || 1, hell = hStr === "1";
    if (hell && (game.progress.hellTickets || 0) < 1) {
      view.note = "深渊派对邀请函不足（击败领主、爬绝望之塔或在赛丽亚商店购买）";
      draw();
      return;
    }
    closeMenu();
    launchDungeon(area, hell);
  } else if (b.dataset.tower) {
    closeMenu();
    startTower(+b.dataset.tower || 1);
  } else if (b.dataset.lab) {
    closeMenu();
    startLabyrinth();
  } else if (b.dataset.coopCreate) {
    sfx.uiClick();
    createCoopRoom().then((st) => {
      view.note = st.statusMsg || `已创建联机房间 #${st.roomCode}`;
      if (game.mode === "menu") draw();
    });
    view.note = "正在建立 P2P 联机房间…";
    draw();
  } else if (b.dataset.coopJoin) {
    sfx.uiClick();
    const input = panel.querySelector?.("#coop-code-in");
    const raw = input?.value?.trim?.() || "";
    if (!raw) { view.note = "请先输入 4 位房间号"; draw(); return; }
    joinCoopRoom(raw).then((st) => {
      view.note = st.statusMsg || `已加入联机房间 #${st.roomCode}`;
      if (game.mode === "menu") draw();
    });
    view.note = `正在连接房间 ${raw.toUpperCase()}…`;
    draw();
  } else if (b.dataset.coopCopy) {
    sfx.coin();
    const code = b.dataset.coopCopy;
    const url = typeof location !== "undefined" ? `${location.origin}${location.pathname}?room=${code}` : code;
    navigator.clipboard?.writeText?.(url).catch(() => {});
    view.note = `已复制联机链接（房间号 ${code}），发给朋友点开即可组队！`;
    draw();
  } else if (b.dataset.coopLeave) {
    sfx.uiClick();
    leaveCoopRoom();
    view.note = "已退出 P2P 联机房间";
    draw();
  } else if (b.dataset.pot) { useMenuPotion(b.dataset.pot); draw(); }
  else if (b.dataset.page) {
    sfx.uiClick();
    if (!pageIds().includes(b.dataset.page)) view.context = contextForPage(b.dataset.page);
    openPage(b.dataset.page); draw();
  }
  else if (b.dataset.slot) { sfx.uiClick(); openSlot(b.dataset.slot); draw(); }
  else if (b.dataset.i !== undefined) { sfx.uiClick(); choose(+b.dataset.i); }
});
