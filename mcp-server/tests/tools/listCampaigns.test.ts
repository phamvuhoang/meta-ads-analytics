import { describe, expect, it, vi } from "vitest";
import { DisambiguationError, ValidationError } from "../../src/errors.js";
import { createListCampaignsTool } from "../../src/tools/listCampaigns.js";

function client({ accounts = [], campaigns = [], currency = "USD" } = {}) {
  return {
    fetch: vi.fn(async (opts: any) => {
      if (opts.path === "me/adaccounts") return { data: accounts };
      if (opts.path.startsWith("act_") && !opts.path.endsWith("/campaigns")) return { currency };
      if (opts.path.endsWith("/campaigns")) {
        return { data: campaigns, paging: { cursors: { after: "next" } } };
      }
      throw new Error(`unexpected path ${opts.path}`);
    })
  };
}

describe("list_campaigns", () => {
  it("uses default account and converts budgets", async () => {
    const c = client({
      currency: "USD",
      campaigns: [
        {
          id: "c1",
          name: "BF",
          status: "ACTIVE",
          objective: "OUTCOME_SALES",
          daily_budget: "10000",
          lifetime_budget: null,
          budget_remaining: "9500",
          bid_strategy: "LOWEST_COST_WITHOUT_CAP"
        }
      ]
    });
    const result = await createListCampaignsTool(c as any, { defaultAccountId: "act_1" }).handler({});
    expect(c.fetch).toHaveBeenCalledWith(expect.objectContaining({ path: "act_1/campaigns" }));
    expect(result.data[0].daily_budget).toBe(100);
    expect(result.data[0].budget_remaining).toBe(95);
    expect(result.data[0].objective_legacy_or_odax).toBe("odax");
    expect(result.data[0].is_cbo).toBe(true);
    expect(result.next_cursor).toBe("next");
  });

  it("passes VND budgets through unchanged", async () => {
    const c = client({
      currency: "VND",
      campaigns: [
        { id: "c1", name: "VN", status: "ACTIVE", objective: "CONVERSIONS", daily_budget: "10000" }
      ]
    });
    const result = await createListCampaignsTool(c as any, { defaultAccountId: "act_1" }).handler({});
    expect(result.data[0].daily_budget).toBe(10000);
    expect(result.data[0].objective_legacy_or_odax).toBe("legacy");
  });

  it("does not mark campaign as CBO when Meta returns zero budget strings", async () => {
    const c = client({
      currency: "USD",
      campaigns: [
        {
          id: "c1",
          name: "Zero budget",
          status: "ACTIVE",
          objective: "OUTCOME_SALES",
          daily_budget: "0",
          lifetime_budget: "0"
        }
      ]
    });
    const result = await createListCampaignsTool(c as any, { defaultAccountId: "act_1" }).handler({});
    expect(result.data[0].daily_budget).toBe(0);
    expect(result.data[0].lifetime_budget).toBe(0);
    expect(result.data[0].is_cbo).toBe(false);
  });

  it("disambiguates when multiple accounts exist and no default is set", async () => {
    const c = client({
      accounts: [
        { id: "act_1", name: "A", currency: "VND", timezone_name: "Asia/Ho_Chi_Minh", account_status: 1 },
        { id: "act_2", name: "B", currency: "USD", timezone_name: "UTC", account_status: 1 }
      ]
    });
    await expect(createListCampaignsTool(c as any, {}).handler({})).rejects.toBeInstanceOf(DisambiguationError);
  });

  it("auto-uses the single accessible account", async () => {
    const c = client({
      accounts: [{ id: "act_solo", name: "Solo", currency: "USD", timezone_name: "UTC", account_status: 1 }],
      campaigns: [{ id: "c1", name: "C", status: "ACTIVE", objective: "LINK_CLICKS" }]
    });
    await createListCampaignsTool(c as any, {}).handler({});
    expect(c.fetch).toHaveBeenCalledWith(expect.objectContaining({ path: "act_solo/campaigns" }));
  });

  it("validates limit", async () => {
    await expect(
      createListCampaignsTool(client() as any, { defaultAccountId: "act_1" }).handler({ limit: 101 })
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("validates status enum", async () => {
    await expect(
      createListCampaignsTool(client() as any, { defaultAccountId: "act_1" }).handler({
        status: "DELETED" as any
      })
    ).rejects.toBeInstanceOf(ValidationError);
  });
});
