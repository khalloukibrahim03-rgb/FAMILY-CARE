import { useQueryClient } from "@tanstack/react-query";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useConnectivity } from "@/services/connectivity";
import { t } from "@/shared/i18n";
import { theme } from "@/shared/theme";
import { AppText } from "./Text";

/** Slim notice shown after a network failure; tapping retries active queries. */
export function OfflineBanner() {
  const offline = useConnectivity((s) => s.offline);
  const client = useQueryClient();
  const insets = useSafeAreaInsets();
  if (!offline) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLiveRegion="polite"
      accessibilityLabel={`${t("offline.banner")} ${t("offline.retry")}`}
      onPress={() => void client.refetchQueries({ type: "active" })}
      style={[styles.bar, { paddingTop: insets.top + theme.spacing.xs }]}
    >
      <View style={styles.row}>
        <AppText variant="caption" style={styles.text}>
          {t("offline.banner")}
        </AppText>
        <AppText variant="caption" style={styles.action}>
          {t("offline.retry")}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: theme.colors.accentInk,
    paddingBottom: theme.spacing.xs,
    paddingHorizontal: theme.spacing.l,
  },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: theme.spacing.m },
  text: { color: theme.colors.white, flex: 1 },
  action: { color: theme.colors.accent, fontWeight: "700" },
});
