import { StyleSheet, View } from "react-native";

import { theme } from "@/shared/theme";
import { AppText } from "./Text";

export type PillTone = "neutral" | "success" | "warning" | "danger" | "info";

const TONES: Record<PillTone, { bg: string; fg: keyof typeof theme.colors }> = {
  neutral: { bg: theme.colors.surfaceMuted, fg: "textSecondary" },
  success: { bg: theme.colors.successSoft, fg: "success" },
  warning: { bg: theme.colors.accentSoft, fg: "accentInk" },
  danger: { bg: theme.colors.dangerSoft, fg: "danger" },
  info: { bg: theme.colors.sageSoft, fg: "forest" },
};

export function Pill({ label, tone = "neutral" }: { label: string; tone?: PillTone }) {
  const c = TONES[tone];
  return (
    <View style={[styles.pill, { backgroundColor: c.bg }]}>
      <AppText variant="caption" color={c.fg} style={styles.text}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: "flex-start",
    borderRadius: theme.radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  text: { fontWeight: "600" },
});
