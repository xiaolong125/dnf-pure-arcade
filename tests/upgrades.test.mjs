import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { env, game, render, roomIndex, step, world } from "./harness.mjs";
import { ROOMS } from "../public/js/data/rooms.js";

const { applyWorldPostFx, AREA_GRADES, postFxState, resetPostFx, triggerChromatic, triggerPostShock, triggerWorldShock, updatePostFx } =
  await import("../public/js/postfx.js");
const { generateLabyrinth, verifyLabyrinthTopology } = await import("../public/js/labyrinth.js");
const { applyRemoteHeroState, applyRemoteHit, createCoopRoom, generateRoomCode, getCoopStatus, leaveCoopRoom, normalizeRoomCode, tickCoop } =
  await import("../public/js/coop.js");
const { impulseDebris, spawnPropDebris, updateDebris } = await import("../public/js/debris.js");
const { disturbMist, mistEnergy, resetMist, updateMist } = await import("../public/js/lighting.js");
const { computeJoystickVector } = await import("../public/js/input.js");
const { sfx, worldPan } = await import("../public/js/audio.js");
const { spawnShock } = await import("../public/js/fx.js");
const { loadRoom, startLabyrinth, startRun } = world;

test("WebGL2 后处理管线：冲击波/色差状态机正常、支持全部场景调色预设且无 WebGL2 时平滑回退零报错", () => {
  resetPostFx();
  assert.ok(AREA_GRADES.plate && AREA_GRADES.frost_plate && AREA_GRADES.throne_plate && AREA_GRADES.town_plate && AREA_GRADES.forest_plate);

  triggerPostShock(0.5, 0.5, 1.1, 0.45, 0.30);
  triggerWorldShock(240, 200, 0.85, 0.38, 0.28);
  triggerChromatic(0.9);
  const s1 = postFxState();
  assert.equal(s1.activeShocks, 2);
  assert.ok(s1.chromatic >= 0.89);

  updatePostFx(0.16);
  const s2 = postFxState();
  assert.ok(s2.chromatic < s1.chromatic, "色差脉冲应随时间平滑衰减");
  updatePostFx(0.35);
  assert.equal(postFxState().activeShocks, 0, "冲击波到期后应自动回收");

  // Headless Node mock lacks real WebGL2 -> cleanly returns false without crashing or consuming RNG
  const rngBefore = env.randCount;
  const used = applyWorldPostFx({}, {}, ROOMS[0]);
  assert.equal(used, false);
  assert.equal(env.randCount, rngBefore);
});

test("2.5D 电影运镜与碎片冲击波物理：进 Boss 房触发特写运镜、爆炸可二次掀飞落地残骸", () => {
  startRun("camp");
  const bossIdx = ROOMS.findIndex((r) => r.key === "throne");
  assert.ok(bossIdx >= 0);
  loadRoom(bossIdx);
  assert.ok(game.camFocus && game.camFocus.timer > 0.5, "进入未通关 Boss 房应触发电影聚焦运镜");

  // Let camera zoom advance 18 frames (0.3s) and verify zoom > baseZoom
  step(18);
  assert.ok(game.camZoom > 0.86, `Boss 运镜期间镜头应平滑推进，实际 ${game.camZoom}`);

  // Spawn debris, let it settle completely, then trigger shockwave impulse
  spawnPropDebris("crate", 260, 210, 1);
  for (let i = 0; i < 180; i++) updateDebris(1 / 60, ROOMS[bossIdx]);
  assert.ok(game.debris.length > 0 && game.debris.every((d) => d.resting), "碎片落地后应处于静止状态");

  const kicked = impulseDebris(260, 210, 120, 1.2);
  assert.ok(kicked > 0, "冲击波应能二次掀飞附近静止残骸");
  assert.ok(game.debris.some((d) => !d.resting && d.vh < -50), "被掀飞碎片应获得向上初速度");

  // spawnShock also triggers debris kick & mist disturbance
  spawnShock(260, 210, 72);
  assert.ok(mistEnergy() > 0.05, "冲击波应搅动地面交互雾场");
});

test("交互地面雾场、冰面倒影与空间立体音效：零 RNG 渲染与立体声像范围正确", () => {
  startRun("camp");
  const frostIdx = ROOMS.findIndex((r) => r.key === "frost_hall");
  assert.ok(frostIdx >= 0);
  loadRoom(frostIdx);

  resetMist();
  assert.equal(mistEnergy(), 0);
  disturbMist(game.hero.x, game.hero.z, 120, 1.1);
  const e1 = mistEnergy();
  assert.ok(e1 > 0.2, "战斗扰动应注入地面雾场动能");
  updateMist(0.25);
  assert.ok(mistEnergy() < e1, "雾场动能应随黏性阻尼平滑衰减");

  // Render in Frost Crypt (exercises ice floor reflections + interactive mist) with ZERO RNG consumption!
  const rngBefore = env.randCount;
  render();
  assert.equal(env.randCount, rngBefore, "冰面倒影与交互雾场渲染严禁消耗战斗随机数");

  // Stereo pan math checks
  const leftPan = worldPan(game.camX + 10);
  const rightPan = worldPan(game.camX + 470);
  assert.ok(leftPan < -0.3 && leftPan >= -0.82, `左侧声像应偏左，实际 ${leftPan}`);
  assert.ok(rightPan > 0.3 && rightPan <= 0.82, `右侧声像应偏右，实际 ${rightPan}`);
  sfx.pulseMuffle(0.2, 800);
  sfx.updateMuffle(0.1);
});

