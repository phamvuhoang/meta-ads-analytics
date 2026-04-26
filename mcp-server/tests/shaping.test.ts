import { describe, expect, it } from "vitest";
import {
  ZERO_DECIMAL_CURRENCIES,
  classifyObjective,
  convertBudget,
  flattenActionValues,
  flattenActions,
  flattenRoas,
  flattenVideoAvgTime,
  flattenVideoPercent,
  shapeInsightRow
} from "../src/shaping.js";

describe("convertBudget", () => {
  it("divides two-decimal currencies by 100", () => {
    expect(convertBudget("10000", "USD")).toBe(100);
    expect(convertBudget(10000, "EUR")).toBe(100);
  });

  it("passes zero-decimal currencies through", () => {
    expect(convertBudget("10000", "VND")).toBe(10000);
    expect(convertBudget("5000", "JPY")).toBe(5000);
    expect(ZERO_DECIMAL_CURRENCIES).toEqual(expect.arrayContaining(["VND", "JPY", "KRW", "IDR"]));
  });
});

describe("action flattening", () => {
  const actions = [
    { action_type: "offsite_conversion.fb_pixel_purchase", value: "5" },
    { action_type: "omni_purchase", value: "12" },
    { action_type: "link_click", value: "100" },
    { action_type: "lead", value: "7" }
  ];

  it("uses first-match-wins chains without double counting", () => {
    expect(flattenActions(actions, "purchases")).toBe(12);
    expect(flattenActions(actions, "link_clicks")).toBe(100);
    expect(flattenActions(actions, "leads")).toBe(7);
    expect(flattenActions([{ action_type: "link_click", value: "1" }], "purchases")).toBeNull();
  });

  it("uses the same purchase chain for purchase value", () => {
    expect(
      flattenActionValues([
        { action_type: "offsite_conversion.fb_pixel_purchase", value: "50" },
        { action_type: "omni_purchase", value: "120" }
      ])
    ).toBe(120);
  });

  it("routes ROAS by channel", () => {
    expect(
      flattenRoas(
        [
          { action_type: "offsite_conversion.fb_pixel_purchase", value: "2.1" },
          { action_type: "omni_purchase", value: "3.4" }
        ],
        "purchase_roas"
      )
    ).toBe(3.4);
    expect(
      flattenRoas([{ action_type: "offsite_conversion.fb_pixel_purchase", value: "2.1" }], "website_purchase_roas")
    ).toBe(2.1);
    expect(
      flattenRoas([{ action_type: "app_custom_event.fb_mobile_purchase", value: "4.4" }], "mobile_app_purchase_roas")
    ).toBe(4.4);
    expect(
      flattenRoas([{ action_type: "offsite_conversion.fb_pixel_purchase", value: "2.1" }], "mobile_app_purchase_roas")
    ).toBeNull();
  });

  it("flattens video metrics", () => {
    expect(
      flattenVideoPercent([
        { action_type: "video_view", value: "10" },
        { action_type: "video_view", value: "15" }
      ])
    ).toBe(25);
    expect(flattenVideoAvgTime([{ action_type: "video_view", value: "7.5" }])).toBe(7.5);
  });
});

describe("objective classification and insight shaping", () => {
  it("classifies ODAX vs legacy objectives", () => {
    expect(classifyObjective("OUTCOME_SALES")).toBe("odax");
    expect(classifyObjective("CONVERSIONS")).toBe("legacy");
  });

  it("preserves raw arrays and adds convenience scalars", () => {
    const row = shapeInsightRow({
      account_currency: "VND",
      spend: "2500000",
      actions: [
        { action_type: "link_click", value: "300" },
        { action_type: "omni_view_content", value: "120" }
      ],
      website_purchase_roas: [
        { action_type: "offsite_conversion.fb_pixel_purchase", value: "3.2" }
      ],
      date_start: "2026-04-01",
      date_stop: "2026-04-07"
    });
    expect(row.currency).toBe("VND");
    expect(row.link_clicks).toBe(300);
    expect(row.view_contents).toBe(120);
    expect(row.website_purchase_roas_value).toBe(3.2);
    expect(row.mobile_app_purchase_roas_value).toBeNull();
    expect(String(row.attribution_note)).toContain("Ads Manager");
  });
});

