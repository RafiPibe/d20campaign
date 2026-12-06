import { test } from "node:test";
import assert from "node:assert/strict";
import { matchRecipient } from "../convex/whisper.ts";

const members = [{ name: "John" }, { name: "John DnD" }, { name: "Zahir" }];

test("matches a name, case-insensitive, longest first", () => {
  assert.deepEqual(matchRecipient("zahir meet me at the inn", members), { member: { name: "Zahir" }, text: "meet me at the inn" });
  assert.equal(matchRecipient("John DnD psst", members)!.member.name, "John DnD");
  assert.equal(matchRecipient("John psst", members)!.member.name, "John");
});

test("no match, or a name with no message, falls back to the DM", () => {
  assert.equal(matchRecipient("I pocket the gem", members), null);
  assert.equal(matchRecipient("Zahir", members), null);
  assert.equal(matchRecipient("Zahirr hi", members), null);
});
