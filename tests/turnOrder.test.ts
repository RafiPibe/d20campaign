import { test } from "node:test";
import assert from "node:assert/strict";
import { turnOrder } from "../convex/turnOrder.ts";

const rows = [
  { _id: "a", value: 12, _creationTime: 1 },
  { _id: "b", _creationTime: 2 },
  { _id: "c", value: 20, _creationTime: 3 },
  { _id: "d", value: 12, _creationTime: 4 },
];
const ids = (r: { _id: string }[]) => r.map((x) => x._id).join("");

test("highest first, ties by who joined first, no number last", () => {
  assert.equal(ids(turnOrder(rows)), "cadb");
});

test("current turn on top, the one before it at the bottom", () => {
  assert.equal(ids(turnOrder(rows, "a")), "adbc");
  assert.equal(ids(turnOrder(rows, "gone")), "cadb"); // removed current falls back to the top
});
