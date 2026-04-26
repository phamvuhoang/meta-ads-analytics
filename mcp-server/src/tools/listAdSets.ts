import type { GraphClient } from "../graph.js";
import { convertBudget } from "../shaping.js";
import type { PageEnvelope, StatusFilter, ToolDefinition } from "../types.js";
import {
  getCurrencyForCampaign,
  nextCursor,
  statusParam,
  validateLimit,
  withOptional
} from "./common.js";
import { requireCampaignId } from "./listCampaigns.js";

export interface ListAdSetsParams {
  campaign_id?: string;
  status?: StatusFilter;
  limit?: number;
  after?: string;
}

export interface AdSet {
  id: string;
  name: string;
  status: string;
  targeting_summary: string;
  daily_budget: number | null;
  lifetime_budget: number | null;
  optimization_goal: string | null;
  bid_strategy: string | null;
  currency: string;
}

const FIELDS =
  "id,name,status,targeting,daily_budget,lifetime_budget,optimization_goal,bid_strategy";

export function createListAdSetsTool(
  client: GraphClient
): ToolDefinition<ListAdSetsParams, { data: AdSet[]; next_cursor?: string }> {
  return {
    name: "list_adsets",
    description: "List ad sets in a campaign. Requires campaign_id.",
    inputSchema: {
      type: "object",
      properties: {
        campaign_id: { type: "string" },
        status: { type: "string", enum: ["ACTIVE", "PAUSED", "ALL"], default: "ALL" },
        limit: { type: "number", minimum: 1, maximum: 100, default: 25 },
        after: { type: "string" }
      },
      required: ["campaign_id"],
      additionalProperties: false
    },
    async handler(params) {
      const campaignId = requireCampaignId(params.campaign_id);
      const limit = validateLimit(params.limit);
      const currency = await getCurrencyForCampaign(client, campaignId);
      const query = withOptional(
        withOptional({ fields: FIELDS, limit }, "after", params.after),
        "effective_status",
        statusParam(params.status)
      );
      const response = await client.fetch<PageEnvelope<Record<string, unknown>>>({
        path: `${campaignId}/adsets`,
        params: query
      });
      const data = (response.data ?? []).map((adset) => shapeAdSet(adset, currency));
      const cursor = nextCursor(response);
      return cursor ? { data, next_cursor: cursor } : { data };
    }
  };
}

export function shapeAdSet(raw: Record<string, unknown>, currency: string): AdSet {
  return {
    id: String(raw.id),
    name: String(raw.name ?? ""),
    status: String(raw.status ?? ""),
    targeting_summary: summarizeTargeting(raw.targeting),
    daily_budget: convertBudget(raw.daily_budget, currency),
    lifetime_budget: convertBudget(raw.lifetime_budget, currency),
    optimization_goal:
      raw.optimization_goal === undefined || raw.optimization_goal === null
        ? null
        : String(raw.optimization_goal),
    bid_strategy:
      raw.bid_strategy === undefined || raw.bid_strategy === null ? null : String(raw.bid_strategy),
    currency
  };
}

export function summarizeTargeting(targeting: unknown): string {
  if (!targeting || typeof targeting !== "object") return "";
  const t = targeting as Record<string, unknown>;
  const parts: string[] = [];
  if (typeof t.age_min === "number" || typeof t.age_max === "number") {
    parts.push(`${t.age_min ?? "?"}-${t.age_max ?? "?"}`);
  }
  if (Array.isArray(t.genders) && t.genders.length > 0) {
    const names: Record<number, string> = { 1: "male", 2: "female" };
    parts.push(t.genders.map((gender) => names[Number(gender)] ?? String(gender)).join("/"));
  }
  const geo = t.geo_locations as Record<string, unknown> | undefined;
  if (Array.isArray(geo?.countries) && geo.countries.length > 0) {
    parts.push(geo.countries.map(String).join(","));
  }
  if (Array.isArray(t.publisher_platforms) && t.publisher_platforms.length > 0) {
    parts.push(t.publisher_platforms.map(String).join(","));
  }
  return parts.join(" · ");
}

