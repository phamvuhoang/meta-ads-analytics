import { describe, expect, it, vi } from "vitest";
import { ValidationError } from "../../src/errors.js";
import { VALID_BREAKDOWNS, createGetInsightsBreakdownTool } from "../../src/tools/getInsightsBreakdown.js";

describe("get_insights_breakdown", () => {
  it("validates breakdown", async () => {
    const tool = createGetInsightsBreakdownTool({ fetch: vi.fn() } as any);
    await expect(
      tool.handler({ entity_id: "act_1", level: "account", breakdown: "eye_color" as any })
    ).rejects.toBeInstanceOf(ValidationError);
    expect(VALID_BREAKDOWNS).toEqual(expect.arrayContaining(["age", "gender", "age_gender", "country"]));
  });

  it("passes breakdowns param and extracts breakdown_values", async () => {
    const client = {
      fetch: vi.fn().mockResolvedValue({
        data: [{ age: "25-34", gender: "female", spend: "100", impressions: "5000", account_currency: "USD" }]
      })
    };
    const result = await createGetInsightsBreakdownTool(client as any).handler({
      entity_id: "act_1",
      level: "account",
      breakdown: "age_gender"
    });
    expect(client.fetch).toHaveBeenCalledWith(
      expect.objectContaining({ params: expect.objectContaining({ breakdowns: "age,gender" }) })
    );
    expect(result[0].breakdown_values).toEqual({ age: "25-34", gender: "female" });
    expect(result[0].spend).toBe(100);
  });
});

