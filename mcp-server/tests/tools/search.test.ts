import { describe, expect, it, vi } from "vitest";
import { createSearchTool } from "../../src/tools/search.js";

function client(responses: Record<string, any>) {
  return {
    fetch: vi.fn(async (opts: any) => {
      const key = `${opts.path}:${opts.params?.after ?? ""}`;
      return responses[key] ?? responses[opts.path] ?? { data: [] };
    })
  };
}

describe("search", () => {
  it("filters by case-insensitive substring and reports scanned counts", async () => {
    const c = client({
      "act_1/campaigns": {
        data: [
          { id: "c1", name: "Black Friday Sale", status: "ACTIVE" },
          { id: "c2", name: "Always On", status: "ACTIVE" }
        ]
      },
      "act_1/adsets": { data: [{ id: "as1", name: "Friday audience", status: "ACTIVE" }] },
      "act_1/ads": { data: [] }
    });
    const result = await createSearchTool(c as any, { defaultAccountId: "act_1" }).handler({
      query: "friday",
      level: "all"
    });
    expect(result.results.map((hit) => hit.id)).toEqual(["c1", "as1"]);
    expect(result.scanned).toEqual({ campaigns: 2, adsets: 1, ads: 0 });
  });

  it("caps matches at 20 and flags truncation at 500 scanned with cursor remaining", async () => {
    const page = Array.from({ length: 500 }, (_, index) => ({
      id: `c${index}`,
      name: `Match ${index}`,
      status: "ACTIVE"
    }));
    const c = client({
      "act_1/campaigns": { data: page, paging: { cursors: { after: "next" } } }
    });
    const result = await createSearchTool(c as any, { defaultAccountId: "act_1" }).handler({
      query: "match",
      level: "campaign"
    });
    expect(result.results).toHaveLength(20);
    expect(result.scanned.campaigns).toBe(500);
    expect(result.truncated).toBe(true);
  });
});

