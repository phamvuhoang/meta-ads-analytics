import type { Config } from "./config.js";
import { cacheKey, LRUCache } from "./cache.js";
import { mapGraphError, RateLimitError } from "./errors.js";
import { RateLimitCoordinator, sleep } from "./rateLimit.js";

export interface GraphFetchOptions {
  path: string;
  params?: Record<string, unknown>;
  cacheable?: boolean;
  cacheKeyOverride?: string;
  method?: "GET";
}

export interface GraphClient {
  fetch<T>(options: GraphFetchOptions): Promise<T>;
}

export interface GraphRateLimiter {
  beforeRequest(): Promise<void>;
  afterResponse(headers: Headers): void;
  computeRetryDelayMs(attempt: number): number | null;
  readonly maxRetries: number;
}

export interface GraphClientOptions {
  rateLimit?: GraphRateLimiter;
  sleep?: (ms: number) => Promise<void>;
}

const GRAPH_BASE = "https://graph.facebook.com";
const MAX_CACHE_ENTRIES = 100;

export function createGraphClient(config: Config, options: GraphClientOptions = {}): GraphClient {
  const cache = new LRUCache<unknown>({
    ttlSeconds: config.cacheTtlSeconds,
    maxEntries: MAX_CACHE_ENTRIES
  });
  const rateLimit = options.rateLimit ?? new RateLimitCoordinator();
  const sleepForRetry = options.sleep ?? sleep;

  async function execute(options: GraphFetchOptions): Promise<unknown> {
    const url = buildUrl(config, options);
    for (let attempt = 0; attempt <= rateLimit.maxRetries; attempt++) {
      await rateLimit.beforeRequest();
      const response = await fetch(url, { method: options.method ?? "GET" });
      rateLimit.afterResponse(response.headers);

      if (response.ok) {
        return await safeJson(response);
      }

      const body = await safeJson(response);
      const error = mapGraphError(
        typeof body === "object" && body !== null && "error" in body
          ? (body as { error: Record<string, unknown> }).error
          : {},
        response.status,
        entityIdFromPath(options.path)
      );

      if (error instanceof RateLimitError) {
        const delay = rateLimit.computeRetryDelayMs(attempt + 1);
        if (delay === null) throw error;
        await sleepForRetry(delay);
        continue;
      }

      throw error;
    }

    throw new RateLimitError();
  }

  return {
    async fetch<T>(options: GraphFetchOptions): Promise<T> {
      if (options.cacheable === false) return execute(options) as Promise<T>;
      const key =
        options.cacheKeyOverride ??
        cacheKey("graph", {
          path: options.path,
          params: options.params ?? {}
        });
      return cache.getOrCompute(key, () => execute(options)) as Promise<T>;
    }
  };
}

export function entityIdFromPath(path: string): string {
  return path.replace(/^\/+/, "").split("/")[0] || "entity";
}

export function buildUrl(config: Config, options: GraphFetchOptions): string {
  const normalizedPath = options.path.replace(/^\/+/, "");
  const url = new URL(`${GRAPH_BASE}/${config.graphVersion}/${normalizedPath}`);
  url.searchParams.set("access_token", config.token);

  for (const [key, value] of Object.entries(options.params ?? {})) {
    if (value === undefined || value === null) continue;
    url.searchParams.set(key, typeof value === "string" ? value : JSON.stringify(value));
  }

  return url.toString();
}

async function safeJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return {};
  }
}
