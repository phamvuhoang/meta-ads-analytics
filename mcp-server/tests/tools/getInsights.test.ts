import { describe, expect, it, vi } from "vitest";
import { ValidationError } from "../../src/errors.js";
import { DATE_PRESETS, createGetInsightsTool } from "../../src/tools/getInsights.js";

const fixture = {
  data: [
    {
      account_currency: "VND",
      spend: "2500000",
      impressions: "120000",
      reach: "45000",
      frequency: "2.67",
      clicks: "3200",
      ctr: "2.67",
      cpc: "781.25",
      cpm: "20833.33",
      actions: [
        { action_type: "link_click", value: "3200" },
        { action_type: "offsite_conversion.fb_pixel_purchase", value: "85" },
        { action_type: "omni_view_content", value: "2100" }
      ],
      action_values: [{ action_type: "offsite_conversion.fb_pixel_purchase", value: "8500000" }],
      purchase_roas: [{ action_type: "offsite_conversion.fb_pixel_purchase", value: "3.4" }],
      website_purchase_roas: [{ action_type: "offsite_conversion.fb_pixel_purchase", value: "3.4" }],
      date_start: "2026-04-16",
      date_stop: "2026-04-22"
    }
  ]
};

describe("get_insights", () => {
  it("validates required params and enums", async () => {
    const tool = createGetInsightsTool({ fetch: vi.fn() } as any);
    await expect(tool.handler({ level: "account" })).rejects.toBeInstanceOf(ValidationError);
    await expect(tool.handler({ entity_id: "act_1", level: "bad" as any })).rejects.toBeInstanceOf(ValidationError);
    const error = await tool
      .handler({ entity_id: "act_1", level: "account", date_preset: "forever" })
      .catch((err) => err);
    expect(error.data.valid_values).toEqual(expect.arrayContaining(["last_7d", "data_maximum"]));
  });

  it("defaults to last_7d", async () => {
    const client = { fetch: vi.fn().mockResolvedValue({ data: [] }) };
    await createGetInsightsTool(client as any).handler({ entity_id: "act_1", level: "account" });
    expect(client.fetch).toHaveBeenCalledWith(
      expect.objectContaining({ params: expect.objectContaining({ date_preset: "last_7d" }) })
    );
  });

  it("shapes raw arrays and convenience scalars", async () => {
    const client = { fetch: vi.fn().mockResolvedValue(fixture) };
    const result = await createGetInsightsTool(client as any).handler({
      entity_id: "act_1",
      level: "account"
    });
    expect(result.currency).toBe("VND");
    expect(result.actions).toEqual(fixture.data[0].actions);
    expect(result.spend).toBe(2500000);
    expect(result.purchases).toBe(85);
    expect(result.link_clicks).toBe(3200);
    expect(result.view_contents).toBe(2100);
    expect(result.purchase_roas_value).toBe(3.4);
    expect(result.website_purchase_roas_value).toBe(3.4);
    expect(result.mobile_app_purchase_roas_value).toBeNull();
    expect(String(result.attribution_note)).toContain("Ads Manager");
  });

  it("exposes the canonical date presets", () => {
    expect(DATE_PRESETS).toEqual(expect.arrayContaining(["today", "last_90d", "maximum", "data_maximum"]));
  });
});

