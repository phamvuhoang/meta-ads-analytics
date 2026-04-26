export const ZERO_DECIMAL_CURRENCIES = [
  "VND",
  "JPY",
  "KRW",
  "IDR",
  "CLP",
  "ISK",
  "PYG",
  "UGX",
  "VUV",
  "XAF",
  "XOF",
  "XPF"
] as const;

export interface AdsActionStats {
  action_type: string;
  value: string;
}

export const ATTRIBUTION_NOTE =
  "Since 2025-06-10 Meta ignores use_unified_attribution_setting and action_report_time; Insights now mirrors Ads Manager's ad-set-level attribution settings by default.";

export function parseNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function convertBudget(value: unknown, currency: string | null | undefined): number | null {
  const parsed = parseNumber(value);
  if (parsed === null) return null;
  const code = (currency ?? "").toUpperCase();
  return ZERO_DECIMAL_CURRENCIES.includes(code as (typeof ZERO_DECIMAL_CURRENCIES)[number])
    ? parsed
    : parsed / 100;
}

const ACTION_CHAINS = {
  purchases: ["omni_purchase", "offsite_conversion.fb_pixel_purchase"],
  leads: ["lead", "offsite_conversion.fb_pixel_lead"],
  link_clicks: ["link_click"],
  view_contents: ["omni_view_content", "offsite_conversion.fb_pixel_view_content"],
  add_to_carts: ["omni_add_to_cart", "offsite_conversion.fb_pixel_add_to_cart"]
} as const;

export type ActionScalar = keyof typeof ACTION_CHAINS;

export function flattenActions(
  actions: AdsActionStats[] | null | undefined,
  scalar: ActionScalar
): number | null {
  return pickFirstMatch(actions, ACTION_CHAINS[scalar]);
}

export function flattenActionValues(values: AdsActionStats[] | null | undefined): number | null {
  return pickFirstMatch(values, ACTION_CHAINS.purchases);
}

const ROAS_CHAINS = {
  purchase_roas: ["omni_purchase", "offsite_conversion.fb_pixel_purchase"],
  website_purchase_roas: ["offsite_conversion.fb_pixel_purchase"],
  mobile_app_purchase_roas: ["app_custom_event.fb_mobile_purchase"]
} as const;

export type RoasField = keyof typeof ROAS_CHAINS;

export function flattenRoas(
  roas: AdsActionStats[] | null | undefined,
  field: RoasField
): number | null {
  return pickFirstMatch(roas, ROAS_CHAINS[field]);
}

export function flattenVideoPercent(actions: AdsActionStats[] | null | undefined): number | null {
  return sumActionType(actions, "video_view");
}

export function flattenVideoAvgTime(actions: AdsActionStats[] | null | undefined): number | null {
  return pickFirstMatch(actions, ["video_view"]);
}

export function classifyObjective(objective: string | null | undefined): "legacy" | "odax" {
  return objective?.startsWith("OUTCOME_") ? "odax" : "legacy";
}

export function shapeInsightRow(row: Record<string, unknown> = {}): Record<string, unknown> {
  const actions = row.actions as AdsActionStats[] | undefined;
  const actionValues = row.action_values as AdsActionStats[] | undefined;
  const purchaseRoas = row.purchase_roas as AdsActionStats[] | undefined;
  const websiteRoas = row.website_purchase_roas as AdsActionStats[] | undefined;
  const mobileRoas = row.mobile_app_purchase_roas as AdsActionStats[] | undefined;

  return {
    spend: parseNumber(row.spend),
    impressions: parseNumber(row.impressions),
    reach: parseNumber(row.reach),
    frequency: parseNumber(row.frequency),
    clicks: parseNumber(row.clicks),
    ctr: parseNumber(row.ctr),
    cpc: parseNumber(row.cpc),
    cpm: parseNumber(row.cpm),
    cpp: parseNumber(row.cpp),
    unique_clicks: parseNumber(row.unique_clicks),
    unique_ctr: parseNumber(row.unique_ctr),
    actions,
    action_values: actionValues,
    purchase_roas: purchaseRoas,
    website_purchase_roas: websiteRoas,
    mobile_app_purchase_roas: mobileRoas,
    video_p25_watched_actions: row.video_p25_watched_actions,
    video_p50_watched_actions: row.video_p50_watched_actions,
    video_p75_watched_actions: row.video_p75_watched_actions,
    video_p95_watched_actions: row.video_p95_watched_actions,
    video_avg_time_watched_actions: row.video_avg_time_watched_actions,
    purchases: flattenActions(actions, "purchases"),
    leads: flattenActions(actions, "leads"),
    link_clicks: flattenActions(actions, "link_clicks"),
    view_contents: flattenActions(actions, "view_contents"),
    add_to_carts: flattenActions(actions, "add_to_carts"),
    purchase_value: flattenActionValues(actionValues),
    purchase_roas_value: flattenRoas(purchaseRoas, "purchase_roas"),
    website_purchase_roas_value: flattenRoas(websiteRoas, "website_purchase_roas"),
    mobile_app_purchase_roas_value: flattenRoas(mobileRoas, "mobile_app_purchase_roas"),
    video_p25_views: flattenVideoPercent(row.video_p25_watched_actions as AdsActionStats[] | undefined),
    video_p50_views: flattenVideoPercent(row.video_p50_watched_actions as AdsActionStats[] | undefined),
    video_p75_views: flattenVideoPercent(row.video_p75_watched_actions as AdsActionStats[] | undefined),
    video_p95_views: flattenVideoPercent(row.video_p95_watched_actions as AdsActionStats[] | undefined),
    video_avg_time_watched_sec: flattenVideoAvgTime(
      row.video_avg_time_watched_actions as AdsActionStats[] | undefined
    ),
    currency: row.account_currency ?? row.currency ?? null,
    date_start: row.date_start ?? null,
    date_stop: row.date_stop ?? null,
    attribution_note: ATTRIBUTION_NOTE
  };
}

function pickFirstMatch(
  values: AdsActionStats[] | null | undefined,
  actionTypes: readonly string[]
): number | null {
  if (!values?.length) return null;
  for (const actionType of actionTypes) {
    const hit = values.find((item) => item.action_type === actionType);
    if (!hit) continue;
    return parseNumber(hit.value);
  }
  return null;
}

function sumActionType(
  values: AdsActionStats[] | null | undefined,
  actionType: string
): number | null {
  if (!values?.length) return null;
  const hits = values.filter((item) => item.action_type === actionType);
  if (hits.length === 0) return null;
  return hits.reduce((sum, item) => sum + (parseNumber(item.value) ?? 0), 0);
}
