import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const web = join(dirname(fileURLToPath(import.meta.url)), "..");
const app = readFileSync(join(web, "app.js"), "utf8");
const admin = readFileSync(join(web, "admin.html"), "utf8");

const WRITE_BUTTONS = ["admin-listeners-refresh", "admin-onair", "admin-offair",
  "admin-sched-set", "admin-sched-clear",
  "admin-limit-set", "admin-mod-mute", "admin-mod-unmute", "admin-mod-remove"];

test("all 9 admin write buttons are enabled in HTML (never look dead)", () => {
  for (const id of WRITE_BUTTONS) {
    const tag = admin.match(new RegExp(`<button[^>]*id="${id}"[^>]*>`));
    assert.ok(tag, id);
    assert.ok(!tag[0].includes("disabled"), id + " must not be disabled");
  }
});

test("buttons stay enabled in JS; no-token click explains and focuses token", () => {
  assert.ok(!/el\.disabled = !enabled/.test(app));
  assert.ok(!admin.includes("admin-chat-open") && !admin.includes("admin-chat-close"), "no separate chat button");
  assert.ok(app.includes("Login with fingerprint first."));
  assert.ok(app.includes("btn.scrollIntoView"));
  assert.ok(app.includes("btn.focus()"));
  // every write handler is token-guarded before sending
  assert.ok((app.match(/requireAdminToken\(\)/g) || []).length >= 9);
});

test("chat explains ON AIR rule; wrong token shows clear 401 message", () => {
  assert.ok(admin.includes("Chat opens with ON AIR."));
  assert.ok(app.includes("Login failed. Tap Login with fingerprint."));
  assert.ok(admin.includes("app.js?v=20261224n"));
});

test("easy fingerprint login buttons present, token is collapsed fallback", () => {
  assert.ok(admin.includes('id="admin-register"'));
  assert.ok(admin.includes('id="admin-login"'));
  assert.ok(admin.includes("Register fingerprint"));
  assert.ok(admin.includes("Login with fingerprint"));
  assert.ok(admin.includes("<details>"));
  assert.ok(app.includes("navigator.credentials.create"));
  assert.ok(app.includes("navigator.credentials.get"));
  assert.ok(!/localStorage\.setItem\([^)]*adminSession/.test(app));
  assert.ok(app.includes("sessionStorage.setItem(ADMIN_SESSION_KEY"), "login survives reload in same tab");
  assert.ok(!/localStorage\.setItem\([^)]*ADMIN_SESSION/.test(app), "session never in localStorage");
});

test("one big ON AIR/OFF AIR toggle, settings collapsed", () => {
  assert.ok(admin.includes('id="admin-toggle"'));
  assert.ok(admin.includes("<summary>Settings</summary>"));
  assert.ok(app.includes("oneButtonOnAirPayload"));
  assert.ok(app.includes('toggleBtn.textContent = state.onAir && (voiceLive || micStream) ? "OFF AIR" : "ON AIR"'));
  assert.ok(app.includes("host pressed ON AIR"));
});

test("one-time registration: Register gone when registered, Login gone after login, only toggle remains", async () => {
  const vm = await import("node:vm");
  // Extract the pure decision + removal helpers and run them on a fake DOM.
  const grab = (name) => {
    const m = app.match(new RegExp(`function ${name}\\([\\s\\S]*?\\n\\}`));
    assert.ok(m, name); return m[0];
  };
  const els = {};
  const mk = (id) => (els[id] = { id, removed: false, remove() { this.removed = true; delete els[this.id]; } });
  mk("admin-register"); mk("admin-login"); mk("admin-toggle");
  const row = { children: [], appendChild(c) { this.children.push(c); els[c.id] = c; } };
  els["admin-auth-row"] = row;
  const ctx = vm.createContext({
    document: { getElementById: (id) => els[id] || null },
    adminSessionMemory: "", adminAuthStatusMemory: null, detachedAdminLoginButton: null,
  });
  vm.runInContext([grab("registerButtonAction"), grab("removeRegisterButton"),
    grab("removeLoginButton"), grab("restoreLoginButton"), grab("applyAdminAuthStatus")].join("\n"), ctx);
  // Not registered, window closed: register stays, click explains (no dead button)
  assert.equal(ctx.registerButtonAction({ registered: false, registrationOpen: false }), "closed");
  assert.equal(ctx.registerButtonAction({ registered: false, registrationOpen: true }), "register");
  assert.ok(app.includes("Registration is closed."));
  ctx.applyAdminAuthStatus({ registered: false, registrationOpen: false });
  assert.ok(els["admin-register"], "register visible before registration");
  // Registered: Register button removed completely, Login + toggle remain
  assert.equal(ctx.registerButtonAction({ registered: true, registrationOpen: false }), "gone");
  ctx.applyAdminAuthStatus({ registered: true, registrationOpen: false });
  assert.equal(els["admin-register"], undefined, "register gone after registration");
  assert.ok(els["admin-login"] && els["admin-toggle"]);
  // Logged in: Login also gone, only the one toggle remains
  ctx.adminSessionMemory = "session";
  ctx.applyAdminAuthStatus({ registered: true, registrationOpen: false });
  assert.equal(els["admin-login"], undefined, "login gone after login");
  assert.ok(els["admin-toggle"], "only ON AIR/OFF AIR toggle remains");
  // Logout restores Login only; Register stays gone
  ctx.adminSessionMemory = "";
  ctx.restoreLoginButton();
  assert.ok(els["admin-login"], "login back after logout");
  assert.equal(els["admin-register"], undefined, "register stays gone after logout");
  // In-page success paths hide immediately, no reload
  assert.ok(app.includes("removeRegisterButton(); removeLoginButton();"));
  // Logout is a small button inside collapsed Settings only
  const settingsAt = admin.indexOf("<summary>Settings</summary>");
  const logoutAt = admin.indexOf('id="admin-logout"');
  assert.ok(settingsAt > -1 && logoutAt > settingsAt, "logout inside Settings");
  assert.ok(admin.includes('id="admin-auth-row"'));
});

test("own broadcaster: mic in one-button flow, no BUTT/Caster, limit 399 kept", () => {
  const live = readFileSync(join(web, "live.html"), "utf8");
  assert.ok(admin.includes('id="admin-mic-status"'));
  assert.ok(app.includes("navigator.mediaDevices.getUserMedia"));
  assert.ok(app.includes("/admin/broadcast/ticket"));
  assert.ok(app.includes("startShow(oneButtonOnAirPayload())"));
  assert.ok(app.includes("stopShow"));
  assert.ok(live.includes('id="listen-btn"'));
  assert.ok(!live.includes("caster.fm/widgets"), "Caster widget must be gone");
  assert.ok(admin.includes("admin-limit-set"), "listener-limit control kept");
  assert.ok(admin.includes("admin-limit"), "limit control kept"); assert.ok(!live.includes("Listener limit"), "limit not shown to listeners");
});
