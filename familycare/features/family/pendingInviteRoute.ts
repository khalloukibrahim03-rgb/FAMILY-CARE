export type RecoveryRoute = "reset-password" | "auth/callback";

export function getPostAuthDestination(hasPendingInvite: boolean): string {
  return hasPendingInvite ? "/onboarding/decide" : "/";
}

export function getRecoveryDestination(
  route: RecoveryRoute,
  hasPendingInvite: boolean,
): string {
  if (route === "reset-password") return "/reset-password";
  return getPostAuthDestination(hasPendingInvite);
}
