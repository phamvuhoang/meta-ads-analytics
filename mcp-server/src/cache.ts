import { createHash } from "node:crypto";

export interface CacheOptions {
  ttlSeconds: number;
  maxEntries: number;
}

interface Entry<T> {
  value: T;
  expiresAt: number;
}

export class LRUCache<T> {
  private readonly map = new Map<string, Entry<T>>();
  private readonly inFlight = new Map<string, Promise<T>>();

  constructor(private readonly options: CacheOptions) {}

  get(key: string): T | undefined {
    if (this.options.ttlSeconds === 0) return undefined;
    const entry = this.map.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= Date.now()) {
      this.map.delete(key);
      return undefined;
    }
    this.map.delete(key);
    this.map.set(key, entry);
    return entry.value;
  }

  set(key: string, value: T): void {
    if (this.options.ttlSeconds === 0) return;
    if (this.map.has(key)) this.map.delete(key);
    while (this.map.size >= this.options.maxEntries) {
      const oldest = this.map.keys().next().value;
      if (oldest === undefined) break;
      this.map.delete(oldest);
    }
    this.map.set(key, {
      value,
      expiresAt: Date.now() + this.options.ttlSeconds * 1000
    });
  }

  async getOrCompute(key: string, compute: () => Promise<T>): Promise<T> {
    const cached = this.get(key);
    if (cached !== undefined) return cached;
    const pending = this.inFlight.get(key);
    if (pending) return pending;

    const promise = (async () => {
      try {
        const value = await compute();
        this.set(key, value);
        return value;
      } finally {
        this.inFlight.delete(key);
      }
    })();

    this.inFlight.set(key, promise);
    return promise;
  }

  clear(): void {
    this.map.clear();
    this.inFlight.clear();
  }

  size(): number {
    return this.map.size;
  }
}

export function cacheKey(toolName: string, params: unknown): string {
  return `${toolName}:${createHash("sha1").update(stableStringify(params)).digest("hex")}`;
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const obj = value as Record<string, unknown>;
  return `{${Object.keys(obj)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableStringify(obj[key])}`)
    .join(",")}}`;
}

