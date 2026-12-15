import { test } from "node:test";
import assert from "node:assert/strict";
import { canSeeMessage, matchRecipient } from "../convex/whisper.ts";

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

const dm = { userId: "dm", role: "dm" };
const alice = { userId: "alice", role: "player" };
const bob = { userId: "bob", role: "player" };

test("public messages are visible to everyone", () => {
  const msg = { userId: "alice", toDm: false };
  assert.equal(canSeeMessage(msg, alice), true);
  assert.equal(canSeeMessage(msg, bob), true);
  assert.equal(canSeeMessage(msg, dm), true);
});

test("player secret rolls (new and legacy) are visible to the roller and the DM only", () => {
  for (const msg of [
    { userId: "alice", toDm: true, selfOnly: true },
    { userId: "alice", toDm: false, selfOnly: true },
  ]) {
    assert.equal(canSeeMessage(msg, alice), true);
    assert.equal(canSeeMessage(msg, dm), true);
    assert.equal(canSeeMessage(msg, bob), false);
  }
});

test("DM secret rolls are visible to the DM only", () => {
  const msg = { userId: "dm", toDm: true, selfOnly: true };
  assert.equal(canSeeMessage(msg, dm), true);
  assert.equal(canSeeMessage(msg, alice), false);
});

test("whispers to the DM are visible to the author and the DM only", () => {
  const msg = { userId: "alice", toDm: true };
  assert.equal(canSeeMessage(msg, alice), true);
  assert.equal(canSeeMessage(msg, dm), true);
  assert.equal(canSeeMessage(msg, bob), false);
});

test("whispers to a player are visible only to sender and recipient", () => {
  const msg = { userId: "alice", toDm: false, toUserId: "bob" };
  assert.equal(canSeeMessage(msg, alice), true);
  assert.equal(canSeeMessage(msg, bob), true);
  assert.equal(canSeeMessage(msg, dm), false);
});
