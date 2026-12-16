import assert from "node:assert/strict";
import { test } from "node:test";
import { prependUnique, appendNotification, countsAsUnread, shortcutCode, initialWorkspace } from "./workbench/policies.ts";

test("recent and closed tabs remain unique and bounded", () => {
  const original = ["a","b","c"];
  assert.deepEqual(prependUnique(original, "b", 2), ["b","a"]);
  assert.deepEqual(original, ["a","b","c"]);
});

test("notification history stays bounded, reminders count as unread", () => {
  const list = Array.from({length: 100}, (_, i) => String(i));
  const next = appendNotification(list, "Напоминание • Task", "12:00");
  assert.equal(next.length, 100);
  assert.equal(next[0], "12:00  Напоминание • Task");
  assert.equal(list[0], "0");
  assert.equal(countsAsUnread("Напоминание • Task"), true);
  assert.equal(countsAsUnread("Создание • Task"), false);
});

test("shortcut codes preserve physical keys across keyboard layouts", () => {
  assert.equal(shortcutCode("KeyP", "з"), "p");
  assert.equal(shortcutCode("Digit2", "2"), "2");
  assert.equal(shortcutCode("Comma", ","), ",");
  assert.equal(shortcutCode("Backslash", "\\"), "backslash");
});

test("restoration distinguishes empty saved layout from first launch", () => {
  assert.equal(initialWorkspace(true, 3, true), "existing");
  assert.equal(initialWorkspace(false, 0, true), "welcome");
  assert.equal(initialWorkspace(false, null, true), "home");
  assert.equal(initialWorkspace(false, 0, false), "home");
});
