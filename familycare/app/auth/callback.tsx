import { t } from "@/shared/i18n";
import { useEffect, useState } from "react";
import { ActivityIndicator, View, StyleSheet } from "react-native";
import { router } from "expo-router";

import { useSession } from "@/features/auth/hooks";
import { theme } from "@/shared/theme";
import { Button } from "@/shared/ui/Button";
import { Screen } from "@/shared/ui/Screen";
import { AppText } from "@/shared/ui/Text";

/**
 * Supabase email confirmation links target familycare://auth/callback.
 * The root layout consumes the incoming URL, exchanges the PKCE code (or
 * installs the token session), and redirects to the app. This route must
 * exist so Expo Router does not render its Unmatched Route screen first.
 */
export default function AuthCallbackScreen() {
  const { session, initialized } = useSession();
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    if (initialized && session) {
      router.replace("/");
      return;
    }

    const timeout = setTimeout(() => setTimedOut(true), 15000);
    return () => clearTimeout(timeout);
  }, [initialized, session]);

  return (
    <Screen>
      <View style={styles.container}>
        {!timedOut ? (
          <>
            <ActivityIndicator size="large" color={theme.colors.forest} />
            <AppText variant="title" tKey="auth.callback.confirmingTitle" />
            <AppText variant="body" color="textSecondary" tKey="auth.callback.confirmingBody" />
          </>
        ) : (
          <>
            <AppText variant="title" tKey="auth.callback.failedTitle" />
            <AppText variant="body" color="textSecondary" tKey="auth.callback.failedBody" />
            <Button
              title={t("auth.callback.returnToSignIn")}
              onPress={() => router.replace("/sign-in")}
            />
          </>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: theme.spacing.l,
  },
});
