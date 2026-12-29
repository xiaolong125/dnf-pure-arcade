import { fileURLToPath } from "node:url";
import { makeEnv } from "./env.mjs";

const env = makeEnv({ baseDir: fileURLToPath(new URL("../public/", import.meta.url)) });
for (const k in env.globals) {
  Object.defineProperty(globalThis, k, { value: env.globals[k], configurable: true, writable: true });
}
Math.random = env.random;
await import("../public/js/main.js");
const { game } = await import("../public/js/state.js");
const { buffer, held, keys } = await import("../public/js/input.js");
const world = await import("../public/js/world.js");
const { render } = await import("../public/js/render.js");
const { closeMenu } = await import("../public/js/menu.js");
const { resetCurrent, switchClass } = await import("../public/js/save.js");
const { ROOMS } = await import("../public/js/data/rooms.js");
export const roomIndex = (key) => ROOMS.findIndex((r) => r.key === key);
while (game.mode === "loading") await new Promise((r) => setTimeout(r, 5));

export { buffer, env, game, held, render, world };
export const down = (code) => env.fire("keydown", { code });
export const up = (code) => env.fire("keyup", { code });
export const tap = (code) => { down(code); up(code); };
export function cast(key) {
  const pair = { KeyH: ["launcher", "KeyK"], KeyY: ["weapon", "KeyU"] }[key];
  if (pair) game.hero.links[pair[0]] = 1;
  tap(pair ? pair[1] : key);
}
export function step(n = 1, each) {
  for (let i = 0; i < n; i++) { env.now += 1000 / 60; world.tick(1 / 60); each?.(i); }
}
export function dummy(dx = 40, type = "goblin") {
  const e = world.spawnEnemy({ type, x: game.hero.x + dx, z: game.hero.z });
  e.hp = e.maxHp = 9999; e.aiCd = 999; e.speed = 0;
  game.enemies = [e];
  return e;
}
export function fresh({ dx = 40, classId = "swordsman" } = {}) {
  for (const k in keys) keys[k] = false;
  for (const k in buffer) buffer[k] = 0;
  Object.assign(held, { dashTap: false, attack: false, attackTime: 0 });
  env.now += 5000;
  env.reseed(7);
  closeMenu();
  game.saveNotice = ""; game.saveBlocked = false;
  switchClass(classId);
  resetCurrent();
  world.startRun();
  world.loadRoom(roomIndex("corridor"));
  dummy(dx);
  return game.hero;
}
