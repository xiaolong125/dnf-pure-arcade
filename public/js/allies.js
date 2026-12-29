import { sfx } from "./audio.js";
import { impactFeedback, strikeEnemy } from "./combat.js";
import { FLOOR_BOT, FLOOR_TOP } from "./config.js";
import { ROOMS } from "./data/rooms.js";
import { addPopup, burstParticles, spawnSlash } from "./fx.js";
import { spawnAllyShot } from "./projectiles.js";
import { game } from "./state.js";

const REACH = 46, GUN_REACH = 200, SPEED = 96;

// What a summoned skeleton may shoot, by kind of projectile
const SHOTS = {
  boneBullet: { sound: () => sfx.gunshot(false) },
  soulBolt: { sound: () => sfx.cast(0.8), status: { slow: 2 } },
};

// With a `shot` (key of SHOTS) it keeps its distance and shoots instead of swinging
export function summonSkeleton(shot = null) {
  const h = game.hero;
  // Re-casting replaces the previous one instead of building an army
  for (const a of game.allies) dismiss(a);
  game.allies = [{
    x: h.x + h.facing * 34, z: Math.min(FLOOR_BOT, h.z + 8), h: 0, facing: h.facing,
    hp: 120, maxHp: 120, life: 8, state: "chase", stateTime: 0, cd: 0, flash: 0, shot,
  }];
  burstParticles(game.allies[0].x, game.allies[0].z, 20, 22, "#58d5ff", 90, -60);
}

function dismiss(a) {
  burstParticles(a.x, a.z, 24, 16, "#58d5ff", 80, -120);
}

export function hurtAlly(a, amount) {
  a.hp -= amount;
  a.flash = 0.08;
  addPopup(a.x, a.z - 60, `-${amount}`, "#9ad4ff", 0.8);
}

export function updateAllies(dt) {
  const room = ROOMS[game.roomIdx];
  for (let i = game.allies.length - 1; i >= 0; i--) {
    const a = game.allies[i];
    a.life -= dt;
    a.stateTime += dt;
    a.cd = Math.max(0, a.cd - dt);
    a.flash = Math.max(0, a.flash - dt);
    if (a.life <= 0 || a.hp <= 0) { dismiss(a); game.allies.splice(i, 1); continue; }

    if (a.state === "attack") {
      if (a.stateTime >= 0.28 && !a.didHit) {
        a.didHit = true;
        if (a.shot) {
          const { sound, status } = SHOTS[a.shot];
          sound();
          spawnAllyShot(a, a.shot, { mult: 0.55, kbX: 40, hitStop: 0.02, shake: 1.5, ally: true, status });
          continue;
        }
        spawnSlash(a, "enemy");
        const results = [];
        for (const e of game.enemies) {
          const ahead = (e.x - a.x) * a.facing;
          if (e.hp > 0 && ahead > -12 && ahead <= REACH + 12 && Math.abs(e.z - a.z) <= 24 && e.h < 60) {
            results.push(strikeEnemy(e, { mult: 0.6, kbX: 40, ally: true }, a.facing));
          }
        }
        impactFeedback(results, { hitStop: 0.02, shake: 1.5, ally: true }, a.facing);
      }
      if (a.stateTime >= 0.5) { a.state = "chase"; a.stateTime = 0; a.cd = 0.35; }
      continue;
    }

    const foes = game.enemies.filter((e) => e.hp > 0);
    const dist = (e) => Math.abs(e.x - a.x) + Math.abs(e.z - a.z) * 2;
    const goal = foes.length ? foes.reduce((m, e) => (dist(e) < dist(m) ? e : m)) : game.hero;
    const dx = goal.x - a.x, dz = goal.z - a.z;
    a.facing = dx >= 0 ? 1 : -1;
    if (Math.abs(dx) > (a.shot && foes.length ? GUN_REACH : REACH) - 8 || Math.abs(dz) > 14) {
      const len = Math.hypot(dx, dz) || 1;
      a.x += (dx / len) * SPEED * dt;
      a.z += (dz / len) * SPEED * 0.7 * dt;
    } else if (foes.length && a.cd <= 0) {
      a.state = "attack"; a.stateTime = 0; a.didHit = false;
    }
    a.x = Math.max(26, Math.min(room.width - 26, a.x));
    a.z = Math.max(FLOOR_TOP, Math.min(FLOOR_BOT, a.z));
  }
}
