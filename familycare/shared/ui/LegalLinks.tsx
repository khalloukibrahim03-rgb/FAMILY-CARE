import { Linking, Pressable, StyleSheet, View } from "react-native";

import { getLegalLinks } from "@/services/legal";
import { t, type StringKey } from "@/shared/i18n";
import { theme } from "@/shared/theme";
import { AppText } from "@/shared/ui/Text";

type Item = { key: StringKey; url: string };

/** Privacy policy / terms / support links. Renders nothing until configured. */
export function LegalLinks() {
  const { privacyUrl, termsUrl, supportEmail } = getLegalLinks();
  const items: Item[] = [];
  if (privacyUrl) items.push({ key: "legal.privacy", url: privacyUrl });
  if (termsUrl) items.push({ key: "legal.terms", url: termsUrl });
  if (supportEmail) items.push({ key: "legal.support", url: `mailto:${supportEmail}` });
  if (items.length === 0) return null;

  return (
    <View style={styles.row}>
      {items.map((item) => (
        <Pressable
          key={item.key}
          accessibilityRole="link"
          accessibilityLabel={t(item.key)}
          hitSlop={8}
          onPress={() => void Linking.openURL(item.url).catch(() => undefined)}
        >
          <AppText variant="caption" color="textSecondary" tKey={item.key} />
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: theme.spacing.m,
    justifyContent: "center",
    paddingVertical: theme.spacing.s,
  },
});
