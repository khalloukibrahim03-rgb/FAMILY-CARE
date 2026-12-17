// Onboarding progress header (§4): step dots + caption. Parent-friendly.
import { StyleSheet, View } from "react-native";

import { t, type StringKey } from "@/shared/i18n";
import { theme } from "@/shared/theme";
import { AppText } from "./Text";

export type OnboardingProgressProps = {
  step: number; // 1-based
  total: number;
  labelKey?: StringKey;
};

export function OnboardingProgress({ step, total, labelKey }: OnboardingProgressProps) {
  return (
    <View style={styles.container} accessibilityRole="header">
      <View style={styles.dots} accessibilityElementsHidden>
        {Array.from({ length: total }, (_, i) => (
          <View
            key={i}
            style={[styles.dot, i < step ? styles.dotDone : null]}
          />
        ))}
      </View>
      <AppText variant="caption" color="textSecondary">
        {t("onboarding.stepProgress").replace("{step}", String(step)).replace("{total}", String(total))}
        {labelKey ? ` — ${t(labelKey)}` : ""}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: theme.spacing.s,
    marginTop: theme.spacing.l,
    marginBottom: theme.spacing.m,
  },
  dots: {
    flexDirection: "row",
    gap: theme.spacing.s,
  },
  dot: {
    flex: 1,
    height: 6,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.border,
  },
  dotDone: {
    backgroundColor: theme.colors.forest,
  },
});
