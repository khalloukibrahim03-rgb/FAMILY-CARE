// Onboarding Step 3 (§4): create a family or join an existing one.
import { useEffect } from "react";
import { StyleSheet, Pressable, View } from "react-native";
import { router } from "expo-router";

import { usePendingInvite } from "@/features/family/pendingInvite";
import { t } from "@/shared/i18n";
import { theme } from "@/shared/theme";
import { OnboardingProgress } from "@/shared/ui/OnboardingProgress";
import { Screen } from "@/shared/ui/Screen";
import { AppText } from "@/shared/ui/Text";

const STEP = 3;
const TOTAL = 8;

export default function DecideScreen() {
  const pendingToken = usePendingInvite((s) => s.token);
  const setOnboardingActive = usePendingInvite((s) => s.setOnboardingActive);

  // An invite link was opened before sign-in: jump straight to joining.
  useEffect(() => {
    if (pendingToken) router.replace("/onboarding/join");
  }, [pendingToken]);

  return (
    <Screen>
      <OnboardingProgress step={STEP} total={TOTAL} labelKey="onboarding.decide.title" />
      <View style={styles.header}>
        <AppText variant="display" tKey="onboarding.decide.title" />
        <AppText variant="body" color="textSecondary" tKey="onboarding.decide.subtitle" />
      </View>

      <Pressable
        accessibilityRole="button"
        style={({ pressed }) => [styles.card, pressed && styles.pressed]}
        onPress={() => {
          setOnboardingActive(true);
          router.push("/onboarding/create-family");
        }}
      >
        <AppText variant="title" tKey="onboarding.decide.createTitle" />
        <AppText variant="body" color="textSecondary" tKey="onboarding.decide.createBody" />
      </Pressable>

      <Pressable
        accessibilityRole="button"
        style={({ pressed }) => [styles.card, pressed && styles.pressed]}
        onPress={() => {
          setOnboardingActive(true);
          router.push("/onboarding/join");
        }}
      >
        <AppText variant="title" tKey="onboarding.decide.joinTitle" />
        <AppText variant="body" color="textSecondary" tKey="onboarding.decide.joinBody" />
      </Pressable>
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
    padding: theme.spacing.l,
    gap: theme.spacing.xs,
    marginVertical: theme.spacing.s,
    minHeight: theme.touchTarget.standard * 2,
  },
  pressed: {
    opacity: 0.9,
  },
});
