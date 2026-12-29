import { sfx } from "./audio.js";
import { hurtAlly } from "./allies.js";
import { awardExp, damageHero, updateStatus } from "./combat.js";
import { FLOOR_BOT, FLOOR_TOP } from "./config.js";
import { ROOMS } from "./data/rooms.js";
import { addCallout, addPopup, addShake, burstParticles, spawnShock, spawnSlash } from "./fx.js";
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

    if (e.state !== "leap_air" && (e.h > 0 || e.vh < 0)) {
      e.vh += 780 * dt;
      e.h -= e.vh * dt;
      if (e.h <= 0) {
        e.h = 0;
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
      if (e.h <= 0 && e.stateTime >= (boss ? 0.24 : 0.36)) {
        e.state = "idle";
        e.stateTime = 0;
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
    else if (e.type === "wraith") updateWraithAI(e, edt, dx, dz, absX, absZ);
    else if (e.type === "frost_knight") updateFrostKnightAI(e, edt, dx, dz, absX, absZ, r);
    else updateMobAI(e, edt, dx, dz, absX, absZ);

    if (e.hp <= 0) e.state = "dead";

    e.x = Math.max(26, Math.min(r.width - 26, e.x));
    e.z = Math.max(FLOOR_TOP, Math.min(FLOOR_BOT, e.z));
  }

  // Wave, Hell Mode Pillar, Endless Tower & room progression
  const waves = game.activeWaves || r.waves;
  const hasNextInArea = game.roomIdx < ROOMS.length - 1 && (ROOMS[game.roomIdx + 1]?.area || 1) === (r.area || 1);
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
      addPopup(h.x, h.z - 64, "援军来袭!", "#ff9b42", 1.05);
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
        const squad = [
          { type: "skeleton", elite: true, x: Math.max(90, px - 68), z: 190, customName: "深渊剑魂 · 索德罗斯", hellFoe: true, hpMul: 1.15 },
          { type: "wraith", x: Math.min(r.width - 70, px + 88), z: 224, customName: "深渊魔枪 · 凯丽幻影", hellFoe: true, hpMul: 1.2 },
          { type: "frost_knight", elite: true, x: Math.min(r.width - 90, px + 54), z: 184, customName: "深渊使徒 · 赫尔德影", hellFoe: true, hpMul: 1.15 },
        ];
        for (const s of squad) {
          const foe = spawnEnemy(s);
          game.enemies.push(foe);
          burstParticles(foe.x, foe.z, 24, 16, "#e879f9", 110);
        }
      }
    } else if (hasNextInArea) {
      game.roomCleared = true;
      sfx.portal();
      game.bannerText = "ROOM CLEAR!";
      game.bannerSub = "向右前往下一房间 →";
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
      for (const vz of [-46, 0, 46]) {
        spawnEnemyProjectile({
          kind: "enemyIceArrow", owner: e, dir: e.rushDir,
          x: sx, z: e.z, h: 24,
          vx: e.rushDir * (e.enraged ? 290 : 255), vz,
          rx: 20, rz: 18, maxH: 42,
          dmg: Math.round(e.atk * 0.86), kbX: 115, kbUp: 80,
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
      for (const sp of (e.frostTargets || [])) {
        spawnShock(sp.x, sp.z, 56, ["#ffffff", "#7ee8ff", "#3d9cff", "#d6f8ff"]);
        burstParticles(sp.x, sp.z, 10, 18, "#7ee8ff", 130, 240);
        strikeFriends(e, (t) => Math.abs(t.x - sp.x) <= sp.rx && Math.abs(t.z - sp.z) <= sp.rz && t.h < 42,
          Math.round(e.atk * 0.95), sp.x, 120, 145);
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
    e.vx = e.rushDir * (e.enraged ? 260 : 215);
    e.x += e.vx * dt;
    if (Math.random() < 0.5) burstParticles(e.x - e.rushDir * 28, e.z, 4, 2, "#d88a3b", 60, 140);
    if (!e.didHit) {
      e.didHit = strikeFriends(e, (t) => Math.abs(t.x - e.x) <= 44 && Math.abs(t.z - e.z) <= 24 && t.h < 42,
        e.atk + 8, e.x - e.rushDir * 10, 165, 160);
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
