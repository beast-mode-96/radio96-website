import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const web = join(dirname(fileURLToPath(import.meta.url)), "..");
const app = readFileSync(join(web, "app.js"), "utf8");
const grab = (name) => {
  const m = app.match(new RegExp(`async function ${name}\\([\\s\\S]*?\\n\\}\\n`));
  assert.ok(m, name); return m[0];
};

function harness(wsBehavior) {
  const statuses = [];
  class FakeWS {
    constructor() { this.listeners = {}; queueMicrotask(() => wsBehavior(this)); }
    addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
    emit(type, ev = {}) { (this.listeners[type] || []).forEach(fn => fn(ev)); }
    send() {}
    close() { this.emit("close"); }
  }
  const ctx = vm.createContext({
    WebSocket: FakeWS, BACKEND_URL: "https://example.test",
    adminPost: async () => ({ ticket: "t" }),
    micStatus: (t) => statuses.push(t),
    micSocket: null, micMime: "audio/webm", micStopping: false,
    micStream: null, micReconnects: 0, adminLastState: { onAir: true },
    setTimeout, clearTimeout, queueMicrotask, JSON, Promise, Error, encodeURIComponent,
  });
  vm.runInContext(grab("connectMicSocket"), ctx);
  return { ctx, statuses };
}

test("mic connect: LIVE from server is final status, never overwritten by Connecting", async () => {
  const { ctx, statuses } = harness(ws => {
    ws.emit("open");
    ws.emit("message", { data: JSON.stringify({ type: "live", listeners: 2 }) });
  });
  await ctx.connectMicSocket(1000);
  assert.deepEqual(statuses, ["Connecting… keep this page open.", "● LIVE · 2 listening"]);
});

test("mic connect: no server reply times out with plain try-again, never fake LIVE", async () => {
  const { ctx, statuses } = harness(ws => { ws.emit("open"); });
  await assert.rejects(() => ctx.connectMicSocket(30), /Tap ON AIR again/);
  assert.ok(!statuses.some(t => t.includes("LIVE")));
});

test("mic connect: socket close before LIVE rejects plainly", async () => {
  const { ctx } = harness(ws => { ws.emit("open"); ws.emit("close"); });
  await assert.rejects(() => ctx.connectMicSocket(1000), /Tap ON AIR again/);
});

test("reload keeps login in tab only; logout and 401 clear it", () => {
  assert.ok(app.includes('sessionStorage.getItem(ADMIN_SESSION_KEY)'));
  assert.ok(app.includes('sessionStorage.removeItem(ADMIN_SESSION_KEY)'));
  assert.ok(!/localStorage\.setItem\([^)]*ADMIN_SESSION/.test(app));
  assert.ok(app.includes('if (res.status === 401 && adminSessionMemory)'));
});

test("old ON AIR with voice off: button says ON AIR again, plain words", () => {
  assert.ok(app.includes('"ON AIR · Voice off. Tap ON AIR."'));
  assert.ok(app.includes('state.onAir && (voiceLive || micStream) ? "OFF AIR" : "ON AIR"'));
  assert.ok(app.includes('adminLastState.onAir && (voiceLive || micStream)'));
});

test("mic Allow hang times out plainly; listener waits, never drops", () => {
  assert.ok(app.includes("Microphone waiting. Tap Allow, then ON AIR again."));
  assert.ok(app.includes("Waiting for voice…")); assert.ok(!app.includes("Voice not started yet"));
  assert.ok(app.includes("Tap Allow…"));
  // startShow must not overwrite LIVE status after connect
  const startShow = grab("startShow");
  assert.ok(!startShow.includes('micStatus("Connecting'));
});
