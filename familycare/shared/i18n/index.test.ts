jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
}));

import * as SecureStore from "expo-secure-store";

import {
  getLocale,
  hydrateLocale,
  isLocale,
  setLocale,
  t,
  useLocaleStore,
} from "./index";
import { arStrings } from "./ar";
import { en } from "./en";
import { frStrings } from "./fr";

const secureStore = SecureStore as jest.Mocked<typeof SecureStore>;

describe("i18n", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useLocaleStore.setState({
      locale: "en",
      hydrated: false,
      hydrating: false,
      userSelected: false,
    });
  });

  afterEach(async () => {
    await setLocale("en");
  });

  it("returns canonical English strings", () => {
    expect(t("auth.signIn")).toBe("Sign in");
    expect(t("parent.checkIn")).toBe("I'M OK ❤️");
    expect(t("auth.error.passwordLength")).toBe("Password must be at least 12 characters.");
  });

  it("switches locale and uses provided translations", async () => {
    await setLocale("ar");
    expect(getLocale()).toBe("ar");
    expect(t("parent.checkIn")).toBe("أنا بخير ❤️");
  });

  it("has Arabic and French translations for every English key", () => {
    const enKeys = Object.keys(en);
    expect(enKeys.filter((key) => !(key in arStrings))).toEqual([]);
    expect(enKeys.filter((key) => !(key in frStrings))).toEqual([]);
  });

  it("falls back to English when a key is missing in a locale", async () => {
    const key = "auth.signIn" as const;
    const saved = (arStrings as Record<string, string>)[key];
    delete (arStrings as Record<string, string>)[key];
    try {
      await setLocale("ar");
      expect(t(key)).toBe("Sign in");
    } finally {
      (arStrings as Record<string, string>)[key] = saved;
    }
    await setLocale("fr");
    expect(t("feedback.title")).toBe("VOTRE VOIX COMPTE ❤️");
    expect(t("auth.signIn")).toBe("Se connecter");
  });

  it("falls back to English for an unsupported saved locale", async () => {
    secureStore.getItemAsync.mockResolvedValue("de");
    await hydrateLocale();
    expect(getLocale()).toBe("en");
  });

  it("persists a user selection", async () => {
    await setLocale("ar");
    expect(secureStore.setItemAsync).toHaveBeenCalledWith(
      "familycare.locale.v1",
      "ar",
    );
  });

  it("localizes the onboarding progress label in all supported locales", async () => {
    expect(t("onboarding.stepProgress")).toBe("Step {step} of {total}");
    await setLocale("ar");
    expect(t("onboarding.stepProgress")).toBe("الخطوة {step} من {total}");
    await setLocale("fr");
    expect(t("onboarding.stepProgress")).toBe("Étape {step} sur {total}");
  });

  it("provides Arabic and French translations for every onboarding string", () => {
    const onboardingKeys = Object.keys(en).filter((key) =>
      key.startsWith("onboarding."),
    );

    for (const key of onboardingKeys) {
      expect(Object.prototype.hasOwnProperty.call(arStrings, key)).toBe(true);
      expect(Object.prototype.hasOwnProperty.call(frStrings, key)).toBe(true);
    }
  });

  it("provides Arabic and French translations for shared interface labels", () => {
    const sharedPrefixes = ["common.", "nav.", "roles.", "settings.", "feedback."];
    const sharedKeys = Object.keys(en).filter((key) =>
      sharedPrefixes.some((prefix) => key.startsWith(prefix)),
    );

    for (const key of sharedKeys) {
      expect(Object.prototype.hasOwnProperty.call(arStrings, key)).toBe(true);
      expect(Object.prototype.hasOwnProperty.call(frStrings, key)).toBe(true);
    }
  });

  it("recognizes only supported locales", () => {
    expect(isLocale("en")).toBe(true);
    expect(isLocale("ar")).toBe(true);
    expect(isLocale("fr")).toBe(true);
    expect(isLocale("de")).toBe(false);
  });
});
