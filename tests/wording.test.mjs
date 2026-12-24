import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// Sultan 2026-12-24: listeners never see technical/internal wording.
// Guard scans visible page text + sentence-like JS strings (user-facing).
// Code identifiers, element ids, URLs and endpoints are not wording.
const web = join(dirname(fileURLToPath(import.meta.url)), "..");
const BANNED = ["backend", "server", "token", "ticket", "websocket", "relay",
  "durable", "cloudflare", "caster", "encoder", "segment", "mime", "quota",
  "capacity", "wiring", "consent", "licence", "license", "sealed",
  "ephemeral", "placeholder", "scaffold", "validator", "registry",
  "custodian", "pirated", "cloned", "catalogue", "unreachable", "faked",
  "device profile", "host token", "production ready", "fail-closed"];
const bannedRe = new RegExp("\\b(" + BANNED.join("|").replace(/ /g, "\\s+") + ")\\b", "i");

function visibleText(html) {
  return html.replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ");
}

test("no technical/internal wording on any of the 8 pages", () => {
  const pages = readdirSync(web).filter(f => f.endsWith(".html")).sort();
  assert.equal(pages.length, 8);
  for (const p of pages) {
    const text = visibleText(readFileSync(join(web, p), "utf8"));
    assert.ok(!bannedRe.test(text), p + " shows banned wording: " +
      (text.match(bannedRe) || [])[0]);
    const words = text.split(/\s+/).filter(Boolean).length;
    assert.ok(words <= 160, p + " too wordy: " + words + " visible words");
  }
});

test("no technical/internal wording in user-facing JS strings", () => {
  const app = readFileSync(join(web, "app.js"), "utf8");
  const strings = [...app.matchAll(/"([^"\\]*(?:\\.[^"\\]*)*)"/g)].map(m => m[1]);
  // Sentence-like strings are what listeners can read; ids/classes/paths are code.
  const sentences = strings.filter(x => / /.test(x) && /[A-Za-z]{3}/.test(x)
    && !/^(https?:|\/|audio\/|btn|card|tag|empty|meta|row|chat|admin|auth|form|listener|state|book|chapter|progress|filter|search|nav|hero|player|now|volume|toggle|listen|volume)/.test(x)
    && !/[{}();=<>]/.test(x));
  for (const str of sentences) {
    assert.ok(!bannedRe.test(str), "banned wording in JS string: " + str);
  }
});

test("plain short copy: listen, chat, library, login", () => {
  const live = readFileSync(join(web, "live.html"), "utf8");
  const app = readFileSync(join(web, "app.js"), "utf8");
  assert.ok(live.includes("Listen live"));
  assert.ok(live.includes("Chat opens when Kamran is live."));
  assert.ok(app.includes("Just your name. Listening is free."));
  assert.ok(app.includes("No books yet. Coming soon."));
});
