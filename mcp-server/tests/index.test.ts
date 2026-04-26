import { describe, expect, it, vi } from "vitest";
import { buildServer, createTools } from "../src/index.js";

const config = { token: "t", graphVersion: "v23.0", cacheTtlSeconds: 0 };
const graph = { fetch: vi.fn().mockResolvedValue({ data: [] }) };

describe("server wire-up", () => {
  it("creates 8 tools", () => {
    expect(createTools(config, graph as any).map((tool) => tool.name).sort()).toEqual([
      "get_ad_creative",
      "get_insights",
      "get_insights_breakdown",
      "list_ad_accounts",
      "list_ads",
      "list_adsets",
      "list_campaigns",
      "search"
    ]);
  });

  it("stores tool and prompt names for smoke tests", () => {
    const { server } = buildServer({ config, graph: graph as any });
    expect((server as any).__toolNames).toHaveLength(8);
    expect((server as any).__promptNames.sort()).toEqual([
      "ab-comparison",
      "budget-pacing",
      "campaign-autopsy",
      "daily-summary",
      "weekly-report"
    ]);
  });
});

