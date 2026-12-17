import { I18nManager } from "react-native";

import type { Locale } from "./index";

/** Best-effort device language, limited to the languages the app ships. */
export function detectDeviceLocale(): Locale {
  try {
    const tag = Intl.DateTimeFormat().resolvedOptions().locale.toLowerCase();
    if (tag.startsWith("ar")) return "ar";
    if (tag.startsWith("fr")) return "fr";
  } catch {
    // Intl can be unavailable on exotic runtimes; English is the safe default.
  }
  return "en";
}

/**
 * Keep the native layout direction in step with the chosen language: only
 * Arabic is right-to-left. Android applies a changed direction on the next
 * cold start, so this returns true when the app must be reopened.
 */
export function syncLayoutDirection(locale: Locale): boolean {
  const wantsRtl = locale === "ar";
  try {
    if (I18nManager.isRTL === wantsRtl) return false;
    I18nManager.allowRTL(wantsRtl);
    I18nManager.forceRTL(wantsRtl);
    return true;
  } catch {
    return false;
  }
}
