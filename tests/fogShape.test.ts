// Run with: node --test tests/*.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { fogPath, rectPoints, resizePoints } from "../src/fogShape.ts";

test("resizing keeps the top-left corner and scales the rest", () => {
  const sq = rectPoints(10, 10, 30, 30);
  assert.deepEqual(resizePoints(sq, 50, 70), [10, 10, 50, 10, 50, 70, 10, 70]);
});

test("resizing never collapses a shape", () => {
  const out = resizePoints(rectPoints(0, 0, 100, 100), -50, -50);
  assert.deepEqual(out, [0, 0, 10, 0, 10, 10, 0, 10]);
});

test("polygons close; ellipses use their box", () => {
  assert.equal(fogPath(undefined, [0, 0, 10, 0, 10, 10]), "M0 0 10 0 10 10Z");
  assert.match(fogPath("ellipse", [0, 0, 20, 10]), /^M 0 5 A 10 5/);
});
