// Section icons: a glyph on a tinted disc. Glyphs are system emoji so the app
// needs no icon package; swap the body of `IconTile` for a vector icon set
// later without touching any screen.
import { StyleSheet, Text, View } from "react-native";

export type IconName =
  | "council"
  | "notifications"
  | "settings"
  | "parent"
  | "checkin"
  | "memories"
  | "help";

export type IconTone = "teal" | "coral" | "amber" | "violet" | "blue" | "green";

const GLYPHS: Record<IconName, string> = {
  council: "💬",
  notifications: "🔔",
  settings: "⚙️",
  parent: "🏠",
  checkin: "☀️",
  memories: "📷",
  help: "🤝",
};

const TONES: Record<IconTone, string> = {
  teal: "#DCE9DF", // mint
  coral: "#F4E3DA", // terracotta tint
  amber: "#F1E8CC", // sand
  violet: "#E4E7DC", // stone
  blue: "#D6E6DD", // sage
  green: "#D3E7D9", // leaf
};

export function IconTile({
  name,
  tone = "teal",
  size = 44,
}: {
  name: IconName;
  tone?: IconTone;
  size?: number;
}) {
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[styles.disc, { width: size, height: size, borderRadius: size / 2, backgroundColor: TONES[tone] }]}
    >
      <Text style={{ fontSize: size * 0.48, lineHeight: size * 0.62 }}>{GLYPHS[name]}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  disc: { alignItems: "center", justifyContent: "center" },
});
