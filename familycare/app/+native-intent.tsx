// Normalises URLs that open the app (custom scheme / system intents) before
// Expo Router tries to match them against files in app/.
// Auth and invite links are fully processed by handleIncomingUrl() in the root
// layout; this only makes sure the router lands on a real route meanwhile.
import { getAuthLinkRoute } from "@/features/auth/deepLinks";

export function redirectSystemPath({
  path,
}: {
  path: string;
  initial: boolean;
}): string {
  try {
    const authRoute = getAuthLinkRoute(path);
    if (authRoute) return `/${authRoute}`;

    // familycare://invite?token=... has no screen of its own: park on the
    // root while the root layout stores the token and opens onboarding.
    if (/^(?:[a-z][a-z0-9+.-]*:)?\/*invite(?:[/?#]|$)/i.test(path)) return "/";

    // Bare scheme launch (familycare:///) or empty path.
    if (!path || /^(?:[a-z][a-z0-9+.-]*:)?\/*$/i.test(path)) return "/";

    return path;
  } catch {
    return "/";
  }
}
