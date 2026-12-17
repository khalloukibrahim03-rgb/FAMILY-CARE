// Family Council (§5): posts, media, comments, reactions.
// All authorization is server-side (RLS + app.can_view_post()).
import { supabase } from "@/services/supabase/client";
import { councilMediaExtension, getCouncilMediaMaxBytes, resolveCouncilMediaMimeType, type CouncilMediaType } from "./media";
import type { MediaKind, PostType, ReactionKind } from "./schemas";
import {
  computeReactions,
  mediaObjectPath,
  type ReactionCounts,
} from "./reactions";

export type FeedMedia = {
  id: string;
  mediaType: MediaKind;
  storagePath: string;
  mimeType: string;
  width: number | null;
  height: number | null;
  durationSeconds: number | null;
  position: number;
};

export type FeedPost = {
  id: string;
  content: string;
  postType: PostType;
  visibility: "family" | "admins";
  createdAt: string;
  author: { userId: string; fullName: string; avatarPath: string | null };
  media: FeedMedia[];
  commentCount: number;
  reactions: ReactionCounts;
  myReactions: ReactionKind[];
};

export type CommentRow = {
  id: string;
  content: string;
  createdAt: string;
  parentCommentId: string | null;
  authorName: string;
};

// Pending media assembled on the composer screen before upload.
export type PendingMedia = {
  uri: string;
  mimeType: string;
  mediaType: MediaKind;
  width?: number | null;
  height?: number | null;
  durationSeconds?: number | null;
  fileName?: string | null;
  fileSize?: number | null;
};

type RawPostRow = {
  id: string;
  content: string;
  post_type: string;
  visibility: string;
  created_at: string;
  author: { id: string; full_name: string; avatar_path: string | null } | null;
  media:
    | {
        id: string;
        media_type: string;
        storage_path: string;
        mime_type: string;
        width: number | null;
        height: number | null;
        duration_seconds: number | null;
        position: number;
      }[]
    | null;
  comment_count: { count: number }[] | null;
  reactions: { reaction: string; user_id: string }[] | null;
};

// TODO: replace raw casts once types are generated from the live project.
function mapFeedPost(row: RawPostRow, myUserId: string): FeedPost {
  const { reactions, myReactions } = computeReactions(
    row.reactions ?? [],
    myUserId,
  );
  return {
    id: row.id,
    content: row.content,
    postType: row.post_type as PostType,
    visibility: row.visibility as "family" | "admins",
    createdAt: row.created_at,
    author: {
      userId: row.author?.id ?? "",
      fullName: row.author?.full_name ?? "",
      avatarPath: row.author?.avatar_path ?? null,
    },
    media: (row.media ?? [])
      .slice()
      .sort((a, b) => a.position - b.position)
      .map((m) => ({
        id: m.id,
        mediaType: m.media_type as MediaKind,
        storagePath: m.storage_path,
        mimeType: m.mime_type,
        width: m.width,
        height: m.height,
        durationSeconds: m.duration_seconds,
        position: m.position,
      })),
    commentCount: row.comment_count?.[0]?.count ?? 0,
    reactions,
    myReactions,
  };
}

export async function fetchFeed(
  familyId: string,
  limit = 20,
  offset = 0,
  myUserId = "",
): Promise<FeedPost[]> {
  const { data, error } = await supabase
    .from("family_posts")
    .select(
      "id, content, post_type, visibility, created_at, " +
        "author:profiles!family_posts_author_id_fkey(id, full_name, avatar_path), " +
        "media:post_media(id, media_type, storage_path, mime_type, width, height, duration_seconds, position), " +
        "comment_count:post_comments(count), " +
        "reactions:post_reactions(reaction, user_id)",
    )
    .eq("family_id", familyId)
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  return ((data ?? []) as unknown as RawPostRow[]).map((row) =>
    mapFeedPost(row, myUserId),
  );
}

export async function createPost(input: {
  familyId: string;
  authorId: string;
  content?: string;
  postType?: PostType;
}): Promise<string> {
  const { data, error } = await supabase
    .from("family_posts")
    .insert({
      family_id: input.familyId,
      author_id: input.authorId,
      content: input.content ?? "",
      post_type: input.postType ?? "post",
    })
    .select("id")
    .single();
  if (error) throw error;
  return data.id;
}