test("移动端浮动虚拟摇杆向量解算：死区、全向归一化与冲刺外环阈值精准", () => {
  const dead = computeJoystickVector(3, 4, 44); // dist 5 < 7
  assert.equal(dead.ix, 0);
  assert.equal(dead.iz, 0);
  assert.equal(dead.sprint, false);

  const walk = computeJoystickVector(22, 0, 44);
  assert.ok(walk.ix > 0.3 && walk.ix < 0.8);
  assert.equal(walk.sprint, false);

  const sprint = computeJoystickVector(48, 0, 44);
  assert.equal(sprint.ix, 1);
  assert.equal(sprint.sprint, true);
  assert.ok(Math.abs(sprint.kx - 44) < 0.01, "摇杆球体偏移应被钳制在半径内");
});

test("WFC 随机异界迷宫：20 组种子 100% 连通可达、含支线与精英、同种子确定性一致且可正常进图渲染", () => {
  const pA = generateLabyrinth(202601);
  const pB = generateLabyrinth(202601);
  assert.deepEqual(
    pA.rooms.map((r) => [r.key, r.tileType, r.grid]),
    pB.rooms.map((r) => [r.key, r.tileType, r.grid]),
    "相同种子必须生成完全一致的 WFC 拓扑"
  );

  for (let s = 101; s <= 120; s++) {
    const plan = generateLabyrinth(s * 73);
    const v = verifyLabyrinthTopology(plan.rooms);
    assert.equal(v.ok, true, `Seed ${s * 73} topology failed: ${v.reason}`);
    assert.ok(v.count >= 6 && v.count <= 9, `迷宫房间数应在 6~9 之间，实际 ${v.count}`);
    assert.ok(v.bossDist >= 3, `领主房距入口应 >= 3 步，实际 ${v.bossDist}`);
    assert.equal(v.hasRewardBranch, true, "每次随机迷宫应至少含 1 间宝箱/圣泉支线");
    assert.equal(v.hasElite, true, "每次随机迷宫应至少含 1 间精英房");
  }

  // Launch into live game & verify minimap + rendering + zero RNG consumption in render()
  const baseCount = ROOMS.filter((r) => !r.labyrinth).length;
  const launched = startLabyrinth(42424);
  assert.equal(game.labyrinth.seed, 42424);
  assert.equal(ROOMS[game.roomIdx].labyrinth, true);
  assert.equal(ROOMS[game.roomIdx].tileType, "start");
  assert.equal(ROOMS.filter((r) => !r.labyrinth).length, baseCount, "挂载迷宫不得破坏基础房间索引");

  const rngBefore = env.randCount;
  render();
  assert.equal(env.randCount, rngBefore, "异界迷宫与网格小地图渲染严禁消耗随机数");

  // Return to camp cleanly cleans up labyrinth state
  startRun("camp");
});

test("P2P 好友联机协议与 PWA 资产完备性：房间码、远端队友插值渲染与协同伤害同步正常", async () => {
  assert.equal(normalizeRoomCode(" a7-k9! "), "A7K9");
  assert.equal(generateRoomCode(123).length, 4);

  startRun("corridor");
  const st = await createCoopRoom(999);
  assert.equal(st.active, true);
  assert.equal(st.roomCode.length, 4);

  const curKey = ROOMS[game.roomIdx].key;
  applyRemoteHeroState("peer_01", {
    name: "绯影枪侠",
    classId: "ranger",
    roomKey: curKey,
    x: 150, z: 210, h: 0, facing: 1, frame: "run0", hp: 180, maxHp: 200,
  });
  assert.equal(game.remoteHeroes.length, 1);

  // Move peer target and tick interpolation
  applyRemoteHeroState("peer_01", {
    name: "绯影枪侠",
    classId: "ranger",
    roomKey: curKey,
    x: 230, z: 210, h: 0, facing: 1, frame: "atk1", hp: 180, maxHp: 200,
  });
  tickCoop(0.1, "idle0");
  assert.ok(game.remoteHeroes[0].x > 150 && game.remoteHeroes[0].x <= 230, "远端队友坐标应平滑插值");

  // Render with remote partner visible (zero RNG)
  const rngBefore = env.randCount;
  render();
  assert.equal(env.randCount, rngBefore);

  // Cooperative hit relay damages closest live enemy in the same room
  const foe = game.enemies.find((e) => e.hp > 0);
  assert.ok(foe);
  const hpBefore = foe.hp;
  const hitOk = applyRemoteHit({ roomKey: curKey, dmg: 30, x: foe.x, z: foe.z, color: "#58d5ff" });
  assert.equal(hitOk, true);
  assert.ok(foe.hp < hpBefore, "队友协同攻击应扣减目标血量");

  leaveCoopRoom();
  assert.equal(getCoopStatus().active, false);
  assert.equal(game.remoteHeroes.length, 0);

  // PWA files exist and manifest parses cleanly
  const manifest = JSON.parse(fs.readFileSync(new URL("../public/manifest.json", import.meta.url), "utf8"));
  assert.ok(manifest.name && manifest.display === "fullscreen");
  assert.ok(fs.existsSync(new URL("../public/sw.js", import.meta.url)));
  assert.ok(fs.existsSync(new URL("../public/assets/icon.svg", import.meta.url)));
});
