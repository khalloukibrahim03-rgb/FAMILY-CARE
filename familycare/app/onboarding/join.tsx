// Onboarding (§4): join an existing family via secure invitation token.
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { router } from "expo-router";

import { acceptInvitation, mapFamilyError } from "@/features/family/api";
import { useInvalidateFamily, useMyFamily } from "@/features/family/hooks";
import { usePendingInvite } from "@/features/family/pendingInvite";
import { joinSchema } from "@/features/family/schemas";
import { t } from "@/shared/i18n";
import { theme } from "@/shared/theme";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";
import { OnboardingProgress } from "@/shared/ui/OnboardingProgress";
import { Screen } from "@/shared/ui/Screen";
import { AppText } from "@/shared/ui/Text";

const STEP = 3;
const TOTAL = 8;

export default function JoinFamilyScreen() {
  const pendingToken = usePendingInvite((s) => s.token);
  const setPendingToken = usePendingInvite((s) => s.setToken);
  const setOnboardingActive = usePendingInvite((s) => s.setOnboardingActive);
  const [useManualToken, setUseManualToken] = useState(false);
  const [token, setToken] = useState("");
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const invalidateFamily = useInvalidateFamily();
  const { family, refetch: refetchFamilies, setActiveFamily } = useMyFamily();

  async function submit() {
    setErrorKey(null);
    const parsed = joinSchema.safeParse({ token: token || (!useManualToken ? pendingToken : null) || "" });
    if (!parsed.success) {
      setErrorKey(parsed.error.issues[0]?.message ?? "family.error.invalidToken");
      return;
    }
    setLoading(true);
    try {
      const joinedFamilyId = await acceptInvitation(parsed.data.token);
      await setPendingToken(null);
      setOnboardingActive(true);
      await refetchFamilies();
      await setActiveFamily(joinedFamilyId);
      invalidateFamily();
      router.replace("/onboarding/permissions");
    } catch (error) {
      setErrorKey(mapFamilyError(error) as never);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <OnboardingProgress step={STEP} total={TOTAL} labelKey="onboarding.join.title" />
      <View style={styles.header}>
        <AppText variant="display" tKey="onboarding.join.title" />
        <AppText variant="body" color="textSecondary" tKey="onboarding.join.subtitle" />
      </View>

      {pendingToken ? (
        <View style={styles.note}>
          <AppText variant="body" color="textSecondary" tKey="onboarding.join.pendingHint" />
        </View>
      ) : null}

      <Input
        label={t("onboarding.join.tokenLabel")}
        autoCapitalize="none"
        autoCorrect={false}
        value={pendingToken && !useManualToken && !token ? pendingToken : token}
        onChangeText={setToken}
        errorKey={(errorKey as never) ?? null}
        editable={!pendingToken || useManualToken}
      />

      {pendingToken && !useManualToken ? (
        <Button
          title={t("onboarding.join.useDifferentCode")}
          variant="ghost"
          size="md"
          onPress={async () => {
            await setPendingToken(null);
            setOnboardingActive(true);
            setUseManualToken(true);
            setToken("");
          }}
        />
      ) : null}

      {family ? (
        <Button
          title={t("onboarding.join.returnToFamily")}
          variant="ghost"
          size="md"
          onPress={async () => {
            await setPendingToken(null);
            setOnboardingActive(false);
            router.replace("/");
          }}
        />
      ) : null}

      <Button
        title={t("onboarding.join.accept")}
        onPress={submit}
        loading={loading}
        accessibilityLabel={t("onboarding.join.accept")}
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
    backgroundColor: theme.colors.sageSoft,
    borderRadius: theme.radius.l,
    padding: theme.spacing.m,
    marginBottom: theme.spacing.s,
  },
});
