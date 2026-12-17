function parseDeepLink(url: string): URL | null {
  try {
    const parsed = new URL(url);
    // Only accept links addressed to this app's registered custom scheme.
    if (parsed.protocol !== "familycare:") return null;
    return parsed;
  } catch {
    return null;
  }
}

export function getDeepLinkRoute(url: string): string {
  const parsed = parseDeepLink(url);
  if (!parsed) return "";
  // familycare://invite uses the hostname; triple-slash URLs use pathname.
  return [parsed.hostname, parsed.pathname]
    .filter(Boolean)
    .join("/")
    .split("/")
    .filter(Boolean)
    .join("/");
}

export function getDeepLinkQueryParam(url: string, key: string): string | null {
  return parseDeepLink(url)?.searchParams.get(key) ?? null;
}

export function getAuthCallbackParams(url: string): {
  accessToken?: string;
  refreshToken?: string;
  code?: string;
} {
  const parsed = parseDeepLink(url);
  if (!parsed) return {};
  const fragmentParams = new URLSearchParams(parsed.hash.replace(/^#/, ""));
  const read = (key: string): string | undefined =>
    parsed.searchParams.get(key) ?? fragmentParams.get(key) ?? undefined;
  return {
    accessToken: read("access_token"),
    refreshToken: read("refresh_token"),
    code: read("code"),
  };
}

export type AuthLinkRoute = "reset-password" | "auth/callback";

// Classifies links that carry an auth result. A link that has auth parameters
// but no recognisable path (for example familycare:/// when the Supabase
// redirect falls back to the Site URL) is treated as an auth callback so the
// session is still established instead of being dropped.
export function getAuthLinkRoute(url: string): AuthLinkRoute | null {
  const route = getDeepLinkRoute(url);
  if (route === "reset-password" || route === "auth/callback") return route;
  if (route === "") {
    const { accessToken, refreshToken, code } = getAuthCallbackParams(url);
    if (code || (accessToken && refreshToken)) return "auth/callback";
  }
  return null;
}
