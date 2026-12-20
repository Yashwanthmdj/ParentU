import type { ExpoConfig } from "expo/config";
const googleMaps = process.env.GOOGLE_MAPS_ANDROID_KEY;
const config: ExpoConfig = {
  name: "ParentOS",
  slug: "parentos",
  scheme: "parentos",
  version: "0.1.0",
  orientation: "default",
  userInterfaceStyle: "automatic",
  icon: "./assets/icon.png",
  ios: {
    bundleIdentifier: "app.parentos.mobile",
    supportsTablet: true,
    infoPlist: { UIBackgroundModes: ["location", "remote-notification"], ITSAppUsesNonExemptEncryption: false },
  },
  android: {
    package: "app.parentos.mobile",
    adaptiveIcon: { foregroundImage: "./assets/adaptive-icon.png", backgroundColor: "#315C53" },
    allowBackup: false,
    ...(googleMaps && { config: { googleMaps: { apiKey: googleMaps } } }),
  },
  web: { bundler: "metro", output: "single", favicon: "./assets/icon.png" },
  plugins: [
    "expo-router",
    "expo-secure-store",
    "expo-audio",
    ["expo-sqlite", { useSQLCipher: true }],
    ["expo-splash-screen", { image: "./assets/splash.png", backgroundColor: "#F7F8F6", imageWidth: 180, dark: { image: "./assets/splash-dark.png", backgroundColor: "#0F1714" } }],
    [
      "expo-location",
      {
        locationWhenInUsePermission: "ParentOS shows your position only to the family members you choose.",
        locationAlwaysAndWhenInUsePermission: "If you turn on sharing, the people you choose can see your position while the app is closed. You can stop at any time.",
        isIosBackgroundLocationEnabled: true,
        isAndroidBackgroundLocationEnabled: true,
        isAndroidForegroundServiceEnabled: true,
      },
    ],
    [
      "expo-image-picker",
      { photosPermission: "Choose photos to add to documents, memories and messages.", cameraPermission: "Take photos of documents and notices.", microphonePermission: false },
    ],
    ["expo-local-authentication", { faceIDPermission: "Unlock ParentOS with Face ID." }],
    ["expo-notifications", { color: "#315C53" }],
    "./plugins/with-monitoring-flag.js",
  ],
  extra: { eas: { projectId: process.env.EAS_PROJECT_ID } },
  experiments: { typedRoutes: false },
};
export default config;
