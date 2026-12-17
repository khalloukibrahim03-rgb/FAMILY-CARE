// Typography component: variants map to theme tokens only.
import type { ReactNode } from "react";
import { StyleSheet, Text as RNText, type TextProps } from "react-native";

import { t, type StringKey, useLocale } from "@/shared/i18n";
import { theme } from "@/shared/theme";

type Variant = keyof typeof theme.typography;

export type AppTextProps = TextProps & {
  variant?: Variant;
  color?: keyof typeof theme.colors;
  // i18n key convenience: <AppText tKey="auth.signIn" />
  tKey?: StringKey;
  children?: ReactNode;
};

export function AppText({
  variant = "body",
  color = "text",
  tKey,
  style,
  children,
  ...rest
}: AppTextProps) {
  const locale = useLocale();
  const family = fontFor(variantStyles[variant].fontWeight);
  return (
    <RNText
      {...rest}
      style={[
        variantStyles[variant],
        family ? { fontFamily: family, fontWeight: "normal" as const } : null,
        {
          color: theme.colors[color],
          writingDirection: locale === "ar" ? "rtl" : "ltr",
          textAlign: "auto",
        },
        style,
      ]}
    >
      {tKey ? t(tKey) : children}
    </RNText>
  );
}

function fontFor(weight: unknown): string | undefined {
  const w = String(weight ?? "400");
  if (w === "700" || w === "800" || w === "bold") return theme.fonts.bold;
  if (w === "600" || w === "500") return theme.fonts.semibold;
  return theme.fonts.regular;
}

const variantStyles = StyleSheet.create({
  display: {
    fontSize: theme.typography.display.fontSize,
    lineHeight: theme.typography.display.lineHeight,
    fontWeight: theme.typography.display.fontWeight,
  },
  title: {
    fontSize: theme.typography.title.fontSize,
    lineHeight: theme.typography.title.lineHeight,
    fontWeight: theme.typography.title.fontWeight,
  },
  heading: {
    fontSize: theme.typography.heading.fontSize,
    lineHeight: theme.typography.heading.lineHeight,
    fontWeight: theme.typography.heading.fontWeight,
  },
  body: {
    fontSize: theme.typography.body.fontSize,
    lineHeight: theme.typography.body.lineHeight,
    fontWeight: theme.typography.body.fontWeight,
  },
  bodyStrong: {
    fontSize: theme.typography.bodyStrong.fontSize,
    lineHeight: theme.typography.bodyStrong.lineHeight,
    fontWeight: theme.typography.bodyStrong.fontWeight,
  },
  caption: {
    fontSize: theme.typography.caption.fontSize,
    lineHeight: theme.typography.caption.lineHeight,
    fontWeight: theme.typography.caption.fontWeight,
  },
});
