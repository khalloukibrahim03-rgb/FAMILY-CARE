// Onboarding Step 7 (§7): notification preferences (stored now; delivery
// activates with the push engine in Phase 6).
import { useState } from "react";
import { StyleSheet, Switch, View } from "react-native";
import { router } from "expo-router";

import { useSession } from "@/features/auth/hooks";
import { mapFamilyError, upsertNotificationPrefs } from "@/features/family/api";
import { useMyFamily } from "@/features/family/hooks";
import {
  notificationPrefsSchema,
  type NotificationPrefs,
} from "@/features/family/schemas";
import { t } from "@/shared/i18n";
import { theme } from "@/shared/theme";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";
import { OnboardingProgress } from "@/shared/ui/OnboardingProgress";
import { Screen } from "@/shared/ui/Screen";
import { AppText } from "@/shared/ui/Text";

const STEP = 7;
const TOTAL = 8;

export default function NotificationsScreen() {
  const { session } = useSession();
  const { family } = useMyFamily();
  const [prefs, setPrefs] = useState<NotificationPrefs>({
    push: true,
    email: false,
    quietHoursStart: "22:00",
    quietHoursEnd: "08:00",
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit() {
    setFormError(null);
    const parsed = notificationPrefsSchema.safeParse(prefs);
    if (!parsed.success) {
      setFormError(t(parsed.error.issues[0]?.message as Parameters<typeof t>[0]));
      return;
    }
    if (!family || !session) {
      router.push("/onboarding/done");
      return;
    }
    setLoading(true);
    try {
      await upsertNotificationPrefs({
        familyId: family.family.id,
        userId: session.user.id,
        prefs: parsed.data,
      });
      router.push("/onboarding/done");
    } catch (error) {
      setFormError(t(mapFamilyError(error) as Parameters<typeof t>[0]));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <OnboardingProgress
        step={STEP}
        total={TOTAL}
        labelKey="onboarding.notifications.title"
      />
      <View style={styles.header}>
        <AppText variant="display" tKey="onboarding.notifications.title" />
        <AppText variant="body" color="textSecondary" tKey="onboarding.notifications.subtitle" />
      </View>

      <View style={styles.card}>
        <View style={styles.row}>
          <AppText variant="body" tKey="onboarding.notifications.push" />
          <Switch
            accessibilityLabel={t("onboarding.notifications.push")}
            value={prefs.push}
            onValueChange={(push) => setPrefs((p) => ({ ...p, push }))}
          />
        </View>
        <View style={styles.row}>
          <AppText variant="body" tKey="onboarding.notifications.email" />
          <Switch
            accessibilityLabel={t("onboarding.notifications.email")}
            value={prefs.email}
            onValueChange={(email) => setPrefs((p) => ({ ...p, email }))}
          />
        </View>
      </View>

      <View style={styles.timesRow}>
        <View style={styles.timeField}>
          <Input
            label={t("onboarding.notifications.quietStart")}
            keyboardType="numbers-and-punctuation"
            value={prefs.quietHoursStart}
            onChangeText={(quietHoursStart) => setPrefs((p) => ({ ...p, quietHoursStart }))}
          />
        </View>
        <View style={styles.timeField}>
          <Input
            label={t("onboarding.notifications.quietEnd")}
            keyboardType="numbers-and-punctuation"
            value={prefs.quietHoursEnd}
            onChangeText={(quietHoursEnd) => setPrefs((p) => ({ ...p, quietHoursEnd }))}
          />
        </View>
      </View>

      <View style={styles.note}>
        <AppText variant="caption" color="textSecondary" tKey="onboarding.notifications.note" />
      </View>

      {formError ? (
        <AppText variant="body" color="danger" accessibilityLiveRegion="polite">
          {formError}
        </AppText>
      ) : null}

      <Button
        title={t("common.save")}
        onPress={submit}
        loading={loading}
        accessibilityLabel={t("common.save")}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: theme.spacing.s,
    marginBottom: theme.spacing.l,
  },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.l,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: theme.spacing.m,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: theme.touchTarget.standard,
  },
  timesRow: {
    flexDirection: "row",
    gap: theme.spacing.s,
  },
  timeField: {
    flex: 1,
  },
  note: {
    backgroundColor: theme.colors.beige,
    borderRadius: theme.radius.l,
    padding: theme.spacing.m,
    marginVertical: theme.spacing.s,
  },
});
