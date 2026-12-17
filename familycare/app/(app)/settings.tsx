import { Alert, Platform, Share, StyleSheet, Switch, View } from "react-native";
import { router } from "expo-router";
import { useEffect, useState } from "react";

import { useSession } from "@/features/auth/hooks";
import { upsertNotificationPrefs } from "@/features/family/api";
import { useInvalidateNotificationPrefs, useMyFamily, useNotificationPrefs } from "@/features/family/hooks";
import { notificationPrefsSchema, type NotificationPrefs } from "@/features/family/schemas";
import { supabase } from "@/services/supabase/client";
import { layoutDirectionNeedsRestart, setLocale, t, useLocale, type Locale } from "@/shared/i18n";
import { theme } from "@/shared/theme";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";
import { LegalLinks } from "@/shared/ui/LegalLinks";
import { Skeleton } from "@/shared/ui/Skeleton";
import { Screen } from "@/shared/ui/Screen";
import { AppText } from "@/shared/ui/Text";

const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  push: true,
  email: false,
  quietHoursStart: "22:00",
  quietHoursEnd: "08:00",
};

type ExportPayload = {
  exported_at: string;
  account: Record<string, unknown> | null;
  family_data: Record<string, unknown[]>;
};

async function changeLocale(next: Locale) {
  await setLocale(next);
  if (layoutDirectionNeedsRestart(next)) {
    Alert.alert(t("settings.restartTitle"), t("settings.restartNote"));
  }
}

