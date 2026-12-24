import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const web = join(dirname(fileURLToPath(import.meta.url)), "..");
const app = readFileSync(join(web, "app.js"), "utf8");
const block = app.slice(app.indexOf("let listenWs"), app.indexOf("function renderLiveState"));
assert.ok(block.includes("function startListening"), "listener block found");
assert.ok(!block.includes("Voice not started yet"), "no 12s drop message");
assert.ok(!block.includes("12000"), "no listener drop timer");

function harness() {
  const sockets = [];
  const timers = new Map();
  let nextTimer = 1;
  class FakeWS {
    constructor(url) { this.url = url; this.listeners = {}; sockets.push(this); }
    addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
    emit(type, ev = {}) { (this.listeners[type] || []).forEach(fn => fn(ev)); }
    close() { this.emit("close"); }
  }
  const els = {
    "listen-status": { textContent: "" },
    "listen-tag": { textContent: "", className: "" },
    "listen-btn": { textContent: "", disabled: false, dataset: {}, listeners: {},
      addEventListener(t, fn) { this.listeners[t] = fn; } },
    "listen-audio": { src: "", canPlayType: () => "maybe",
      play: () => Promise.resolve(), pause() {}, removeAttribute() {} },
  };
  const ctx = vm.createContext({
    WebSocket: FakeWS,
    BACKEND_URL: "https://example.test",
    document: { getElementById: (id) => els[id] || null },
    URL: { createObjectURL: () => "blob:x", revokeObjectURL() {} },
    Blob: class { constructor(parts, opts) { this.parts = parts; this.type = opts?.type; } },
    setTimeout: (fn, ms) => { const id = nextTimer++; timers.set(id, { fn, ms }); return id; },
    clearTimeout: (id) => timers.delete(id),
    JSON, Promise,
  });
  vm.runInContext(block, ctx);
  const runTimers = () => { const due = [...timers.values()]; timers.clear(); due.forEach(t => t.fn()); };
  return { ctx, els, sockets, timers, runTimers };
}
const tick = () => new Promise(r => setImmediate(r));

test("waiting for voice: listener never drops while ON AIR", () => {
  const { ctx, els, sockets, timers } = harness();
  ctx.syncListenPlayer({ broadcast: { live: false } }, true);
  ctx.startListening();
  assert.equal(sockets.length, 1);
  sockets[0].emit("message", { data: JSON.stringify({ type: "waiting" }) });
  assert.equal(els["listen-status"].textContent, "Waiting for voice…");
  assert.equal(els["listen-btn"].textContent, "Stop");
  assert.equal(timers.size, 0, "no drop timer while waiting");
});

test("voice starts: waiting listener connects and plays by itself", async () => {
  const { ctx, els, sockets } = harness();
  ctx.syncListenPlayer({ broadcast: { live: false } }, true);
  ctx.startListening();
  sockets[0].emit("message", { data: JSON.stringify({ type: "waiting" }) });
  sockets[0].emit("message", { data: JSON.stringify({ type: "live", mime: "audio/webm;codecs=opus" }) });
  sockets[0].emit("message", { data: new ArrayBuffer(8) });
  await tick();
  assert.equal(els["listen-status"].textContent, "Listening live.");
  assert.equal(els["listen-btn"].textContent, "Stop");
});

test("mid-show drop: reconnects by itself, listener stays", () => {
  const { ctx, els, sockets, runTimers } = harness();
  ctx.syncListenPlayer({ broadcast: { live: true } }, true);
  ctx.startListening();
  sockets[0].emit("message", { data: JSON.stringify({ type: "live", mime: "audio/webm" }) });
  sockets[0].emit("close");
  assert.equal(els["listen-status"].textContent, "Waiting for voice…");
  assert.equal(els["listen-btn"].textContent, "Stop");
  runTimers();
  assert.equal(sockets.length, 2, "new connection opened without a tap");
});

test("OFF AIR: clean stop, no reconnect", () => {
  const { ctx, els, sockets, runTimers } = harness();
  ctx.syncListenPlayer({ broadcast: { live: false } }, true);
  ctx.startListening();
  sockets[0].emit("close"); // reconnect pending
  ctx.syncListenPlayer({ broadcast: { live: false } }, false);
  assert.equal(els["listen-status"].textContent, "Kamran is off air.");
  assert.equal(els["listen-btn"].textContent, "Listen live");
  runTimers();
  assert.equal(sockets.length, 1, "no reconnect after OFF AIR");
});

test("Stop button: listener can stop waiting any time", () => {
  const { ctx, els, sockets, runTimers } = harness();
  ctx.syncListenPlayer({ broadcast: { live: false } }, true);
  ctx.wireListenPlayer();
  els["listen-btn"].listeners.click(); // Listen live
  assert.equal(els["listen-btn"].textContent, "Stop");
  els["listen-btn"].listeners.click(); // Stop
  assert.equal(els["listen-status"].textContent, "Stopped.");
  assert.equal(els["listen-btn"].textContent, "Listen live");
  runTimers();
  assert.equal(sockets.length, 1, "no reconnect after Stop");
});
