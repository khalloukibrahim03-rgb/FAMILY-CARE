// Server error → i18n key mapping for the Family Council (posts, media,
// comments). Never leak raw messages to the UI.
import type { StringKey } from "@/shared/i18n";

export function mapCouncilError(error: unknown): StringKey {
  const message = (error as { message?: string } | null)?.message ?? "";
  if (/family_posts_content_check/i.test(message)) return "council.error.contentTooLong";
  if (/post_comments_content_check/i.test(message)) return "council.error.commentTooLong";
  if (/post_media_limit_exceeded/i.test(message)) return "council.error.mediaLimit";
  if (/post_media_duration_limit_exceeded/i.test(message)) return "council.error.mediaDuration";
  if (/post_media_size_limit_exceeded/i.test(message)) return "council.error.mediaSize";
  if (/post_media_mime_type_invalid/i.test(message)) return "council.error.mediaFormat";
  if (/mime|allowed|unsupported|too large|payload|file size|row-level security policy.*objects/i.test(message)) {
    return "council.error.media";
  }
  return "common.error";
}
