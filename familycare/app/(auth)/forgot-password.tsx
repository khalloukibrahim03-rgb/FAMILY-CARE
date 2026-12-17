import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { router } from "expo-router";

import { mapAuthError, requestPasswordReset } from "@/features/auth/api";
import { resetRequestSchema } from "@/features/auth/schemas";
import { t } from "@/shared/i18n";
import { theme } from "@/shared/theme";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";
import { Screen } from "@/shared/ui/Screen";
import { AppText } from "@/shared/ui/Text";

export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState("");
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  async function submit() {
    const parsed = resetRequestSchema.safeParse({ email });
    if (!parsed.success) {
      setErrorKey(parsed.error.issues[0]?.message ?? "auth.error.required");
      return;
    }
    setErrorKey(null);
    setLoading(true);
    try {
      await requestPasswordReset(parsed.data);
      setSent(true);
    } catch (error) {
      setErrorKey(mapAuthError(error) as never);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <View style={styles.header}>
        <AppText variant="display" tKey="auth.forgotPassword" />
      </View>

      {sent ? (
        <>
          <AppText variant="body" color="textSecondary" tKey="auth.resetSent" />
          <Button
            title={t("auth.signIn")}
            onPress={() => router.replace("/sign-in")}
          />
        </>
      ) : (
        <>
          <Input
            label={t("auth.email")}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
            errorKey={(errorKey as never) ?? null}
          />
          <Button
            title={t("auth.sendResetLink")}
            onPress={submit}
            loading={loading}
            accessibilityLabel={t("auth.sendResetLink")}
          />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: theme.spacing.s,
    marginTop: theme.spacing.xxl,
    marginBottom: theme.spacing.l,
  },
});
