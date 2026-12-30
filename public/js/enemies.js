import { sfx } from "./audio.js";
import { hurtAlly } from "./allies.js";
import { awardExp, damageHero, updateStatus } from "./combat.js";
import { FLOOR_BOT, FLOOR_TOP } from "./config.js";
import { ROOMS } from "./data/rooms.js";
import { spawnPropDebris } from "./debris.js";
import { addCallout, addPopup, addShake, burstParticles, spawnPickup, spawnShock, spawnSlash } from "./fx.js";
import { allClassItems } from "./loot.js";
import { RARITY } from "./data/items.js";
import { writeSave } from "./save.js";
import { game } from "./state.js";
import { spawnEnemy, spawnWave } from "./world.js";

function pickTarget(e) {
  let best = game.hero, bestD = Infinity;
  for (const t of [game.hero, ...game.allies]) {
    const d = Math.abs(t.x - e.x) + Math.abs(t.z - e.z) * 2;
    if (d < bestD) { best = t; bestD = d; }
  }
  return best;
}

function turnTowards(e, dx, dt, delay) {
  const want = dx >= 0 ? 1 : -1;
  e.turnT = e.facing === want ? 0 : (e.turnT || 0) + dt;
  if (e.turnT >= delay) { e.facing = want; e.turnT = 0; }
  return e.facing === want;
}

export function strikeFriends(e, inRange, amount, fromX, knockX, knockUp) {
  let hit = false;
  for (const t of [game.hero, ...game.allies]) {
    if (!inRange(t)) continue;
    hit = true;
    if (t === game.hero) damageHero(amount, fromX, knockX, knockUp, e);
    else hurtAlly(t, amount);
  }
  return hit;
}

export function spawnEnemyProjectile(spec) {
  game.enemyProjectiles.push({ age: 0, ...spec });
}

function updateEnemyProjectiles(dt, room) {
  for (let i = game.enemyProjectiles.length - 1; i >= 0; i--) {
    const p = game.enemyProjectiles[i];
    p.age += dt;
    p.life -= dt;
    p.x += p.vx * dt;
    p.z += (p.vz || 0) * dt;
    if (p.kind === "enemyMagma" && Math.random() < 0.65) {
      burstParticles(p.x - p.dir * 8, p.z, 8, 1, "#ff7836", 55, 110);
    } else if (p.kind === "enemyIceArrow" && Math.random() < 0.5) {
      burstParticles(p.x - p.dir * 8, p.z, p.h || 28, 1, "#7ee8ff", 45, 40);
    }
    const hit = strikeFriends(
      p.owner,
      (t) => Math.abs(t.x - p.x) <= p.rx && Math.abs(t.z - p.z) <= p.rz && t.h < p.maxH,
      p.dmg, p.x - p.dir * 10, p.kbX || 95, p.kbUp || 0,
    );
    if (hit || p.life <= 0 || p.x < 14 || p.x > room.width - 14) {
      const col = p.kind === "enemyMagma" ? "#ff7836" : p.kind === "enemyIceArrow" ? "#7ee8ff" : "#c8d0e0";
      burstParticles(p.x, p.z, p.h || 18, 8, col, 85, 120);
      game.enemyProjectiles.splice(i, 1);
    }
  }
}

const isBossType = (t) => t === "boss" || t === "frost_boss";
const MAX_MOB_ATTACKERS = 2;
const ATTACK_STATES = new Set(["windup", "attack", "axe_windup", "cast", "shot_windup", "lance_windup", "lance_dash"]);

function countMobAttackers(except) {
  let n = 0;
  for (const o of game.enemies) {
    if (o !== except && o.hp > 0 && !isBossType(o.type) && ATTACK_STATES.has(o.state)) n++;
  }
  return n;
}

function applyEnemySeparation(dt, room) {
  const list = game.enemies;
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    if (a.hp <= 0 || a.state === "dead" || a.state === "hurt" || isBossType(a.type)) continue;
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j];
      if (b.hp <= 0 || b.state === "dead" || b.state === "hurt" || isBossType(b.type)) continue;
      const dx = a.x - b.x, dz = a.z - b.z;
      const ax = Math.abs(dx), az = Math.abs(dz);
      if (ax < 18 && az < 10) {
        const pushX = ((18 - ax) / 18) * 60 * dt * (dx === 0 ? (a.id < b.id ? -1 : 1) : Math.sign(dx));
        const pushZ = ((10 - az) / 10) * 32 * dt * (dz === 0 ? (a.id < b.id ? -1 : 1) : Math.sign(dz));
        a.x = Math.max(26, Math.min(room.width - 26, a.x + pushX));
        b.x = Math.max(26, Math.min(room.width - 26, b.x - pushX));
        a.z = Math.max(FLOOR_TOP, Math.min(FLOOR_BOT, a.z + pushZ));
        b.z = Math.max(FLOOR_TOP, Math.min(FLOOR_BOT, b.z - pushZ));
      }
    }
  }
}

