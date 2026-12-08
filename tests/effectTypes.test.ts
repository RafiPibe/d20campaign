import { test } from "node:test";
import assert from "node:assert/strict";
import { clampScale, ring } from "../convex/effectTypes.ts";

test("ring: a spot effect centres on its spot and grows with scale", () => {
  const a = ring("glow", [100, 200]);
  assert.deepEqual([a.x, a.y], [100, 200]);
  assert.equal(ring("glow", [100, 200], 2).r, a.r * 2);
});

test("ring: an aimed effect centres on the middle of its line and covers it", () => {
  const b = ring("beam", [0, 0, 400, 0]);
  assert.deepEqual([b.x, b.y], [200, 0]);
  assert.ok(b.r > 200);
});

test("clampScale keeps resizing in range", () => {
  assert.equal(clampScale(0), 0.25);
  assert.equal(clampScale(10), 4);
  assert.equal(clampScale(1.5), 1.5);
});
