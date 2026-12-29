import assert from "node:assert/strict";
import { test } from "node:test";
import { buffer, down, dummy, env, fresh, game, step, tap, up } from "./harness.mjs";

test("顿帧期间按键不过期", () => {
  fresh(); tap("KeyJ"); game.hitStop = 0.2; step(12);
  assert.ok(buffer.attack > 0);
});
test("长按 J 连出三段", () => {
  const h = fresh(), seen = new Set();
  down("KeyJ"); step(120, () => seen.add(h.state));
  assert.ok(seen.has("atk1") && seen.has("atk2") && seen.has("atk3"));
});
test("单击 J 只出一刀", () => {
  const h = fresh(), seq = [];
  tap("KeyJ"); step(60, () => { if (h.state !== seq.at(-1)) seq.push(h.state); });
  assert.deepEqual(seq, ["atk1", "idle"]);
});
test("收招后稍慢再按仍接第二刀，隔太久则从头开始", () => {
  let h = fresh({ dx: 300 });
  tap("KeyJ"); step(20); assert.equal(h.state, "idle"); tap("KeyJ"); step(2);
  assert.equal(h.state, "atk2");
  h = fresh({ dx: 300 });
  tap("KeyJ"); step(40); tap("KeyJ"); step(2);
  assert.equal(h.state, "atk1");
});
test("冲刺跳保留惯性", () => {
  const h = fresh({ dx: 500 });
  down("ShiftLeft"); down("KeyD"); step(5); tap("Space"); step(8);
  assert.equal(h.vx, 168);
});
test("反方向 + 技能会转身", () => {
  const h = fresh();
  down("KeyA"); tap("KeyK"); step(1);
  assert.equal(h.facing, -1); assert.equal(h.state, "upper");
});
test("CD 快转好时预输入生效", () => {
  const h = fresh();
  h.cds.slam = 0.08; tap("KeyU"); step(8);
  assert.equal(h.state, "slam");
});
test("CD 中或蓝不够时不出招、不扣蓝", () => {
  const h = fresh();
  h.mp = 100; h.cds.slam = 3; tap("KeyU"); step(1);
  assert.equal(h.state, "idle"); assert.ok(h.mp >= 100);
  h.mp = 5; tap("KeyI"); step(1);
  assert.equal(h.state, "idle"); assert.ok(h.mp >= 5);
});
test("一次跳跃最多三刀", () => {
  const h = fresh();
  tap("Space"); step(3);
  let max = 0;
  for (let i = 0; i < 200 && h.h > 0; i++) { tap("KeyJ"); step(1); max = Math.max(max, h.airSwings); }
  assert.equal(max, 3); assert.equal(h.h, 0);
});
test("失焦后按键不粘连", () => {
  const h = fresh({ dx: 300 });
  down("KeyD"); step(3); assert.ok(h.vx > 0); env.fire("blur", {}); step(3);
  assert.equal(h.vx, 0);
});
test("收招可被移动取消", () => {
  const h = fresh({ dx: 300 });
  tap("KeyJ"); down("KeyD"); step(14);
  assert.equal(h.state, "run"); up("KeyD");
});
test("觉醒血柱命中有顿帧", () => {
  fresh(); dummy(60); tap("KeyO");
  let max = 0; step(60, () => { max = Math.max(max, game.hitStop); });
  assert.ok(max > 0);
});