export function updateEnemies(dt) {
  const h = game.hero;
  const r = ROOMS[game.roomIdx];

  updateEnemyProjectiles(dt, r);
  applyEnemySeparation(dt, r);

  for (let i = game.enemies.length - 1; i >= 0; i--) {
    const e = game.enemies[i];
    updateStatus(e, dt);
    const boss = isBossType(e.type);
    const acting = e.state !== "hurt" && e.state !== "dead" && e.state !== "staggered";
    const caught = acting && (e.status.freeze > 0 || e.status.root > 0);
    const held = caught && !boss;
    const slowed = caught || (acting && e.status.slow > 0);
    const edt = held ? 0 : slowed ? dt * (boss ? 0.75 : 0.5) : dt;
    e.stateTime += edt;
    if (e.flash > 0) e.flash = Math.max(0, e.flash - dt);
    if (e.shakeT > 0) e.shakeT = Math.max(0, e.shakeT - dt);
    if (e.aiCd > 0) e.aiCd = Math.max(0, e.aiCd - edt);

    if (e.maxStagger > 0 && e.staggeredT <= 0 && e.stagger > 0) {
      if (e.staggerDelay > 0) e.staggerDelay = Math.max(0, e.staggerDelay - dt);
      else e.stagger = Math.max(0, e.stagger - e.maxStagger * 0.08 * dt);
    }

    if (e.state === "grabbed") {
      e.superArmor = false;
      e.telegraph = null;
      e.vx = 0; e.vz = 0;
      if (h.state !== "grab" || h.grabTarget !== e) {
        e.state = "hurt";
        e.stateTime = 0;
      }
      continue;
    }

    if (e.state !== "leap_air" && (e.h > 0 || e.vh < 0)) {
      const gravMul = (!boss && (e.airHits || 0) > 8) ? 1 + (e.airHits - 8) * 0.36 : 1;
      const wasAir = e.h > 6 || e.vh > 100;
      e.vh += 780 * gravMul * dt;
      e.h -= e.vh * dt;
      if (e.h <= 0) {
        e.h = 0;
        if (wasAir && e.state === "hurt" && !boss) {
          e.downT = Math.max(e.downT || 0, 0.65);
        }
        if (e.vh > 140) {
          e.vh = -e.vh * 0.34;
          burstParticles(e.x, e.z, 2, 6, "#8c829e", 55, 160);
        } else {
          e.vh = 0;
        }
      }
    }

    if (e.state === "dead") {
      e.vx *= Math.pow(0.08, dt);
      e.x += e.vx * dt;
      e.deadTimer -= dt;
      if (e.deadTimer <= 0) game.enemies.splice(i, 1);
      continue;
    }

    if (e.state === "staggered") {
      e.superArmor = false;
      e.telegraph = null;
      e.vx *= Math.pow(0.04, dt);
      e.x = Math.max(26, Math.min(r.width - 26, e.x + e.vx * dt));
      e.staggeredT -= dt;
      if (e.staggeredT <= 0) {
        e.staggeredT = 0;
        e.stagger = 0;
        e.state = "idle";
        e.stateTime = 0;
        e.aiCd = 0.45;
      }
      if (e.hp <= 0) e.state = "dead";
      continue;
    }

    if (e.state === "hurt") {
      if (!boss) e.telegraph = null;
      e.vx *= Math.pow(0.06, dt);
      e.vz = 0;
      e.x += e.vx * dt;
      e.x = Math.max(24, Math.min(r.width - 24, e.x));
      if (e.h <= 0 && (e.downT || 0) > 0) e.downT = Math.max(0, e.downT - dt);
      if (e.h <= 0 && (e.downT || 0) <= 0 && e.stateTime >= (boss ? 0.24 : 0.36)) {
        e.state = "idle";
        e.stateTime = 0;
        e.airHits = 0;
        e.juggleWarned = false;
      }
      continue;
    }
    if (held) { e.vx = e.vz = 0; continue; }

    const target = pickTarget(e);
    const dx = target.x - e.x;
    const dz = target.z - e.z;
    const absX = Math.abs(dx);
    const absZ = Math.abs(dz);

    if (e.type === "boss") updateBossAI(e, edt, dx, dz, absX, absZ, r);
    else if (e.type === "frost_boss") updateFrostBossAI(e, edt, dx, dz, absX, absZ, r);
    else if (e.apc) updateApcAI(e, edt, dx, dz, absX, absZ, r);
    else if (e.type === "wraith") updateWraithAI(e, edt, dx, dz, absX, absZ);
    else if (e.type === "frost_knight") updateFrostKnightAI(e, edt, dx, dz, absX, absZ, r);
    else updateMobAI(e, edt, dx, dz, absX, absZ);

    if (e.hp <= 0) e.state = "dead";

    e.x = Math.max(26, Math.min(r.width - 26, e.x));
    e.z = Math.max(FLOOR_TOP, Math.min(FLOOR_BOT, e.z));
  }

  // Wave, Hell Mode Pillar, Endless Tower & room progression
  const waves = game.activeWaves || r.waves;
  const hasExit = !!(r.nextRoomKey || r.grid?.exits?.E || r.grid?.exits?.N || r.grid?.exits?.S)
    || (game.roomIdx < ROOMS.length - 1 && (ROOMS[game.roomIdx + 1]?.area || 1) === (r.area || 1));
  if (game.enemies.length === 0 && !game.roomCleared) {
    // 1. Endless Tower (绝望之塔) floor clear -> heal + rewards + next floor countdown
    if (r.tower && game.tower?.active) {
      if (game.tower.nextTimer <= 0) {
        const fl = game.tower.floor;
        const goldMul = game.tower.affix?.gold || 1;
        const gReward = Math.round((150 + fl * 65) * goldMul);
        const expReward = 85 + fl * 32;
        game.progress.gold += gReward;
        awardExp(expReward);
        if (fl > (game.progress.bestTowerFloor || 0)) game.progress.bestTowerFloor = fl;
        h.hp = Math.min(h.maxHp, h.hp + Math.round(h.maxHp * 0.3));
        h.lagHp = h.hp;
        h.mp = Math.min(h.maxMp, h.mp + Math.round(h.maxMp * 0.4));
        const bonusTicket = fl % 3 === 0;
        if (bonusTicket) game.progress.hellTickets = Math.min(999, (game.progress.hellTickets || 0) + 1);
        game.tower.nextTimer = 1.45;
        sfx.questClear();
        game.bannerText = `第 ${fl} 层突破!!`;
        game.bannerSub = `+${gReward} 金币 · +${expReward} EXP${bonusTicket ? " · 深渊邀请函 +1!" : ""}`;
        game.bannerTimer = 1.45;
        addCallout(`FLOOR ${fl} CLEAR!`, bonusTicket ? "奖励深渊邀请函 +1" : `金币 +${gReward}`, "#e879f9");
        writeSave();
      }
    } else if (game.waveIdx + 1 < waves.length) {
      spawnWave(game.waveIdx + 1);
      if (r.prologue) {
        game.bossSpeech = {
          bossType: "goblin",
          name: "【首领】哥布林酋长 · 卡兹",
          text: "「哪来的冒险家，别想把蓝裙子姑娘带走！」",
          color: "#ff9b42", age: 0, dur: 2.8,
        };
      }
      addPopup(h.x, h.z - 64, r.prologue ? "哥布林首领来袭!" : "援军来袭!", "#ff9b42", 1.05);
    } else if (r.prologue && !game.prologueRescued) {
      // Prologue rescued Seria -> drop starter Rare weapon gift + EXP + Gold + open portal to Town!
      game.prologueRescued = true;
      game.roomCleared = true;
      game.progress.prologueDone = true;
      const cx = r.seriaCage?.x || 560, cz = r.seriaCage?.z || 202;
      sfx.questClear();
      addShake(5);
      spawnShock(cx, cz, 62, ["#ffffff", "#ffd347", "#7ee8ff", "#fff8d6"]);
      burstParticles(cx, cz, 26, 26, "#ffd347", 130, 180);
      for (let k = 0; k < 5; k++) spawnPickup("coin", cx - 34 + k * 14, cz + 6, 70);
      const rares = allClassItems(h.classId).filter((x) => x.slot === "weapon" && x.item.rarity === "rare");
      const gift = rares[0];
      if (gift) {
        const rInfo = RARITY[gift.item.rarity];
        spawnPickup("loot", cx - 42, cz + 8, 0, { itemId: gift.id, rarity: gift.item.rarity, label: `[${rInfo.name}] ${gift.item.name}` });
      }
      awardExp(140);
      game.bossSpeech = {
        bossType: "seria",
        name: "赛丽亚 · 克鲁敏",
        text: "「太感谢你救了我！请收下这份谢礼，向右跟我回赛丽亚旅馆整备吧！」",
        color: "#ffe275", age: 0, dur: 4.5,
      };
      game.bannerText = "营救成功 · 赛丽亚获救!";
      game.bannerSub = "拾取赛丽亚赠送的稀有武器，向右前往赛丽亚旅馆 →";
      game.bannerTimer = 3.0;
      addCallout("RESCUED!", "拾取稀有武器 · 向右进城", "#ffd347");
      writeSave();
    } else if (game.hellMode && !game.hellCleared && (r.key === "sanctum" || r.key === "frost_vault")) {
      // 2. Hell Mode (深渊派对) Pillar & Shadow APC Squad in Stage 2!
      const px = Math.round(r.width * 0.56);
      if (!game.hellPillarSpawned) {
        game.hellPillarSpawned = true;
        game.props.push({ id: 99999, kind: "hell_pillar", x: px, z: 204, hp: 3, alive: true, flash: 0, shakeT: 0 });
        sfx.epicBeam();
        addShake(7);
        spawnShock(px, 204, 72, ["#ffffff", "#e879f9", "#9333ea", "#ffd347"]);
        game.bannerText = "深渊派对降临!!";
        game.bannerSub = "击碎中央紫色深渊恶魔柱，迎战深渊强敌！";
        game.bannerTimer = 2.6;
        addCallout("HELL PARTY!!", "攻击击碎深渊恶魔柱!", "#e879f9");
      } else if (game.hellPillarBroken && !game.hellSquadSpawned) {
        game.hellSquadSpawned = true;
        const meleeApc = r.area === 2 ? "apc_striker" : "apc_berserker";
        const squad = [
          { type: meleeApc, x: Math.max(90, px - 68), z: 192, hellFoe: true },
          { type: "apc_ranger", x: Math.min(r.width - 70, px + 88), z: 224, hellFoe: true },
          { type: "apc_mage", x: Math.min(r.width - 90, px + 52), z: 184, hellFoe: true },
        ];
        for (const s of squad) {
          const foe = spawnEnemy(s);
          game.enemies.push(foe);
          burstParticles(foe.x, foe.z, 26, 18, foe.apcColor || "#e879f9", 115);
        }
        game.bossSpeech = {
          bossType: r.area === 2 ? "striker" : "swordsman",
          name: "深渊派对 · 异界冒险家小队",
          text: "「跨越裂隙而来的挑战者，让我们见识你的实力吧！」",
          color: "#e879f9", age: 0, dur: 2.8,
        };
      }
    } else if (hasExit) {
      game.roomCleared = true;
      if (game.clearedRooms instanceof Set) game.clearedRooms.add(r.key);
      sfx.portal();
      game.bannerText = "ROOM CLEAR!";
      game.bannerSub = r.grid?.exits?.S && !r.grid?.exits?.E
        ? "支线房间清空 · 开启宝箱后向下返回主路 ↓"
        : r.grid?.exits?.N
          ? `区域已肃清 · 向右前进，或向北探索「${(r.northLabel || "支线房间").replace(/^↑\s*/, "")}」`
          : "区域已肃清 · 向右进入传送门";
      game.bannerTimer = 2.0;
    } else {
      game.roomCleared = true;
    }
  }
}

