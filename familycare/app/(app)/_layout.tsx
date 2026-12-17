// Protected area: requires a session and a family.
// Signed-out → sign-in; signed-in without family → onboarding.
import { Redirect, Stack, useSegments } from "expo-router";
import { View } from "react-native";

import { useSession } from "@/features/auth/hooks";
import { useMyFamily } from "@/features/family/hooks";
import { t } from "@/shared/i18n";
import { theme } from "@/shared/theme";
import { BottomNav, type NavTab } from "@/shared/ui/BottomNav";
import { Button } from "@/shared/ui/Button";
import { Screen } from "@/shared/ui/Screen";
import { AppText } from "@/shared/ui/Text";

export default function ProtectedLayout() {
  const { session, initialized } = useSession();
  const { family, isPending, isError, refetch } = useMyFamily();
  const segments = useSegments();
  const parts = segments as string[];
  const routeSegment = parts[1];
  // The bottom bar belongs to the main screens only (not forms or detail views).
  const NAV_TABS: Record<string, NavTab> = {
    "": "home",
    council: "family",
    notifications: "alerts",
    settings: "more",
  };
  const navTab = parts.length <= 2 ? NAV_TABS[routeSegment ?? ""] : undefined;

  if (initialized && !session) {
    return <Redirect href="/sign-in" />;
  }
  // A failed family lookup is not proof that the user has no family.
  // Keep the user out of onboarding until the lookup succeeds.
  if (session && isError && !family) {
    return (
      <Screen>
        <AppText variant="title" color="danger">{t("common.error")}</AppText>
        <AppText variant="body" color="textSecondary">
          {t("family.membershipLoadError")}
        </AppText>
        <Button title={t("parent.requestsRetry")} onPress={() => void refetch()} />
      </Screen>
    );
  }
  if (session && !isPending && !family) {
    return <Redirect href="/onboarding/decide" />;
  }
  // While auth state or family resolution is pending, render nothing
  // (prevents flashes and redirect loops).
  if (!initialized || (session && isPending)) {
    return null;
  }
  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <View style={{ flex: 1 }}>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: theme.colors.background },
          }}
        />
      </View>
      {navTab ? <BottomNav active={navTab} /> : null}
    </View>
  );
}
