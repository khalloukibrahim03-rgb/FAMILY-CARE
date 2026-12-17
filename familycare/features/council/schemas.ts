// Family Council: validation schemas.
import { z } from "zod";

export const REACTIONS = ["like", "love", "celebrate"] as const;
export type ReactionKind = (typeof REACTIONS)[number];

export const MEDIA_KINDS = ["image", "video", "audio"] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];

export const POST_TYPES = ["post", "announcement", "memory", "birthday"] as const;
export type PostType = (typeof POST_TYPES)[number];

export const postContentSchema = z
  .string()
  .max(4000, "council.error.contentTooLong");

export const commentSchema = z
  .string()
  .trim()
  .min(1, "auth.error.required")
  .max(1000, "council.error.commentTooLong");

export const reactionKindSchema = z.enum(REACTIONS);

export const checkinNoteSchema = z.string().max(500, "care.error.noteTooLong");

export const CARE_REQUEST_TYPES = [
  "call",
  "medication",
  "transportation",
  "shopping",
  "visit",
  "general",
  "custom",
] as const;
export type CareRequestType = (typeof CARE_REQUEST_TYPES)[number];

export const careRequestSchema = z.object({
  requestType: z.enum(CARE_REQUEST_TYPES),
  details: z.string().trim().max(1000, "care.error.detailsTooLong"),
});
