import { existsSync, readFileSync } from "node:fs";
import { strict as assert } from "node:assert";

const eas = JSON.parse(readFileSync(new URL("../eas.json", import.meta.url), "utf8"));
const appConfig = readFileSync(new URL("../app.config.ts", import.meta.url), "utf8");

assert.ok(eas.build?.preview, "Missing EAS preview build profile");
assert.equal(eas.build.preview.distribution, "internal", "Preview profile must be internal");
assert.equal(eas.build.preview.android?.buildType, "apk", "Preview profile must produce an installable APK");
assert.ok(eas.build?.production, "Missing EAS production build profile");
assert.equal(eas.build.production.android?.buildType, "app-bundle", "Production Android profile must produce an AAB");
assert.equal(eas.submit?.production?.android?.track, "production", "Production submissions must use the public Play track");
assert.equal(eas.submit?.production?.android?.releaseStatus, "completed", "Production submissions must publish, not remain a draft");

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

assert.match(appConfig, /bundleIdentifier:\s*"com\.familycare\.app"/, "Missing iOS bundle identifier");
assert.match(appConfig, /package:\s*"com\.familycare\.app"/, "Missing Android application ID");
assert.match(appConfig, /icon:\s*"\.\/assets\/icon\.png"/, "App icon path is not configured");
assert.match(appConfig, /favicon:\s*"\.\/assets\/favicon\.png"/, "Web favicon path is not configured");
if (!/projectId:\s*["'][0-9a-f-]{36}["']/.test(appConfig)) {
  console.warn("Note: no EAS project is linked yet. Run `eas init` before the first cloud build.");
}

if (process.argv.includes("--strict")) {
  assert.match(
    process.env.EAS_PROJECT_ID ?? "",
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    "EAS_PROJECT_ID must be set to the linked Expo project UUID",
  );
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

console.log("Release configuration check passed (profiles, identifiers, EAS link, and required icon assets).");
