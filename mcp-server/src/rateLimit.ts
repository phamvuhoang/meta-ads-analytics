const PRE_DELAY_THRESHOLD_PERCENT = 80;
const PRE_DELAY_MS = 500;
const RETRY_DELAYS_MS = [1000, 3000, 9000];
const JITTER_RATIO = 0.2;

interface BucEntry {
  call_count?: number;
  total_cputime?: number;
  total_time?: number;
}

export function parseBucHeader(headerValue: string | null | undefined): number {
  if (!headerValue) return 0;
  try {
    const parsed = JSON.parse(headerValue) as Record<string, BucEntry[]>;
    let max = 0;
    for (const entries of Object.values(parsed)) {
      if (!Array.isArray(entries)) continue;
      for (const entry of entries) {
        max = Math.max(
          max,
          Number(entry.call_count ?? 0),
          Number(entry.total_cputime ?? 0),
          Number(entry.total_time ?? 0)
        );
      }
    }
    return Number.isFinite(max) ? max : 0;
  } catch {
    return 0;
  }
}

export class RateLimitCoordinator {
  private maxUtilization = 0;

  afterResponse(headers: Headers): void {
    const value =
      headers.get("x-business-use-case-usage") ??
      headers.get("X-Business-Use-Case-Usage");
    const parsed = parseBucHeader(value);
    this.maxUtilization = parsed;
    if (parsed > PRE_DELAY_THRESHOLD_PERCENT) {
      console.error(
        `[meta-ads-analytics] Meta BUC utilization ${parsed}% exceeds ${PRE_DELAY_THRESHOLD_PERCENT}%; adding pre-delay.`
      );
    }
  }

  async beforeRequest(): Promise<void> {
    if (this.maxUtilization > PRE_DELAY_THRESHOLD_PERCENT) {
      await sleep(PRE_DELAY_MS);
    }
  }

  computeRetryDelayMs(attempt: number): number | null {
    if (attempt < 1 || attempt > RETRY_DELAYS_MS.length) return null;
    const base = RETRY_DELAYS_MS[attempt - 1];
    const jitter = base * JITTER_RATIO;
    return Math.floor(base - jitter + Math.random() * jitter * 2);
  }

  get maxRetries(): number {
    return RETRY_DELAYS_MS.length;
  }
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

