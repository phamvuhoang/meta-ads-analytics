import type { GraphClient } from "../graph.js";
import { ValidationError } from "../errors.js";
import type { ToolDefinition } from "../types.js";

export interface AdCreative {
  id: string | null;
  name: string | null;
  title: string | null;
  body: string | null;
  call_to_action: string | null;
  image_url: string | null;
  video_url: string | null;
  thumbnail_url: string | null;
  link_url: string | null;
  preview_shareable_link: string | null;
  object_story_spec: unknown;
}

const CREATIVE_FIELDS =
  "id,name,title,body,image_url,video_id,thumbnail_url,call_to_action_type,object_story_spec";

export function createGetAdCreativeTool(
  client: GraphClient
): ToolDefinition<{ ad_id?: string }, AdCreative> {
  return {
    name: "get_ad_creative",
    description:
      "Fetch the creative assigned to an ad, including copy, CTA, media URLs, destination link, and preview link.",
    inputSchema: {
      type: "object",
      properties: {
        ad_id: { type: "string" }
      },
      required: ["ad_id"],
      additionalProperties: false
    },
    async handler(params) {
      if (!params.ad_id) {
        throw new ValidationError({ param: "ad_id", message: "ad_id is required" });
      }
      const response = await client.fetch<{ creative?: Record<string, unknown>; preview_shareable_link?: string }>({
        path: params.ad_id,
        params: { fields: `creative{${CREATIVE_FIELDS}},preview_shareable_link` }
      });
      return shapeCreative(response.creative, response.preview_shareable_link);
    }
  };
}

export function shapeCreative(
  creative: Record<string, unknown> | undefined,
  previewShareableLink?: string
): AdCreative {
  const story = creative?.object_story_spec as Record<string, unknown> | undefined;
  return {
    id: stringOrNull(creative?.id),
    name: stringOrNull(creative?.name),
    title: stringOrNull(creative?.title),
    body: stringOrNull(creative?.body),
    call_to_action: stringOrNull(creative?.call_to_action_type),
    image_url: stringOrNull(creative?.image_url),
    video_url: creative?.video_id ? `https://www.facebook.com/watch/?v=${String(creative.video_id)}` : null,
    thumbnail_url: stringOrNull(creative?.thumbnail_url),
    link_url: extractLink(story),
    preview_shareable_link: stringOrNull(previewShareableLink),
    object_story_spec: story ?? null
  };
}

function extractLink(story: Record<string, unknown> | undefined): string | null {
  if (!story) return null;
  const linkData = story.link_data as Record<string, unknown> | undefined;
  const videoData = story.video_data as Record<string, unknown> | undefined;
  const templateData = story.template_data as Record<string, unknown> | undefined;
  const cta = videoData?.call_to_action as Record<string, unknown> | undefined;
  const ctaValue = cta?.value as Record<string, unknown> | undefined;
  return (
    stringOrNull(linkData?.link) ??
    stringOrNull(templateData?.link) ??
    stringOrNull(ctaValue?.link)
  );
}

function stringOrNull(value: unknown): string | null {
  return value === undefined || value === null || value === "" ? null : String(value);
}

