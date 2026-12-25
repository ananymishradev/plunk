import { SarvamAIError } from "sarvamai";
import { getConfig, type PrismConfig } from "../config.js";
import { createPrismClient } from "../prism/client.js";
import { triageTicket } from "./triage.js";

const ticket =
  process.argv.slice(2).join(" ").trim() ||
  "My Stripe integration stopped working and all checkout payments are failing.";

// No key → mock (with warning) so a first run never fails on config.
const config: PrismConfig = process.env.SARVAM_API_KEY?.trim()
  ? getConfig()
  : { mock: true };

if (config.mock) {
  console.warn(
    "[mock] No SARVAM_API_KEY set — using deterministic mock client (not a real model call).\n" +
      "[mock] Set SARVAM_API_KEY=... in .env / shell for live Prism calls.",
  );
}

try {
  const client = createPrismClient(config);
  const result = await triageTicket(client, ticket);

  console.log(
    `department: ${result.department.choice} ` +
      `(p=${result.department.probabilities[result.department.choice]?.toFixed(3)}, ` +
      `needsReview=${result.needsReview.department})`,
  );
  console.log(`urgent: P(yes)=${result.urgent.noul.toFixed(3)}`);
  console.log(
    `severity: ${result.severity.score.toFixed(2)} ` +
      `(~${result.severity.legend[String(Math.round(result.severity.score))]})`,
  );
  console.log("\n" + JSON.stringify(result, null, 2));
} catch (err) {
  if (err instanceof SarvamAIError) {
    console.error(`Sarvam API error (${err.statusCode}): ${err.message}`);
  } else {
    console.error(err);
  }
  process.exit(1);
}
