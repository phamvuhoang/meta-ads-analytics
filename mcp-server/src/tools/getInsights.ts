import type { GraphClient } from "../graph.js";
import { ValidationError } from "../errors.js";
import { shapeInsightRow } from "../shaping.js";
import type { ToolDefinition } from "../types.js";

export const LEVELS = ["account", "campaign", "adset", "ad"] as const;
export type InsightsLevel = (typeof LEVELS)[number];

export const DATE_PRESETS = [
  "today",
  "yesterday",
  "last_3d",
  "last_7d",
  "last_14d",
  "last_28d",
  "last_30d",
  "last_90d",
  "this_week_mon_today",
  "this_week_sun_today",
  "last_week_mon_sun",
  "last_week_sun_sat",
  "this_month",
  "last_month",
  "this_quarter",
  "last_quarter",
  "this_year",
  "last_year",
  "lifetime",
  "maximum",
  "data_maximum"
] as const;

export type DatePreset = (typeof DATE_PRESETS)[number];

export interface GetInsightsParams {
  entity_id?: string;
  level?: InsightsLevel;
  date_preset?: string;
  since?: string;
  until?: string;
  metrics?: string[];
}

export const DEFAULT_INSIGHTS_FIELDS = [
  "spend",
  "impressions",
  "reach",
  "frequency",
  "clicks",
  "ctr",
  "cpc",
  "cpm",
  "cpp",
  "unique_clicks",
  "unique_ctr",
  "actions",
  "action_values",
  "purchase_roas",
  "website_purchase_roas",
  "mobile_app_purchase_roas",
  "video_p25_watched_actions",
  "video_p50_watched_actions",
  "video_p75_watched_actions",
  "video_p95_watched_actions",
  "video_avg_time_watched_actions",
  "account_currency",
  "date_start",
  "date_stop"
] as const;

export function createGetInsightsTool(
  client: GraphClient
): ToolDefinition<GetInsightsParams, Record<string, unknown>> {
  return {
    name: "get_insights",
    description:
      "Get Meta Ads insights for an account, campaign, ad set, or ad. Returns scalar metrics, raw action arrays, flattened convenience metrics, currency, dates, and attribution note.",
    inputSchema: {
      type: "object",
      properties: {
        entity_id: { type: "string" },
        level: { type: "string", enum: LEVELS },
        date_preset: { type: "string", enum: DATE_PRESETS },
        since: { type: "string", description: "YYYY-MM-DD" },
        until: { type: "string", description: "YYYY-MM-DD" },
        metrics: { type: "array", items: { type: "string" } }
      },
      required: ["entity_id", "level"],
      additionalProperties: false
    },
    async handler(params) {
      validateInsightsParams(params);
      const response = await client.fetch<{ data?: Record<string, unknown>[] }>({
        path: `${params.entity_id}/insights`,
        params: buildInsightsParams(params)
      });
      const row = response.data?.[0] ?? {};
      return {
        entity_id: params.entity_id,
        level: params.level,
        ...shapeInsightRow(row)
      };
    }
  };
}

export function validateInsightsParams<T extends GetInsightsParams>(
  params: T
): asserts params is T & { entity_id: string; level: InsightsLevel } {
  if (!params.entity_id) {
    throw new ValidationError({ param: "entity_id", message: "entity_id is required" });
  }
  if (!params.level || !LEVELS.includes(params.level)) {
    throw new ValidationError({
      param: "level",
      message: `level must be one of: ${LEVELS.join(", ")}`,
      valid_values: LEVELS
    });
  }
  if (params.date_preset && !DATE_PRESETS.includes(params.date_preset as DatePreset)) {
    throw new ValidationError({
      param: "date_preset",
      message: `date_preset must be one of: ${DATE_PRESETS.join(", ")}`,
      valid_values: DATE_PRESETS
    });
  }
  if (params.date_preset && (params.since || params.until)) {
    throw new ValidationError({
      param: "date_preset",
      message: "Use either date_preset or both since/until, not both"
    });
  }
  if ((params.since && !params.until) || (!params.since && params.until)) {
    throw new ValidationError({
      param: params.since ? "until" : "since",
      message: "Both since and until are required when using a custom date range"
    });
  }
  if (params.since && params.until && params.since > params.until) {
    throw new ValidationError({
      param: "since",
      message: "since must be earlier than or equal to until"
    });
  }
}

export function buildInsightsParams(params: GetInsightsParams): Record<string, unknown> {
  const fields = unique([...(params.metrics ?? DEFAULT_INSIGHTS_FIELDS), "account_currency", "date_start", "date_stop"]);
  const query: Record<string, unknown> = {
    level: params.level,
    fields: fields.join(",")
  };
  if (params.date_preset) {
    query.date_preset = params.date_preset;
  } else if (params.since && params.until) {
    query.time_range = JSON.stringify({ since: params.since, until: params.until });
  } else {
    query.date_preset = "last_7d";
  }
  return query;
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values)];
}
