// Tests for the Radio96 public client. Mock server only, no network.
import assert from "node:assert/strict";
import { createClient, actionDigest, PRODUCT, TIER,
  LICENCE_TIERS, PRODUCTION_READY } from "./client.mjs";

let passed = 0;
const ok = (name, cond) => { assert.ok(cond, name); passed++; };

ok("product id", PRODUCT.id === "radio96");
ok("personal tier free, one person",
  TIER.price === "FREE" && TIER.people === 1);
ok("licence tiers", LICENCE_TIERS.length === 3 &&
  LICENCE_TIERS[1].price.includes("499") &&
  LICENCE_TIERS[2].price.includes("4,999"));
ok("not production ready", PRODUCTION_READY === false);

const digest = await actionDigest("go-live", "item-1", "test-user");
ok("digest is sha256 hex", /^[0-9a-f]{64}$/.test(digest));
ok("digest binds action",
  digest !== await actionDigest("other-action", "item-1", "test-user"));

function mockFetch(handler) {
  return async (url, opts = {}) => {
    const r = handler(String(url), opts);
    return { ok: r.status < 300, status: r.status,
      json: async () => r.body };
  };
}

const good = createClient({ username: "test-user", fetchImpl: mockFetch(
  (url, opts) => {
    if (url.endsWith("/api96/health")) return { status: 200, body: { ok: true } };
    if (url.endsWith("/api96/capabilities")) return { status: 200,
      body: { ok: true, live: [], productionReady: false } };
    const b = JSON.parse(opts.body);
    return { status: 200, body: { approved: true, app: b.app,
      action: b.action, digest: b.digest, approver: b.username,
      approval_token: "mock-token", deviceBound: true, expires_in:120 } };
  }) });
const check = await good.selfCheck();
ok("selfCheck reports productionReady false",
  check.ok === true && check.productionReady === false);
const res = await good.freshApproval({ action: "go-live",
  target: "item-1", gateToken: "mock-gate" });
ok("fresh approval bound to product", res.approved === true &&
  res.app === "radio96");

const refusing = createClient({ username: "test-user",
  fetchImpl: mockFetch(() => ({ status: 403, body: { ok: false } })) });
await assert.rejects(
  () => refusing.freshApproval({ action: "go-live",
    target: "item-1", gateToken: "mock-gate" }));
passed++; // refused = nothing changes
await assert.rejects(
  () => good.freshApproval({ action: "go-live", target: "item-1" }));
passed++; // missing gate token fails closed
assert.throws(() => createClient({ username: "x" }));
passed++; // bad username refused
assert.throws(() => createClient({ username: "test-user",
  baseUrl: "http://example.com" }));
passed++; // https only

console.log(`test_client: ${passed}/${passed} passed`);
