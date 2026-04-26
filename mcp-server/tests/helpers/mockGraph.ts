import { vi } from "vitest";

export interface MockCall {
  url: string;
  init?: RequestInit;
}

export interface MockResponseSpec {
  status?: number;
  headers?: Record<string, string>;
  body: unknown;
}

export function installFetchMock(
  responses:
    | MockResponseSpec[]
    | ((call: MockCall, index: number) => MockResponseSpec | Promise<MockResponseSpec>)
): { calls: MockCall[]; restore: () => void } {
  const calls: MockCall[] = [];
  let index = 0;
  const mock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    calls.push({ url, init });
    const responseSpec =
      typeof responses === "function"
        ? await responses({ url, init }, index++)
        : responses[index++] ?? responses[responses.length - 1];
    const body =
      typeof responseSpec.body === "string"
        ? responseSpec.body
        : JSON.stringify(responseSpec.body);
    return new Response(body, {
      status: responseSpec.status ?? 200,
      headers: new Headers(responseSpec.headers ?? { "content-type": "application/json" })
    });
  });
  vi.stubGlobal("fetch", mock);
  return { calls, restore: () => vi.unstubAllGlobals() };
}

