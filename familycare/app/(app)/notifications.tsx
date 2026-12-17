import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import { useSession } from "@/features/auth/hooks";
import {
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationRow,
} from "@/features/notifications/api";
import { useInvalidateNotifications, useNotifications } from "@/features/notifications/hooks";
import { t } from "@/shared/i18n";
import { theme } from "@/shared/theme";
import { Button } from "@/shared/ui/Button";
import { Screen } from "@/shared/ui/Screen";
import { Skeleton } from "@/shared/ui/Skeleton";
import { AppText } from "@/shared/ui/Text";
import { relativeTime } from "@/shared/utils/time";

function notificationLabel(row: NotificationRow): string {
  if (row.type === "checkin_reminder") return t("notifications.type.checkin");
  return t("notifications.type.general");
}

export default function NotificationsScreen() {
  const { session } = useSession();
  const query = useNotifications();
  const invalidate = useInvalidateNotifications();
  const rows = query.data ?? [];
  const unreadCount = rows.filter((row) => !row.read_at).length;
  const [busyId, setBusyId] = useState<string | null>(null);
  const [busyAll, setBusyAll] = useState(false);
  const [error, setError] = useState(false);

  async function markOne(id: string) {
    if (!session) return;
    setBusyId(id);
    setError(false);
    try {
      await markNotificationRead(session.user.id, id);
      invalidate();
    } catch {
      setError(true);
    } finally {
      setBusyId(null);
    }
  }

  async function markAll() {
    if (!session || unreadCount === 0) return;
    setBusyAll(true);
    setError(false);
    try {
      await markAllNotificationsRead(session.user.id);
      invalidate();
    } catch {
      setError(true);
    } finally {
      setBusyAll(false);
    }
  }

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View style={styles.headerText}>
            <AppText variant="display" tKey="notifications.title" />
            <AppText variant="body" color="textSecondary" tKey="notifications.subtitle" />
          </View>
          <View style={styles.count}>
            <AppText variant="heading" color="forest">{query.isError ? "—" : unreadCount}</AppText>
            <AppText variant="caption" color="textSecondary" tKey="notifications.unread" />
          </View>
        </View>

        {!query.isError && unreadCount > 0 ? (
          <Button
            title={t("notifications.markAllRead")}
            size="md"
            variant="secondary"
            onPress={() => void markAll()}
            loading={busyAll}
          />
        ) : null}

        {error ? (
          <AppText variant="body" color="danger" accessibilityLiveRegion="polite">
            {t("notifications.error")}
          </AppText>
        ) : null}

        {query.isPending ? (
          <>
            <Skeleton height={92} radius={theme.radius.l} />
            <Skeleton height={92} radius={theme.radius.l} />
          </>
        ) : query.isError ? (
          <View style={styles.empty}>
            <AppText variant="body" color="danger" tKey="notifications.loadError" />
            <Button
              title={t("notifications.retry")}
              size="md"
              variant="secondary"
              onPress={() => void query.refetch()}
              loading={query.isFetching}
            />
          </View>
        ) : rows.length === 0 ? (
          <View style={styles.empty}>
            <AppText variant="heading" tKey="notifications.empty" />
            <AppText variant="body" color="textSecondary" tKey="notifications.emptyNote" />
          </View>
        ) : (
          rows.map((row) => (
            <View key={row.id} style={[styles.card, !row.read_at && styles.unreadCard]}>
              <View style={styles.cardHeader}>
                <AppText variant="caption" color="forest">{notificationLabel(row)}</AppText>
                {!row.read_at ? <View style={styles.dot} /> : null}
              </View>
              <AppText variant="bodyStrong">{row.title}</AppText>
              {row.body ? (
                <AppText variant="body" color="textSecondary">{row.body}</AppText>
              ) : null}
              <View style={styles.footer}>
                <AppText variant="caption" color="textSecondary">
                  {relativeTime(row.sent_at)}
                </AppText>
                {!row.read_at ? (
                  <Button
                    title={t("notifications.markRead")}
                    size="md"
                    variant="ghost"
                    loading={busyId === row.id}
                    disabled={busyId !== null || busyAll}
                    onPress={() => void markOne(row.id)}
                  />
                ) : (
                  <AppText variant="caption" color="textSecondary" tKey="notifications.read" />
                )}
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: theme.spacing.m, paddingBottom: theme.spacing.xxl },
  header: { flexDirection: "row", alignItems: "center", gap: theme.spacing.m },
  headerText: { flex: 1, gap: theme.spacing.xs },
  count: {
    minWidth: 64,
    alignItems: "center",
    justifyContent: "center",
    padding: theme.spacing.s,
    borderRadius: theme.radius.m,
    backgroundColor: theme.colors.sageSoft,
  },
  empty: {
    alignItems: "center",
    gap: theme.spacing.s,
    paddingVertical: theme.spacing.xxl,
    paddingHorizontal: theme.spacing.l,
  },
  card: {
    backgroundColor: theme.colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.l,
    padding: theme.spacing.m,
    gap: theme.spacing.xs,
    ...theme.shadow.card,
  },
  unreadCard: { borderColor: theme.colors.sage, backgroundColor: theme.colors.sageSoft },
  cardHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.colors.accent },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: theme.spacing.xs,
  },
});
