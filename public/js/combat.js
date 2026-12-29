import { sfx } from "./audio.js";
import { FLOOR_BOT, FLOOR_TOP } from "./config.js";
import { CLASSES } from "./data/classes.js";
import { currentDifficulty } from "./data/difficulty.js";
import { RARITY } from "./data/items.js";
import { ROOMS } from "./data/rooms.js";
import { applyLoadout } from "./equipment.js";
import { addCallout, addPopup, addShake, burstParticles, registerCombo, spawnImpact, spawnPickup, spawnShock } from "./fx.js";
import { allClassItems, rollLoot } from "./loot.js";
import { gainExp, grantCard } from "./progress.js";
import { writeSave } from "./save.js";
import { game } from "./state.js";
import { voice } from "./voice.js";

const isBossEnemy = (e) => e.type === "boss" || e.type === "frost_boss";

export function bonusMul(e, backAttack, opts) {
  const h = game.hero, m = h.mods;
  let mul = 1;
  if (backAttack) mul += m.back;
  if (e.h > 2) mul += m.air;
  if (h.hp <= h.maxHp * 0.35) mul += m.lowHp;
  if (opts.skill) mul += m.skillDmg;
  if ((opts.awaken || h.state === h.slots?.awaken) && m.awakenDmg) mul += m.awakenDmg;
  if (!opts.ally && h.enchant?.dmgBonus) mul += h.enchant.dmgBonus;
  if (game.blessing) mul *= 1.15;
  if (e.staggeredT > 0) mul *= 1.3;
  return mul;
}

export function onDamageDealt(dmg) {
  const h = game.hero;
  const share = h.buffs.lifesteal > 0 ? 0.12 : 0;
  if (share) h.hp = Math.min(h.maxHp, h.hp + dmg * share);
}

