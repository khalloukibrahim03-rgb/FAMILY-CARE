// Family Dashboard (§7): greeting, the family card with its members, today's
// check-in, open help requests and the latest family moments. Sections for
// features switched off in shared/features.ts are not rendered. Visibility
// follows per-member permissions; RLS backs everything server-side.
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useSession } from "@/features/auth/hooks";
import { useFamilyMembers, useMyFamily } from "@/features/family/hooks";
import {
  useFamilyCheckinsToday,
  useOpenRequests,
  useTodayCheckin,
  useInvalidateCare,
} from "@/features/care/hooks";
import { updateCareRequest } from "@/features/care/api";
import { mapCareError } from "@/features/care/errors";
import { useFeed } from "@/features/council/hooks";
import { t, type StringKey } from "@/shared/i18n";
import { theme } from "@/shared/theme";
import { Button } from "@/shared/ui/Button";
import { BrandMark } from "@/shared/ui/BrandMark";
import { Card } from "@/shared/ui/Card";
import { IconTile } from "@/shared/ui/Icon";
import { Pill } from "@/shared/ui/Pill";
import { Screen } from "@/shared/ui/Screen";
import { SectionHeader } from "@/shared/ui/SectionHeader";
import { Skeleton } from "@/shared/ui/Skeleton";
import { AppText } from "@/shared/ui/Text";
import { clockTime, relativeTime } from "@/shared/utils/time";

const AVATAR_TONES = ["#DCE9DF", "#F4E3DA", "#F1E8CC", "#D6E6DD"] as const;

function initialOf(name: string): string {
  const trimmed = name.trim();
  return trimmed ? Array.from(trimmed)[0].toUpperCase() : "?";
}

