import type { GraphClient } from "../graph.js";
import { ValidationError } from "../errors.js";
import { shapeInsightRow } from "../shaping.js";
import type { ToolDefinition } from "../types.js";
import {
  buildInsightsParams,
  DATE_PRESETS,
  type GetInsightsParams,
  LEVELS,
  validateInsightsParams
} from "./getInsights.js";

export const VALID_BREAKDOWNS = [
  "age",
  "gender",
  "age_gender",
  "country",
  "region",
  "publisher_platform",
  "platform_position",
  "impression_device"
] as const;

export type Breakdown = (typeof VALID_BREAKDOWNS)[number];

const BREAKDOWN_COLUMNS: Record<Breakdown, string[]> = {
  age: ["age"],
  gender: ["gender"],
  age_gender: ["age", "gender"],
  country: ["country"],
  region: ["region"],
  publisher_platform: ["publisher_platform"],
  platform_position: ["platform_position"],
  impression_device: ["impression_device"]
};

export interface GetInsightsBreakdownParams extends GetInsightsParams {
  breakdown?: Breakdown;
}

export function createGetInsightsBreakdownTool(
  client: GraphClient
): ToolDefinition<GetInsightsBreakdownParams, Record<string, unknown>[]> {
  return {
    name: "get_insights_breakdown",
    description:
      "Get Meta Ads insights broken down by age, gender, country, region, placement, platform, or device.",
    inputSchema: {
      type: "object",
      properties: {
        entity_id: { type: "string" },
        level: { type: "string", enum: LEVELS },
        date_preset: { type: "string", enum: DATE_PRESETS },
        since: { type: "string" },
        until: { type: "string" },
        breakdown: { type: "string", enum: VALID_BREAKDOWNS }
      },
      required: ["entity_id", "level", "breakdown"],
      additionalProperties: false
    },
    async handler(params) {
      validateInsightsParams(params);
      if (!params.breakdown || !VALID_BREAKDOWNS.includes(params.breakdown)) {
        throw new ValidationError({
          param: "breakdown",
          message: `breakdown must be one of: ${VALID_BREAKDOWNS.join(", ")}`,
          valid_values: VALID_BREAKDOWNS
        });
      }
      const query = buildInsightsParams(params);
      query.breakdowns = params.breakdown === "age_gender" ? "age,gender" : params.breakdown;
      const response = await client.fetch<{ data?: Record<string, unknown>[] }>({
        path: `${params.entity_id}/insights`,
        params: query
      });
      const columns = BREAKDOWN_COLUMNS[params.breakdown];
      return (response.data ?? []).map((row) => {
        const breakdown_values: Record<string, string> = {};
        for (const column of columns) {
          breakdown_values[column] = String(row[column] ?? "");
        }
        return {
          breakdown_values,
          ...shapeInsightRow(row)
        };
      });
    }
  };
}

