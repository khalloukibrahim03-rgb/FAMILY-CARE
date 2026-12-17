// Persistent bottom navigation: Home, Family, a raised "+" to share a moment,
// Alerts and More (settings). Shown only on the main screens.
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { t, type StringKey } from "@/shared/i18n";
import { theme } from "@/shared/theme";
import { AppText } from "./Text";

export type NavTab = "home" | "family" | "alerts" | "more";

type Item = { tab: NavTab; key: StringKey; glyph: string; href: Href };

const LEFT: Item[] = [
  { tab: "home", key: "nav.home", glyph: "🏠", href: "/" },
  { tab: "family", key: "nav.family", glyph: "👨‍👩‍👧", href: "/council" },
];
const RIGHT: Item[] = [
  { tab: "alerts", key: "nav.alerts", glyph: "🔔", href: "/notifications" },
  { tab: "more", key: "nav.more", glyph: "⋯", href: "/settings" },
];

export function BottomNav({ active }: { active: NavTab }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const renderItem = (item: Item) => {
    const selected = item.tab === active;
    return (
      <Pressable
        key={item.tab}
        accessibilityRole="tab"
        accessibilityState={{ selected }}
        accessibilityLabel={t(item.key)}
        onPress={() => router.replace(item.href)}
        style={styles.item}
      >
        <Text style={[styles.glyph, !selected && styles.dim]}>{item.glyph}</Text>
        <AppText
          variant="caption"
          color={selected ? "forest" : "textSecondary"}
          style={selected ? styles.activeLabel : undefined}
          tKey={item.key}
        />
      </Pressable>
    );
  };

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, theme.spacing.s) }]}>
      {LEFT.map(renderItem)}
      <View style={styles.centerSlot}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("nav.newPost")}
          onPress={() => router.push("/council/new-post")}
          style={({ pressed }) => [styles.fab, pressed && styles.fabPressed]}
        >
          <Text style={styles.plus}>+</Text>
        </Pressable>
      </View>
      {RIGHT.map(renderItem)}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "flex-end",
    backgroundColor: theme.colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.colors.border,
    paddingTop: theme.spacing.s,
    paddingHorizontal: theme.spacing.s,
    ...theme.shadow.card,
  },
  item: {
    flex: 1,
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 2,
    minHeight: theme.touchTarget.standard,
    paddingBottom: 2,
  },
  glyph: { fontSize: 22, lineHeight: 28 },
  dim: { opacity: 0.55 },
  activeLabel: { fontWeight: "700" },
  centerSlot: { flex: 1, alignItems: "center" },
  fab: {
    width: 56,
    height: 56,
    borderRadius: 28,
    marginTop: -22,
    backgroundColor: theme.colors.forest,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 4,
    borderColor: theme.colors.background,
    ...theme.shadow.card,
  },
  fabPressed: { opacity: 0.9, transform: [{ scale: 0.97 }] },
  plus: { color: theme.colors.white, fontSize: 30, lineHeight: 34, fontWeight: "600" },
});
