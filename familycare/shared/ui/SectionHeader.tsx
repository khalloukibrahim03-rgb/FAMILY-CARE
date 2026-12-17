import { Pressable, StyleSheet, View } from "react-native";

import { theme } from "@/shared/theme";
import type { StringKey } from "@/shared/i18n";
import { t } from "@/shared/i18n";
import { AppText } from "./Text";

/** Section title with an optional "See all" action on the opposite edge. */
export function SectionHeader({
  tKey,
  onSeeAll,
}: {
  tKey: StringKey;
  onSeeAll?: () => void;
}) {
  return (
    <View style={styles.row}>
      <AppText variant="heading" tKey={tKey} />
      {onSeeAll ? (
        <Pressable accessibilityRole="button" hitSlop={10} onPress={onSeeAll}>
          <AppText variant="bodyStrong" color="forest" tKey="dashboard.seeAll" accessibilityLabel={t("dashboard.seeAll")} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: theme.spacing.s,
  },
});