function updateWraithAI(e, dt, dx, dz, absX, absZ) {
  if (e.state === "idle" || e.state === "chase") {
    e.superArmor = false;
    e.telegraph = null;
    const aligned = turnTowards(e, dx, dt, 0.22);
    const canAttack = e.aiCd <= 0 && countMobAttackers(e) < MAX_MOB_ATTACKERS;
    if (aligned && absX >= 80 && absX <= e.rangeX && absZ <= e.rangeZ && canAttack) {
      e.state = "shot_windup";
      e.stateTime = 0;
      e.vx = 0; e.vz = 0;
      e.telegraph = { kind: "lane", dur: 0.48, x0: e.x, dir: e.facing, z: e.z };
      sfx.cast(1.2);
    } else {
      e.state = "chase";
      const desired = absX < 72 ? -Math.sign(dx || e.facing) * 90 : dx - Math.sign(dx || e.facing) * 155;
      const len = Math.hypot(desired, dz) || 1;
      e.vx = (desired / len) * e.speed;
      e.vz = (dz / len) * (e.speed * 0.7);
      e.x += e.vx * dt;
      e.z += e.vz * dt;
    }
  } else if (e.state === "shot_windup") {
    if (e.stateTime >= 0.48) {
      e.telegraph = null;
      e.state = "attack";
      e.stateTime = 0;
      sfx.swing(1.55);
      spawnEnemyProjectile({
        kind: "enemyIceArrow", owner: e, dir: e.facing,
        x: e.x + e.facing * 24, z: e.z, h: 30,
        vx: e.facing * 265, vz: 0,
        rx: 16, rz: 18, maxH: 46,
        dmg: e.atk, kbX: 80, kbUp: 0,
        life: 1.35, maxLife: 1.35,
      });
    }
  } else if (e.state === "attack") {
    if (e.stateTime >= 0.34) {
      e.state = "idle";
      e.stateTime = 0;
      e.aiCd = 1.25 + Math.random() * 0.55;
    }
  }
}

function updateFrostKnightAI(e, dt, dx, dz, absX, absZ, room) {
  if (e.state === "idle" || e.state === "chase") {
    e.superArmor = false;
    e.telegraph = null;
    const aligned = turnTowards(e, dx, dt, 0.22);
    const canAttack = e.aiCd <= 0 && countMobAttackers(e) < MAX_MOB_ATTACKERS;
    if (aligned && absX <= e.rangeX && absZ <= e.rangeZ && canAttack) {
      e.state = "windup";
      e.stateTime = 0;
      e.didHit = false;
      e.vx = 0; e.vz = 0;
      if (e.elite) e.superArmor = true;
    } else if (aligned && absX > 90 && absX <= 225 && absZ <= 28 && canAttack) {
      e.state = "lance_windup";
      e.stateTime = 0;
      e.didHit = false;
      e.superArmor = true;
      e.vx = 0; e.vz = 0;
      e.rushDir = e.facing;
      e.telegraph = { kind: "lane", dur: 0.46, x0: e.x, dir: e.rushDir, z: e.z };
      if (e.elite) addPopup(e.x, e.z - 84, "冰枪突刺!", "#7ee8ff", 0.95);
      sfx.swing(0.85);
    } else {
      e.state = "chase";
      const tx = dx - Math.sign(dx || e.facing) * (e.rangeX - 10);
      const len = Math.hypot(tx, dz) || 1;
      e.vx = (tx / len) * e.speed;
      e.vz = (dz / len) * (e.speed * 0.68);
      e.x += e.vx * dt;
      e.z += e.vz * dt;
    }
  } else if (e.state === "lance_windup") {
    if (e.stateTime >= 0.46) {
      e.telegraph = null;
      e.state = "lance_dash";
      e.stateTime = 0;
      sfx.swing(1.25);
    }
  } else if (e.state === "lance_dash") {
    e.vx = e.rushDir * (e.elite ? 265 : 230);
    e.x += e.vx * dt;
    if (Math.random() < 0.45) burstParticles(e.x - e.rushDir * 16, e.z, 18, 1, "#7ee8ff", 55, 80);
    if (!e.didHit) {
      e.didHit = strikeFriends(e, (t) => Math.abs(t.x - (e.x + e.rushDir * 24)) <= 36 && Math.abs(t.z - e.z) <= 22 && t.h < 40,
        Math.round(e.atk * 1.15), e.x, 125, 110);
    }
    const hitWall = (e.x <= 32 && e.rushDir < 0) || (e.x >= room.width - 32 && e.rushDir > 0);
    if (hitWall || e.stateTime >= 0.48) {
      e.superArmor = false;
      e.state = "idle";
      e.stateTime = 0;
      e.aiCd = e.elite ? 1.4 : 1.7 + Math.random() * 0.5;
    }
  } else if (e.state === "windup") {
    if (e.stateTime >= 0.38) {
      e.state = "attack";
      e.stateTime = 0;
      e.vx = e.facing * 95;
      spawnSlash(e, "enemy");
      sfx.swing(1.0);
    }
  } else if (e.state === "attack") {
    e.vx *= Math.pow(0.05, dt);
    e.x += e.vx * dt;
    if (!e.didHit && e.stateTime >= 0.04 && e.stateTime <= 0.18) {
      e.didHit = strikeFriends(e, (t) => Math.abs(t.x - (e.x + e.facing * 26)) <= e.rangeX * 0.9 && Math.abs(t.z - e.z) <= 22 && t.h < 36,
        e.atk, e.x, 95, 0);
    }
    if (e.stateTime >= 0.36) {
      e.superArmor = false;
      e.state = "idle";
      e.stateTime = 0;
      e.aiCd = 0.95 + Math.random() * 0.45;
    }
  }
}

