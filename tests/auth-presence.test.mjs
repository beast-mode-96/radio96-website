import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const web = join(dirname(fileURLToPath(import.meta.url)), "..");
const app = readFileSync(join(web, "app.js"), "utf8");
const pages = readdirSync(web).filter(f => f.endsWith(".html")).sort();

test("all 8 pages carry auth nav + cache-busted assets", () => {
  assert.equal(pages.length, 8);
  for (const p of pages) {
    const html = readFileSync(join(web, p), "utf8");
    assert.ok(html.includes('id="auth-nav"'), p);
    assert.ok(html.includes("app.js?v=20261224g"), p);
    assert.ok(html.includes("theme.css?v=20261224g"), p);
  }
});

test("sign up / login / logout present, honest device-profile label", () => {
  for (const word of ["Sign up", "Login", "Logout", "Device profile only",
    "no password, no server account", "Real 96 one-login wiring is still pending"]) {
    assert.ok(app.includes(word), word);
  }
});

test("no password stored, email never sent to backend", () => {
  assert.ok(!/type\s*=\s*"password"/.test(app.split("Listener sign up")[1] || ""));
  assert.ok(!/const profile = \{[^}]*password/.test(app));
  const presenceCalls = app.match(/presencePost\([^)]*\)|presenceJoin[\s\S]{0,200}/g) || [];
  assert.ok(!JSON.stringify(presenceCalls).includes("email"));
  assert.ok(app.includes("localStorage.setItem(PROFILE_KEY"));
  assert.ok(app.includes("localStorage.removeItem(PROFILE_KEY)")); // logout clears
});

test("presence join/heartbeat/leave wired, chat name prefilled", () => {
  for (const path of ["/presence/join", "/presence/heartbeat", "/presence/leave", "/admin/listeners"]) {
    assert.ok(app.includes(path), path);
  }
  assert.ok(app.includes('document.getElementById("chat-name")'));
  assert.ok(app.includes("chatName.value = p.name"));
});

test("admin listeners section present, token-gated button", () => {
  const admin = readFileSync(join(web, "admin.html"), "utf8");
  assert.ok(admin.includes('id="admin-listeners"'));
  assert.ok(admin.includes('id="admin-listeners-refresh"'));
  assert.ok(app.includes('"admin-listeners-refresh"'));
  assert.ok(app.includes('authorization": "Bearer " + adminAuthValue()'));
});
