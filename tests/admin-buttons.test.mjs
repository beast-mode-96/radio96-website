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
  assert.ok(app.includes("Login with fingerprint first."));
  assert.ok(app.includes("btn.scrollIntoView"));
  assert.ok(app.includes("btn.focus()"));
  // every write handler is token-guarded before sending
  assert.ok((app.match(/requireAdminToken\(\)/g) || []).length >= 9);
});

test("chat explains ON AIR rule; wrong token shows clear 401 message", () => {
  assert.ok(app.includes("Chat opens only while ON AIR"));
  assert.ok(app.includes("login rejected by the backend (401)"));
  assert.ok(admin.includes("app.js?v=20261224h"));
});

test("easy fingerprint login buttons present, token is collapsed fallback", () => {
  assert.ok(admin.includes('id="admin-register"'));
  assert.ok(admin.includes('id="admin-login"'));
  assert.ok(admin.includes("Register host fingerprint (Kamran)"));
  assert.ok(admin.includes("Login with fingerprint"));
  assert.ok(admin.includes("<details>"));
  assert.ok(app.includes("navigator.credentials.create"));
  assert.ok(app.includes("navigator.credentials.get"));
  assert.ok(!/localStorage\.setItem\([^)]*adminSession/.test(app));
  assert.ok(!/sessionStorage\.setItem\([^)]*adminSession/.test(app));
});

test("one big ON AIR/OFF AIR toggle, settings collapsed", () => {
  assert.ok(admin.includes('id="admin-toggle"'));
  assert.ok(admin.includes("<summary>Settings</summary>"));
  assert.ok(app.includes("oneButtonOnAirPayload"));
  assert.ok(app.includes('toggleBtn.textContent = state.onAir ? "OFF AIR" : "ON AIR"'));
  assert.ok(app.includes("host pressed ON AIR"));
});
