// Screen container: safe area + consistent background and padding.
import { useEffect } from "react";
import { StyleSheet, View, type ViewProps } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { hydrateLocale, useLocale } from "@/shared/i18n";
import { theme } from "@/shared/theme";

export type ScreenProps = ViewProps & {
  padded?: boolean;
};

export function Screen({ padded = true, style, ...rest }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const locale = useLocale();
  useEffect(() => {
    void hydrateLocale();
  }, []);
  return (
    <View
      {...rest}
      style={[
        styles.base,
        {
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
          direction: locale === "ar" ? "rtl" : "ltr",
        },
        padded && styles.padded,
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  base: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  padded: {
    paddingHorizontal: theme.spacing.l,
  },
});
