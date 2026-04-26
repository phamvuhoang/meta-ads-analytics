#!/usr/bin/env node
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  GetPromptRequestSchema,
  ListPromptsRequestSchema,
  ListToolsRequestSchema
} from "@modelcontextprotocol/sdk/types.js";
import { loadConfig, type Config } from "./config.js";
import { createGraphClient, type GraphClient } from "./graph.js";
import { serializeToolError } from "./errors.js";
import type { ToolDefinition } from "./types.js";
import { PROMPTS, findPrompt } from "./prompts/index.js";
import { createGetAdCreativeTool } from "./tools/getAdCreative.js";
import { createGetInsightsTool } from "./tools/getInsights.js";
import { createGetInsightsBreakdownTool } from "./tools/getInsightsBreakdown.js";
import { createListAdAccountsTool } from "./tools/listAdAccounts.js";
import { createListAdsTool } from "./tools/listAds.js";
import { createListAdSetsTool } from "./tools/listAdSets.js";
import { createListCampaignsTool } from "./tools/listCampaigns.js";
import { createSearchTool } from "./tools/search.js";

export const VERSION = "0.1.0";

export interface BuildServerContext {
  config: Config;
  graph: GraphClient;
}

export function createTools(config: Config, graph: GraphClient): ToolDefinition[] {
  return [
    createListAdAccountsTool(graph),
    createListCampaignsTool(graph, { defaultAccountId: config.defaultAccountId }),
    createListAdSetsTool(graph),
    createListAdsTool(graph),
    createGetInsightsTool(graph),
    createGetInsightsBreakdownTool(graph),
    createGetAdCreativeTool(graph),
    createSearchTool(graph, { defaultAccountId: config.defaultAccountId })
  ];
}

export function buildServer(context: BuildServerContext): { server: Server; tools: ToolDefinition[] } {
  const tools = createTools(context.config, context.graph);
  const server = new Server(
    { name: "meta-ads-analytics", version: VERSION },
    { capabilities: { tools: {}, prompts: {} } }
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: tools.map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema
    }))
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const tool = tools.find((candidate) => candidate.name === request.params.name);
    if (!tool) throw new Error(`Unknown tool: ${request.params.name}`);
    try {
      const result = await tool.handler((request.params.arguments ?? {}) as never);
      return {
        content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }]
      };
    } catch (error) {
      return {
        isError: true,
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(serializeToolError(error), null, 2)
          }
        ]
      };
    }
  });

  server.setRequestHandler(ListPromptsRequestSchema, async () => ({
    prompts: PROMPTS.map((prompt) => ({
      name: prompt.name,
      description: prompt.description,
      arguments: prompt.arguments.map((argument) => ({
        name: argument.name,
        description: argument.description,
        required: argument.required
      }))
    }))
  }));

  server.setRequestHandler(GetPromptRequestSchema, async (request) => {
    const prompt = findPrompt(request.params.name);
    if (!prompt) throw new Error(`Unknown prompt: ${request.params.name}`);
    const args = Object.fromEntries(
      Object.entries(request.params.arguments ?? {}).map(([key, value]) => [
        key,
        value === undefined ? undefined : String(value)
      ])
    );
    return {
      description: prompt.description,
      messages: [
        {
          role: "user" as const,
          content: { type: "text" as const, text: prompt.build(args) }
        }
      ]
    };
  });

  (server as unknown as { __toolNames: string[] }).__toolNames = tools.map((tool) => tool.name);
  (server as unknown as { __promptNames: string[] }).__promptNames = PROMPTS.map((prompt) => prompt.name);

  return { server, tools };
}

export async function validateStartup(config: Config, graph: GraphClient): Promise<void> {
  await graph.fetch({
    path: "me",
    params: { fields: "id,name" },
    cacheable: false
  });

  if (config.defaultAccountId) {
    await graph.fetch({
      path: config.defaultAccountId,
      params: { fields: "name,currency" },
      cacheable: false
    });
  }
}

async function main(): Promise<void> {
  const config = loadConfig();
  const graph = createGraphClient(config);
  await validateStartup(config, graph);
  const { server, tools } = buildServer({ config, graph });
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error(`[meta-ads-analytics] Server started. Tools: ${tools.map((tool) => tool.name).join(", ")}`);
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : "";
const modulePath = fileURLToPath(import.meta.url);
if (invokedPath === modulePath) {
  main().catch((error) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[meta-ads-analytics] startup failed: ${message}`);
    process.exit(1);
  });
}

