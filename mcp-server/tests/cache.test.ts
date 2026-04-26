import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LRUCache, cacheKey } from "../src/cache.js";

describe("cacheKey", () => {
  it("is order-independent for object keys", () => {
    expect(cacheKey("x", { a: 1, b: 2 })).toBe(cacheKey("x", { b: 2, a: 1 }));
  });

  it("varies by tool name", () => {
    expect(cacheKey("a", { id: 1 })).not.toBe(cacheKey("b", { id: 1 }));
  });
});

describe("LRUCache", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("gets, expires, and evicts least-recently-used entries", () => {
    const cache = new LRUCache<string>({ ttlSeconds: 5, maxEntries: 2 });
    cache.set("a", "1");
    cache.set("b", "2");
    expect(cache.get("a")).toBe("1");
    cache.set("c", "3");
    expect(cache.get("b")).toBeUndefined();
    vi.advanceTimersByTime(5001);
    expect(cache.get("a")).toBeUndefined();
  });

  it("disabled cache always misses", () => {
    const cache = new LRUCache<string>({ ttlSeconds: 0, maxEntries: 2 });
    cache.set("a", "1");
    expect(cache.get("a")).toBeUndefined();
  });

  it("deduplicates concurrent identical computations", async () => {
    vi.useRealTimers();
    const cache = new LRUCache<number>({ ttlSeconds: 300, maxEntries: 10 });
    let calls = 0;
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        cache.getOrCompute("k", async () => {
          calls++;
          await new Promise((resolve) => setTimeout(resolve, 10));
          return 42;
        })
      )
    );
    expect(results).toEqual([42, 42, 42, 42, 42]);
    expect(calls).toBe(1);
  });
});