// Resolves one hit on one enemy: damage, stagger, numbers, sparks.
export function strikeEnemy(e, opts, dir) {
  const hero = game.hero;
  const backAttack = (e.facing === dir);
  const counter = (e.state === "windup" || e.state === "attack" || e.state === "roar" || e.state === "rush" || e.state === "cast");
  const critRate = 0.24 + (hero.mods?.crit || 0) + (backAttack ? 0.15 : 0);
  const crit = Math.random() < critRate || (hero.critNext > 0 && !opts.ally);
  let dmg = Math.round(hero.atk * (opts.mult || 1.0) * bonusMul(e, backAttack, opts) * (0.93 + Math.random() * 0.14));
  if (backAttack) dmg = Math.round(dmg * 1.15);
  if (counter) dmg = Math.round(dmg * 1.2);
  if (crit) dmg = Math.round(dmg * 1.45);

  e.hp = Math.max(0, e.hp - dmg);
  e.flash = 0.05;
  e.shakeT = 0.16;
  game.lastTarget = e;
  game.lastTargetTimer = 4.5;
  game.score += dmg * 2;
  registerCombo(1);
  onDamageDealt(dmg);
  if (opts.status) applyStatus(e, opts.status);
  if (opts.mpGain) hero.mp = Math.min(hero.maxMp, hero.mp + opts.mpGain);
  if (!opts.ally && hero.enchant) {
    if (hero.enchant.status && e.hp > 0) applyStatus(e, hero.enchant.status);
    if (hero.enchant.mpHit) hero.mp = Math.min(hero.maxMp, hero.mp + hero.enchant.mpHit);
  }

  // Poise / Stagger build-up on Elite & Boss enemies
  let brokeStagger = false;
  if (e.maxStagger > 0 && e.hp > 0 && e.staggeredT <= 0) {
    const poise = Math.round((opts.mult || 1.0) * (opts.breakArmor ? 36 : opts.heavy ? 24 : 14) * (opts.skill ? 1.15 : 1.0));
    e.stagger = Math.min(e.maxStagger, (e.stagger || 0) + poise);
    e.staggerDelay = 3.5;
    if (e.stagger >= e.maxStagger) {
      brokeStagger = true;
      e.staggeredT = 2.5;
      e.state = "staggered";
      e.stateTime = 0;
      e.superArmor = false;
      e.telegraph = null;
      e.vx = 0; e.vz = 0;
      sfx.slam();
      addShake(8.5);
      game.hitStop = Math.max(game.hitStop, 0.09);
      if (game.slowMoTimer <= 0) { game.slowMoTimer = 0.26; game.timeScale = 0.42; }
      addPopup(e.x, e.z - e.h - 82, "失衡破防!! 伤害+30%", "#ffd347", 1.32);
      addCallout("BREAK!!", "失衡破防 +30%", "#ffd347");
      burstParticles(e.x, e.z, 34, 24, "#ffd347", 145, 200);
    }
  }

  const boss = isBossEnemy(e);
  const armor = e.superArmor && !opts.breakArmor;
  if (!brokeStagger && e.staggeredT > 0) {
    e.vx = dir * Math.min(28, (opts.kbX || 40) * 0.25);
  } else if (!brokeStagger && !armor) {
    e.state = "hurt";
    e.stateTime = 0;
    e.facing = -dir;
    const kb = (opts.kbX || 70) * (boss ? 0.45 : 1.0);
    e.vx = opts.pull ? Math.sign(hero.x - e.x) * opts.pull : dir * kb;
    if (opts.launch && (!boss || e.hp <= 0)) {
      e.vh = -opts.launch;
      if (e.h < 2) e.h = 2;
    } else if (e.h > 2) {
      e.vh = Math.min(e.vh, -(opts.juggleLift || 155));
    }
  } else if (!brokeStagger && armor) {
    addPopup(e.x, e.z - e.h - 56, "霸体!", "#ffd24c", 0.9);
  }

  const tag = crit ? `CRIT ${dmg}!` : `${dmg}`;
  addPopup(e.x, e.z - e.h - 46, tag, crit ? "#ffd347" : "#ffffff", crit ? 1.25 : 1.0);
  if (counter) {
    addPopup(e.x, e.z - e.h - 60, "COUNTER!", "#ff6b6b", 0.85);
    addCallout("COUNTER!", "破招 +20%", "#ff6b7a");
  } else if (backAttack) {
    addPopup(e.x, e.z - e.h - 60, "BACK!", "#66d9ff", 0.85);
    addCallout("BACK ATTACK", "背击 +15%", "#66d9ff");
  }

  const fxColor = crit ? "#ffd347" : (!opts.ally && (hero.enchant?.color || hero.vfxColor)) || CLASSES[hero.classId].look?.spark || "#ff5263";
  burstParticles(e.x - dir * 6, e.z, e.h + 26, opts.heavy ? 12 : 6, fxColor, opts.heavy ? 135 : 95);
  spawnImpact(e.x - dir * 6, e.z, e.h + 28, dir, fxColor, !!opts.heavy || crit);

  const killed = e.hp <= 0;
  if (killed) onEnemyKilled(e);
  return { crit, killed };
}

export function impactFeedback(results, opts, dir) {
  if (!results.length) return;
  if (!opts.ally) game.hero.critNext = 0;
  const crit = results.some((r) => r.crit), killed = results.some((r) => r.killed);
  const stop = (opts.hitStop || 0.05) * (crit ? 1.35 : 1) + (killed ? 0.03 : 0);
  game.hitStop = Math.max(game.hitStop, Math.min(0.16, stop));
  addShake(opts.shake || (opts.heavy ? 5.5 : 2.6));
  game.kickX = -dir * (opts.heavy ? 6 : 2.5);
  sfx.hit(!!opts.heavy, crit);
}

const goldMul = () => (1 + (game.hero?.mods?.gold || 0)) * currentDifficulty(game.progress).rewardMul;

