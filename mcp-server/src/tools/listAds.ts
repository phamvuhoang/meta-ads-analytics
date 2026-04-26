import type { GraphClient } from "../graph.js";
import { ValidationError } from "../errors.js";
import type { PageEnvelope, StatusFilter, ToolDefinition } from "../types.js";
import { nextCursor, statusParam, validateLimit, withOptional } from "./common.js";

export interface ListAdsParams {
  adset_id?: string;
  campaign_id?: string;
  status?: StatusFilter;
  limit?: number;
  after?: string;
}

export interface Ad {
  id: string;
  name: string;
  status: string;
  creative_id: string | null;
  preview_shareable_link: string | null;
  effective_status: string | null;
}

const FIELDS = "id,name,status,creative{id},preview_shareable_link,effective_status";

export function createListAdsTool(
  client: GraphClient
): ToolDefinition<ListAdsParams, { data: Ad[]; next_cursor?: string }> {
  return {
    name: "list_ads",
    description: "List ads inside an ad set or campaign. Provide one of adset_id or campaign_id.",
    inputSchema: {
      type: "object",
      properties: {
        adset_id: { type: "string" },
        campaign_id: { type: "string" },
        status: { type: "string", enum: ["ACTIVE", "PAUSED", "ALL"], default: "ALL" },
        limit: { type: "number", minimum: 1, maximum: 100, default: 25 },
        after: { type: "string" }
      },
      additionalProperties: false
    },
    async handler(params) {
      if (!params.adset_id && !params.campaign_id) {
        throw new ValidationError({
          param: "adset_id|campaign_id",
          message: "Either adset_id or campaign_id is required"
        });
      }
      const parentId = params.adset_id ?? params.campaign_id!;
      const query = withOptional(
        withOptional({ fields: FIELDS, limit: validateLimit(params.limit) }, "after", params.after),
        "effective_status",
        statusParam(params.status)
      );
      const response = await client.fetch<PageEnvelope<Record<string, unknown>>>({
        path: `${parentId}/ads`,
        params: query
      });
      const data = (response.data ?? []).map(shapeAd);
      const cursor = nextCursor(response);
      return cursor ? { data, next_cursor: cursor } : { data };
    }
  };
}

export function shapeAd(raw: Record<string, unknown>): Ad {
  const creative = raw.creative as Record<string, unknown> | undefined;
  return {
    id: String(raw.id),
    name: String(raw.name ?? ""),
    status: String(raw.status ?? ""),
    creative_id: creative?.id === undefined || creative.id === null ? null : String(creative.id),
    preview_shareable_link:
      raw.preview_shareable_link === undefined || raw.preview_shareable_link === null
        ? null
        : String(raw.preview_shareable_link),
    effective_status:
      raw.effective_status === undefined || raw.effective_status === null
        ? null
        : String(raw.effective_status)
  };
}

