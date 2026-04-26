import { describe, expect, it } from "vitest";
import { createGraphClient } from "../../src/graph.js";
import { InvalidTokenError } from "../../src/errors.js";
import { createGetInsightsTool } from "../../src/tools/getInsights.js";
import { createListAdAccountsTool } from "../../src/tools/listAdAccounts.js";

const token = process.env.META_TEST_TOKEN;

describe.runIf(!!token)("live Graph integration", () => {
  const client = createGraphClient({ token: token!, graphVersion: "v23.0", cacheTtlSeconds: 0 });

  it("lists at least one ad account", async () => {
    const accounts = await createListAdAccountsTool(client).handler({});
    expect(accounts.length).toBeGreaterThanOrEqual(1);
    expect(accounts[0].id).toMatch(/^act_/);
  }, 30000);

  it("gets numeric or null spend", async () => {
    const accounts = await createListAdAccountsTool(client).handler({});
    const result = await createGetInsightsTool(client).handler({
      entity_id: accounts[0].id,
      level: "account",
      date_preset: "last_7d"
    });
    expect(result.spend === null || typeof result.spend === "number").toBe(true);
  }, 30000);

  it("bad token maps to InvalidTokenError", async () => {
    const bad = createGraphClient({ token: "BAD_TOKEN", graphVersion: "v23.0", cacheTtlSeconds: 0 });
    await expect(bad.fetch({ path: "me", cacheable: false })).rejects.toBeInstanceOf(InvalidTokenError);
  }, 30000);
});

describe.skipIf(!!token)("live Graph integration skipped", () => {
  it("set META_TEST_TOKEN to run live tests", () => {
    expect(true).toBe(true);
  });
});

