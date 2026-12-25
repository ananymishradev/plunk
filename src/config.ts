/**
 * Runtime configuration, read from environment variables.
 *
 * This module answers one question:
 *
 *   "Should the app talk to the real Sarvam API, or use the offline mock?"
 *
 * Security note:
 * - `SARVAM_API_KEY` is a secret.
 * - It must only ever be read on the server.
 * - In a later Next.js app: never prefix it with `NEXT_PUBLIC_`, and only
 *   call `getConfig()` from route handlers or server components.
 */

/**
 * The configuration the rest of the app needs.
 */
export interface PrismConfig {
  /**
   * The Sarvam API key.
   *
   * Present only when a real API call should be made.
   * `undefined` in mock mode.
   */
  apiKey?: string;

  /**
   * `true`  -> use the deterministic mock client (offline, no API credits).
   * `false` -> talk to the real Sarvam Prism API.
   */
  mock: boolean;
}

/**
 * Read the `PRISM_MOCK` environment variable.
 *
 * Mock mode is ON only when the value is exactly:
 * - "1", or
 * - "true"
 *
 * Anything else (including unset, "0", or "yes") means mock mode is OFF.
 * Being strict here avoids accidentally running the fake client in
 * production because of a loosely-written env var.
 */
function readMockFlag(env: Record<string, string | undefined>): boolean {
  const rawValue = env.PRISM_MOCK;

  if (rawValue === "1") {
    return true;
  }

  if (rawValue === "true") {
    return true;
  }

  return false;
}

/**
 * Read and clean up the `SARVAM_API_KEY` environment variable.
 *
 * Cleanup rules:
 * - Surrounding whitespace is removed, so `"  my-key  "` works.
 * - An empty or whitespace-only value is treated as "no key".
 */
function readApiKey(env: Record<string, string | undefined>): string | undefined {
  const rawValue = env.SARVAM_API_KEY;

  if (rawValue === undefined) {
    return undefined;
  }

  const trimmedValue = rawValue.trim();

  if (trimmedValue === "") {
    return undefined;
  }

  return trimmedValue;
}

/**
 * Build the app configuration from environment variables.
 *
 * Rules:
 * 1. If `PRISM_MOCK=1` (or `=true`), mock mode is on. An API key is then
 *    not required, and is returned as `undefined` handling by callers.
 * 2. Otherwise an API key is required.
 * 3. If neither is set, throw a clear, actionable error immediately —
 *    failing fast here beats failing later inside an API call.
 *
 * @param env  Where to read variables from. Defaults to `process.env`.
 *             Tests pass their own object instead of touching real env vars.
 */
export function getConfig(
  env: Record<string, string | undefined> = process.env,
): PrismConfig {
  // Step 1: read the two values we care about.
  const mock = readMockFlag(env);
  const apiKey = readApiKey(env);

  // Step 2: without mock mode, a key is mandatory.
  if (!mock && !apiKey) {
    throw new Error(
      "Missing SARVAM_API_KEY. " +
        "Set SARVAM_API_KEY=<your key> (see .env.example), " +
        "or set PRISM_MOCK=1 to run offline with the mock client.",
    );
  }

  // Step 3: hand back a plain, explicit config object.
  return {
    apiKey: apiKey,
    mock: mock,
  };
}