function updateFrostBossAI(e, dt, dx, dz, absX, absZ, room) {
  if (!e.enraged && e.hp <= e.maxHp * 0.45) {
    e.enraged = true;
    sfx.bossRoar();
    addShake(9);
    game.screenFlash = Math.max(game.screenFlash, 0.24);
    spawnShock(e.x, e.z, 86, ["#ffffff", "#7ee8ff", "#3d9cff", "#d6f8ff"]);
    burstParticles(e.x, e.z, 36, 26, "#7ee8ff", 160, 180);
    addPopup(e.x, e.z - 100, "永冻解放!!", "#7ee8ff", 1.38);
    addCallout("PHASE 2!!", "永冻领主狂暴", "#7ee8ff");
    game.bossSpeech = {
      bossType: "frost_boss", name: "永冻霜骸领主 · 弗罗斯特",
      text: "「绝对零度解放——万物尽归永冻！！」", color: "#7ee8ff", age: 0, dur: 2.6,
    };
    if (!e.summonedAdds) {
      e.summonedAdds = true;
      game.enemies.push(spawnEnemy({ type: "wraith", x: 85, z: 185 }));
      game.enemies.push(spawnEnemy({ type: "wraith", x: room.width - 85, z: 235 }));
    }
  }
  // P2-3 Signature Mechanic: At 45%..65% HP while idle/chase, summon 2 Ice Shelter Pillars & channel Absolute Zero Blizzard!
  if (!e.didBlizzard && (e.state === "idle" || e.state === "chase") && e.hp > e.maxHp * 0.45 && e.hp <= e.maxHp * 0.65) {
    e.didBlizzard = true;
    e.state = "zero_blizzard";
    e.stateTime = 0;
    e.superArmor = true;
    e.vx = 0; e.vz = 0;
    e.telegraph = { kind: "blizzard", dur: 4.2 };
    game.props.push(
      { id: 98101, kind: "ice_shelter", x: 175, z: 202, hp: 99, alive: true, flash: 0, shakeT: 0 },
      { id: 98102, kind: "ice_shelter", x: 400, z: 218, hp: 99, alive: true, flash: 0, shakeT: 0 },
    );
    sfx.bossRoar();
    addShake(8);
    game.bannerText = "机制预警 · 绝对零度暴风雪!!";
    game.bannerSub = "4.2 秒后全屏冰暴！立刻躲到蓝色【寒冰掩体柱】旁规避！";
    game.bannerTimer = 3.2;
    addCallout("ICE SHELTER!", "躲到冰柱旁!", "#7ee8ff");
    game.bossSpeech = {
      bossType: "frost_boss", name: "永冻霜骸领主 · 弗罗斯特",
      text: "「绝对零度即将席卷王座——躲在冰柱后方求生吧！！」", color: "#7ee8ff", age: 0, dur: 3.4,
    };
    return;
  }
  if (e.state === "zero_blizzard") {
    e.vx = 0; e.vz = 0;
    if (e.stateTime >= 4.2) {
      e.telegraph = null;
      e.superArmor = false;
      const shelters = game.props.filter((p) => p.alive && p.kind === "ice_shelter");
      const h = game.hero;
      const safe = shelters.some((s) => Math.abs(h.x - s.x) <= 50 && Math.abs(h.z - s.z) <= 30);
      sfx.slam();
      addShake(11);
      game.screenFlash = Math.max(game.screenFlash, 0.45);
      for (const s of shelters) {
        s.alive = false;
        spawnPropDebris("ice_shelter", s.x, s.z, 1);
        burstParticles(s.x, s.z, 34, 20, "#7ee8ff", 140, 220);
      }
      if (safe) {
        e.state = "staggered";
        e.stateTime = 0;
        e.staggeredT = 3.4;
        e.stagger = e.maxStagger;
        spawnShock(e.x, e.z, 90, ["#ffffff", "#7ee8ff", "#ffd347", "#d6f8ff"]);
        addPopup(h.x, h.z - 62, "掩体规避成功!! 领主虚弱破防!", "#7ee8ff", 1.25);
        addCallout("MECHANIC BREAK!!", "躲避成功 · 领主破防 3.4s!", "#ffd347");
      } else {
        damageHero(48, e.x, 140, 155, e);
        addPopup(h.x, h.z - 62, "绝对零度命中!!", "#58d5ff", 1.2);
        e.state = "idle";
        e.stateTime = 0;
        e.aiCd = 1.2;
      }
    }
    return;
  }

  if (e.state === "idle" || e.state === "chase") {
    e.superArmor = false;
    e.telegraph = null;
    const aligned = turnTowards(e, dx, dt, 0.32);
    const speedMul = e.enraged ? 1.25 : 1.0;

    if (e.aiCd <= 0 && aligned) {
      if (absX <= 90 && absZ <= 30) {
        e.state = "roar";
        e.stateTime = 0;
        e.superArmor = true;
        e.didHit = false;
        e.telegraph = { kind: "smash", dur: e.enraged ? 0.48 : 0.60, x: e.x + e.facing * 52, z: e.z, rx: 64, rz: 28 };
        sfx.bossRoar();
        return;
      } else if (absX > 90) {
        const pat = e.attackPattern % 3;
        e.attackPattern += 1;
        if (pat === 0 && absZ <= 42) {
          e.state = "rush_windup";
          e.stateTime = 0;
          e.superArmor = true;
          e.didHit = false;
          e.rushDir = e.facing;
          e.telegraph = { kind: "lane", dur: e.enraged ? 0.42 : 0.52, x0: e.x, dir: e.rushDir, z: e.z };
          sfx.bossRoar();
          return;
        }
        if (pat === 1) {
          e.state = "frost_wave_windup";
          e.stateTime = 0;
          e.superArmor = true;
          e.rushDir = e.facing;
          e.telegraph = { kind: "lane", dur: e.enraged ? 0.46 : 0.56, x0: e.x, dir: e.rushDir, z: e.z };
          addPopup(e.x, e.z - 100, "寒霜剑气!", "#7ee8ff", 1.15);
          sfx.cast(0.75);
          return;
        }
        const tx = Math.max(54, Math.min(room.width - 54, e.x + dx));
        const tz = Math.max(FLOOR_TOP + 10, Math.min(FLOOR_BOT - 8, e.z + dz));
        const offsets = e.enraged ? [[-72, -16], [0, 0], [72, 16], [-36, 22], [36, -22]] : [[-58, -12], [0, 0], [58, 12]];
        const spots = offsets.map(([ox, oz]) => ({
          x: Math.max(40, Math.min(room.width - 40, tx + ox)),
          z: Math.max(FLOOR_TOP + 8, Math.min(FLOOR_BOT - 6, tz + oz)),
          rx: 42, rz: 22,
        }));
        e.state = "frost_cast";
        e.stateTime = 0;
        e.superArmor = true;
        e.frostTargets = spots;
        e.telegraph = { kind: "frost_rain", dur: e.enraged ? 0.68 : 0.82, spots };
        addPopup(e.x, e.z - 100, "永冻冰阵!", "#58d5ff", 1.15);
        sfx.bossRoar();
        return;
      }
    }

    e.state = "chase";
    const len = Math.hypot(dx, dz) || 1;
    e.vx = (dx / len) * e.speed * speedMul;
    e.vz = (dz / len) * e.speed * 0.72 * speedMul;
    e.x += e.vx * dt;
    e.z += e.vz * dt;
  } else if (e.state === "frost_wave_windup") {
    if (e.stateTime >= (e.enraged ? 0.46 : 0.56)) {
      e.state = "smash";
      e.stateTime = 0;
      e.telegraph = null;
      sfx.slam();
      addShake(6);
      const sx = e.x + e.rushDir * 44;
      spawnShock(sx, e.z, 54, ["#ffffff", "#7ee8ff", "#3d9cff", "#d6f8ff"]);
      const crownBroken = !!e.parts?.find((pt) => pt.key === "crown" && pt.broken);
      const frostMul = crownBroken ? 0.84 : 1.0;
      for (const vz of [-46, 0, 46]) {
        spawnEnemyProjectile({
          kind: "enemyIceArrow", owner: e, dir: e.rushDir,
          x: sx, z: e.z, h: 24,
          vx: e.rushDir * (e.enraged ? 290 : 255), vz,
          rx: 20, rz: 18, maxH: 42,
          dmg: Math.round(e.atk * 0.86 * frostMul), kbX: 115, kbUp: 80,
          life: 1.5, maxLife: 1.5,
        });
      }
    }
  } else if (e.state === "frost_cast") {
    if (e.stateTime >= (e.enraged ? 0.68 : 0.82)) {
      e.state = "smash";
      e.stateTime = 0;
      e.telegraph = null;
      sfx.slam();
      addShake(8.5);
      const crownBroken = !!e.parts?.find((pt) => pt.key === "crown" && pt.broken);
      const frostMul = crownBroken ? 0.84 : 1.0;
      for (const sp of (e.frostTargets || [])) {
        spawnShock(sp.x, sp.z, 56, ["#ffffff", "#7ee8ff", "#3d9cff", "#d6f8ff"]);
        burstParticles(sp.x, sp.z, 10, 18, "#7ee8ff", 130, 240);
        strikeFriends(e, (t) => Math.abs(t.x - sp.x) <= sp.rx && Math.abs(t.z - sp.z) <= sp.rz && t.h < 42,
          Math.round(e.atk * 0.95 * frostMul), sp.x, 120, 145);
      }
      e.frostTargets = null;
    }
  } else if (e.state === "roar") {
    if (e.stateTime >= (e.enraged ? 0.48 : 0.60)) {
      e.state = "smash";
      e.stateTime = 0;
      e.telegraph = null;
      sfx.slam();
      addShake(9);
      const sx = e.x + e.facing * 52;
      spawnShock(sx, e.z, 76, ["#ffffff", "#7ee8ff", "#3d9cff", "#d6f8ff"]);
      burstParticles(sx, e.z, 8, 28, "#7ee8ff", 155, 290);
      strikeFriends(e, (t) => Math.abs(t.x - sx) <= 64 && Math.abs(t.z - e.z) <= 28 && t.h < 34, e.atk, e.x, 145, 155);
    }
  } else if (e.state === "smash") {
    if (e.stateTime >= 0.44) {
      e.superArmor = false;
      e.state = "idle";
      e.stateTime = 0;
      e.aiCd = e.enraged ? 0.80 : 1.18;
    }
  } else if (e.state === "rush_windup") {
    if (e.stateTime >= (e.enraged ? 0.42 : 0.52)) {
      e.state = "rush";
      e.stateTime = 0;
      e.telegraph = null;
      sfx.slam();
      addShake(4);
    }
  } else if (e.state === "rush") {
    e.vx = e.rushDir * (e.enraged ? 285 : 235);
    e.x += e.vx * dt;
    if (Math.random() < 0.55) burstParticles(e.x - e.rushDir * 24, e.z, 12, 2, "#7ee8ff", 60, 120);
    if (!e.didHit) {
      e.didHit = strikeFriends(e, (t) => Math.abs(t.x - e.x) <= 48 && Math.abs(t.z - e.z) <= 24 && t.h < 42,
        e.atk + 6, e.x - e.rushDir * 10, 165, 150);
    }
    const hitWall = (e.x <= 34 && e.rushDir < 0) || (e.x >= room.width - 34 && e.rushDir > 0);
    if (hitWall || e.stateTime >= 0.74) {
      if (hitWall) { addShake(7); sfx.slam(); }
      e.superArmor = false;
      e.state = "idle";
      e.stateTime = 0;
      e.aiCd = e.enraged ? 0.85 : 1.28;
    }
  }
}

