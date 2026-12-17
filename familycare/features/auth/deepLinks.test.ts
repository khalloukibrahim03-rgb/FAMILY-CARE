import { getAuthCallbackParams, getAuthLinkRoute, getDeepLinkRoute } from "./deepLinks";

describe("auth deep links", () => {
  it("recognizes custom-scheme host routes", () => {
    expect(getDeepLinkRoute("familycare://invite?token=abc")).toBe("invite");
    expect(getDeepLinkRoute("familycare://reset-password")).toBe("reset-password");
  });

  it("recognizes custom-scheme path routes", () => {
    expect(getDeepLinkRoute("familycare:///auth/callback")).toBe("auth/callback");
  });

  it("reads implicit-flow tokens from the URL fragment", () => {
    expect(getAuthCallbackParams(
      "familycare://reset-password#access_token=access123&refresh_token=refresh123",
    )).toEqual({ accessToken: "access123", refreshToken: "refresh123" });
  });

  it("reads PKCE authorization codes from the query string", () => {
    expect(getAuthCallbackParams("familycare://auth/callback?code=one-time-code"))
      .toEqual({ code: "one-time-code" });
  });
  it("rejects links using an unregistered scheme or web origin", () => {
    expect(getDeepLinkRoute("otherscheme://reset-password")).toBe("");
    expect(getDeepLinkRoute("https://example.com/reset-password")).toBe("");
    expect(getAuthCallbackParams(
      "otherscheme://auth/callback#access_token=attacker&refresh_token=attacker",
    )).toEqual({});
    expect(getAuthCallbackParams(
      "https://example.com/auth/callback?code=attacker",
    )).toEqual({});
  });

  it("classifies auth links, including a bare scheme carrying auth parameters", () => {
    expect(getAuthLinkRoute("familycare://auth/callback?code=abc")).toBe("auth/callback");
    expect(getAuthLinkRoute("familycare://reset-password#access_token=a&refresh_token=b"))
      .toBe("reset-password");
    expect(getAuthLinkRoute("familycare:///?code=abc")).toBe("auth/callback");
    expect(getAuthLinkRoute("familycare:///#access_token=a&refresh_token=b")).toBe("auth/callback");
  });

  it("does not treat ordinary links as auth links", () => {
    expect(getAuthLinkRoute("familycare:///")).toBeNull();
    expect(getAuthLinkRoute("familycare://invite?token=abc")).toBeNull();
    expect(getAuthLinkRoute("https://example.com/?code=attacker")).toBeNull();
  });
});
