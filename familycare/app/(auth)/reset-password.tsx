import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { router } from "expo-router";

import { mapAuthError, updatePassword } from "@/features/auth/api";
import { resetPasswordSchema } from "@/features/auth/schemas";
import { useSession } from "@/features/auth/hooks";
import { hydratePendingInvite, usePendingInvite } from "@/features/family/pendingInvite";
import { getPostAuthDestination } from "@/features/family/pendingInviteRoute";
import { t } from "@/shared/i18n";
import { theme } from "@/shared/theme";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";
import { Screen } from "@/shared/ui/Screen";
import { AppText } from "@/shared/ui/Text";

// Reached via the recovery deep link; the recovery session is established
// by handleRecoveryUrl() in the root layout before this screen renders.
export default function ResetPasswordScreen() {
  const { session } = useSession();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  async function submit() {
    const parsed = resetPasswordSchema.safeParse({ password, confirmPassword });
    if (!parsed.success) {
      setErrorKey(parsed.error.issues[0]?.message ?? "auth.error.required");
      return;
    }
    setErrorKey(null);
    setLoading(true);
    try {
      await updatePassword(parsed.data);
      setDone(true);
    } catch (error) {
      setErrorKey(mapAuthError(error) as never);
    } finally {
      setLoading(false);
    }
  }

  if (!session) {
    return (
      <Screen>
        <AppText variant="body" color="textSecondary" tKey="auth.resetSent" />
        <Button title={t("common.back")} onPress={() => router.replace("/sign-in")} />
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={styles.header}>
        <AppText variant="display" tKey="auth.resetTitle" />
      </View>
      {done ? (
        <>
          <AppText variant="body" color="success" tKey="auth.resetDone" />
          <Button title={t("common.continue")} onPress={async () => {
            await hydratePendingInvite();
            router.replace(getPostAuthDestination(!!usePendingInvite.getState().token));
          }} />
        </>
      ) : (
        <>
          <Input
            label={t("auth.password")}
            secureTextEntry
            autoComplete="new-password"
            value={password}
            onChangeText={setPassword}
            errorKey={(errorKey as never) ?? null}
          />
          <Input
            label={t("auth.confirmPassword")}
            secureTextEntry
            value={confirmPassword}
            onChangeText={setConfirmPassword}
          />
          <Button
            title={t("auth.resetSave")}
            onPress={submit}
            loading={loading}
            accessibilityLabel={t("auth.resetSave")}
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
