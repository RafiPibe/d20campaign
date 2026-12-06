import { test } from "node:test";
import assert from "node:assert/strict";
import { suggest } from "../src/suggest.ts";

const names = ["Cruizard", "Zahir", "John DnD"];
const values = (s: string) => suggest(s, names).map((x) => x.value);

test("slash lists commands, narrowed as you type", () => {
  assert.deepEqual(values("/"), ["/r ", "/gr ", "/sr ", "/w "]);
  assert.deepEqual(values("/g"), ["/gr "]);
  assert.deepEqual(values("/x"), []);
});

test("/clearchat is offered to the DM only", () => {
  assert.deepEqual(suggest("/c", names).map((x) => x.value), []);
  assert.deepEqual(suggest("/c", names, true).map((x) => x.value), ["/clearchat"]);
  assert.equal(suggest("/", names, true).length, 5);
});

test("/w completes player names, spaces included", () => {
  assert.deepEqual(values("/w "), ["/w Cruizard ", "/w Zahir ", "/w John DnD "]);
  assert.deepEqual(values("/w jo"), ["/w John DnD "]);
  assert.deepEqual(values("/w John D"), ["/w John DnD "]);
});

test("stops once the message has started or for plain text", () => {
  assert.deepEqual(values("/w John DnD hi"), []);
  assert.deepEqual(values("hello"), []);
  assert.deepEqual(values("/r 1d20"), []);
});
