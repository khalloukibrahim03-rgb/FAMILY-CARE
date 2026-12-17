import { I18nManager } from "react-native";
import { detectDeviceLocale, syncLayoutDirection } from "./direction";
import * as SecureStore from "expo-secure-store";
import { create } from "zustand";

import { arStrings } from "./ar";
import { frStrings } from "./fr";
import { en, type Dictionary, type StringKey } from "./en";

export type { Dictionary, StringKey };
export type Locale = "en" | "ar" | "fr";

const STORAGE_KEY = "familycare.locale.v1";
const dictionaries: Record<Locale, Partial<Dictionary>> = {
  en,
  ar: arStrings,
  fr: frStrings,
};

export function isLocale(value: unknown): value is Locale {
  return value === "en" || value === "ar" || value === "fr";
}

type LocaleState = {
  locale: Locale;
  hydrated: boolean;
  hydrating: boolean;
  userSelected: boolean;
  hydrate: () => Promise<void>;
  setLocale: (locale: Locale) => Promise<void>;
};

let persistenceQueue: Promise<void> = Promise.resolve();

export const useLocaleStore = create<LocaleState>((set, get) => ({
  locale: "en",
  hydrated: false,
  hydrating: false,
  userSelected: false,

  hydrate: async () => {
    if (get().hydrated || get().hydrating) return;
    set({ hydrating: true });
    try {
      const saved = await SecureStore.getItemAsync(STORAGE_KEY);
      if (!get().userSelected) {
        // No explicit choice yet: follow the device language so text and
        // layout direction agree (an Arabic phone must not get English text
        // inside a right-to-left layout).
        const next = isLocale(saved) ? saved : detectDeviceLocale();
        set({ locale: next });
        syncLayoutDirection(next);
      }
    } catch {
      // A missing or unavailable preference safely falls back to English.
    } finally {
      set({ hydrated: true, hydrating: false });
    }
  },

  setLocale: async (locale) => {
    set({ locale, hydrated: true, userSelected: true });
    syncLayoutDirection(locale);
    persistenceQueue = persistenceQueue
      .then(() => SecureStore.setItemAsync(STORAGE_KEY, locale))
      .catch(() => {
        // Keep the in-memory locale even if secure persistence is unavailable.
      });
    await persistenceQueue;
  },
}));

/** True when the chosen language needs the opposite native layout direction. */
export function layoutDirectionNeedsRestart(locale: Locale): boolean {
  return (locale === "ar") !== I18nManager.isRTL;
}

export function setLocale(locale: Locale): Promise<void> {
  return useLocaleStore.getState().setLocale(locale);
}

export function getLocale(): Locale {
  return useLocaleStore.getState().locale;
}

export function useLocale(): Locale {
  return useLocaleStore((state) => state.locale);
}

export function hydrateLocale(): Promise<void> {
  return useLocaleStore.getState().hydrate();
}

// Missing keys fall back to English (canonical), so screens never blank out.
export function t(key: StringKey): string {
  const locale = useLocaleStore.getState().locale;
  return dictionaries[locale]?.[key] ?? en[key];
}
