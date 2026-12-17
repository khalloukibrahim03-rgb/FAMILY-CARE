import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Link, router } from "expo-router";

import { mapAuthError, signUp } from "@/features/auth/api";
import { signUpSchema, type SignUpInput } from "@/features/auth/schemas";
import { hydratePendingInvite, usePendingInvite } from "@/features/family/pendingInvite";
import { getPostAuthDestination } from "@/features/family/pendingInviteRoute";
import { t } from "@/shared/i18n";
import { theme } from "@/shared/theme";
import { BrandMark } from "@/shared/ui/BrandMark";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";
import { LegalLinks } from "@/shared/ui/LegalLinks";
import { Screen } from "@/shared/ui/Screen";
import { AppText } from "@/shared/ui/Text";

export default function SignUpScreen() {
  const [form, setForm] = useState<SignUpInput>({
    fullName: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  const [errors, setErrors] = useState<Partial<Record<keyof SignUpInput, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);

  async function submit() {
    setFormError(null);
    const parsed = signUpSchema.safeParse(form);
    if (!parsed.success) {
      const next: Partial<Record<keyof SignUpInput, string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof SignUpInput;
        next[key] ??= issue.message;
      }
      setErrors(next);
      return;
    }
    setErrors({});
    setLoading(true);
    try {
      const session = await signUp(parsed.data);
      if (session) {
        await hydratePendingInvite();
        router.replace(getPostAuthDestination(!!usePendingInvite.getState().token));
      } else {
        setSubmitted(true);
      }
    } catch (error) {
      setFormError(t(mapAuthError(error) as Parameters<typeof t>[0]));
    } finally {
      setLoading(false);
    }
  }

  if (submitted) {
    return (
      <Screen>
        <View style={styles.header}>
          <BrandMark size={48} />
          <AppText variant="display" tKey="auth.welcomeTitle" />
          <AppText variant="body" color="textSecondary" tKey="auth.emailVerification" />
        </View>
        <Button title={t("auth.signIn")} onPress={() => router.replace("/sign-in")} />
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={styles.header}>
        <AppText variant="display" tKey="auth.signUpTitle" />
        <AppText variant="body" color="textSecondary" tKey="auth.signUpSubtitle" />
      </View>

      <Input
        label={t("auth.fullName")}
        autoCapitalize="words"
        autoComplete="name"
        value={form.fullName}
        onChangeText={(fullName) => setForm((f) => ({ ...f, fullName }))}
        errorKey={(errors.fullName as never) ?? null}
      />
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
        autoComplete="new-password"
        value={form.password}
        onChangeText={(password) => setForm((f) => ({ ...f, password }))}
        errorKey={(errors.password as never) ?? null}
      />
      <Input
        label={t("auth.confirmPassword")}
        secureTextEntry
        value={form.confirmPassword}
        onChangeText={(confirmPassword) => setForm((f) => ({ ...f, confirmPassword }))}
        errorKey={(errors.confirmPassword as never) ?? null}
      />

      {formError ? (
        <AppText variant="body" color="danger" accessibilityLiveRegion="polite">
          {formError}
        </AppText>
      ) : null}

      <Button
        title={t("auth.signUp")}
        onPress={submit}
        loading={loading}
        accessibilityLabel={t("auth.signUp")}
      />

      <LegalLinks />

      <Link href="/sign-in" asChild>
        <AppText variant="body" tKey="auth.haveAccount" />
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
