import { parseAppConfig } from "./config";

const validEnv = {
  EXPO_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
  EXPO_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
};

describe("parseAppConfig", () => {
  it("parses a valid environment", () => {
    const config = parseAppConfig(validEnv);
    expect(config.supabaseUrl).toBe("https://example.supabase.co");
    expect(config.supabaseAnonKey).toBe("anon-key");
  });

  it("rejects a missing URL with setup guidance", () => {
    expect(() => parseAppConfig({ EXPO_PUBLIC_SUPABASE_ANON_KEY: "anon-key" }))
      .toThrow(/EXPO_PUBLIC_SUPABASE_URL/);
  });

  it("rejects a missing anon key with setup guidance", () => {
    expect(() => parseAppConfig({ EXPO_PUBLIC_SUPABASE_URL: validEnv.EXPO_PUBLIC_SUPABASE_URL }))
      .toThrow(/EXPO_PUBLIC_SUPABASE_ANON_KEY/);
  });

  it("rejects a non-URL value", () => {
    expect(() =>
      parseAppConfig({
        EXPO_PUBLIC_SUPABASE_URL: "not-a-url",
        EXPO_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
      }),
    ).toThrow();
  });
});
