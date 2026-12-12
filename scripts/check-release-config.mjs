import { existsSync, readFileSync } from "node:fs";
import { strict as assert } from "node:assert";

const eas = JSON.parse(readFileSync(new URL("../eas.json", import.meta.url), "utf8"));
const appConfig = readFileSync(new URL("../app.config.ts", import.meta.url), "utf8");
const supabaseConfig = readFileSync(new URL("../services/config.ts", import.meta.url), "utf8");
const envExample = readFileSync(new URL("../.env.example", import.meta.url), "utf8");

assert.ok(eas.build?.preview, "Missing EAS preview build profile");
assert.equal(eas.build.preview.distribution, "internal", "Preview profile must be internal");
assert.equal(eas.build.preview.android?.buildType, "apk", "Preview profile must produce an installable APK");
assert.equal(eas.build.preview.env?.EXPO_PUBLIC_SUPABASE_URL, "https://qmmbxhupfkwvqmmxmzuc.supabase.co", "Preview APK must target the isolated Supabase preview project");
assert.match(eas.build.preview.env?.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "", /^sb_publishable_/, "Preview APK must use a public publishable Supabase key");
assert.ok(eas.build?.production, "Missing EAS production build profile");
assert.equal(eas.build.production.android?.buildType, "app-bundle", "Production Android profile must produce an AAB");

const requiredAssets = [
  "assets/icon.png",
  "assets/android-icon-foreground.png",
  "assets/android-icon-background.png",
  "assets/android-icon-monochrome.png",
  "assets/favicon.png",
];
for (const asset of requiredAssets) {
  assert.ok(existsSync(new URL(`../${asset}`, import.meta.url)), `Missing release asset: ${asset}`);
}

assert.match(appConfig, /bundleIdentifier:\s*"com\.familycareos\.app"/, "Missing iOS bundle identifier");
assert.match(appConfig, /package:\s*"com\.familycareos\.app"/, "Missing Android application ID");
assert.match(appConfig, /icon:\s*"\.\/assets\/icon\.png"/, "App icon path is not configured");
assert.match(appConfig, /favicon:\s*"\.\/assets\/favicon\.png"/, "Web favicon path is not configured");
assert.match(appConfig, /projectId:\s*["'][0-9a-f-]{36}["']/, "Missing linked EAS project ID");

// Local builds must never silently target the production-like Supabase project.
assert.doesNotMatch(supabaseConfig, /PUBLIC_SUPABASE_DEFAULTS|nazpagmkoayxpuiqdsov/, "Do not bake a hosted Supabase project into the client");
assert.doesNotMatch(envExample, /nazpagmkoayxpuiqdsov|sb_publishable_[A-Za-z0-9_-]{20,}/, "The env template must not contain live project credentials");

if (process.argv.includes("--strict")) {
  // Store releases need public legal/support links (Google Play / App Store).
  for (const name of ["EXPO_PUBLIC_PRIVACY_URL", "EXPO_PUBLIC_TERMS_URL"]) {
    assert.match(process.env[name] ?? "", /^https:\/\//, `${name} must be an https URL for a store release`);
  }
  assert.match(
    process.env.EXPO_PUBLIC_SUPPORT_EMAIL ?? "",
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    "EXPO_PUBLIC_SUPPORT_EMAIL must be set for a store release",
  );
}

console.log("Release configuration check passed (profiles, identifiers, EAS link, required icon assets, and no baked Supabase target).");
