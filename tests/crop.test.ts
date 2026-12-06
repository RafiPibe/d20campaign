import { test } from "node:test";
import assert from "node:assert/strict";
import { cropEdge, FULL } from "../src/crop.ts";

const box = { x: 100, y: 50, w: 1000, h: 500 };

test("trimming the right edge keeps the picture's scale", () => {
  const r = cropEdge(box, FULL, "right", -250);
  assert.deepEqual(r.box, { x: 100, y: 50, w: 750, h: 500 });
  assert.deepEqual(r.crop, { x: 0, y: 0, w: 0.75, h: 1 });
});

test("trimming the left edge moves the box so the picture stays put", () => {
  const r = cropEdge(box, FULL, "left", 200);
  assert.deepEqual(r.box, { x: 300, y: 50, w: 800, h: 500 });
  assert.equal(r.crop.x, 0.2);
});

test("an edge can be dragged back out, but never past the picture", () => {
  const trimmed = cropEdge(box, FULL, "top", 100);
  const back = cropEdge(trimmed.box, trimmed.crop, "top", -500);
  assert.deepEqual(back.crop, FULL);
  assert.deepEqual(back.box, box);
});

test("never crops away the whole picture", () => {
  const r = cropEdge(box, FULL, "bottom", -10_000);
  assert.ok(r.crop.h >= 0.02 && r.box.h > 0);
});