export default function SettingsScreen() {
  const { session, signOut } = useSession();
  const locale = useLocale();
  const { family, families, setActiveFamily } = useMyFamily();
  const notificationPrefs = useNotificationPrefs(family?.family.id);
  const invalidateNotificationPrefs = useInvalidateNotificationPrefs();
  const [prefs, setPrefs] = useState<NotificationPrefs>(DEFAULT_NOTIFICATION_PREFS);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsMessage, setPrefsMessage] = useState<"saved" | "error" | null>(null);

  useEffect(() => {
    if (notificationPrefs.data) setPrefs(notificationPrefs.data);
  }, [notificationPrefs.data]);

  async function saveNotificationPreferences() {
    if (!family || !session) return;
    setPrefsMessage(null);
    const parsed = notificationPrefsSchema.safeParse(prefs);
    if (!parsed.success) {
      setPrefsMessage("error");
      return;
    }
    setSavingPrefs(true);
    try {
      await upsertNotificationPrefs({ familyId: family.family.id, userId: session.user.id, prefs: parsed.data });
      invalidateNotificationPrefs();
      setPrefsMessage("saved");
    } catch {
      setPrefsMessage("error");
    } finally {
      setSavingPrefs(false);
    }
  }
  const [signingOut, setSigningOut] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function doSignOut() {
    setSigningOut(true);
    try {
      await signOut();
      router.replace("/sign-in");
    } finally {
      setSigningOut(false);
    }
  }

  async function exportAccountData() {
    setExporting(true);
    try {
      const { data, error } = await supabase.functions.invoke<ExportPayload>("export-account", {
        body: {},
      });
      if (error) throw error;
      if (!data) throw new Error("empty_export");
      const json = JSON.stringify(data, null, 2);
      const filename = `familycare-export-${new Date().toISOString().slice(0, 10)}.json`;

      if (Platform.OS === "web") {
        const blob = new Blob([json], { type: "application/json;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = filename;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        URL.revokeObjectURL(url);
      } else {
        await Share.share({ title: filename, message: json });
      }
      Alert.alert(t("settings.exportReady"), t("settings.exportReadyNote"));
    } catch {
      Alert.alert(t("common.error"), t("settings.exportError"));
    } finally {
      setExporting(false);
    }
  }

  async function performAccountDeletion() {
    setDeleting(true);
    try {
      const { error } = await supabase.functions.invoke("delete-account", { body: {} });
      if (error) {
        const context = (error as { context?: Response }).context;
        let serverCode = "";
        if (context) {
          try {
            const payload = await context.clone().json() as { error?: string };
            serverCode = payload.error ?? "";
          } catch {
            // Keep the generic error path if the server did not return JSON.
          }
        }
        if (serverCode === "ownership_transfer_required") {
          Alert.alert(t("settings.deleteTransferTitle"), t("settings.deleteTransferNote"));
          return;
        }
        throw error;
      }
      await supabase.auth.signOut({ scope: "local" });
      router.replace("/sign-in");
    } catch {
      Alert.alert(t("common.error"), t("settings.deleteError"));
    } finally {
      setDeleting(false);
    }
  }

  function confirmAccountDeletion() {
    Alert.alert(t("settings.deleteConfirmTitle"), t("settings.deleteConfirmNote"), [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("settings.deleteConfirmAction"), style: "destructive", onPress: () => void performAccountDeletion() },
    ]);
  }

  return (
    <Screen>
      <AppText variant="display" tKey="settings.title" />

      <View style={styles.card}>
        <AppText variant="heading" tKey="settings.account" />
        <AppText variant="caption" color="textSecondary" tKey="auth.signedInAs" />
        <AppText variant="bodyStrong">{session?.user.email ?? ""}</AppText>
      </View>

      {families.length > 1 ? (
        <View style={styles.card}>
          <AppText variant="heading" tKey="settings.familySwitcherTitle" />
          <AppText variant="caption" color="textSecondary" tKey="settings.familySwitcherHint" />
          {families.map((item) => {
            const active = item.family.id === family?.family.id;
            return (
              <Button
                key={item.family.id}
                title={`${active ? "✓ " : ""}${item.family.name}`}
                variant={active ? "secondary" : "ghost"}
                onPress={() => setActiveFamily(item.family.id)}
                disabled={active}
              />
            );
          })}
        </View>
      ) : null}

      <View style={styles.card}>
        <AppText variant="heading" tKey="settings.language" />
        <AppText variant="caption" color="textSecondary" tKey="settings.languageHint" />
        <View style={styles.languageOptions}>
          <Button
            title="English"
            size="md"
            variant={locale === "en" ? "secondary" : "ghost"}
            disabled={locale === "en"}
            onPress={() => void changeLocale("en")}
          />
          <Button
            title="العربية"
            size="md"
            variant={locale === "ar" ? "secondary" : "ghost"}
            disabled={locale === "ar"}
            onPress={() => void changeLocale("ar")}
          />
          <Button
            title="Français"
            size="md"
            variant={locale === "fr" ? "secondary" : "ghost"}
            disabled={locale === "fr"}
            onPress={() => void changeLocale("fr")}
          />
        </View>
      </View>


      {family ? (
        <View style={styles.card}>
          <AppText variant="heading" tKey="settings.notificationsTitle" />
          <AppText variant="caption" color="textSecondary" tKey="settings.notificationsNote" />
          {notificationPrefs.isPending ? (
            <><Skeleton height={44} /><Skeleton height={44} /></>
          ) : notificationPrefs.isError ? (
            <View style={styles.preferenceError}>
              <AppText variant="body" color="danger" tKey="settings.notificationsLoadError" />
              <Button title={t("common.retry")} variant="secondary" onPress={() => void notificationPrefs.refetch()} loading={notificationPrefs.isFetching} />
            </View>
          ) : (
            <>
              <View style={styles.preferenceRow}>
                <AppText variant="body" tKey="onboarding.notifications.push" />
                <Switch value={prefs.push} onValueChange={(push) => setPrefs((current) => ({ ...current, push }))} accessibilityLabel={t("onboarding.notifications.push")} />
              </View>
              <View style={styles.preferenceRow}>
                <AppText variant="body" tKey="onboarding.notifications.email" />
                <Switch value={prefs.email} onValueChange={(email) => setPrefs((current) => ({ ...current, email }))} accessibilityLabel={t("onboarding.notifications.email")} />
              </View>
              <View style={styles.preferenceTimes}>
                <View style={styles.preferenceTimeField}>
                  <Input label={t("onboarding.notifications.quietStart")} keyboardType="numbers-and-punctuation" value={prefs.quietHoursStart} onChangeText={(quietHoursStart) => setPrefs((current) => ({ ...current, quietHoursStart }))} />
                </View>
                <View style={styles.preferenceTimeField}>
                  <Input label={t("onboarding.notifications.quietEnd")} keyboardType="numbers-and-punctuation" value={prefs.quietHoursEnd} onChangeText={(quietHoursEnd) => setPrefs((current) => ({ ...current, quietHoursEnd }))} />
                </View>
              </View>
              {prefsMessage ? <AppText variant="caption" color={prefsMessage === "saved" ? "success" : "danger"} tKey={prefsMessage === "saved" ? "settings.notificationsSaved" : "settings.notificationsSaveError"} /> : null}
              <Button title={t("common.save")} onPress={() => void saveNotificationPreferences()} loading={savingPrefs} disabled={savingPrefs} />
            </>
          )}
        </View>
      ) : null}

      <View style={styles.card}>
        <AppText variant="heading" tKey="settings.dataTitle" />
        <AppText variant="body" color="textSecondary" tKey="settings.dataNote" />
        <Button title={t("settings.export")} variant="secondary" onPress={() => void exportAccountData()} loading={exporting} />
      </View>

      <LegalLinks />

      <Button
        title={t("auth.signOut")}
        variant="ghost"
        onPress={doSignOut}
        loading={signingOut}
        accessibilityLabel={t("auth.signOut")}
      />

      <View style={styles.dangerCard}>
        <AppText variant="heading" tKey="settings.deleteAccount" />
        <AppText variant="caption" color="textSecondary" tKey="settings.deleteAccountNote" />
        <Button
          title={t("settings.deleteConfirmAction")}
          variant="danger"
          onPress={confirmAccountDeletion}
          loading={deleting}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  languageOptions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
  },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.l,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: theme.spacing.m,
    gap: theme.spacing.xs,
    marginVertical: theme.spacing.s,
  },
  preferenceRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: theme.touchTarget.standard },
  preferenceTimes: { flexDirection: "row", gap: theme.spacing.s },
  preferenceTimeField: { flex: 1 },
  preferenceError: { gap: theme.spacing.s },
  dangerCard: {
    backgroundColor: theme.colors.dangerSoft,
    borderRadius: theme.radius.l,
    borderWidth: 1,
    borderColor: theme.colors.danger,
    padding: theme.spacing.m,
    gap: theme.spacing.xs,
    marginTop: theme.spacing.s,
  },
});
