import { test } from "node:test";
import assert from "node:assert/strict";
import { cumulativeSquares, FT_PER_SQ } from "../src/measure.ts";

test("straight and diagonal moves count one square per step", () => {
  assert.deepEqual(cumulativeSquares([{ x: 0, y: 0 }, { x: 3, y: 0 }]), [0, 3]);
  assert.deepEqual(cumulativeSquares([{ x: 0, y: 0 }, { x: 3, y: 3 }]), [0, 3]);
  assert.deepEqual(cumulativeSquares([{ x: 0, y: 0 }, { x: 2, y: 5 }]), [0, 5]);
});

test("waypoints add up leg by leg", () => {
  const path = [{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 3 }, { x: 1, y: 4 }];
  assert.deepEqual(cumulativeSquares(path), [0, 3, 6, 8]);
  assert.equal(cumulativeSquares(path)[3] * FT_PER_SQ, 40);
});

test("not moving is zero", () => {
  assert.deepEqual(cumulativeSquares([{ x: 2, y: 2 }, { x: 2, y: 2 }]), [0, 0]);
});
