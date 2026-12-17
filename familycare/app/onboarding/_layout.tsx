// Onboarding requires a session. Existing members may continue only for a
// pending invitation or an unfinished family setup flow.
import { Redirect, Stack } from "expo-router";

import { useSession } from "@/features/auth/hooks";
import { useMyFamily } from "@/features/family/hooks";
import { usePendingInvite } from "@/features/family/pendingInvite";
import { t } from "@/shared/i18n";
import { theme } from "@/shared/theme";
import { Button } from "@/shared/ui/Button";
import { Screen } from "@/shared/ui/Screen";
import { AppText } from "@/shared/ui/Text";

export default function OnboardingLayout() {
  const { session, initialized } = useSession();
  const { family, isPending, isError, refetch } = useMyFamily();
  const pendingInviteToken = usePendingInvite((state) => state.token);
  const inviteHydrated = usePendingInvite((state) => state.hydrated);
  const onboardingActive = usePendingInvite((state) => state.onboardingActive);

  if (!initialized || !inviteHydrated) return null;
  if (!session) return <Redirect href="/sign-in" />;
  // Never assume "no family" when the membership request itself failed.
  if (isError && !family) {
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
  if (isPending) return null;

  // An authenticated user may accept an invitation to an additional family.
  // Only redirect existing members when there is no pending invite to process.
  if (family && !pendingInviteToken && !onboardingActive) return <Redirect href="/" />;

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.colors.background },
      }}
    />
  );
}
