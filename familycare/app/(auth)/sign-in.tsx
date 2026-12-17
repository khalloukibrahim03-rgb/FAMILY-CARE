import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Link, router } from "expo-router";

import { mapAuthError, signIn } from "@/features/auth/api";
import { signInSchema, type SignInInput } from "@/features/auth/schemas";
import { hydratePendingInvite, usePendingInvite } from "@/features/family/pendingInvite";
import { getPostAuthDestination } from "@/features/family/pendingInviteRoute";
import { t } from "@/shared/i18n";
import { theme } from "@/shared/theme";
import { BrandMark } from "@/shared/ui/BrandMark";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";
import { Screen } from "@/shared/ui/Screen";
import { AppText } from "@/shared/ui/Text";

export default function SignInScreen() {
  const [form, setForm] = useState<SignInInput>({ email: "", password: "" });
  const [errors, setErrors] = useState<Partial<Record<keyof SignInInput, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit() {
    setFormError(null);
    const parsed = signInSchema.safeParse(form);
    if (!parsed.success) {
      const next: Partial<Record<keyof SignInInput, string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof SignInInput;
        next[key] ??= issue.message;
      }
      setErrors(next);
      return;
    }
    setErrors({});
    setLoading(true);
    try {
      await signIn(parsed.data);
      await hydratePendingInvite();
      router.replace(getPostAuthDestination(!!usePendingInvite.getState().token));
    } catch (error) {
      setFormError(t(mapAuthError(error) as Parameters<typeof t>[0]));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <View style={styles.header}>
        <BrandMark size={48} />
        <AppText variant="display" tKey="auth.signInTitle" />
        <AppText variant="body" color="textSecondary" tKey="auth.signInSubtitle" />
      </View>

      <Input
        label={t("auth.email")}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        value={form.email}
        onChangeText={(email) => setForm((f) => ({ ...f, email }))}
        errorKey={(errors.email as never) ?? null}
      />
      <Input
        label={t("auth.password")}
        secureTextEntry
        autoComplete="password"
        value={form.password}
        onChangeText={(password) => setForm((f) => ({ ...f, password }))}
        errorKey={(errors.password as never) ?? null}
      />

      {formError ? (
        <AppText variant="body" color="danger" accessibilityLiveRegion="polite">
          {formError}
        </AppText>
      ) : null}

      <Button
        title={t("auth.signIn")}
        onPress={submit}
        loading={loading}
        accessibilityLabel={t("auth.signIn")}
      />

      <Link href="/forgot-password" asChild>
        <Pressable accessibilityRole="button">
          <AppText variant="bodyStrong" color="forest" tKey="auth.forgotPassword" />
        </Pressable>
      </Link>

      <Link href="/sign-up" asChild>
        <Pressable accessibilityRole="button">
          <AppText variant="body" tKey="auth.noAccount" />
        </Pressable>
      </Link>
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
