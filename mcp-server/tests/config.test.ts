import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";

describe("loadConfig", () => {
  it("requires META_ADS_TOKEN", () => {
    expect(() => loadConfig({})).toThrow(/META_ADS_TOKEN/);
  });

  it("loads defaults and trims env values", () => {
    const config = loadConfig({ META_ADS_TOKEN: "  tok_abc  " });
    expect(config).toEqual({
      token: "tok_abc",
      graphVersion: "v23.0",
      defaultAccountId: undefined,
      cacheTtlSeconds: 300
    });
  });

  it("loads overrides", () => {
    const config = loadConfig({
      META_ADS_TOKEN: "tok",
      META_GRAPH_API_VERSION: "v25.0",
      META_ADS_DEFAULT_ACCOUNT_ID: "act_1",
      META_ADS_CACHE_TTL_SECONDS: "0"
    });
    expect(config.graphVersion).toBe("v25.0");
    expect(config.defaultAccountId).toBe("act_1");
    expect(config.cacheTtlSeconds).toBe(0);
  });

  it("rejects invalid TTL", () => {
    expect(() =>
      loadConfig({ META_ADS_TOKEN: "tok", META_ADS_CACHE_TTL_SECONDS: "banana" })
    ).toThrow(/META_ADS_CACHE_TTL_SECONDS/);
  });
});

