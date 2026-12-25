import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe(".env.example template", () => {
  const content = readFileSync(new URL("../.env.example", import.meta.url), "utf8");

  it("documents both vars with empty values (no real key)", () => {
    expect(content).toMatch(/^SARVAM_API_KEY=$/m);
    expect(content).toMatch(/^PRISM_MOCK=$/m);
  });
});
