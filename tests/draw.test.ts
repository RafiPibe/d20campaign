import { test } from "node:test";
import assert from "node:assert/strict";
import { drawPath, textBox, thin } from "../src/draw.ts";

test("thin drops points closer than the minimum but keeps the ends", () => {
  assert.deepEqual(thin([0, 0, 1, 0, 2, 0, 10, 0, 11, 0], 5), [0, 0, 10, 0, 11, 0]);
  assert.deepEqual(thin([0, 0, 1, 1], 5), [0, 0, 1, 1]);
});

test("paths for each kind", () => {
  assert.equal(drawPath("line", [0, 0, 5, 5, 10, 20]), "M 0 0 L 10 20");
  assert.equal(drawPath("rect", [10, 10, 30, 40]), "M 10 10 H 30 V 40 H 10 Z");
  assert.equal(drawPath("free", [1, 2, 3, 4]), "M 1 2 L 3 4");
  assert.match(drawPath("ellipse", [0, 0, 20, 10]), /^M 0 5 A 10 5 0 1 0 20 5 A 10 5 0 1 0 0 5 Z$/);
});

import { bounds } from "../src/draw.ts";

test("bounds cover every point plus half the stroke", () => {
  assert.deepEqual(bounds([10, 20, 50, 5, 30, 40], 4), { l: 8, t: 3, r: 52, b: 42 });
});

test("textBox covers every line, top-left anchored", () => {
  const b = textBox({ text: "ab\nabcd", width: 10, color: "#ffffff" }, 5, 7);
  assert.equal(b.l, 5);
  assert.equal(b.t, 7);
  assert.equal(b.r, 5 + 10 * 0.6 * 4); // no canvas in node: width guessed from the longest line
  assert.equal(b.b, 7 + 2 * 10 * 1.2);
});
