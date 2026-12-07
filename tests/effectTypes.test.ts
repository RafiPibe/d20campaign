import { test } from "node:test";
import assert from "node:assert/strict";
import { canLinger, EFFECT_KINDS } from "../convex/effectTypes.ts";

test("only held effects linger, and not burst (it goes off on release)", () => {
  const lingers = EFFECT_KINDS.filter((k) => canLinger(k.id)).map((k) => k.id);
  assert.deepEqual(lingers.sort(), [
    "bubbling",
    "burn",
    "glow",
    "shield",
    "sparkle",
  ]);
  assert.equal(canLinger("breath"), false);
  assert.equal(canLinger("pooling"), false);
});
