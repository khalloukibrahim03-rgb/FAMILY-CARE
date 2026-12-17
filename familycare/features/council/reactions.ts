// Reaction helpers — pure logic, kept out of the supabase client module so
// tests don't drag the client chain in.
import { REACTIONS, type ReactionKind } from "./schemas";

export type ReactionCounts = Record<(typeof REACTIONS)[number], number>;

export function emptyReactionCounts(): ReactionCounts {
  return { like: 0, love: 0, celebrate: 0 };
}

export function computeReactions(
  rows: { reaction: string; user_id: string }[],
  myUserId: string,
): { reactions: ReactionCounts; myReactions: ReactionKind[] } {
  const reactions = emptyReactionCounts();
  const myReactions = new Set<ReactionKind>();
  for (const row of rows) {
    if ((REACTIONS as readonly string[]).includes(row.reaction)) {
      reactions[row.reaction as ReactionKind] += 1;
      if (row.user_id === myUserId) myReactions.add(row.reaction as ReactionKind);
    }
  }
  return { reactions, myReactions: [...myReactions] };
}

// Storage bucket allowlist (migration 0013) → file extensions.
const MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "audio/m4a": "m4a",
  "audio/webm": "webm",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
};

export function mimeToExt(mimeType: string, fileName?: string | null): string {
  const known = MIME_EXT[mimeType.toLowerCase()];
  if (known) return known;
  const fromName = fileName?.match(/\.([a-z0-9]{2,5})$/i)?.[1]?.toLowerCase();
  return fromName ?? "bin";
}

export function mediaObjectPath(familyId: string, postId: string, ext: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${familyId}/${postId}/${Date.now()}-${rand}.${ext}`;
}