function hitProps(hitIds, inRange, opts = null) {
  for (const p of game.props) {
    if (!p.alive || hitIds.has(p.id)) continue;
    if (inRange(p)) {
      hitIds.add(p.id);
      if (p.kind === "dummy") {
        const hero = game.hero;
        const dmg = Math.max(1, Math.round(hero.atk * (opts?.mult || 1.0)));
        p.flash = 0.08;
        p.shakeT = 0.22;
        p.wobbleDir = hero.facing || 1;
        registerCombo(1);
        if (opts?.mpGain) hero.mp = Math.min(hero.maxMp, hero.mp + opts.mpGain);
        sfx.hit(!!opts?.heavy, false);
        addShake(opts?.heavy ? 3.2 : 1.5);
        burstParticles(p.x, p.z, 26, opts?.heavy ? 10 : 6, "#e3b26f", 95);
        spawnImpact(p.x, p.z, 28, hero.facing || 1, CLASSES[hero.classId].look?.spark || "#ffd347", !!opts?.heavy);
        addPopup(p.x, p.z - 52, `${dmg}`, "#fff0a8", opts?.heavy ? 1.15 : 0.95);
        continue;
      }
      if (p.kind === "hell_pillar") {
        p.hp -= 1;
        p.flash = 0.14;
        p.shakeT = 0.18;
        sfx.hit(true, true);
        addShake(4.8);
        burstParticles(p.x, p.z, 34, 18, "#d66bff", 140, 200);
        if (p.hp <= 0) {
          p.alive = false;
          game.hellPillarBroken = true;
          game.screenFlash = 0.52;
          addShake(9.5);
          sfx.epicBeam();
          spawnShock(p.x, p.z, 84, ["#ffffff", "#e879f9", "#9333ea", "#ffd347"]);
          burstParticles(p.x, p.z, 32, 36, "#e879f9", 180, 240);
          addPopup(p.x, p.z - 64, "深渊封印破碎!! 异界强敌降临!", "#e879f9", 1.3);
          addCallout("HELL PARTY!!", "击败全部深渊强敌必出史诗光柱", "#e879f9");
        } else {
          addPopup(p.x, p.z - 58, `深渊柱裂痕 (${p.hp})`, "#e879f9", 1.0);
        }
        continue;
      }
      p.hp -= 1;
      p.flash = 0.12;
      p.shakeT = 0.14;
      sfx.breakProp();
      burstParticles(p.x, p.z, 12, 12, "#c68b4a", 110);
      if (p.hp <= 0) {
        p.alive = false;
        addShake(3);
        const [coins, value] = p.kind === "chest" ? [6, 55] : [2, 25];
        for (let i = 0; i < coins; i++) spawnPickup("coin", p.x, p.z, Math.round(value * goldMul()));
        if (p.kind === "chest") {
          spawnPickup("hp", p.x - 10, p.z);
          spawnPickup("mp", p.x + 10, p.z);
          const drop = rollLoot("chest", game.hero.classId, game.progress);
          if (drop) {
            const rInfo = RARITY[drop.item.rarity];
            spawnPickup("loot", p.x, p.z, 0, { itemId: drop.id, rarity: drop.item.rarity, label: `[${rInfo.name}] ${drop.item.name}` });
          }
          addPopup(p.x, p.z - 28, "宝箱开启!", "#ffd754", 1.15);
        } else if (Math.random() < 0.35) {
          spawnPickup(Math.random() < 0.55 ? "hp" : "mp", p.x, p.z);
        }
      }
    }
  }
}

export function applyHeroHitbox(opts) {
  const hero = game.hero;
  const f = hero.facing;
  const xMin = f > 0 ? hero.x - (opts.back || 8) : hero.x - opts.reach;
  const xMax = f > 0 ? hero.x + opts.reach : hero.x + (opts.back || 8);
  const zTol = opts.zTol || 26;
  if (game.debugHitbox) {
    game.hitboxFlashes.push({ kind: "rect", xMin, xMax, z: hero.z, zTol, color: "#ff4757", life: 0.12 });
  }

  hitProps(hero.hitIds, (p) => p.x >= xMin - 12 && p.x <= xMax + 12 && Math.abs(p.z - hero.z) <= zTol + 6, opts);

  const results = [];
  for (const e of game.enemies) {
    if (e.hp <= 0 || hero.hitIds.has(e.id)) continue;
    if (e.x < xMin - 14 || e.x > xMax + 14 || Math.abs(e.z - hero.z) > zTol) continue;
    if (e.h > (opts.maxAir || 78)) continue;
    hero.hitIds.add(e.id);
    results.push(strikeEnemy(e, opts, opts.radial ? (e.x >= hero.x ? 1 : -1) : f));
  }
  impactFeedback(results, opts, f);
  return results.length > 0;
}

