import type { ExpoConfig } from "expo/config";

const config: ExpoConfig = {
  name: "FamilyCare",
  slug: "familycare",
  version: "0.1.0",
  orientation: "portrait",
  userInterfaceStyle: "light",
  scheme: "familycare",
  icon: "./assets/icon.png",
  // Deep links: auth callback (email verification) + password recovery
  plugins: [
    "expo-router",
    "expo-secure-store",
    [
      "expo-image-picker",
      {
        photosPermission: "Allow FamilyCare to attach photos to posts in your private family group.",
        cameraPermission: false,
        microphonePermission: false,
      },
    ],
  ],
  ios: {
    bundleIdentifier: "com.familycare.app",
    buildNumber: "1",
    supportsTablet: true,
  },
  android: {
    package: "com.familycare.app",
    versionCode: 1,
    adaptiveIcon: {
      foregroundImage: "./assets/android-icon-foreground.png",
      backgroundImage: "./assets/android-icon-background.png",
      monochromeImage: "./assets/android-icon-monochrome.png",
      backgroundColor: "#F8F6EF",
    },
  },
  web: {
    bundler: "metro",
    favicon: "./assets/favicon.png",
  },
  extra: {
    eas: {
      projectId: process.env.EAS_PROJECT_ID,
    },
  },
};

export default config;
