import { test } from "node:test";
import assert from "node:assert/strict";
import { isAdminId, parseAdminUserIds } from "../convex/admin.ts";

test("parseAdminUserIds fails closed when unset or blank", () => {
  assert.deepEqual([...parseAdminUserIds(undefined)], []);
  assert.deepEqual([...parseAdminUserIds("")], []);
  assert.deepEqual([...parseAdminUserIds("   \t\n ")], []);
  assert.deepEqual([...parseAdminUserIds(", ,  ,")], []);
  assert.equal(isAdminId("user_123", undefined), false);
  assert.equal(isAdminId("user_123", ""), false);
  assert.equal(isAdminId("user_123", ", , "), false);
});

test("isAdminId matches single ID and rejects others", () => {
  const configured = "jn7abc123def456";
  assert.equal(isAdminId("jn7abc123def456", configured), true);
  assert.equal(isAdminId("jn7other789xyz", configured), false);
});

test("isAdminId supports comma- and whitespace-separated IDs", () => {
  const configured = " user_one,user_two , user_three\n\tuser_four ";
  assert.deepEqual(
    [...parseAdminUserIds(configured)],
    ["user_one", "user_two", "user_three", "user_four"],
  );
  for (const id of ["user_one", "user_two", "user_three", "user_four"])
    assert.equal(isAdminId(id, configured), true);
  assert.equal(isAdminId("user_five", configured), false);
});

test("isAdminId requires exact case-sensitive matching and non-empty userId", () => {
  const configured = "User_AbC123";
  assert.equal(isAdminId("User_AbC123", configured), true);
  assert.equal(isAdminId("user_abc123", configured), false);
  assert.equal(isAdminId("USER_ABC123", configured), false);
  assert.equal(isAdminId("User_AbC12", configured), false);
  assert.equal(isAdminId("User_AbC1234", configured), false);
  assert.equal(isAdminId("AbC123", configured), false);
  assert.equal(isAdminId("", configured), false);
  assert.equal(isAdminId("", ""), false);
});