export function applyZoneHit(x, z, rx, rz, opts, dir, hitIds) {
  const inside = (o, pad) => Math.abs(o.x - x) <= rx + pad && Math.abs(o.z - z) <= rz;
  if (game.debugHitbox) {
    game.hitboxFlashes.push({ kind: "ellipse", x, z, rx, rz, color: "#ff9b42", life: 0.14 });
  }
  hitProps(hitIds, (p) => inside(p, 8), opts);
  const results = [];
  for (const e of game.enemies) {
    if (e.hp <= 0 || hitIds.has(e.id) || !inside(e, 10) || e.h > (opts.maxAir || 78)) continue;
    hitIds.add(e.id);
    results.push(strikeEnemy(e, opts, opts.radial ? (e.x >= x ? 1 : -1) : dir));
    if (opts.gather && e.state === "hurt") e.vx = (x - e.x) * opts.gather;
  }
  impactFeedback(results, opts, dir);
  return results.length > 0;
}

function applyStatus(e, status) {
  for (const k in status) e.status[k] = Math.max(e.status[k] || 0, status[k]);
}

const BURN_TICK = 0.5;
export function updateStatus(e, dt) {
  const st = e.status;
  for (const k of ["slow", "freeze", "root"]) if (st[k] > 0) st[k] = Math.max(0, st[k] - dt);
  if (!(st.burn > 0) || e.hp <= 0) return;
  st.burn = Math.max(0, st.burn - dt);
  st.burnTick = (st.burnTick || 0) + dt;
  if (Math.random() < 0.3) burstParticles(e.x, e.z, e.h + 24, 1, "#ff8c2e", 30, -120);
  if (st.burnTick < BURN_TICK) return;
  st.burnTick -= BURN_TICK;
  const dmg = Math.max(1, Math.round(game.hero.atk * 0.12));
  e.hp = Math.max(0, e.hp - dmg);
  onDamageDealt(dmg);
  addPopup(e.x, e.z - e.h - 40, `${dmg}`, "#ff9b42", 0.8);
  if (e.hp <= 0) onEnemyKilled(e);
}

const EXP_TABLE = { goblin: 28, skeleton: 52, wraith: 48, frost_knight: 68, elite: 165, boss: 520, frost_boss: 760 };
const GOLD_TABLE = { goblin: 45, skeleton: 85, wraith: 80, frost_knight: 115, elite: 260, boss: 1200, frost_boss: 1800 };

export function awardExp(amount) {
  const h = game.hero;
  const res = gainExp(game.progress, Math.round(amount * goldMul()));
  if (res.leveledUp && h) {
    applyLoadout(h);
    h.hp = h.lagHp = h.maxHp;
    h.mp = h.maxMp;
    sfx.epicBeam();
    spawnShock(h.x, h.z, 64, ["#ffffff", "#ffd347", "#ffaa2b", "#fff5c2"]);
    burstParticles(h.x, h.z, 30, 26, "#ffd347", 130, -140);
    addPopup(h.x, h.z - 72, `LEVEL UP! LV.${res.level}`, "#ffd347", 1.35);
    writeSave();
  }
  return res;
}

