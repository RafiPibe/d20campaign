// Run with: node --test tests/*.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { hitDice, longRest, shortRest } from "../convex/rest.ts";

test("hit dice: count per level or written out, spent clamped", () => {
  assert.deepEqual(hitDice({ hdMax: "d10", level: "5" }), { count: 5, sides: 10, spent: 0, left: 5 });
  assert.deepEqual(hitDice({ hdMax: "2d10+3d8", hdSpent: "9" }), { count: 5, sides: 10, spent: 5, left: 0 });
  assert.equal(hitDice({ hdMax: "" }), null);
});

test("short rest heals by the roll plus CON, capped at max HP", () => {
  const data = { hdMax: "3d8", hp: "5", hpMax: "30", con: "14" }; // CON +2
  for (let i = 0; i < 50; i++) {
    const out = shortRest(data, 2);
    const hp = Number(out.values.hp);
    assert.ok(hp >= 5 + 2 + 4 && hp <= 5 + 16 + 4, String(hp)); // 2d8+4
    assert.equal(out.values.hdSpent, "2");
  }
  assert.equal(shortRest({ ...data, hp: "29" }, 3).values.hp, "30");
});

test("short rest: default one die, zero dice still restores pact slots", () => {
  assert.equal(shortRest({ hdMax: "d6", level: "2", hp: "1" }).values.hdSpent, "1");
  assert.deepEqual(shortRest({ hdMax: "d6", hdSpent: "1", level: "1", pactUsed: "2" }).values, { pactUsed: "" });
});

test("short rest refuses bad or too many dice", () => {
  assert.throws(() => shortRest({ hdMax: "d8", level: "2" }, 3), /Only 2 hit dice left/);
  assert.throws(() => shortRest({ hdMax: "d8", level: "1", hdSpent: "1" }, 1), /No hit dice left/);
  assert.throws(() => shortRest({ hdMax: "d8" }, 1.5), /whole number/);
  assert.throws(() => shortRest({}, 1), /Hit dice max/);
});

test("long rest: full HP, dice and slots back, one less exhaustion, death saves cleared", () => {
  const v = longRest({ hp: "3", hpMax: "40", hdSpent: "4", exhaustion: "2", slot3Used: "1", pactUsed: "1", deathFailures1: true }).values;
  assert.equal(v.hp, "40");
  assert.equal(v.hdSpent, "");
  assert.equal(v.exhaustion, "1");
  assert.equal(v.slot3Used, "");
  assert.equal(v.pactUsed, "");
  assert.equal(v.deathFailures1, false);
  assert.equal(longRest({ exhaustion: "1" }).values.exhaustion, "");
});
