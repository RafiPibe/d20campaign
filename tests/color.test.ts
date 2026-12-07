import { test } from "node:test";
import assert from "node:assert/strict";
import { hexToHsv, hsvToHex } from "../src/color.ts";

test("hex survives a round trip through hsv", () => {
  for (const hex of [
    "#dc2677",
    "#000000",
    "#ffffff",
    "#3b82f6",
    "#4cc38a",
    "#d9a35b",
  ]) {
    const { h, s, v } = hexToHsv(hex);
    assert.equal(hsvToHex(h, s, v), hex);
  }
});

test("pure red is hue 0, full saturation and value", () => {
  assert.deepEqual(hexToHsv("#ff0000"), { h: 0, s: 1, v: 1 });
});
