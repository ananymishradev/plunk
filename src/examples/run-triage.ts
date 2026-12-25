/**
 * Runnable demo for the triage example.
 *
 * Run it with:
 *
 *   npm run example
 *     -> mock mode (offline), prints a clear [mock] warning.
 *
 *   SARVAM_API_KEY=<your key> npm run example
 *     -> live mode, real Prism API call.
 *
 *   npm run example "my card was charged twice"
 *     -> triage your own ticket text instead of the built-in example.
 *
 * Note on `.env`: plain Node/tsx does not load `.env` files by itself,
 * so export the variable in your shell as shown above. (A later Next.js
 * app loads `.env.local` automatically — this demo script does not.)
 */
import { SarvamAIError } from "sarvamai";

import { getConfig } from "../config.js";
import type { PrismConfig } from "../config.js";
import { createPrismClient } from "../prism/client.js";

import { triageTicket } from "./triage.js";
import type { TriageResult } from "./triage.js";

/**
 * Ticket used when the user did not type one on the command line.
 * This is the example ticket from the Sarvam Prism documentation.
 */
const DEFAULT_TICKET =
  "My Stripe integration stopped working and all checkout payments are failing.";

/**
 * Read the ticket text from the command line.
 *
 * Everything after the script name is joined with spaces, so both of
 * these work:
 *
 *   npm run example hello world
 *   npm run example "hello world"
 *
 * If nothing (or only whitespace) was passed, use the default ticket.
 */
function readTicketFromCommandLine(): string {
  const commandLineWords = process.argv.slice(2);
  const joinedText = commandLineWords.join(" ");
  const trimmedText = joinedText.trim();

  if (trimmedText === "") {
    return DEFAULT_TICKET;
  }

  return trimmedText;
}

/**
 * Decide whether this demo run uses the real API or the mock.
 *
 * Demo-friendly rule: no API key in the environment -> mock mode.
 * That way a first run never fails just because setup is incomplete;
 * it prints the mock result plus a warning explaining what happened.
 *
 * When a key IS present, defer to `getConfig()` as usual (it also
 * honors an explicit `PRISM_MOCK=1`).
 */
function chooseConfigForDemo(): PrismConfig {
  const apiKeyFromEnvironment = process.env.SARVAM_API_KEY;

  if (apiKeyFromEnvironment === undefined) {
    return { mock: true };
  }

  if (apiKeyFromEnvironment.trim() === "") {
    return { mock: true };
  }

  return getConfig();
}

/**
 * Tell the user (on stderr, so stdout stays clean JSON-ish output) that
 * this run is using the mock, and how to switch to the real API.
 */
function warnIfUsingMock(config: PrismConfig): void {
  if (!config.mock) {
    return;
  }

  console.warn(
    "[mock] No SARVAM_API_KEY set — using the deterministic mock client " +
      "(not a real model call).",
  );
  console.warn(
    "[mock] Set SARVAM_API_KEY=... in your shell for live Prism calls.",
  );
}

/**
 * Print a short human-readable summary first, then the full result
 * as JSON. The summary is what you read in a terminal; the JSON is
 * what automation (or a future UI) would consume.
 */
function printResultSummary(result: TriageResult): void {
  // Department: winning team + its probability + review flag.
  const winningDepartment = result.department.choice;
  const winningProbability =
    result.department.probabilities[winningDepartment];
  const winningProbabilityText =
    winningProbability === undefined
      ? "unknown"
      : winningProbability.toFixed(3);

  console.log(
    "department: " +
      winningDepartment +
      " (p=" +
      winningProbabilityText +
      ", needsReview=" +
      String(result.needsReview.department) +
      ")",
  );

  // Urgency: probability that the answer is "yes, urgent".
  console.log("urgent: P(yes)=" + result.urgent.noul.toFixed(3));

  // Severity: expected float level, plus the nearest level's label.
  const roundedSeverityLevel = Math.round(result.severity.score);
  const severityKey = String(roundedSeverityLevel);
  const severityLabel = result.severity.legend[severityKey];

  console.log(
    "severity: " +
      result.severity.score.toFixed(2) +
      " (~" +
      String(severityLabel) +
      ")",
  );

  // Full structured result.
  console.log("");
  console.log(JSON.stringify(result, null, 2));
}

/**
 * Print an error in a readable form and exit with a failure code.
 *
 * Sarvam SDK errors carry an HTTP `statusCode` and a server `message`;
 * showing both makes debugging much easier than a raw stack trace.
 * Any other error is printed as-is.
 */
function printErrorAndExit(error: unknown): never {
  if (error instanceof SarvamAIError) {
    console.error(
      "Sarvam API error (" + String(error.statusCode) + "): " + error.message,
    );
  } else {
    console.error(error);
  }

  process.exit(1);
}

/**
 * Demo entry point: read input, pick real-vs-mock, triage, print.
 */
async function main(): Promise<void> {
  // Step 1: figure out what to triage and how (real API vs mock).
  const ticket = readTicketFromCommandLine();
  const config = chooseConfigForDemo();

  warnIfUsingMock(config);

  try {
    // Step 2: create the client and run the triage example.
    const client = createPrismClient(config);
    const result = await triageTicket(client, ticket);

    // Step 3: show the result.
    printResultSummary(result);
  } catch (error) {
    printErrorAndExit(error);
  }
}

await main();
