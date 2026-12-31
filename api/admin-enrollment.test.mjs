import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const source = fs.readFileSync(new URL("../app.js", import.meta.url), "utf8");
function browser() {
  const requests = [];
  const context = vm.createContext({
    document: { addEventListener() {}, getElementById() { return null; } },
    sessionStorage: { getItem() { return null; } },
    AbortController, setTimeout, clearTimeout,
    fetch: async (url, options) => {
      requests.push({ url, options });
      return { ok: true, json: async () => ({ok: true, registered: false, registrationOpen: !!options.headers?.authorization}) };
    }
  });
  vm.runInContext(source, context, {filename:"app.js"});
  return {requests, context};
}
test("anonymous enrollment status cannot send an authorization header", async () => {
  const { requests, context } = browser();
  const status = await vm.runInContext("fetchAdminAuthStatus()", context);
  assert.equal(status.registrationOpen, false);
  assert.equal(requests[0].options.headers.authorization, undefined);
});
test("backup key authorizes status and both registration requests, with fixed origin", async () => {
  const { requests, context } = browser();
  vm.runInContext('adminTokenMemory = "synthetic-backup"', context);
  const status = await vm.runInContext("fetchAdminAuthStatus()", context);
  assert.equal(status.registrationOpen, true);
  await vm.runInContext('adminAuthPost("/admin/auth/register/options", {})', context);
  await vm.runInContext('adminAuthPost("/admin/auth/register/verify", {id:"synthetic"})', context);
  assert.equal(requests.length, 3);
  for (const item of requests) {
    assert.equal(new URL(item.url).origin, "https://radio96-backend.sultanramzanrana.workers.dev");
    assert.equal(item.options.headers.authorization, "Bearer synthetic-backup");
  }
  assert.equal(requests[0].options.redirect, "error");
});
