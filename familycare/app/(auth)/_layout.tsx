// Auth area: redirects signed-in users to the protected area.
import { Redirect, Stack, usePathname } from "expo-router";

import { useSession } from "@/features/auth/hooks";
import { theme } from "@/shared/theme";

// Welcome is the product entry screen (§4 step 1).
export const unstable_settings = {
  initialRouteName: "welcome",
};

export default function AuthLayout() {
  const { session, initialized } = useSession();
  const pathname = usePathname();
  const isPasswordReset = pathname === "/reset-password";
  if (initialized && session && !isPasswordReset) {
    return <Redirect href="/" />;
  }
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.colors.background },
      }}
    />
  );
}
