import { describe, expect, it, vi } from "vitest";
import { ValidationError } from "../../src/errors.js";
import { createGetAdCreativeTool } from "../../src/tools/getAdCreative.js";

describe("get_ad_creative", () => {
  it("requires ad_id", async () => {
    await expect(createGetAdCreativeTool({ fetch: vi.fn() } as any).handler({})).rejects.toBeInstanceOf(ValidationError);
  });

  it("passes through creative fields and extracts links", async () => {
    const client = {
      fetch: vi.fn().mockResolvedValue({
        preview_shareable_link: "https://fb.me/p/42",
        creative: {
          id: "cr1",
          name: "Hero",
          title: "Sale",
          body: "Up to 50% off",
          image_url: "https://cdn/image.jpg",
          video_id: "vid_1",
          thumbnail_url: "https://cdn/thumb.jpg",
          call_to_action_type: "SHOP_NOW",
          object_story_spec: { link_data: { link: "https://example.com" } }
        }
      })
    };
    const result = await createGetAdCreativeTool(client as any).handler({ ad_id: "ad1" });
    expect(result.id).toBe("cr1");
    expect(result.video_url).toContain("vid_1");
    expect(result.call_to_action).toBe("SHOP_NOW");
    expect(result.link_url).toBe("https://example.com");
    expect(result.preview_shareable_link).toBe("https://fb.me/p/42");
  });
});

