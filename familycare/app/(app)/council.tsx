// Family Council (§5): the family's private feed — photos, text,
// reactions and comments. Visibility is enforced server-side
// (RLS + app.can_view_post()); a post here is never public.
import { useEffect, useState } from "react";
import {
  Alert,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from "react-native";
import { useRouter } from "expo-router";

import { useSession } from "@/features/auth/hooks";
import {
  addComment,
  deletePost,
  toggleReaction,
  type FeedMedia,
  type FeedPost,
} from "@/features/council/api";
import { mapCouncilError } from "@/features/council/errors";
import {
  useComments,
  useFeed,
  useInvalidateCouncil,
  useSignedUrls,
} from "@/features/council/hooks";
import {
  commentSchema,
  REACTIONS,
  type ReactionKind,
} from "@/features/council/schemas";
import { useMyFamily } from "@/features/family/hooks";
import { t, type StringKey } from "@/shared/i18n";
import { theme } from "@/shared/theme";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";
import { Screen } from "@/shared/ui/Screen";
import { Skeleton } from "@/shared/ui/Skeleton";
import { AppText } from "@/shared/ui/Text";
import { relativeTime } from "@/shared/utils/time";

export default function CouncilScreen() {
  const router = useRouter();
  const { family } = useMyFamily();
  const { session } = useSession();
  const familyId = family?.family.id;
  const feed = useFeed(familyId);
  const posts = feed.data ? feed.data.pages.flat() : [];
  const isAdmin = family?.role === "owner" || family?.role === "admin";

  return (
    <Screen>
      <FlatList
        style={styles.flex}
        data={posts}
        keyExtractor={(p) => p.id}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={feed.isRefetching}
            onRefresh={() => void feed.refetch()}
            tintColor={theme.colors.forest}
          />
        }
        ListHeaderComponent={
          <View style={styles.header}>
            <AppText variant="display" tKey="council.title" />
            <AppText variant="body" color="textSecondary" tKey="council.subtitle" />
            <Button
              title={t("council.share")}
              onPress={() => router.push("/council/new-post")}
            />
          </View>
        }
        ListEmptyComponent={
          feed.isPending ? (
            <Skeleton height={120} radius={theme.radius.l} />
          ) : feed.isError ? (
            <View style={styles.empty}>
              <AppText variant="body" color="danger" tKey="council.loadError" />
              <Button title={t("council.retry")} variant="secondary" onPress={() => void feed.refetch()} />
            </View>
          ) : (
            <View style={styles.empty}>
              <AppText variant="body" color="textSecondary" tKey="council.empty" />
            </View>
          )
        }
        ListFooterComponent={
          feed.hasNextPage ? (
            <Button
              title={t("council.loadMore")}
              variant="ghost"
              loading={feed.isFetchingNextPage}
              onPress={() => void feed.fetchNextPage()}
            />
          ) : undefined
        }
        renderItem={({ item }) => (
          <PostCard
            post={item}
            familyId={familyId ?? ""}
            myUserId={session?.user.id ?? ""}
            isAdmin={isAdmin}
          />
        )}
      />
    </Screen>
  );
}

