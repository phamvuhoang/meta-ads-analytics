import type { GraphClient } from "../graph.js";
import { ValidationError } from "../errors.js";
import { classifyObjective, convertBudget } from "../shaping.js";
import type { PageEnvelope, StatusFilter, ToolDefinition } from "../types.js";
import {
  getAccountCurrency,
  nextCursor,
  resolveAccountId,
  statusParam,
  ToolConfig,
  validateLimit,
  withOptional
} from "./common.js";

export interface ListCampaignsParams {
  account_id?: string;
  status?: StatusFilter;
  limit?: number;
  after?: string;
}

export interface Campaign {
  id: string;
  name: string;
  status: string;
  objective: string;
  objective_legacy_or_odax: "legacy" | "odax";
  daily_budget: number | null;
  lifetime_budget: number | null;
  budget_remaining: number | null;
  bid_strategy: string | null;
  is_cbo: boolean;
  currency: string;
  start_time: string | null;
  stop_time: string | null;
}

const FIELDS =
  "id,name,status,objective,daily_budget,lifetime_budget,budget_remaining,bid_strategy,start_time,stop_time";

export function createListCampaignsTool(
  client: GraphClient,
  config: ToolConfig
): ToolDefinition<ListCampaignsParams, { data: Campaign[]; next_cursor?: string }> {
  return {
    name: "list_campaigns",
    description:
      "List campaigns in a Meta ad account. account_id is optional when a default account is configured.",
    inputSchema: {
      type: "object",
      properties: {
        account_id: { type: "string", description: "Meta ad account id, e.g. act_1234567890" },
        status: { type: "string", enum: ["ACTIVE", "PAUSED", "ALL"], default: "ALL" },
        limit: { type: "number", minimum: 1, maximum: 100, default: 25 },
        after: { type: "string", description: "Pagination cursor returned by a previous call" }
      },
      additionalProperties: false
    },
    async handler(params) {
      const limit = validateLimit(params.limit);
      const accountId = await resolveAccountId(client, config, params.account_id);
      const currency = await getAccountCurrency(client, accountId);
      const effectiveStatus = statusParam(params.status);
      const query = withOptional(
        withOptional({ fields: FIELDS, limit }, "after", params.after),
        "effective_status",
        effectiveStatus
      );

      const response = await client.fetch<PageEnvelope<Record<string, unknown>>>({
        path: `${accountId}/campaigns`,
        params: query
      });

      const data = (response.data ?? []).map((campaign) => shapeCampaign(campaign, currency));
      const cursor = nextCursor(response);
      return cursor ? { data, next_cursor: cursor } : { data };
    }
  };
}

export function shapeCampaign(raw: Record<string, unknown>, currency: string): Campaign {
  const dailyBudget = convertBudget(raw.daily_budget, currency);
  const lifetimeBudget = convertBudget(raw.lifetime_budget, currency);
  return {
    id: String(raw.id),
    name: String(raw.name ?? ""),
    status: String(raw.status ?? ""),
    objective: String(raw.objective ?? ""),
    objective_legacy_or_odax: classifyObjective(String(raw.objective ?? "")),
    daily_budget: dailyBudget,
    lifetime_budget: lifetimeBudget,
    budget_remaining: convertBudget(raw.budget_remaining, currency),
    bid_strategy: raw.bid_strategy === undefined || raw.bid_strategy === null ? null : String(raw.bid_strategy),
    is_cbo: (dailyBudget ?? 0) > 0 || (lifetimeBudget ?? 0) > 0,
    currency,
    start_time: raw.start_time === undefined || raw.start_time === null ? null : String(raw.start_time),
    stop_time: raw.stop_time === undefined || raw.stop_time === null ? null : String(raw.stop_time)
  };
}

export function requireCampaignId(campaignId: string | undefined): string {
  if (!campaignId) {
    throw new ValidationError({ param: "campaign_id", message: "campaign_id is required" });
  }
  return campaignId;
}