function updateApcAI(e, dt, dx, dz, absX, absZ, r) {
  const isRanged = e.type === "apc_ranger" || e.type === "apc_mage";
  if (e.state === "idle" || e.state === "chase") {
    e.superArmor = false;
    e.telegraph = null;
    const ready = turnTowards(e, dx, dt, 0.14);
    if (isRanged) {
      if (absX < 74 && e.aiCd <= 0) {
        // Evade backstep!
        e.state = "apc_evade";
        e.stateTime = 0;
        e.vx = -e.facing * 170;
        e.vh = -135; e.h = 2;
        e.aiCd = 0.7;
        sfx.jump();
        return;
      }
      if (ready && absX >= 72 && absX <= e.rangeX && absZ <= e.rangeZ && e.aiCd <= 0) {
        e.state = "apc_cast_windup";
        e.stateTime = 0;
        e.didHit = false;
        e.vx = 0; e.vz = 0;
        e.telegraph = { kind: "line", x0: e.x, x1: Math.max(24, Math.min(r.width - 24, e.x + e.facing * 190)), z: e.z, w: 18, color: e.apcColor };
        return;
      }
      e.state = "chase";
      const wantX = absX < 105 ? -Math.sign(dx || 1) : (absX > 185 ? Math.sign(dx) : 0);
      e.vx = wantX * e.speed;
      e.vz = absZ > 10 ? Math.sign(dz) * e.speed * 0.65 : 0;
    } else {
      // Melee APCs (Berserker / Striker): dash-skill or armored cleave
      if (ready && absX >= 85 && absX <= 170 && absZ <= 24 && e.aiCd <= 0 && countMobAttackers(e) < MAX_MOB_ATTACKERS) {
        e.state = "apc_dash_windup";
        e.stateTime = 0;
        e.didHit = false;
        e.superArmor = true;
        e.vx = 0; e.vz = 0;
        e.telegraph = { kind: "line", x0: e.x, x1: Math.max(24, Math.min(r.width - 24, e.x + e.facing * 130)), z: e.z, w: 22, color: e.apcColor };
        return;
      }
      if (ready && absX <= e.rangeX && absZ <= e.rangeZ && e.aiCd <= 0 && countMobAttackers(e) < MAX_MOB_ATTACKERS) {
        e.state = "apc_slash_windup";
        e.stateTime = 0;
        e.didHit = false;
        e.superArmor = true;
        e.vx = 0; e.vz = 0;
        return;
      }
      e.state = "chase";
      e.vx = absX > e.rangeX * 0.72 ? Math.sign(dx) * e.speed : 0;
      e.vz = absZ > 8 ? Math.sign(dz) * e.speed * 0.62 : 0;
    }
    e.x += e.vx * dt;
    e.z += e.vz * dt;
  } else if (e.state === "apc_evade") {
    e.x += e.vx * dt;
    if (e.stateTime >= 0.28) { e.state = "idle"; e.stateTime = 0; e.vx = 0; }
  } else if (e.state === "apc_slash_windup") {
    if (e.stateTime >= 0.34) {
      e.state = "apc_slash";
      e.stateTime = 0;
      e.vx = e.facing * 120;
      sfx.swing(e.type === "apc_striker" ? 1.2 : 0.85);
    }
  } else if (e.state === "apc_slash") {
    e.vx *= Math.pow(0.08, dt);
    e.x += e.vx * dt;
    if (!e.didHit && e.stateTime >= 0.06) {
      e.didHit = true;
      spawnShock(e.x + e.facing * 32, e.z, 44, ["#ffffff", e.apcColor, "#7c3aed", "#ffd347"]);
      strikeFriends(e, (t) => (t.x - e.x) * e.facing >= -10 && (t.x - e.x) * e.facing <= e.rangeX + 18 && Math.abs(t.z - e.z) <= 26 && t.h < 34, e.atk, e.x, 125, 105);
    }
    if (e.stateTime >= 0.32) { e.superArmor = false; e.state = "idle"; e.stateTime = 0; e.aiCd = 0.85; }
  } else if (e.state === "apc_dash_windup") {
    if (e.stateTime >= 0.42) {
      e.telegraph = null;
      e.state = "apc_dash";
      e.stateTime = 0;
      e.vx = e.facing * 245;
      sfx.launch();
    }
  } else if (e.state === "apc_dash") {
    e.x += e.vx * dt;
    if (!e.didHit && e.stateTime >= 0.08) {
      const hit = strikeFriends(e, (t) => Math.abs(t.x - e.x) <= 34 && Math.abs(t.z - e.z) <= 24 && t.h < 34, Math.round(e.atk * 1.18), e.x, 145, 120);
      if (hit) e.didHit = true;
    }
    if (e.stateTime >= 0.36) {
      if (e.type === "apc_berserker") {
        spawnEnemyProjectile({ kind: "enemyMagma", owner: e, x: e.x + e.facing * 20, z: e.z, h: 12, vx: e.facing * 210, dir: e.facing, rx: 20, rz: 16, maxH: 26, dmg: Math.round(e.atk * 0.85), kbX: 110, life: 1.0 });
      }
      e.superArmor = false;
      e.state = "idle";
      e.stateTime = 0;
      e.aiCd = 1.15;
    }
  } else if (e.state === "apc_cast_windup") {
    if (e.stateTime >= 0.40) {
      e.telegraph = null;
      e.state = "apc_cast";
      e.stateTime = 0;
      const isGun = e.type === "apc_ranger";
      if (isGun) {
        sfx.gunshot(false);
        spawnEnemyProjectile({ kind: "enemyBullet", owner: e, x: e.x + e.facing * 20, z: e.z, h: 30, vx: e.facing * 310, dir: e.facing, rx: 14, rz: 14, maxH: 40, dmg: Math.round(e.atk * 0.85), kbX: 80, life: 1.1 });
      } else {
        sfx.cast();
        spawnEnemyProjectile({ kind: "enemyArcane", owner: e, x: e.x + e.facing * 18, z: e.z, h: 28, vx: e.facing * 205, dir: e.facing, rx: 18, rz: 18, maxH: 42, dmg: Math.round(e.atk * 0.95), kbX: 105, kbUp: 95, life: 1.3 });
      }
    }
  } else if (e.state === "apc_cast") {
    if (e.type === "apc_ranger" && !e.didHit && e.stateTime >= 0.14) {
      e.didHit = true;
      sfx.gunshot(false);
      spawnEnemyProjectile({ kind: "enemyBullet", owner: e, x: e.x + e.facing * 20, z: e.z, h: 30, vx: e.facing * 310, dir: e.facing, rx: 14, rz: 14, maxH: 40, dmg: Math.round(e.atk * 0.85), kbX: 80, life: 1.1 });
    }
    if (e.stateTime >= 0.34) { e.state = "idle"; e.stateTime = 0; e.aiCd = 1.05; }
  }
}

