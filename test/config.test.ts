import { describe, expect, it } from "vitest";

import { getConfig } from "../src/config.js";

/**
 * Tests for `getConfig()` in `src/config.ts`.
 *
 * Each test passes its own fake environment object, so the team's real
 * environment variables never leak into (or break) these tests.
 */

describe("getConfig", () => {
  it("uses SARVAM_API_KEY when present, with mock off", () => {
    const config = getConfig({
      SARVAM_API_KEY: "sk-test",
    });

    expect(config).toEqual({
      apiKey: "sk-test",
      mock: false,
    });
  });

  it("enables mock mode with PRISM_MOCK=1 and no key", () => {
    const config = getConfig({
      PRISM_MOCK: "1",
    });

    expect(config).toEqual({
      apiKey: undefined,
      mock: true,
    });
  });

  it("throws a clear error when neither a key nor mock mode is set", () => {
    const readConfigWithoutThrowing = () => {
      return getConfig({});
    };

    // The message must tell the developer both ways to fix the problem:
    // set a real key, or explicitly opt into mock mode.
    expect(readConfigWithoutThrowing).toThrow(/SARVAM_API_KEY/);
    expect(readConfigWithoutThrowing).toThrow(/PRISM_MOCK/);
  });

  it("treats a whitespace-only key as missing", () => {
    const readConfigWithoutThrowing = () => {
      return getConfig({
        SARVAM_API_KEY: "  ",
      });
    };

    expect(readConfigWithoutThrowing).toThrow(/SARVAM_API_KEY/);
  });
});
