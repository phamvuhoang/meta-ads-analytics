import { describe, expect, it, vi } from "vitest";
import { ValidationError } from "../../src/errors.js";
import { createListAdsTool } from "../../src/tools/listAds.js";

describe("list_ads", () => {
  it("requires adset_id or campaign_id", async () => {
    const client = { fetch: vi.fn() };
    await expect(createListAdsTool(client as any).handler({})).rejects.toBeInstanceOf(ValidationError);
  });

  it("uses adset path and shapes ads", async () => {
    const client = {
      fetch: vi.fn().mockResolvedValue({
        data: [
          {
            id: "ad1",
            name: "Ad",
            status: "ACTIVE",
            effective_status: "ACTIVE",
            creative: { id: "cr1" },
            preview_shareable_link: "https://fb.me/p/1"
          }
        ]
      })
    };
    const result = await createListAdsTool(client as any).handler({ adset_id: "as1" });
    expect(client.fetch).toHaveBeenCalledWith(expect.objectContaining({ path: "as1/ads" }));
    expect(result.data[0]).toEqual({
      id: "ad1",
      name: "Ad",
      status: "ACTIVE",
      effective_status: "ACTIVE",
      creative_id: "cr1",
      preview_shareable_link: "https://fb.me/p/1"
    });
  });
});

