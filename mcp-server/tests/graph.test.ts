import { afterEach, describe, expect, it, vi } from "vitest";
import { buildUrl, createGraphClient } from "../src/graph.js";
import { GraphError, InvalidTokenError, NotFoundError } from "../src/errors.js";
import { installFetchMock } from "./helpers/mockGraph.js";

const config = { token: "TEST_TOKEN", graphVersion: "v23.0", cacheTtlSeconds: 300 };

describe("buildUrl", () => {
  it("builds Graph URLs with version, path, token, and params", () => {
    const url = buildUrl(config, { path: "me", params: { fields: "id,name" } });
    expect(url).toContain("https://graph.facebook.com/v23.0/me");
    expect(url).toContain("access_token=TEST_TOKEN");
    expect(url).toContain("fields=id%2Cname");
  });
});

describe("createGraphClient", () => {
  let mock: ReturnType<typeof installFetchMock> | undefined;
  afterEach(() => mock?.restore());

  it("returns parsed JSON and caches identical GETs", async () => {
    mock = installFetchMock([{ body: { id: "1" } }, { body: { id: "2" } }]);
    const client = createGraphClient(config);
    await expect(client.fetch({ path: "me" })).resolves.toEqual({ id: "1" });
    await expect(client.fetch({ path: "me" })).resolves.toEqual({ id: "1" });
    expect(mock.calls).toHaveLength(1);
  });

  it("can bypass cache", async () => {
    mock = installFetchMock([{ body: { id: "1" } }, { body: { id: "2" } }]);
    const client = createGraphClient(config);
    await client.fetch({ path: "me", cacheable: false });
    await client.fetch({ path: "me", cacheable: false });
    expect(mock.calls).toHaveLength(2);
  });

  it("maps Graph token errors", async () => {
    mock = installFetchMock([
      { status: 401, body: { error: { code: 190, message: "Invalid OAuth access token" } } }
    ]);
    const client = createGraphClient(config);
    await expect(client.fetch({ path: "me", cacheable: false })).rejects.toBeInstanceOf(InvalidTokenError);
  });

  it("uses the entity id, not trailing path, in NotFoundError messages", async () => {
    mock = installFetchMock([
      {
        status: 400,
        body: { error: { code: 100, error_subcode: 33, message: "Unknown object" } }
      }
    ]);
    const client = createGraphClient(config);
    const error = await client.fetch({ path: "camp_1/insights", cacheable: false }).catch((err) => err);
    expect(error).toBeInstanceOf(NotFoundError);
    expect(error.message).toContain("`camp_1`");
    expect(error.message).not.toContain("camp_1/insights");
  });

  it("includes HTTP status on empty-body Graph failures", async () => {
    mock = installFetchMock([{ status: 500, body: "not-json" }]);
    const client = createGraphClient(config);
    const error = await client.fetch({ path: "me", cacheable: false }).catch((err) => err);
    expect(error).toBeInstanceOf(GraphError);
    expect(error.message).toContain("http=500");
  });

  it("deduplicates concurrent identical requests", async () => {
    let calls = 0;
    mock = installFetchMock(async () => {
      calls++;
      await new Promise((resolve) => setTimeout(resolve, 10));
      return { body: { calls } };
    });
    const client = createGraphClient(config);
    const results = await Promise.all([
      client.fetch<Record<string, number>>({ path: "me" }),
      client.fetch<Record<string, number>>({ path: "me" }),
      client.fetch<Record<string, number>>({ path: "me" })
    ]);
    expect(results.map((item) => item.calls)).toEqual([1, 1, 1]);
    expect(calls).toBe(1);
  });

  it("429 retry sleep is isolated to the throttled call", async () => {
    let throttledCalls = 0;
    mock = installFetchMock((call) => {
      const pathname = new URL(call.url).pathname;
      if (pathname.endsWith("/throttled")) {
        throttledCalls++;
        if (throttledCalls === 1) {
          return { status: 429, body: { error: { code: 4, message: "Too many calls" } } };
        }
        return { body: { ok: "throttled" } };
      }
      if (pathname.endsWith("/normal")) return { body: { ok: "normal" } };
      return { body: {} };
    });

    let releaseRetrySleep: (() => void) | undefined;
    let markSleepStarted: (() => void) | undefined;
    const sleepStarted = new Promise<void>((resolve) => {
      markSleepStarted = resolve;
    });
    const retrySleep = vi.fn(async () => {
      markSleepStarted?.();
      await new Promise<void>((resolve) => {
        releaseRetrySleep = resolve;
      });
    });
    const rateLimit = {
      beforeRequest: vi.fn().mockResolvedValue(undefined),
      afterResponse: vi.fn(),
      computeRetryDelayMs: vi.fn((attempt: number) => (attempt === 1 ? 1000 : null)),
      maxRetries: 3
    };
    const client = createGraphClient(config, { rateLimit, sleep: retrySleep });

    const throttled = client.fetch<{ ok: string }>({ path: "throttled", cacheable: false });
    await sleepStarted;

    await expect(client.fetch<{ ok: string }>({ path: "normal", cacheable: false })).resolves.toEqual({
      ok: "normal"
    });
    expect(retrySleep).toHaveBeenCalledWith(1000);

    releaseRetrySleep?.();
    await expect(throttled).resolves.toEqual({ ok: "throttled" });
  });
});
