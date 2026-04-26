import type { GraphClient } from "../graph.js";
import { ValidationError } from "../errors.js";
import type { PageEnvelope, ToolDefinition } from "../types.js";
import { resolveAccountId, ToolConfig } from "./common.js";

const HARD_CAP_PER_LEVEL = 500;
const MAX_RESULTS = 20;
const PAGE_SIZE = 100;

export const SEARCH_LEVELS = ["campaign", "adset", "ad", "all"] as const;
type SearchLevel = (typeof SEARCH_LEVELS)[number];
type EntityLevel = Exclude<SearchLevel, "all">;

const LEVEL_PATHS: Record<EntityLevel, string> = {
  campaign: "campaigns",
  adset: "adsets",
  ad: "ads"
};

const SCANNED_KEYS: Record<EntityLevel, "campaigns" | "adsets" | "ads"> = {
  campaign: "campaigns",
  adset: "adsets",
  ad: "ads"
};

export interface SearchParams {
  account_id?: string;
  query?: string;
  level?: SearchLevel;
}

export interface SearchHit {
  id: string;
  name: string;
  level: EntityLevel;
  status: string;
}

export interface SearchResult {
  results: SearchHit[];
  scanned: { campaigns: number; adsets: number; ads: number };
  truncated: boolean;
}

export function createSearchTool(
  client: GraphClient,
  config: ToolConfig
): ToolDefinition<SearchParams, SearchResult> {
  return {
    name: "search",
    description:
      "Case-insensitive substring search across campaigns, ad sets, and ads. Scans up to 500 entities per level and returns up to 20 matches.",
    inputSchema: {
      type: "object",
      properties: {
        account_id: { type: "string" },
        query: { type: "string", minLength: 1 },
        level: { type: "string", enum: SEARCH_LEVELS, default: "all" }
      },
      required: ["query"],
      additionalProperties: false
    },
    async handler(params) {
      if (!params.query?.trim()) {
        throw new ValidationError({ param: "query", message: "query is required" });
      }
      const requestedLevel = params.level ?? "all";
      if (!SEARCH_LEVELS.includes(requestedLevel)) {
        throw new ValidationError({
          param: "level",
          message: `level must be one of: ${SEARCH_LEVELS.join(", ")}`,
          valid_values: SEARCH_LEVELS
        });
      }

      const accountId = await resolveAccountId(client, config, params.account_id);
      const levels: EntityLevel[] =
        requestedLevel === "all" ? ["campaign", "adset", "ad"] : [requestedLevel];
      const needle = params.query.toLowerCase();
      const scanned = { campaigns: 0, adsets: 0, ads: 0 };
      const results: SearchHit[] = [];
      let truncated = false;

      for (const level of levels) {
        const scan = await scanLevel(client, accountId, level, needle, results);
        scanned[SCANNED_KEYS[level]] = scan.scanned;
        truncated = truncated || scan.truncated;
      }

      return { results: results.slice(0, MAX_RESULTS), scanned, truncated };
    }
  };
}

async function scanLevel(
  client: GraphClient,
  accountId: string,
  level: EntityLevel,
  needle: string,
  results: SearchHit[]
): Promise<{ scanned: number; truncated: boolean }> {
  let after: string | undefined;
  let scanned = 0;
  let truncated = false;

  while (scanned < HARD_CAP_PER_LEVEL) {
    const response = await client.fetch<PageEnvelope<Record<string, unknown>>>({
      path: `${accountId}/${LEVEL_PATHS[level]}`,
      params: {
        fields: "id,name,status",
        limit: Math.min(PAGE_SIZE, HARD_CAP_PER_LEVEL - scanned),
        ...(after ? { after } : {})
      },
      cacheKeyOverride: `search:${accountId}:${level}:${after ?? "first"}`
    });

    const page = response.data ?? [];
    for (const entity of page) {
      if (scanned >= HARD_CAP_PER_LEVEL) {
        truncated = true;
        break;
      }
      scanned++;
      const name = String(entity.name ?? "");
      if (results.length < MAX_RESULTS && name.toLowerCase().includes(needle)) {
        results.push({
          id: String(entity.id),
          name,
          level,
          status: String(entity.status ?? "")
        });
      }
    }

    after = response.paging?.cursors?.after;
    if (!after) break;
    if (scanned >= HARD_CAP_PER_LEVEL) {
      truncated = true;
      break;
    }
  }

  return { scanned, truncated };
}