export function onEnemyKilled(e) {
  game.kills += 1;
  if (game.progress?.stats) {
    game.progress.stats.kills = (game.progress.stats.kills || 0) + 1;
    if (e.type === "boss") game.progress.stats.boss1Kills = (game.progress.stats.boss1Kills || 0) + 1;
    if (e.type === "frost_boss") game.progress.stats.boss2Kills = (game.progress.stats.boss2Kills || 0) + 1;
  }
  const h = game.hero;
  const boss = isBossEnemy(e);
  const expGain = e.elite ? EXP_TABLE.elite : (EXP_TABLE[e.type] || 35);
  awardExp(expGain);
  addPopup(e.x, e.z - 30, `+${Math.round(expGain * goldMul())} EXP`, "#c4b5fd", 0.82);

  if (h.mods.killMp) h.mp = Math.min(h.maxMp, h.mp + h.mods.killMp);
  e.state = "dead";
  e.telegraph = null;
  e.deadTimer = 0.55;
  e.vx = -e.facing * 110;
  e.vh = -160;
  e.h = Math.max(e.h, 3);
  game.score += boss ? 5000 : e.elite ? 1200 : 400;
  burstParticles(e.x, e.z, e.h + 18, boss ? 26 : 12, "#ffd347", 55, -170);

  if (boss) {
    const bossGold = Math.round((GOLD_TABLE[e.type] || 1200) * goldMul());
    for (let i = 0; i < 6; i++) spawnPickup("coin", e.x, e.z, Math.round(bossGold / 6));
    game.slowMoTimer = 0.95;
    game.timeScale = 0.22;
    game.screenFlash = 0.45;
    addShake(11);
    sfx.slam();
    burstParticles(e.x, e.z, 34, 42, "#ffd347", 170, 260);
    burstParticles(e.x, e.z, 26, 30, "#ff4757", 145, 220);
    spawnPickup("epic", Math.max(80, Math.min(ROOMS[game.roomIdx].width - 80, e.x)), Math.max(FLOOR_TOP + 18, Math.min(FLOOR_BOT - 14, e.z)));
    addPopup(e.x, e.z - 80, "BOSS 击破!!", "#ffd347", 1.45);
    // Boss signature Enchantment Card drop + Hell Mode Invitation ticket
    game.progress.hellTickets = Math.min(999, (game.progress.hellTickets || 0) + 1);
    const cardId = e.type === "frost_boss" ? "ice_boss" : "fire_boss";
    if (grantCard(game.progress, cardId, 1)) {
      const cName = cardId === "ice_boss" ? "永冻霜骸领主宝珠" : "烈焰牛头领主宝珠";
      const cCol = cardId === "ice_boss" ? "#5ce1ff" : "#ff6b35";
      addPopup(e.x, e.z - 98, `掉落附魔卡: ${cName} · 深渊票+1`, cCol, 1.05);
      addCallout("BOSS CARD!", `获得${cName} + 深渊邀请函`, cCol);
      writeSave();
    }
  } else {
    const goldVal = Math.round((e.elite ? GOLD_TABLE.elite : (GOLD_TABLE[e.type] || 50)) * goldMul());
    spawnPickup("coin", e.x, e.z, goldVal);
    if (e.elite || Math.random() < 0.24) {
      spawnPickup(Math.random() < 0.6 ? "hp" : "mp", e.x, e.z);
    }
    if (e.elite && Math.random() < 0.25 && grantCard(game.progress, "shadow_card", 1)) {
      addPopup(e.x, e.z - 64, "掉落宝珠: 暗影魔能宝珠", "#c57cff", 0.96);
    }
    // Hell Mode Shadow APC final kill -> GUARANTEED Epic beam drop!
    if (e.hellFoe) {
      const remHell = game.enemies.filter((x) => x !== e && x.hellFoe && x.hp > 0).length;
      if (remHell === 0) {
        game.hellCleared = true;
        if (game.progress.stats) game.progress.stats.hellClears = (game.progress.stats.hellClears || 0) + 1;
        const epics = allClassItems(h.classId).filter((x) => x.item.rarity === "epic");
        const owned = new Set(game.progress.unlocked || []);
        const freshEpics = epics.filter((x) => !owned.has(x.id));
        const pool = freshEpics.length ? freshEpics : epics;
        const pick = pool[Math.floor(Math.random() * pool.length)];
        if (pick) {
          const rInfo = RARITY[pick.item.rarity];
          spawnPickup("loot", e.x, e.z, 0, { itemId: pick.id, rarity: "epic", label: `★ [深渊史诗] ${pick.item.name}` });
        }
        for (let k = 0; k < 4; k++) spawnPickup("coin", e.x, e.z, Math.round(160 * goldMul()));
        game.screenFlash = 0.55;
        sfx.epicBeam();
        spawnShock(e.x, e.z, 76, ["#ffffff", "#ffd347", "#ff9b42", "#e879f9"]);
        burstParticles(e.x, e.z, 26, 38, "#ffd347", 170, 250);
        addPopup(e.x, e.z - 76, "★ 闪光！深渊史诗降临!! ★", "#ffd347", 1.38);
        addCallout("EPIC SHINE!!", "深渊派对通关 · 必出史诗！", "#ffd347");
        writeSave();
      }
    } else {
      const drop = rollLoot(e.elite ? "elite" : "mob", h.classId, game.progress);
      if (drop) {
        const rInfo = RARITY[drop.item.rarity];
        spawnPickup("loot", e.x, e.z, 0, { itemId: drop.id, rarity: drop.item.rarity, label: `[${rInfo.name}] ${drop.item.name}` });
      }
    }
  }
}