function PostCard({
  post,
  familyId,
  myUserId,
  isAdmin,
}: {
  post: FeedPost;
  familyId: string;
  myUserId: string;
  isAdmin: boolean;
}) {
  const invalidateCouncil = useInvalidateCouncil();
  const [error, setError] = useState<string | null>(null);
  const canDelete = isAdmin || post.author.userId === myUserId;

  async function react(reaction: ReactionKind) {
    setError(null);
    try {
      await toggleReaction({ postId: post.id, userId: myUserId, reaction });
      invalidateCouncil();
    } catch {
      setError(t("common.error"));
    }
  }

  function confirmDelete() {
    Alert.alert(
      t("council.deleteConfirmTitle"),
      t("council.deleteConfirmBody"),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("council.deletePost"),
          style: "destructive",
          onPress: () => {
            void (async () => {
              try {
                await deletePost(post.id);
                invalidateCouncil();
              } catch {
                setError(t("common.error"));
              }
            })();
          },
        },
      ],
    );
  }

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.authorRow}>
          <View style={styles.avatar}>
            <AppText variant="bodyStrong" style={styles.avatarText}>
              {Array.from((post.author.fullName || "?").trim())[0]?.toUpperCase() ?? "?"}
            </AppText>
          </View>
          <View style={styles.authorBlock}>
            <AppText variant="bodyStrong">
              {post.author.fullName || t("roles.member")}
            </AppText>
            <AppText variant="caption" color="textSecondary">
              {relativeTime(post.createdAt)}
            </AppText>
          </View>
        </View>
        {canDelete ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("council.deletePost")}
            hitSlop={12}
            onPress={confirmDelete}
          >
            <AppText variant="heading" color="textSecondary">
              ⋯
            </AppText>
          </Pressable>
        ) : null}
      </View>

      {post.content ? (
        <AppText variant="body">{post.content}</AppText>
      ) : null}

      <MediaBlock media={post.media} />

      <View style={styles.reactionRow}>
        {REACTIONS.map((r) => {
          const mine = post.myReactions.includes(r);
          const count = post.reactions[r];
          return (
            <Pressable
              key={r}
              accessibilityRole="button"
              accessibilityLabel={t(`council.reactions.${r}`)}
              accessibilityState={{ selected: mine }}
              onPress={() => void react(r)}
              style={[styles.reactionChip, mine ? styles.reactionChipMine : null]}
            >
              <AppText variant="caption" color={mine ? "forest" : "textSecondary"}>
                {t(`council.reactions.${r}`)}
                {count > 0 ? ` · ${count}` : ""}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      {error ? (
        <AppText variant="caption" color="danger">
          {error}
        </AppText>
      ) : null}

      <CommentsBlock postId={post.id} familyId={familyId} initialCount={post.commentCount} />
    </View>
  );
}

function MediaBlock({ media }: { media: FeedMedia[] }) {
  const urls = useSignedUrls(media.map((m) => m.storagePath));
  if (media.length === 0) return null;
  const images = media.filter((m) => m.mediaType === "image").slice(0, 4);

  return (
    <View style={styles.mediaBlock}>
      {images.length > 0 ? (
        <View style={styles.imageGrid}>
          {images.map((m) => {
            const uri = urls[m.storagePath];
            return uri ? (
              <Image
                key={m.id}
                source={{ uri }}
                resizeMode="cover"
                style={styles.image}
              />
            ) : (
              <View key={m.id} style={[styles.image, styles.mediaPlaceholder]} />
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

function CommentsBlock({
  postId,
  familyId,
  initialCount,
}: {
  postId: string;
  familyId: string;
  initialCount: number;
}) {
  const { session } = useSession();
  const invalidateCouncil = useInvalidateCouncil();
  const comments = useComments(postId);
  const [open, setOpen] = useState(initialCount > 0);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function sendComment() {
    const content = draft.trim();
    if (!content || !session?.user.id || !familyId) return;
    setSending(true);
    setError(null);
    try {
      await addComment({
        postId,
        familyId,
        authorId: session.user.id,
        content,
      });
      setDraft("");
      invalidateCouncil();
    } catch {
      setError(t("common.error"));
    } finally {
      setSending(false);
    }
  }

  return (
    <View style={styles.commentsBlock}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((value) => !value)}
      >
        <AppText variant="bodyStrong" color="forest">
          {t("council.comments")}
          {initialCount > 0 ? ` · ${initialCount}` : ""}
        </AppText>
      </Pressable>

      {open ? (
        <View style={styles.commentsOpen}>
          {comments.map((comment) => (
            <View key={comment.id} style={styles.comment}>
              <AppText variant="caption" color="textSecondary">
                {comment.authorName || t("roles.member")} · {relativeTime(comment.createdAt)}
              </AppText>
              <AppText variant="body">{comment.content}</AppText>
            </View>
          ))}
          <Input
            label={t("council.comments")}
            value={draft}
            onChangeText={setDraft}
            placeholder={t("council.comments")}
            maxLength={1000}
          />
          {error ? (
            <AppText variant="caption" color="danger">{error}</AppText>
          ) : null}
          <Button
            title={t("common.save")}
            onPress={() => void sendComment()}
            loading={sending}
            disabled={!draft.trim()}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  listContent: {
    gap: theme.spacing.m,
    paddingBottom: theme.spacing.xxl,
  },
  header: {
    gap: theme.spacing.s,
    marginTop: theme.spacing.l,
    marginBottom: theme.spacing.s,
  },
  empty: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.l,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.border,
    padding: theme.spacing.l,
    alignItems: "center",
    ...theme.shadow.card,
  },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.l,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.border,
    padding: theme.spacing.m,
    gap: theme.spacing.s,
    ...theme.shadow.card,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  authorRow: { flexDirection: "row", alignItems: "center", gap: theme.spacing.m, flex: 1 },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.colors.sageSoft,
  },
  avatarText: { color: theme.colors.forest },
  authorBlock: { gap: 2, flex: 1 },
  mediaBlock: { gap: theme.spacing.s },
  imageGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: theme.spacing.s,
  },
  image: {
    flexGrow: 1,
    flexBasis: "45%",
    aspectRatio: 1,
    borderRadius: theme.radius.m,
    backgroundColor: theme.colors.surfaceMuted,
  },
  mediaPlaceholder: { opacity: 0.5 },
  reactionRow: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.s },
  reactionChip: {
    borderRadius: theme.radius.pill,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: theme.spacing.m,
    minHeight: 40,
    justifyContent: "center",
    backgroundColor: theme.colors.surface,
  },
  reactionChipMine: {
    borderColor: theme.colors.forest,
    backgroundColor: theme.colors.sageSoft,
  },
  commentsBlock: { gap: theme.spacing.s },
  commentsOpen: { gap: theme.spacing.s },
  comment: {
    backgroundColor: theme.colors.background,
    borderRadius: theme.radius.m,
    padding: theme.spacing.m,
    gap: 2,
  },
});
