import { test } from "node:test";
import assert from "node:assert/strict";
import { cellCenter, conePath, gridCorner, snappedLength } from "../src/shapes.ts";

test("snapping to squares and corners", () => {
  assert.deepEqual(cellCenter({ x: 75, y: 139 }, 70), { x: 105, y: 105 });
  assert.deepEqual(gridCorner({ x: 100, y: 30 }, 70), { x: 70, y: 0 });
});

test("lengths round to whole 5 ft squares", () => {
  assert.equal(snappedLength({ x: 0, y: 0 }, { x: 10, y: 0 }, 70), 0);
  assert.equal(snappedLength({ x: 0, y: 0 }, { x: 40, y: 0 }, 70), 70);
  assert.equal(snappedLength({ x: 0, y: 0 }, { x: 200, y: 0 }, 70), 210);
});

test("a 90° flat cone to the right spans ±45°", () => {
  assert.equal(conePath({ x: 0, y: 0 }, { x: 5, y: 0 }, 100, 90, false), "M 0 0 L 70.71 -70.71 L 70.71 70.71 Z");
});

test("a rounded cone closes with an arc of the cone's length", () => {
  assert.match(conePath({ x: 0, y: 0 }, { x: 0, y: 9 }, 50, 60, true), /^M 0 0 L 25 43.3 A 50 50 0 0 1 -25 43.3 Z$/);
});

import { legFeet, reach, snapPoint, fmtFt } from "../src/shapes.ts";

test("snap modes", () => {
  const p = { x: 100, y: 30 };
  assert.deepEqual(snapPoint(p, "center", 70), { x: 105, y: 35 });
  assert.deepEqual(snapPoint(p, "corner", 70), { x: 70, y: 0 });
  assert.deepEqual(snapPoint(p, "none", 70), p);
});

test("line legs: squares when snapped, straight feet when free", () => {
  assert.equal(legFeet({ x: 35, y: 35 }, { x: 245, y: 175 }, "center", 70), 15); // 3 across, 2 down
  assert.equal(fmtFt(legFeet({ x: 0, y: 0 }, { x: 67, y: 0 }, "none", 70)), "4.8 ft");
  assert.equal(fmtFt(legFeet({ x: 0, y: 0 }, { x: 84, y: 0 }, "none", 70)), "6 ft");
});

test("reach rounds to squares only when snapping", () => {
  assert.equal(reach({ x: 0, y: 0 }, { x: 100, y: 0 }, "center", 70), 70);
  assert.equal(reach({ x: 0, y: 0 }, { x: 100, y: 0 }, "none", 70), 100);
});
