// Radio96 — public single-person core/API client.
// Public contract only: the protection core, formulas and customer
// data are private and are never included or sent by this client.
// It stores nothing and fails closed: refused, expired, offline or
// mismatched means nothing changes. Only opaque references and
// digests ever leave the device.
// Honest status (checked 2026-12-24/25): productionReady is false.

export const PRODUCT = Object.freeze({
  "id": "radio96",
  "label": "Radio96",
  "ecosystem": "expansion",
  "frontend": "https://beast-mode-96.github.io/radio96-website/",
  "frontendStatus": "live",
  "backendStatus": "planned",
  "apiBase": null,
  "auth": "product-accounts-96-protected",
  "customerData": "sealed-only",
  "exampleAction": "go-live",
  "productionReady": false
});
export const TIER = Object.freeze({
  id: "personal", label: "Personal", price: "FREE", people: 1,
  login: "one-96-login",
  note: "One person, one 96 login. No per-product signup or password.",
});
export const LICENCE_TIERS = Object.freeze([
  { id: "personal", price: "FREE" },
  { id: "company", price: "USD 499/month" },
  { id: "enterprise", price: "from USD 4,999/month" },
]);
export const PRODUCTION_READY = false;

const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,63}$/;
const DIGEST_RE = /^[0-9a-f]{64}$/;
const ID_RE = /^[a-z0-9][a-z0-9._-]{1,63}$/;

export class ClientError extends Error {
  constructor(code) {
    super("That did not confirm. Nothing was changed.");
    this.name = "ClientError";
    this.code = code; // internal only, never shown to customers
  }
}

function cleanUsername(v) {
  const u = String(v || "").trim().toLowerCase().replace(/\s+/g, "");
  if (!USERNAME_RE.test(u)) throw new ClientError("bad_username");
  return u;
}
function cleanId(v, code) {
  const s = String(v || "");
  if (!ID_RE.test(s)) throw new ClientError(code);
  return s;
}
function cleanTarget(v) {
  const t = String(v || "item");
  if (!t || t.length > 128 || /[\s\u0000-\u001f]/.test(t)) {
    throw new ClientError("bad_target");
  }
  return t;
}

export async function actionDigest(action, target, username) {
  const act = cleanId(action, "bad_action");
  const t = cleanTarget(target);
  const u = cleanUsername(username);
  const buf = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`${PRODUCT.id}|${act}|${t}|${u}`));
  return [...new Uint8Array(buf)]
    .map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function createClient({
  username,
  baseUrl = "https://msr4096.com",
  fetchImpl = (...args) => fetch(...args),
} = {}) {
  const user = cleanUsername(username);
  const base = String(baseUrl || "").replace(/\/$/, "");
  if (!/^https:\/\//.test(base)) throw new ClientError("bad_base_url");

  async function call(method, path, body) {
    let res;
    try {
      res = await fetchImpl(base + path, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch { throw new ClientError("unreachable"); }
    let json = null;
    try { json = await res.json(); } catch { /* malformed = refuse */ }
    if (!res.ok || !json || typeof json !== "object") {
      throw new ClientError("refused_" + res.status);
    }
    return json;
  }

  return Object.freeze({
    product: PRODUCT, tier: TIER, productionReady: PRODUCTION_READY,
    oneLogin: "One 96 login for every app.",

    async selfCheck() {
      const health = await call("GET", "/api96/health");
      const caps = await call("GET", "/api96/capabilities");
      if (health.ok !== true || caps.ok !== true) {
        throw new ClientError("unhealthy");
      }
      // productionReady is reported exactly as the server states it.
      return { ok: true, product: PRODUCT.id,
        productionReady: caps.productionReady === true };
    },

    // Fresh approval for exactly one important action in this product.
    // gateToken comes from the device confirmation flow (single-use).
    async freshApproval({ action, target, gateToken } = {}) {
      const act = cleanId(action, "bad_action");
      const t = cleanTarget(target);
      const digest = await actionDigest(act, t, user);
      if (!DIGEST_RE.test(digest)) throw new ClientError("bad_digest");
      if (typeof gateToken !== "string" || !gateToken) {
        throw new ClientError("missing_gate_token");
      }
      const res = await call("POST", "/api/approval/app-approve", {
        username: user, app: PRODUCT.id, action: act, target: t,
        digest, gateToken,
      });
      if (res.approved !== true || res.app !== PRODUCT.id ||
          res.action !== act || res.digest !== digest ||
          res.approver !== user ||
          typeof res.approval_token !== "string" || !res.approval_token) {
        throw new ClientError("approval_mismatch");
      }
      return res;
    },
  });
}