// Storage path convention (0013): {family_id}/{post_id}/{file} inside the
// `family-media` bucket; post_media RLS and migration 0047 validate the family/post path and media metadata before upload.
export async function uploadPostMedia(
  familyId: string,
  postId: string,
  items: PendingMedia[],
): Promise<void> {
  if (items.length > 6) throw new Error("post_media_limit_exceeded");

  for (const [index, item] of items.entries()) {
    const mediaType = item.mediaType as CouncilMediaType;
    const mimeType = resolveCouncilMediaMimeType(mediaType, item.mimeType, item.fileName);
    const extension = mimeType ? councilMediaExtension(mimeType) : null;
    if (!mimeType || !extension) throw new Error("post_media_mime_type_invalid");

    const blob = await (await fetch(item.uri)).blob();
    if (blob.size === 0 || blob.size > getCouncilMediaMaxBytes(mediaType)) {
      throw new Error("post_media_size_limit_exceeded");
    }
    if (item.durationSeconds != null && item.durationSeconds > 120) {
      throw new Error("post_media_duration_limit_exceeded");
    }

    const path = mediaObjectPath(familyId, postId, extension);
    const { data: mediaRow, error: dbError } = await supabase
      .from("post_media")
      .insert({
        post_id: postId,
        family_id: familyId,
        media_type: mediaType,
        storage_path: path,
        mime_type: mimeType,
        width: item.width ?? null,
        height: item.height ?? null,
        duration_seconds:
          item.durationSeconds != null ? Math.round(item.durationSeconds) : null,
        position: index,
      })
      .select("id")
      .single();
    if (dbError) throw dbError;

    const { error: uploadError } = await supabase.storage
      .from("family-media")
      .upload(path, blob, {
        contentType: mimeType,
        cacheControl: "3600",
        upsert: false,
      });

    if (uploadError) {
      // Keep metadata only if Storage cleanup fails so the orphan remains traceable.
      const { error: cleanupError } = await supabase.storage
        .from("family-media")
        .remove([path]);
      if (!cleanupError) {
        await supabase.from("post_media").delete().eq("id", mediaRow.id);
      } else {
        console.error("Failed to clean up an unlinked family-media object", cleanupError);
      }
      throw uploadError;
    }
  }
}

export async function signedMediaUrls(
  paths: string[],
): Promise<Record<string, string>> {
  if (paths.length === 0) return {};
  const { data, error } = await supabase.storage
    .from("family-media")
    .createSignedUrls(paths, 3600);
  if (error) throw error;
  const map: Record<string, string> = {};
  for (const entry of data ?? []) {
    if (entry?.path && entry.signedUrl) map[entry.path] = entry.signedUrl;
  }
  return map;
}

export async function fetchComments(postId: string): Promise<CommentRow[]> {
  const { data, error } = await supabase
    .from("post_comments")
    .select(
      "id, content, created_at, parent_comment_id, author:profiles!post_comments_author_id_fkey(full_name)",
    )
    .eq("post_id", postId)
    .order("created_at");
  if (error) throw error;
  return ((data ?? []) as unknown as {
    id: string;
    content: string;
    created_at: string;
    parent_comment_id: string | null;
    author: { full_name: string } | null;
  }[]).map((row) => ({
    id: row.id,
    content: row.content,
    createdAt: row.created_at,
    parentCommentId: row.parent_comment_id,
    authorName: row.author?.full_name ?? "",
  }));
}

export async function addComment(input: {
  postId: string;
  familyId: string;
  authorId: string;
  content: string;
  parentCommentId?: string | null;
}): Promise<void> {
  const { error } = await supabase.from("post_comments").insert({
    post_id: input.postId,
    family_id: input.familyId,
    author_id: input.authorId,
    content: input.content,
    parent_comment_id: input.parentCommentId ?? null,
  });
  if (error) throw error;
}

export async function toggleReaction(input: {
  postId: string;
  userId: string;
  reaction: ReactionKind;
}): Promise<void> {
  // The database derives the actor from auth.uid() and serializes toggles
  // with a transaction-scoped advisory lock.
  const { error } = await supabase.rpc("toggle_post_reaction", {
    p_post_id: input.postId,
    p_reaction: input.reaction,
  });
  if (error) throw error;
}

export async function deletePost(postId: string): Promise<void> {
  // Storage policies authorize deletion through the still-existing parent
  // post. Remove objects first; only delete database rows after Storage succeeds.
  const { data: media, error: mediaError } = await supabase
    .from("post_media")
    .select("storage_path")
    .eq("post_id", postId);
  if (mediaError) throw mediaError;

  const paths = (media ?? []).map((item) => item.storage_path);
  if (paths.length > 0) {
    const { error: storageError } = await supabase.storage
      .from("family-media")
      .remove(paths);
    if (storageError) throw storageError;
  }

  const { data: deletedPost, error: deleteError } = await supabase
    .from("family_posts")
    .delete()
    .eq("id", postId)
    .select("id")
    .maybeSingle();
  if (deleteError) throw deleteError;
  // RLS may silently filter a delete when membership or author permissions
  // change between the media lookup and the parent-row mutation.
  if (!deletedPost) throw new Error("not_allowed");
}
