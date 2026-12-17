// Text input with label + error, accessible by default.
import { StyleSheet, TextInput, View, type TextInputProps } from "react-native";

import { t, type StringKey, useLocale } from "@/shared/i18n";
import { theme } from "@/shared/theme";
import { AppText } from "./Text";

export type InputProps = TextInputProps & {
  label: string;
  errorKey?: StringKey | null;
};

export function Input({ label, errorKey, style, ...rest }: InputProps) {
  const locale = useLocale();
  return (
    <View style={styles.container}>
      <AppText variant="bodyStrong">{label}</AppText>
      <TextInput
        {...rest}
        accessibilityLabel={label}
        placeholderTextColor={theme.colors.textSecondary}
        style={[
          styles.input,
          {
            writingDirection: locale === "ar" ? "rtl" : "ltr",
            textAlign: "auto",
          },
          errorKey ? styles.inputError : null,
          style,
        ]}
      />
      {errorKey ? (
        <AppText variant="caption" color="danger">
          {t(errorKey)}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginVertical: theme.spacing.s,
  },
  input: {
    minHeight: theme.touchTarget.standard,
    borderRadius: theme.radius.m,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    paddingHorizontal: theme.spacing.m,
    fontSize: theme.typography.body.fontSize,
    color: theme.colors.text,
    marginTop: theme.spacing.xs,
  },
  inputError: {
    borderColor: theme.colors.danger,
  },
});