function updateMobAI(e, dt, dx, dz, absX, absZ) {
  if (e.state === "idle" || e.state === "chase") {
    e.superArmor = false;
    e.telegraph = null;
    const aligned = turnTowards(e, dx, dt, 0.22);
    const canAttack = e.aiCd <= 0 && countMobAttackers(e) < MAX_MOB_ATTACKERS;
    if (aligned && absX <= e.rangeX && absZ <= e.rangeZ && canAttack) {
      e.state = "windup";
      e.stateTime = 0;
      e.didHit = false;
      e.vx = 0; e.vz = 0;
      if (e.elite) e.superArmor = true;
    } else if (e.elite && aligned && absX > 92 && absX <= 290 && absZ <= 36 && canAttack) {
      e.state = "axe_windup";
      e.stateTime = 0;
      e.superArmor = true;
      e.vx = 0; e.vz = 0;
      e.telegraph = { kind: "lane", dur: 0.52, x0: e.x, dir: e.facing, z: e.z };
      addPopup(e.x, e.z - 84, "回旋飞斧!", "#ff9b42", 0.95);
      sfx.swing(0.75);
    } else {
      e.state = "chase";
      const tx = dx - Math.sign(dx || e.facing) * (e.rangeX - 8);
      const len = Math.hypot(tx, dz) || 1;
      e.vx = (tx / len) * e.speed;
      e.vz = (dz / len) * (e.speed * 0.65);
      e.x += e.vx * dt;
      e.z += e.vz * dt;
    }
  } else if (e.state === "axe_windup") {
    if (e.stateTime >= 0.52) {
      e.telegraph = null;
      e.superArmor = false;
      e.state = "idle";
      e.stateTime = 0;
      e.aiCd = 2.0 + Math.random() * 0.5;
      sfx.swing(1.25);
      spawnEnemyProjectile({
        kind: "enemyAxe", owner: e, dir: e.facing,
        x: e.x + e.facing * 24, z: e.z, h: 28,
        vx: e.facing * 245, vz: 0,
        rx: 18, rz: 20, maxH: 46,
        dmg: Math.round(e.atk * 0.82), kbX: 85, kbUp: 0,
        life: 1.3, maxLife: 1.3,
      });
    }
  } else if (e.state === "windup") {
    const wind = e.type === "goblin" ? 0.34 : 0.46;
    if (e.stateTime >= wind) {
      e.state = "attack";
      e.stateTime = 0;
      e.vx = e.facing * (e.type === "goblin" ? 130 : 40);
      spawnSlash(e, "enemy");
      sfx.swing(e.type === "goblin" ? 1.35 : 0.78);
    }
  } else if (e.state === "attack") {
    e.vx *= Math.pow(0.05, dt);
    e.x += e.vx * dt;
    if (!e.didHit && e.stateTime >= 0.04 && e.stateTime <= 0.18) {
      e.didHit = strikeFriends(e, (t) => Math.abs(t.x - (e.x + e.facing * 20)) <= e.rangeX * 0.85 && Math.abs(t.z - e.z) <= 22 && t.h < 34,
        e.atk, e.x, 85, 0);
    }
    if (e.stateTime >= 0.36) {
      e.superArmor = false;
      e.state = "idle";
      e.stateTime = 0;
      e.aiCd = e.type === "goblin" ? 0.75 + Math.random() * 0.45 : 1.05 + Math.random() * 0.5;
    }
  }
}

