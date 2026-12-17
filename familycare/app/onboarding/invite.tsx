// Onboarding Step 5 (§5): invite relatives via secure invitation links.
// Raw tokens exist only in the shared link; the DB stores SHA-256 hashes.
import { useState } from "react";
import { Clipboard, Platform, Pressable, Share, StyleSheet, View } from "react-native";
import { router } from "expo-router";

import {
  createInvitation,
  invitationLink,
  mapFamilyError,
  revokeInvitation,
} from "@/features/family/api";
import { useFamilyMembers, useInvitations, useMyFamily, useInvalidateFamily } from "@/features/family/hooks";
import { inviteSchema, type InviteRole } from "@/features/family/schemas";
import { t } from "@/shared/i18n";
import { theme } from "@/shared/theme";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";
import { OnboardingProgress } from "@/shared/ui/OnboardingProgress";
import { Screen } from "@/shared/ui/Screen";
import { AppText } from "@/shared/ui/Text";

const STEP = 5;
const TOTAL = 8;
const ROLES: InviteRole[] = ["admin", "parent", "member"];

export default function InviteScreen() {
  const { family } = useMyFamily();
  const members = useFamilyMembers(family?.family.id);
  const invitations = useInvitations(family?.family.id);
  const invalidateFamily = useInvalidateFamily();

  const [email, setEmail] = useState("");
  const [role, setRole] = useState<InviteRole>("member");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [createdToken, setCreatedToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);

  const isAdmin = members.some(
    (m) => m.role === "owner" || m.role === "admin",
  );

  async function submit() {
    setFormError(null);
    if (!family) return;
    const parsed = inviteSchema.safeParse({ email, role });
    if (!parsed.success) {
      setEmailError(parsed.error.issues[0]?.message ?? "auth.error.required");
      return;
    }
    setEmailError(null);
    setLoading(true);
    try {
      const token = await createInvitation({
        familyId: family.family.id,
        email: parsed.data.email,
        role: parsed.data.role,
      });
      setCreatedToken(token);
      invalidateFamily();
    } catch (error) {
      setFormError(t(mapFamilyError(error) as Parameters<typeof t>[0]));
    } finally {
      setLoading(false);
    }
  }

  async function share() {
    if (!createdToken) return;
    try {
      await Share.share({ message: invitationLink(createdToken) });
    } catch {
      // sharing cancelled — nothing to do
    }
  }

  function copyToken() {
    if (!createdToken) return;
    if (Platform.OS === "web") {
      void navigator.clipboard?.writeText(createdToken).catch(() => undefined);
    } else {
      Clipboard.setString(createdToken);
    }
    setCopied(true);
  }

  async function revoke(id: string) {
    try {
      await revokeInvitation(id);
      invalidateFamily();
    } catch (error) {
      setFormError(t(mapFamilyError(error) as Parameters<typeof t>[0]));
    }
  }

  return (
    <Screen>
      <OnboardingProgress step={STEP} total={TOTAL} labelKey="onboarding.invite.title" />
      <View style={styles.header}>
        <AppText variant="display" tKey="onboarding.invite.title" />
        <AppText variant="body" color="textSecondary" tKey="onboarding.invite.subtitle" />
      </View>

      {createdToken ? (
        <View style={styles.createdCard}>
          <AppText variant="body" color="success" tKey="onboarding.invite.created" />
          <AppText variant="caption" color="textSecondary" selectable>
            {createdToken}
          </AppText>
          <View style={styles.createdActions}>
            <Button title={t("onboarding.invite.share")} onPress={share} />
            <Button
              title={copied ? "✓" : t("common.copy")}
              variant="secondary"
              onPress={copyToken}
            />
          </View>
        </View>
      ) : null}

      <Input
        label={t("onboarding.invite.emailLabel")}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
        errorKey={(emailError as never) ?? null}
      />

      <AppText variant="bodyStrong" tKey="onboarding.invite.roleLabel" />
      <View style={styles.roleRow}>
        {ROLES.map((r) => (
          <Pressable
            key={r}
            accessibilityRole="radio"
            accessibilityState={{ selected: r === role }}
            onPress={() => setRole(r)}
            style={[styles.chip, r === role ? styles.chipActive : null]}
          >
            <AppText variant="bodyStrong" color={r === role ? "forest" : "textSecondary"}>
              {t(`roles.${r}` as Parameters<typeof t>[0])}
            </AppText>
          </Pressable>
        ))}
      </View>
      <AppText variant="caption" color="textSecondary">
        {t(`roles.${role}Description` as Parameters<typeof t>[0])}
      </AppText>

      {formError ? (
        <AppText variant="body" color="danger" accessibilityLiveRegion="polite">
          {formError}
        </AppText>
      ) : null}

      <Button title={t("onboarding.invite.send")} onPress={submit} loading={loading} />

      <View style={styles.pendingBlock}>
        <AppText variant="heading" tKey="onboarding.invite.pending" />
        {invitations.length === 0 ? (
          <AppText variant="body" color="textSecondary" tKey="onboarding.invite.noneYet" />
        ) : (
          invitations.map((inv) => (
            <View key={inv.id} style={styles.pendingRow}>
              <View style={styles.pendingInfo}>
                <AppText variant="bodyStrong">{inv.email}</AppText>
                <AppText variant="caption" color="textSecondary">
                  {`${t(`roles.${inv.role}` as Parameters<typeof t>[0])} · ${t(
                    "onboarding.invite.expiresNote",
                  )} ${new Date(inv.expires_at).toLocaleDateString()}`}
                </AppText>
              </View>
              <Button
                title={t("onboarding.invite.revoke")}
                variant="danger"
                size="md"
                onPress={() => void revoke(inv.id)}
              />
            </View>
          ))
        )}
      </View>

      <Button
        title={t("common.continue")}
        variant="ghost"
        onPress={() => router.push("/onboarding/permissions")}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: theme.spacing.s,
    marginBottom: theme.spacing.l,
  },
  createdCard: {
    backgroundColor: theme.colors.sageSoft,
    borderRadius: theme.radius.l,
    padding: theme.spacing.m,
    gap: theme.spacing.s,
    marginBottom: theme.spacing.s,
  },
  createdActions: {
    flexDirection: "row",
    gap: theme.spacing.s,
  },
  roleRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: theme.spacing.s,
    marginVertical: theme.spacing.s,
  },
  chip: {
    borderRadius: theme.radius.pill,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    paddingHorizontal: theme.spacing.m,
    minHeight: theme.touchTarget.standard,
    justifyContent: "center",
  },
  chipActive: {
    borderColor: theme.colors.forest,
    backgroundColor: theme.colors.sageSoft,
  },
  pendingBlock: {
    marginTop: theme.spacing.l,
    gap: theme.spacing.s,
  },
  pendingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.l,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: theme.spacing.m,
  },
  pendingInfo: {
    flex: 1,
    gap: theme.spacing.xs,
    marginEnd: theme.spacing.s,
  },
});
