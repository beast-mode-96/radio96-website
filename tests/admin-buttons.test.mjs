import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const web = join(dirname(fileURLToPath(import.meta.url)), "..");
const app = readFileSync(join(web, "app.js"), "utf8");
const admin = readFileSync(join(web, "admin.html"), "utf8");

const WRITE_BUTTONS = ["admin-listeners-refresh", "admin-onair", "admin-offair",
  "admin-sched-set", "admin-sched-clear", "admin-chat-open", "admin-chat-close",
  "admin-limit-set", "admin-mod-mute", "admin-mod-unmute", "admin-mod-remove"];

test("all 11 admin write buttons are enabled in HTML (never look dead)", () => {
  for (const id of WRITE_BUTTONS) {
    const tag = admin.match(new RegExp(`<button[^>]*id="${id}"[^>]*>`));
    assert.ok(tag, id);
    assert.ok(!tag[0].includes("disabled"), id + " must not be disabled");
  }
});

test("buttons stay enabled in JS; no-token click explains and focuses token", () => {
  assert.ok(!/el\.disabled = !enabled/.test(app));
  assert.ok(!/chatOpenBtn\.disabled = !state/.test(app));
  assert.ok(app.includes("Enter the host token first. Nothing was sent."));
  assert.ok(app.includes("input.scrollIntoView"));
  assert.ok(app.includes("input.focus()"));
  // every write handler is token-guarded before sending
  assert.ok((app.match(/requireAdminToken\(\)/g) || []).length >= 9);
});

test("chat explains ON AIR rule; wrong token shows clear 401 message", () => {
  assert.ok(app.includes("Chat opens only while ON AIR"));
  assert.ok(app.includes("host token rejected by the backend (401)"));
  assert.ok(admin.includes("app.js?v=20261224f"));
});
