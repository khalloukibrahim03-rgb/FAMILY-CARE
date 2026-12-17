// Public legal / support links. Set via EXPO_PUBLIC_* variables at build time
// (see .env.example). When a value is missing the link is simply not shown,
// but scripts/check-release-config.mjs --strict fails a store release build.

export type LegalLinks = {
  privacyUrl?: string;
  termsUrl?: string;
  supportEmail?: string;
};

function cleanHttps(value: string | undefined): string | undefined {
  const v = value?.trim();
  if (!v) return undefined;
  try {
    const url = new URL(v);
    return url.protocol === "https:" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

function cleanEmail(value: string | undefined): string | undefined {
  const v = value?.trim();
  return v && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? v : undefined;
}

export function parseLegalLinks(env: Record<string, string | undefined>): LegalLinks {
  return {
    privacyUrl: cleanHttps(env.EXPO_PUBLIC_PRIVACY_URL),
    termsUrl: cleanHttps(env.EXPO_PUBLIC_TERMS_URL),
    supportEmail: cleanEmail(env.EXPO_PUBLIC_SUPPORT_EMAIL),
  };
}

// Expo inlines EXPO_PUBLIC_* only for literal `process.env.NAME` references.
export function getLegalLinks(): LegalLinks {
  return parseLegalLinks({
    EXPO_PUBLIC_PRIVACY_URL: process.env.EXPO_PUBLIC_PRIVACY_URL,
    EXPO_PUBLIC_TERMS_URL: process.env.EXPO_PUBLIC_TERMS_URL,
    EXPO_PUBLIC_SUPPORT_EMAIL: process.env.EXPO_PUBLIC_SUPPORT_EMAIL,
  });
}
