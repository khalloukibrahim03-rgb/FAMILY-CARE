import { parseLegalLinks } from "./legal";

describe("parseLegalLinks", () => {
  it("accepts https URLs and a valid support email", () => {
    expect(
      parseLegalLinks({
        EXPO_PUBLIC_PRIVACY_URL: "https://example.com/privacy",
        EXPO_PUBLIC_TERMS_URL: "https://example.com/terms",
        EXPO_PUBLIC_SUPPORT_EMAIL: "help@example.com",
      }),
    ).toEqual({
      privacyUrl: "https://example.com/privacy",
      termsUrl: "https://example.com/terms",
      supportEmail: "help@example.com",
    });
  });

  it("drops missing, non-https and malformed values", () => {
    expect(
      parseLegalLinks({
        EXPO_PUBLIC_PRIVACY_URL: "http://example.com/privacy",
        EXPO_PUBLIC_TERMS_URL: "javascript:alert(1)",
        EXPO_PUBLIC_SUPPORT_EMAIL: "not-an-email",
      }),
    ).toEqual({ privacyUrl: undefined, termsUrl: undefined, supportEmail: undefined });
    expect(parseLegalLinks({})).toEqual({
      privacyUrl: undefined,
      termsUrl: undefined,
      supportEmail: undefined,
    });
  });
});
