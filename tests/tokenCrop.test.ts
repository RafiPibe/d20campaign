import { test } from "node:test";
import assert from "node:assert/strict";
import {
  clampCrop,
  coverScale,
  MAX_ZOOM,
  sourceRect,
  zoomCrop,
} from "../src/tokenCrop.ts";

const D = 240;

test("coverScale fits the shorter side to the circle diameter", () => {
  assert.equal(coverScale(400, 400, D), 240 / 400);
  assert.equal(coverScale(800, 400, D), 240 / 400);
  assert.equal(coverScale(400, 800, D), 240 / 400);
});

test("clampCrop clamps zoom and keeps the image covering the circle", () => {
  assert.deepEqual(clampCrop(400, 400, D, 0.5, 50, -50), {
    zoom: 1,
    ox: 0,
    oy: 0,
  });
  assert.deepEqual(clampCrop(400, 400, D, 99, 0, 0), {
    zoom: MAX_ZOOM,
    ox: 0,
    oy: 0,
  });
  // Landscape 800x400 at zoom 1 -> displayed 480x240, max horizontal pan +/-120, vertical 0.
  assert.deepEqual(clampCrop(800, 400, D, 1, 500, 50), {
    zoom: 1,
    ox: 120,
    oy: 0,
  });
  assert.deepEqual(clampCrop(800, 400, D, 1, -500, -50), {
    zoom: 1,
    ox: -120,
    oy: 0,
  });
});

test("zoomCrop keeps the centered pixel stationary and clamps on zoom-out", () => {
  // Pan to the left edge at zoom 2 on 400x400 (displayed 480x480, max offset +/-120),
  // then zoom to 4x: offset doubles to stay centered on the same spot.
  const z4 = zoomCrop(400, 400, D, { zoom: 2, ox: 60, oy: -40 }, 4);
  assert.deepEqual(z4, { zoom: 4, ox: 120, oy: -80 });
  const r2 = sourceRect(400, 400, D, 2, 60, -40);
  const r4 = sourceRect(400, 400, D, z4.zoom, z4.ox, z4.oy);
  assert.ok(Math.abs(r2.sx + r2.sw / 2 - (r4.sx + r4.sw / 2)) < 1e-9);
  assert.ok(Math.abs(r2.sy + r2.sh / 2 - (r4.sy + r4.sh / 2)) < 1e-9);

  // Zooming back out to 1x clamps offset to 0 on a square image.
  assert.deepEqual(zoomCrop(400, 400, D, z4, 1), { zoom: 1, ox: 0, oy: 0 });
});

test("sourceRect maps square, landscape, portrait, and zoomed crops accurately", () => {
  assert.deepEqual(sourceRect(500, 500, D, 1, 0, 0), {
    sx: 0,
    sy: 0,
    sw: 500,
    sh: 500,
  });

  // Landscape 800x400: center, far-left (+ox), far-right (-ox).
  assert.deepEqual(sourceRect(800, 400, D, 1, 0, 0), {
    sx: 200,
    sy: 0,
    sw: 400,
    sh: 400,
  });
  assert.deepEqual(sourceRect(800, 400, D, 1, 999, 0), {
    sx: 0,
    sy: 0,
    sw: 400,
    sh: 400,
  });
  assert.deepEqual(sourceRect(800, 400, D, 1, -999, 0), {
    sx: 400,
    sy: 0,
    sw: 400,
    sh: 400,
  });

  // Portrait 400x800: center, top (+oy), bottom (-oy).
  assert.deepEqual(sourceRect(400, 800, D, 1, 0, 0), {
    sx: 0,
    sy: 200,
    sw: 400,
    sh: 400,
  });
  assert.deepEqual(sourceRect(400, 800, D, 1, 0, 999), {
    sx: 0,
    sy: 0,
    sw: 400,
    sh: 400,
  });
  assert.deepEqual(sourceRect(400, 800, D, 1, 0, -999), {
    sx: 0,
    sy: 400,
    sw: 400,
    sh: 400,
  });

  // Zoomed 2x centered on 800x400.
  assert.deepEqual(sourceRect(800, 400, D, 2, 0, 0), {
    sx: 300,
    sy: 100,
    sw: 200,
    sh: 200,
  });
});
