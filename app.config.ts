import type { ExpoConfig } from "expo/config";

const config: ExpoConfig = {
  owner: "family-care-os",
  name: "FamilyCare",
  slug: "family-care-os",
  version: "0.1.0",
  orientation: "portrait",
  userInterfaceStyle: "automatic",
  scheme: "familycareos",
  icon: "./assets/icon.png",
  // Deep links: auth callback (email verification) + password recovery
  plugins: [
    "expo-router",
    "expo-secure-store",
    [
      "expo-image-picker",
      {
        photosPermission: "Allow FamilyCare to attach photos to private Family Council posts.",
        cameraPermission: false,
        microphonePermission: false,
      },
    ],
  ],
  ios: {
    bundleIdentifier: "com.familycareos.app",
    buildNumber: "4",
    supportsTablet: true,
  },
  android: {
    package: "com.familycareos.app",
    versionCode: 4,
    adaptiveIcon: {
      foregroundImage: "./assets/android-icon-foreground.png",
      backgroundImage: "./assets/android-icon-background.png",
      monochromeImage: "./assets/android-icon-monochrome.png",
      backgroundColor: "#245743",
    },
  },
  extra: {
    eas: { projectId: "ec995f32-d244-458f-ad75-efd796c8a317" },
  },
  web: {
    bundler: "metro",
    favicon: "./assets/favicon.png",
  },
};

export default config;
