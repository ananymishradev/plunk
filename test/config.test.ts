import { describe, expect, it } from "vitest";
import { getConfig } from "../src/config.js";

describe("getConfig", () => {
  it("uses SARVAM_API_KEY when present", () => {
    expect(getConfig({ SARVAM_API_KEY: "sk-test" })).toEqual({
      apiKey: "sk-test",
      mock: false,
    });
  });

  it("enables mock mode with PRISM_MOCK=1 and no key", () => {
    expect(getConfig({ PRISM_MOCK: "1" })).toEqual({
      apiKey: undefined,
      mock: true,
    });
  });

  it("throws a clear error when neither key nor mock is set", () => {
    expect(() => getConfig({})).toThrow(/SARVAM_API_KEY/);
    expect(() => getConfig({})).toThrow(/PRISM_MOCK/);
  });

  it("treats empty-string key as missing", () => {
    expect(() => getConfig({ SARVAM_API_KEY: "  " })).toThrow(/SARVAM_API_KEY/);
  });
});