function perfectDodge(hero) {
  if (hero.dodge.perfect) return;
  hero.dodge.perfect = true;
  hero.dodgeCd = 0; // Instant dodge reset on Perfect Dodge!
  hero.critNext = 2.5;
  if (game.slowMoTimer <= 0) { game.slowMoTimer = 0.35; game.timeScale = 0.35; }
  sfx.launch();
  voice.playPerfectBackstep(hero.classId, sfx.ctx, sfx.out);
  addPopup(hero.x, hero.z - 62, "完美后跳! 冷却重置", "#8fe4ff", 1.15);
  addCallout("PERFECT!", "完美后跳 · 必暴击", "#8fe4ff");
  burstParticles(hero.x, hero.z, 26, 18, "#8fe4ff", 120, 0);
}

export function damageHero(amount, fromX, knockX = 95, knockUp = 0, attacker = null) {
  const hero = game.hero;
  if (hero.invuln > 0 || hero.hp <= 0) return;
  if (hero.state === "dodge") {
    const d = CLASSES[hero.classId].dodge, t = hero.stateTime;
    if (t >= d.iFrom && t <= d.iTo) {
      if (t <= d.perfect) perfectDodge(hero);
      return;
    }
  }
  const stone = hero.buffs.stone > 0;
  if (stone) amount = Math.round(amount * 0.6);
  if (hero.mods?.dmgReduce > 0) amount = Math.max(1, Math.round(amount * (1 - Math.min(0.45, hero.mods.dmgReduce))));
  hero.hp = Math.max(0, hero.hp - amount);
  hero.flash = 0.14;
  hero.invuln = 0.65;
  game.hurtVig = 1;
  game.hitsTaken += 1;
  game.combo = 0;
  sfx.hurt();
  addShake(4.8);
  game.hitStop = Math.max(game.hitStop, 0.055);
  addPopup(hero.x, hero.z - hero.h - 52, `-${amount}`, "#ff4757", 1.15);
  burstParticles(hero.x, hero.z, hero.h + 26, 12, "#ff4757", 105);

  if ((!hero.superArmor && !stone) || hero.hp <= 0) {
    hero.state = "hurt";
    hero.stateTime = 0;
    const dir = hero.x >= fromX ? 1 : -1;
    hero.vx = dir * knockX;
    if (knockUp > 0) { hero.vh = -knockUp; hero.h = Math.max(hero.h, 2); }
  }
  if (attacker && hero.mods.thorns && hero.hp > 0 && attacker.hp > 0) {
    const back = Math.round(amount * hero.mods.thorns);
    attacker.hp = Math.max(0, attacker.hp - back);
    attacker.flash = 0.05;
    addPopup(attacker.x, attacker.z - attacker.h - 46, `${back}`, "#8fe08a", 0.9);
    if (attacker.hp <= 0) onEnemyKilled(attacker);
  }
  if (hero.hp <= 0) {
    hero.flash = 0;
    game.overlayAt = game.time;
    game.deaths += 1;
    // Pure DNF: offer in-place Resurrection Token if tokens remain, never drop Gold or EXP!
    game.mode = game.tokens > 0 ? "revive" : "gameover";
    writeSave();
  }
}
