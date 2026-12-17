import { useCallback, useEffect, useRef } from "react";
import { focusManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack, useRootNavigationState, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { AppState, Linking, Platform } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { handleRecoveryUrl } from "@/features/auth/api";
import { getAuthLinkRoute, getDeepLinkQueryParam, getDeepLinkRoute } from "@/features/auth/deepLinks";
import { SessionProvider } from "@/features/auth/hooks";
import { hydratePendingInvite, usePendingInvite } from "@/features/family/pendingInvite";
import { getRecoveryDestination } from "@/features/family/pendingInviteRoute";
import { attachConnectivity } from "@/services/connectivity";
import { installGlobalErrorHandlers } from "@/services/monitoring";
import { theme } from "@/shared/theme";
import { ErrorBoundary } from "@/shared/ui/ErrorBoundary";
import { OfflineBanner } from "@/shared/ui/OfflineBanner";

if (Platform.OS !== "web") {
  focusManager.setFocused(AppState.currentState === "active");
  focusManager.setEventListener((handleFocus) => {
    const subscription = AppState.addEventListener("change", state => {
      handleFocus(state === "active");
    });
    return () => subscription.remove();
  });
}

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 2, staleTime: 30_000 } },
});

attachConnectivity(queryClient);
installGlobalErrorHandlers();

async function handleIncomingUrl(
  url: string,
  navigate: (path: string) => void,
): Promise<void> {
  await hydratePendingInvite();
  const route = getDeepLinkRoute(url);
  const token = getDeepLinkQueryParam(url, "token");

  if (route === "invite" && token) {
    await usePendingInvite.getState().setToken(token);
    navigate("/onboarding/decide");
    return;
  }

  const authRoute = getAuthLinkRoute(url);
  if (authRoute) {
    try {
      const handled = await handleRecoveryUrl(url);
      if (handled) {
        navigate(
          getRecoveryDestination(authRoute, !!usePendingInvite.getState().token),
        );
      }
    } catch {
      // Invalid, expired, or already-used auth links must not create a session.
    }
  }
}

export default function RootLayout() {
  const router = useRouter();
  const rootNavigationState = useRootNavigationState();
  const pendingUrlRef = useRef<string | null>(null);
  const lastHandledUrlRef = useRef<string | null>(null);

  useEffect(() => {
    void hydratePendingInvite();
  }, []);

  // Android can deliver the cold-start URL before Expo Router has mounted its
  // navigation container. Queue it instead of silently losing the callback.
  const processUrl = useCallback((url: string) => {
    if (!rootNavigationState?.key) {
      pendingUrlRef.current = url;
      return;
    }
    // Android may deliver the same cold-start link through both APIs.
    if (lastHandledUrlRef.current === url) return;
    lastHandledUrlRef.current = url;
    void handleIncomingUrl(url, (path) => router.replace(path));
  }, [rootNavigationState?.key, router]);

  useEffect(() => {
    const sub = Linking.addEventListener("url", ({ url }) => processUrl(url));
    void Linking.getInitialURL().then((url) => {
      if (url) processUrl(url);
    });
    return () => sub.remove();
  }, [processUrl]);

  useEffect(() => {
    if (!rootNavigationState?.key || !pendingUrlRef.current) return;
    const pendingUrl = pendingUrlRef.current;
    pendingUrlRef.current = null;
    processUrl(pendingUrl);
  }, [rootNavigationState?.key, processUrl]);

  return (
    <QueryClientProvider client={queryClient}>
      <SafeAreaProvider>
        <ErrorBoundary>
          <SessionProvider>
            <StatusBar style="dark" />
            <OfflineBanner />
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: theme.colors.background },
              }}
            >
              <Stack.Screen name="(auth)" />
              <Stack.Screen name="onboarding" />
              <Stack.Screen name="(app)" />
            </Stack>
          </SessionProvider>
        </ErrorBoundary>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}
