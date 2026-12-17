// Onboarding Step 6 (§6): roles & permissions per member.
// Server-side guard (migration 0016) enforces that non-admins can never
// change their own role/permissions — this UI is convenience, not security.
import { useState } from "react";
import { StyleSheet, Switch, View } from "react-native";
import { router } from "expo-router";

import { mapFamilyError, updateMemberPermissions } from "@/features/family/api";
import { useFamilyMembers, useMyFamily } from "@/features/family/hooks";
import type { MemberPermissions } from "@/features/family/schemas";
import { t } from "@/shared/i18n";
import { theme } from "@/shared/theme";
import { Button } from "@/shared/ui/Button";
import { OnboardingProgress } from "@/shared/ui/OnboardingProgress";
import { Screen } from "@/shared/ui/Screen";
import { AppText } from "@/shared/ui/Text";

const STEP = 6;
const TOTAL = 8;

const PERM_KEYS = [
  "viewCheckins",
  "viewRequests",
] as const;

type PermKey = (typeof PERM_KEYS)[number];

const PERM_LABEL: Record<PermKey, Parameters<typeof t>[0]> = {
  viewCheckins: "onboarding.permissions.viewCheckins",
  viewRequests: "onboarding.permissions.viewRequests",
};

export default function PermissionsScreen() {
  const { family } = useMyFamily();
  const members = useFamilyMembers(family?.family.id);
  const [drafts, setDrafts] = useState<Record<string, MemberPermissions>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  const others = members.filter((m) => m.role !== "owner");

  function draftFor(userId: string, base: MemberPermissions): MemberPermissions {
    return drafts[userId] ?? base;
  }

  async function save(userId: string, permissions: MemberPermissions) {
    if (!family) return;
    setFormError(null);
    setSavingId(userId);
    try {
      await updateMemberPermissions({
        familyId: family.family.id,
        userId,
        permissions,
      });
      setDrafts((d) => ({ ...d, [userId]: permissions }));
    } catch (error) {
      setFormError(t(mapFamilyError(error) as Parameters<typeof t>[0]));
    } finally {
      setSavingId(null);
    }
  }

  return (
    <Screen>
      <OnboardingProgress
        step={STEP}
        total={TOTAL}
        labelKey="onboarding.permissions.title"
      />
      <View style={styles.header}>
        <AppText variant="display" tKey="onboarding.permissions.title" />
        <AppText variant="body" color="textSecondary" tKey="onboarding.permissions.subtitle" />
      </View>

      {others.length === 0 ? (
        <View style={styles.note}>
          <AppText variant="body" color="textSecondary" tKey="onboarding.permissions.empty" />
        </View>
      ) : null}

      {others.map((m) => {
        const draft = draftFor(m.user_id, m.permissions);
        const dirty = JSON.stringify(draft) !== JSON.stringify(m.permissions);
        return (
          <View key={m.user_id} style={styles.memberCard}>
            <View style={styles.memberHeader}>
              <AppText variant="bodyStrong">
                {m.display_name || m.profile?.full_name || m.profile?.email || ""}
              </AppText>
              <AppText variant="caption" color="textSecondary">
                {t(`roles.${m.role}` as Parameters<typeof t>[0])}
              </AppText>
            </View>
            {PERM_KEYS.map((key) => (
              <View key={key} style={styles.permRow}>
                <AppText variant="body">{t(PERM_LABEL[key])}</AppText>
                <Switch
                  accessibilityLabel={t(PERM_LABEL[key])}
                  value={draft[key]}
                  disabled={savingId === m.user_id}
                  onValueChange={(value) =>
                    setDrafts((d) => ({
                      ...d,
                      [m.user_id]: { ...draft, [key]: value },
                    }))
                  }
                />
              </View>
            ))}
            {dirty ? (
              <Button
                title={t("common.save")}
                size="md"
                loading={savingId === m.user_id}
                onPress={() => void save(m.user_id, draft)}
              />
            ) : null}
          </View>
        );
      })}

      {formError ? (
        <AppText variant="body" color="danger" accessibilityLiveRegion="polite">
          {formError}
        </AppText>
      ) : null}

      <Button
        title={t("common.continue")}
        onPress={() => router.push("/onboarding/notifications")}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: theme.spacing.s,
    marginBottom: theme.spacing.l,
  },
  note: {
    backgroundColor: theme.colors.beige,
    borderRadius: theme.radius.l,
    padding: theme.spacing.m,
    marginBottom: theme.spacing.s,
  },
  memberCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.l,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: theme.spacing.m,
    gap: theme.spacing.xs,
    marginVertical: theme.spacing.s,
  },
  memberHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: theme.spacing.xs,
  },
  permRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: theme.touchTarget.standard,
  },
});
