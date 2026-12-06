import { test } from "node:test";
import assert from "node:assert/strict";
import { fit } from "../src/fit.ts";

test("shrinks the longest side to the limit, keeping the shape", () => {
  assert.deepEqual(fit(8000, 4000, 4096), { w: 4096, h: 2048 });
  assert.deepEqual(fit(3000, 9000, 4096), { w: 1365, h: 4096 });
});

test("never enlarges small images", () => {
  assert.deepEqual(fit(800, 600, 4096), { w: 800, h: 600 });
});
