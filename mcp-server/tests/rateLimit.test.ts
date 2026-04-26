import { afterEach, describe, expect, it, vi } from "vitest";
import { RateLimitCoordinator, parseBucHeader } from "../src/rateLimit.js";

describe("parseBucHeader", () => {
  it("returns the max utilization across BUC entries", () => {
    expect(
      parseBucHeader(
        JSON.stringify({
          act_1: [{ type: "ads_insights", call_count: 10, total_cputime: 85, total_time: 42 }]
        })
      )
    ).toBe(85);
  });

  it("returns 0 for missing or malformed values", () => {
    expect(parseBucHeader(null)).toBe(0);
    expect(parseBucHeader("not-json")).toBe(0);
  });
});

describe("RateLimitCoordinator", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("computes retry delays for attempts 1..3 only", () => {
    const coordinator = new RateLimitCoordinator();
    const d1 = coordinator.computeRetryDelayMs(1);
    const d2 = coordinator.computeRetryDelayMs(2);
    const d3 = coordinator.computeRetryDelayMs(3);
    expect(d1).toBeGreaterThanOrEqual(800);
    expect(d1).toBeLessThanOrEqual(1200);
    expect(d2).toBeGreaterThanOrEqual(2400);
    expect(d2).toBeLessThanOrEqual(3600);
    expect(d3).toBeGreaterThanOrEqual(7200);
    expect(d3).toBeLessThanOrEqual(10800);
    expect(coordinator.computeRetryDelayMs(4)).toBeNull();
  });

  it("afterResponse high BUC makes concurrent beforeRequest calls observe the shared pre-delay", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const coordinator = new RateLimitCoordinator();
    coordinator.afterResponse(
      new Headers({
        "X-Business-Use-Case-Usage": JSON.stringify({
          act_1: [{ type: "ads_insights", call_count: 85, total_cputime: 10, total_time: 10 }]
        })
      })
    );

    const startedAt = Date.now();
    await Promise.all([
      coordinator.beforeRequest(),
      coordinator.beforeRequest(),
      coordinator.beforeRequest()
    ]);
    const elapsed = Date.now() - startedAt;

    expect(elapsed).toBeGreaterThanOrEqual(450);
    expect(elapsed).toBeLessThan(900);
  });
});
