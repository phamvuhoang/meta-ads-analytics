import { describe, expect, it, vi } from "vitest";
import { ValidationError } from "../../src/errors.js";
import { createListAdSetsTool } from "../../src/tools/listAdSets.js";

function client() {
  return {
    fetch: vi.fn(async (opts: any) => {
      if (opts.path === "camp_1") return { account_id: "123" };
      if (opts.path === "act_123") return { currency: "VND" };
      if (opts.path === "camp_1/adsets") {
        return {
          data: [
            {
              id: "as1",
              name: "A",
              status: "ACTIVE",
              daily_budget: "10000",
              targeting: {
                age_min: 18,
                age_max: 35,
                genders: [2],
                geo_locations: { countries: ["VN"] }
              },
              optimization_goal: "OFFSITE_CONVERSIONS"
            }
          ],
          paging: { cursors: { after: "cur" } }
        };
      }
      throw new Error(`unexpected ${opts.path}`);
    })
  };
}

describe("list_adsets", () => {
  it("requires campaign_id", async () => {
    await expect(createListAdSetsTool(client() as any).handler({})).rejects.toBeInstanceOf(ValidationError);
  });

  it("summarizes targeting, converts budgets, and returns next cursor", async () => {
    const c = client();
    const result = await createListAdSetsTool(c as any).handler({ campaign_id: "camp_1" });
    expect(c.fetch).toHaveBeenCalledWith(expect.objectContaining({ path: "camp_1/adsets" }));
    expect(result.data[0].daily_budget).toBe(10000);
    expect(result.data[0].targeting_summary).toContain("18-35");
    expect(result.data[0].targeting_summary).toContain("VN");
    expect(result.next_cursor).toBe("cur");
  });
});