export default function DashboardScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { session } = useSession();
  const { family, isPending } = useMyFamily();
  const familyId = family?.family.id;
  const uid = session?.user.id;
  const members = useFamilyMembers(familyId);

  const canSeeCheckins = family?.permissions.viewCheckins ?? false;
  const canSeeRequests = family?.permissions.viewRequests ?? false;

  const myCheckinQuery = useTodayCheckin(familyId, uid);
  const myCheckin = myCheckinQuery.checkin;
  const familyCheckinsQuery = useFamilyCheckinsToday(
    canSeeCheckins && familyId ? familyId : undefined,
  );
  const requests = useOpenRequests(canSeeRequests && familyId ? familyId : undefined);
  const feed = useFeed(familyId);
  const latestPosts = feed.data ? feed.data.pages.flat().slice(0, 2) : [];

  const invalidateCare = useInvalidateCare();
  const [errorKey, setErrorKey] = useState<StringKey | null>(null);
  const [requestActionId, setRequestActionId] = useState<string | null>(null);

  const openRequests = requests.requests ?? [];

  const metaName = session?.user.user_metadata?.full_name;
  const fullName =
    (typeof metaName === "string" && metaName.trim()) || family?.displayName || "";
  const firstName = fullName.trim().split(/\s+/)[0] ?? "";

  async function act(action: () => Promise<void>, requestId?: string) {
    if (requestActionId) return;
    setRequestActionId(requestId ?? "dashboard-action");
    setErrorKey(null);
    try {
      await action();
      invalidateCare();
    } catch (error) {
      setErrorKey(mapCareError(error));
    } finally {
      setRequestActionId(null);
    }
  }

  const checkinReady = !myCheckinQuery.isPending && !myCheckinQuery.isError;
  const checkinSub = myCheckinQuery.isPending
    ? t("common.loading")
    : myCheckinQuery.isError
      ? t("care.checkinLoadError")
      : myCheckin
        ? `${t("dashboard.checkinDone")} ${clockTime(myCheckin.checkedInAt)}`
        : t("dashboard.checkinWaiting");

  return (
    <Screen padded={false} style={styles.screen}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.topBar, { paddingTop: insets.top + theme.spacing.s }]}>
          <BrandMark size={44} />
          <View style={styles.topActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("nav.notifications")}
              hitSlop={8}
              onPress={() => router.push("/notifications")}
              style={styles.roundButton}
            >
              <AppText variant="heading">🔔</AppText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("nav.settings")}
              hitSlop={8}
              onPress={() => router.push("/settings")}
              style={[styles.roundButton, styles.avatarButton]}
            >
              <AppText variant="bodyStrong" style={styles.avatarText}>
                {initialOf(firstName)}
              </AppText>
            </Pressable>
          </View>
        </View>

        <View style={styles.body}>
          <View style={styles.greeting}>
            <AppText variant="display" numberOfLines={2}>
              {firstName ? `${t("dashboard.hello")} ${firstName} 👋` : `${t("dashboard.hello")} 👋`}
            </AppText>
            <AppText variant="body" color="textSecondary" tKey="dashboard.tagline" />
          </View>

          {errorKey ? (
            <AppText variant="body" color="danger" accessibilityLiveRegion="polite">
              {t(errorKey)}
            </AppText>
          ) : null}

          {isPending && !family ? (
            <>
              <Skeleton height={150} radius={theme.radius.xl} />
              <Skeleton height={90} radius={theme.radius.l} />
            </>
          ) : (
            <>
              <View style={styles.hero}>
                <AppText variant="caption" style={styles.heroMuted} tKey="dashboard.ourFamily" />
                <AppText variant="title" style={styles.heroTitle} numberOfLines={2}>
                  {family?.family.name ?? t("nav.dashboard")}
                </AppText>
                <View style={styles.heroFooter}>
                  <View style={styles.avatars}>
                    {members.slice(0, 5).map((m, index) => (
                      <View
                        key={m.user_id}
                        style={[
                          styles.memberAvatar,
                          { backgroundColor: AVATAR_TONES[index % AVATAR_TONES.length] },
                          index > 0 && styles.overlap,
                        ]}
                      >
                        <AppText variant="caption" style={styles.memberInitial}>
                          {initialOf(m.display_name || m.profile?.full_name || "")}
                        </AppText>
                      </View>
                    ))}
                  </View>
                  <View style={styles.heroStats}>
                    <AppText variant="bodyStrong" style={styles.heroTitle}>
                      {`${members.length} ${t("dashboard.members")}`}
                    </AppText>
                    {canSeeCheckins && !familyCheckinsQuery.isPending && !familyCheckinsQuery.isError ? (
                      <AppText variant="caption" style={styles.heroMuted}>
                        {`${familyCheckinsQuery.checkins.length} ${t("dashboard.checkedInCount")}`}
                      </AppText>
                    ) : null}
                  </View>
                </View>
              </View>

              <SectionHeader tKey="dashboard.today" />
              <Card
                onPress={() => router.push("/parent")}
                accessibilityLabel={t("dashboard.checkinRowTitle")}
                style={styles.checkinCard}
              >
                <View style={styles.checkinRow}>
                  <View
                    style={[
                      styles.checkCircle,
                      myCheckin ? styles.checkCircleDone : styles.checkCircleOpen,
                    ]}
                  >
                    {myCheckin ? <AppText variant="bodyStrong" style={styles.checkMark}>✓</AppText> : null}
                  </View>
                  <View style={styles.rowText}>
                    <AppText variant="bodyStrong" tKey="dashboard.checkinRowTitle" />
                    <AppText variant="caption" color={myCheckin ? "success" : "textSecondary"}>
                      {checkinSub}
                    </AppText>
                  </View>
                  {myCheckinQuery.isError ? (
                    <Button
                      title={t("parent.requestsRetry")}
                      size="md"
                      variant="secondary"
                      onPress={() => void myCheckinQuery.refetch()}
                    />
                  ) : checkinReady && !myCheckin ? (
                    <Button
                      title={t("nav.parent")}
                      size="md"
                      variant="accent"
                      onPress={() => router.push("/parent")}
                    />
                  ) : null}
                </View>
              </Card>

              {canSeeRequests ? (
                <>
                  <SectionHeader tKey="dashboard.openRequests" />
                  <Card>
                    {requests.isPending ? (
                      <AppText variant="body" color="textSecondary" tKey="parent.requestsLoading" />
                    ) : requests.isError ? (
                      <View style={styles.feedback}>
                        <AppText variant="body" color="danger" tKey="parent.requestsError" />
                        <Button
                          title={t("parent.requestsRetry")}
                          size="md"
                          variant="secondary"
                          onPress={() => void requests.refetch()}
                        />
                      </View>
                    ) : openRequests.length === 0 ? (
                      <View style={styles.emptyRow}>
                        <IconTile name="help" tone="green" size={40} />
                        <AppText variant="body" color="textSecondary" style={styles.rowText} tKey="dashboard.noRequests" />
                      </View>
                    ) : (
                      openRequests.slice(0, 3).map((r) => (
                        <View key={r.id} style={styles.rowItem}>
                          <IconTile name="help" tone="coral" size={40} />
                          <View style={styles.rowText}>
                            <AppText variant="bodyStrong">{t(`care.type.${r.requestType}`)}</AppText>
                            {r.details ? (
                              <AppText variant="body" color="textSecondary" numberOfLines={2}>
                                {r.details}
                              </AppText>
                            ) : null}
                            <View style={styles.metaRow}>
                              <Pill
                                label={t(`parent.status.${r.status}`)}
                                tone={r.status === "open" ? "warning" : "info"}
                              />
                              <AppText variant="caption" color="textSecondary">
                                {relativeTime(r.createdAt)}
                              </AppText>
                              {r.claimerName ? (
                                <AppText variant="caption" color="textSecondary">
                                  {r.claimerName}
                                </AppText>
                              ) : null}
                            </View>
                          </View>
                          {r.status === "open" && !r.isMine ? (
                            <Button
                              title={t("dashboard.claim")}
                              size="md"
                              variant="accent"
                              loading={requestActionId === r.id}
                              disabled={requestActionId !== null && requestActionId !== r.id}
                              onPress={() => void act(() => updateCareRequest(r.id, "claim", uid ?? ""), r.id)}
                            />
                          ) : null}
                          {r.status === "claimed" && r.claimerName && r.isMine ? (
                            <Button
                              title={t("dashboard.resolve")}
                              size="md"
                              variant="secondary"
                              loading={requestActionId === r.id}
                              disabled={requestActionId !== null && requestActionId !== r.id}
                              onPress={() => void act(() => updateCareRequest(r.id, "resolve", uid ?? ""), r.id)}
                            />
                          ) : null}
                        </View>
                      ))
                    )}
                  </Card>
                </>
              ) : null}

              <SectionHeader tKey="dashboard.momentsTitle" onSeeAll={() => router.push("/council")} />
              <Card>
                {feed.isError ? (
                  <View style={styles.feedback}>
                    <AppText variant="body" color="danger" tKey="dashboard.newsLoadError" />
                    <Button
                      title={t("parent.requestsRetry")}
                      size="md"
                      variant="secondary"
                      onPress={() => void feed.refetch()}
                      loading={feed.isFetching}
                    />
                  </View>
                ) : null}
                {feed.isPending && !feed.data ? (
                  <AppText variant="body" color="textSecondary" tKey="common.loading" />
                ) : null}
                {feed.data && latestPosts.length === 0 && !feed.isError ? (
                  <View style={styles.emptyRow}>
                    <IconTile name="council" tone="blue" size={40} />
                    <AppText variant="body" color="textSecondary" style={styles.rowText} tKey="council.empty" />
                  </View>
                ) : null}
                {feed.data
                  ? latestPosts.map((post) => (
                      <View key={post.id} style={styles.rowItem}>
                        <IconTile name="council" tone="blue" size={40} />
                        <View style={styles.rowText}>
                          <AppText variant="caption" color="textSecondary">
                            {`${post.author.fullName}, ${relativeTime(post.createdAt)}`}
                          </AppText>
                          <AppText variant="body" numberOfLines={2}>
                            {post.content || t("council.comments")}
                          </AppText>
                        </View>
                      </View>
                    ))
                  : null}
                <Button
                  title={t("council.composer.submit")}
                  size="md"
                  variant="secondary"
                  onPress={() => router.push("/council/new-post")}
                />
              </Card>
            </>
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { paddingTop: 0 },
  content: { paddingBottom: theme.spacing.xl },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: theme.spacing.l,
    paddingBottom: theme.spacing.s,
  },
  topActions: { flexDirection: "row", alignItems: "center", gap: theme.spacing.s },
  roundButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.border,
  },
  avatarButton: { backgroundColor: theme.colors.forest, borderColor: theme.colors.forest },
  avatarText: { color: theme.colors.white },
  body: { paddingHorizontal: theme.spacing.l, gap: theme.spacing.s },
  greeting: { gap: 2, marginBottom: theme.spacing.s },
  hero: {
    backgroundColor: theme.colors.forest,
    borderRadius: theme.radius.xl,
    padding: theme.spacing.l,
    gap: theme.spacing.s,
    ...theme.shadow.card,
  },
  heroTitle: { color: theme.colors.white },
  heroMuted: { color: theme.colors.heroMuted },
  heroFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: theme.spacing.s,
  },
  avatars: { flexDirection: "row", alignItems: "center" },
  memberAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: theme.colors.forest,
  },
  overlap: { marginStart: -10 },
  memberInitial: { color: theme.colors.text, fontWeight: "700" },
  heroStats: { alignItems: "flex-end", gap: 2 },
  checkinCard: { paddingVertical: theme.spacing.m },
  checkinRow: { flexDirection: "row", alignItems: "center", gap: theme.spacing.m },
  checkCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  checkCircleOpen: { borderWidth: 2, borderColor: theme.colors.sage },
  checkCircleDone: { backgroundColor: theme.colors.success },
  checkMark: { color: theme.colors.white },
  rowItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing.m,
    paddingVertical: theme.spacing.xs,
  },
  emptyRow: { flexDirection: "row", alignItems: "center", gap: theme.spacing.m },
  rowText: { flex: 1, gap: 2 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: theme.spacing.s, flexWrap: "wrap" },
  feedback: { gap: theme.spacing.s, alignItems: "flex-start" },
});
