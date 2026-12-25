# Try Radio96 — Personal Core / API

One person, one 96 login. The Personal tier is **FREE** (see
[LICENSE](LICENSE) for Company and Enterprise terms). This package is
the public contract and client only — the protection core stays
private.

**Please try it and tell us what breaks.** Honest limit first: the
server reports `productionReady: false`, and nothing here should
protect real customer data yet.

## 1. Live checks (no account, no key)

- Product: https://beast-mode-96.github.io/radio96-website/
- Health: https://msr4096.com/api96/health
- Capabilities: https://msr4096.com/api96/capabilities
- Source: https://github.com/beast-mode-96/radio96-website/tree/main/api

```sh
curl -s https://msr4096.com/api96/health
curl -s https://msr4096.com/api96/capabilities
```

## 2. Run it (Node 18+)

```sh
node test_client.mjs
node example.mjs          # offline
node example.mjs --live   # live health + capabilities
```

```js
import { createClient } from "./client.mjs";

const client = createClient({ username: "your-96-username" });
console.log(await client.selfCheck()); // productionReady as reported

// Fresh approval for one important action; gateToken comes from the
// device confirmation flow (single-use). Only an opaque reference
// and its digest reach the API, never customer content.
const ok = await client.freshApproval({
  action: "go-live", target: "item-reference-1", gateToken });
```

## 3. Honest limits

- Frontend: live. Backend: planned.
- Caster.fm free station is off air at last check (2026-12-24); the chat relay is built and tested but not deployed. Episodes, shows and on-air state were 0 at last check.
- `productionReady: false` until the device-bound phone test and an
  independent review pass.

## 4. Report what you find

Open an issue on the source repository above or write to
ceo@msr4096.com. Include the exact URL or file, what you expected,
and what happened. Never send passwords, passphrases, recovery
phrases, private keys or customer data.