function updateBossAI(e, dt, dx, dz, absX, absZ, room) {
  if (!e.enraged && e.hp <= e.maxHp * 0.42) {
    e.enraged = true;
    sfx.bossRoar();
    addShake(9);
    game.screenFlash = Math.max(game.screenFlash, 0.24);
    spawnShock(e.x, e.z, 88, ["#ffffff", "#ff5e6c", "#ff2e4c", "#ffd347"]);
    burstParticles(e.x, e.z, 36, 28, "#ff5e6c", 165, 200);
    addPopup(e.x, e.z - 96, "领主狂暴!!", "#ff3c4d", 1.35);
    addCallout("PHASE 2!!", "深渊领主狂暴", "#ff5263");
    game.bossSpeech = {
      bossType: "boss", name: "暗影牛头巨兽 · 巴尔萨泽",
      text: "「够了！感受深渊熔核真正的怒火吧！！」", color: "#ff5263", age: 0, dur: 2.6,
    };
    if (!e.summonedAdds) {
      e.summonedAdds = true;
      game.enemies.push(spawnEnemy({ type: "goblin", x: 90, z: 185 }));
      game.enemies.push(spawnEnemy({ type: "goblin", x: room.width - 90, z: 235 }));
    }
  }
  // P2-3 Signature Mechanic: At 42%..68% HP while idle/chase, summon 2 Destructible Abyssal Core Crystals!
  if (!e.didRitual && (e.state === "idle" || e.state === "chase") && e.hp > e.maxHp * 0.42 && e.hp <= e.maxHp * 0.68) {
    e.didRitual = true;
    e.state = "core_ritual";
    e.stateTime = 0;
    e.superArmor = true;
    e.vx = 0; e.vz = 0;
    e.x = Math.round(room.width * 0.56);
    e.z = 204;
    e.telegraph = { kind: "ritual", dur: 5.8 };
    game.props.push(
      { id: 98001, kind: "boss_core", x: 168, z: 194, hp: 3, maxHp: 3, alive: true, flash: 0, shakeT: 0 },
      { id: 98002, kind: "boss_core", x: 418, z: 222, hp: 3, maxHp: 3, alive: true, flash: 0, shakeT: 0 },
    );
    sfx.bossRoar();
    addShake(8);
    spawnShock(e.x, e.z, 76, ["#ffffff", "#ff5e3a", "#ff2e4c", "#ffd347"]);
    game.bannerText = "机制预警 · 深渊熔核仪式!!";
    game.bannerSub = "5.8 秒内击碎 2 颗【熔核水晶】即可强制破防并反噬领主！";
    game.bannerTimer = 3.2;
    addCallout("SMASH CORES!", "击碎2颗熔核!", "#ff7836");
    game.bossSpeech = {
      bossType: "boss", name: "暗影牛头巨兽 · 巴尔萨泽",
      text: "「熔核水晶听我号令！在深渊烈焰吞噬一切前，试着粉碎它们吧！」", color: "#ff7836", age: 0, dur: 3.4,
    };
    return;
  }
  if (e.state === "core_ritual") {
    e.vx = 0; e.vz = 0;
    if (e.stateTime >= 5.8) {
      e.telegraph = null;
      e.superArmor = false;
      const cores = game.props.filter((p) => p.alive && p.kind === "boss_core");
      for (const c of cores) {
        c.alive = false;
        spawnShock(c.x, c.z, 72, ["#ffffff", "#ff7836", "#ff2e4c", "#ffd347"]);
        burstParticles(c.x, c.z, 24, 24, "#ff5e3a", 160, 220);
      }
      if (cores.length > 0) {
        sfx.slam();
        addShake(11);
        game.screenFlash = Math.max(game.screenFlash, 0.42);
        damageHero(42, e.x, 145, 160, e);
        addPopup(e.x, e.z - 96, "深渊熔核大爆发!!", "#ff4757", 1.35);
      }
      e.state = "idle";
      e.stateTime = 0;
      e.aiCd = 1.1;
    }
    return;
  }

  if (e.state === "idle" || e.state === "chase") {
    e.superArmor = false;
    e.telegraph = null;
    const aligned = turnTowards(e, dx, dt, 0.35);
    const speedMul = e.enraged ? 1.25 : 1.0;

    if (e.aiCd <= 0 && aligned) {
      if (absX <= 84 && absZ <= 30) {
        e.state = "roar";
        e.stateTime = 0;
        e.superArmor = true;
        e.didHit = false;
        e.telegraph = { kind: "smash", dur: e.enraged ? 0.50 : 0.62, x: e.x + e.facing * 44, z: e.z, rx: 56, rz: 26 };
        sfx.bossRoar();
        return;
      } else if (absX > 96) {
        const pat = e.attackPattern % 3;
        e.attackPattern += 1;
        if (pat === 0 && absZ <= 38) {
          e.state = "rush_windup";
          e.stateTime = 0;
          e.superArmor = true;
          e.didHit = false;
          e.rushDir = e.facing;
          e.telegraph = { kind: "lane", dur: e.enraged ? 0.44 : 0.54, x0: e.x, dir: e.rushDir, z: e.z };
          sfx.bossRoar();
          return;
        }
        if (pat === 1 && absZ <= 42) {
          e.state = "magma_windup";
          e.stateTime = 0;
          e.superArmor = true;
          e.rushDir = e.facing;
          e.telegraph = { kind: "lane", dur: e.enraged ? 0.48 : 0.58, x0: e.x, dir: e.rushDir, z: e.z };
          addPopup(e.x, e.z - 96, "熔岩地波!", "#ff7836", 1.15);
          sfx.bossRoar();
          return;
        }
        const tx = Math.max(54, Math.min(room.width - 54, e.x + dx));
        const tz = Math.max(FLOOR_TOP + 8, Math.min(FLOOR_BOT - 6, e.z + dz));
        e.state = "leap_windup";
        e.stateTime = 0;
        e.superArmor = true;
        e.leapTarget = { x0: e.x, z0: e.z, x1: tx, z1: tz };
        e.telegraph = { kind: "smash", dur: e.enraged ? 0.78 : 0.90, x: tx, z: tz, rx: 66, rz: 28 };
        addPopup(e.x, e.z - 96, "毁灭跳砸!", "#ff4757", 1.15);
        sfx.bossRoar();
        return;
      }
    }

    e.state = "chase";
    const len = Math.hypot(dx, dz) || 1;
    e.vx = (dx / len) * e.speed * speedMul;
    e.vz = (dz / len) * e.speed * 0.72 * speedMul;
    e.x += e.vx * dt;
    e.z += e.vz * dt;
  } else if (e.state === "magma_windup") {
    const wind = e.enraged ? 0.48 : 0.58;
    if (e.stateTime >= wind) {
      e.state = "smash";
      e.stateTime = 0;
      e.telegraph = null;
      sfx.slam();
      addShake(7);
      const sx = e.x + e.rushDir * 40;
      spawnShock(sx, e.z, 54);
      const waves = e.enraged ? [-16, 0, 16] : [0];
      for (const dzOff of waves) {
        spawnEnemyProjectile({
          kind: "enemyMagma", owner: e, dir: e.rushDir,
          x: sx, z: Math.max(FLOOR_TOP, Math.min(FLOOR_BOT, e.z + dzOff)), h: 12,
          vx: e.rushDir * (e.enraged ? 285 : 245), vz: 0,
          rx: 22, rz: 20, maxH: 30,
          dmg: Math.round(e.atk * 0.9), kbX: 120, kbUp: 110,
          life: 1.5, maxLife: 1.5,
        });
      }
    }
  } else if (e.state === "leap_windup") {
    const wind = e.enraged ? 0.28 : 0.34;
    if (e.stateTime >= wind) {
      e.state = "leap_air";
      e.stateTime = 0;
      sfx.jump();
      burstParticles(e.x, e.z, 6, 16, "#ff7836", 110, 180);
    }
  } else if (e.state === "leap_air") {
    const airDur = e.enraged ? 0.50 : 0.56;
    const t = Math.min(1, e.stateTime / airDur);
    const lp = e.leapTarget;
    if (lp) {
      e.x = lp.x0 + (lp.x1 - lp.x0) * t;
      e.z = lp.z0 + (lp.z1 - lp.z0) * t;
      e.h = Math.sin(t * Math.PI) * 115;
    }
    if (t >= 1) {
      e.h = 0; e.vh = 0;
      e.state = "smash";
      e.stateTime = 0;
      e.telegraph = null;
      sfx.slam();
      addShake(10);
      spawnShock(e.x, e.z, 84);
      burstParticles(e.x, e.z, 8, 34, "#ff7836", 170, 300);
      burstParticles(e.x, e.z, 6, 20, "#ffd347", 140, 240);
      strikeFriends(e, (tObj) => Math.abs(tObj.x - e.x) <= 68 && Math.abs(tObj.z - e.z) <= 30 && tObj.h < 34,
        Math.round(e.atk * 1.1), e.x, 155, 175);
    }
  } else if (e.state === "roar") {
    const wind = e.enraged ? 0.50 : 0.62;
    if (e.stateTime >= wind) {
      e.state = "smash";
      e.stateTime = 0;
      e.telegraph = null;
      sfx.slam();
      addShake(9);
      const sx = e.x + e.facing * 46;
      spawnShock(sx, e.z, 72);
      burstParticles(sx, e.z, 6, 28, "#ff9933", 155, 300);
      burstParticles(sx, e.z, 4, 18, "#ff3c4d", 125, 250);
      strikeFriends(e, (t) => Math.abs(t.x - sx) <= 60 && Math.abs(t.z - e.z) <= 28 && t.h < 32, e.atk, e.x, 140, 150);
    }
  } else if (e.state === "smash") {
    if (e.stateTime >= 0.45) {
      e.superArmor = false;
      e.state = "idle";
      e.stateTime = 0;
      e.aiCd = e.enraged ? 0.85 : 1.25;
    }
  } else if (e.state === "rush_windup") {
    if (e.stateTime >= (e.enraged ? 0.44 : 0.54)) {
      e.state = "rush";
      e.stateTime = 0;
      e.telegraph = null;
      sfx.slam();
      addShake(4);
    }
  } else if (e.state === "rush") {
    const hornsBroken = !!e.parts?.find((pt) => pt.key === "horns" && pt.broken);
    const rushMul = hornsBroken ? 0.82 : 1.0;
    e.vx = e.rushDir * (e.enraged ? 260 : 215) * rushMul;
    e.x += e.vx * dt;
    if (Math.random() < 0.5) burstParticles(e.x - e.rushDir * 28, e.z, 4, 2, "#d88a3b", 60, 140);
    if (!e.didHit) {
      e.didHit = strikeFriends(e, (t) => Math.abs(t.x - e.x) <= 44 && Math.abs(t.z - e.z) <= 24 && t.h < 42,
        Math.round((e.atk + 8) * rushMul), e.x - e.rushDir * 10, 165, 160);
    }
    const hitWall = (e.x <= 34 && e.rushDir < 0) || (e.x >= room.width - 34 && e.rushDir > 0);
    if (hitWall || e.stateTime >= 0.78) {
      if (hitWall) { addShake(7); sfx.slam(); }
      e.superArmor = false;
      e.state = "idle";
      e.stateTime = 0;
      e.aiCd = e.enraged ? 0.9 : 1.35;
    }
  }
}
