/**
 * Runtime configuration from environment variables.
 *
 * Server-side only: `SARVAM_API_KEY` must never be exposed to a browser
 * (in Next.js later: no `NEXT_PUBLIC_` prefix, read only in route handlers /
 * server components).
 */
export interface PrismConfig {
  apiKey?: string;
  /** When true, use the deterministic mock client instead of the live API. */
  mock: boolean;
}

export function getConfig(
  env: Record<string, string | undefined> = process.env,
): PrismConfig {
  const mock = env.PRISM_MOCK === "1" || env.PRISM_MOCK === "true";
  const apiKey = env.SARVAM_API_KEY?.trim() || undefined;

  if (!mock && !apiKey) {
    throw new Error(
      "Missing SARVAM_API_KEY. Set SARVAM_API_KEY=<your key> (see .env.example), " +
        "or set PRISM_MOCK=1 to run offline with the mock client.",
    );
  }

  return { apiKey, mock };
}
