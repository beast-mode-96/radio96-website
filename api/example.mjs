// Example: Radio96 on the Personal (FREE, one person) tier.
// Run: node example.mjs          (offline, prints the contract)
//      node example.mjs --live   (also calls live health/capabilities)
import { createClient, PRODUCT, TIER } from "./client.mjs";

const client = createClient({ username: "your-96-username" });
console.log(PRODUCT.label, "|", TIER.label, TIER.price,
  "| productionReady:", client.productionReady);
console.log(client.oneLogin);

if (process.argv.includes("--live")) {
  console.log(await client.selfCheck());
}

// Fresh approval before the important "go-live" action. The gate
// token comes from the device confirmation flow and is single-use;
// only an opaque reference and its digest reach the API.
export async function confirmAction({ targetReference, gateToken }) {
  try {
    const r = await client.freshApproval({ action: "go-live",
      target: targetReference, gateToken });
    return r.approved === true;
  } catch {
    return false; // "That did not confirm. Nothing was changed."
  }
}
