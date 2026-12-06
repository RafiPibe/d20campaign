// Run with: node --test tests/*.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { roll } from "../convex/dice.ts";

test("parses dice, modifiers and signs", () => {
  const r = roll("2d6 + 1d4 - 1", () => 0.999)!;
  assert.equal(r.total, 6 + 6 + 4 - 1);
  assert.equal(r.modifier, -1);
  assert.deepEqual(r.dice.map((d) => d.results.length), [2, 1]);
});

test("d20 shorthand rolls one die in range", () => {
  assert.equal(roll("d20", () => 0)!.total, 1);
  assert.equal(roll("1d20", () => 0.999)!.total, 20);
});

test("rejects junk and abuse", () => {
  for (const bad of ["", "hello", "3", "2d", "d1", "1d20 2", "101d6", "1d20+", "1d20;drop"]) {
    assert.equal(roll(bad), null, bad);
  }
});
