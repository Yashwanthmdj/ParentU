import { isRunningInExpoGo } from "expo";
import { Platform } from "react-native";
type Library = typeof import("expo-notifications");
/** Null in a browser and in Expo Go, where this library throws as soon as it loads on Android. Load it only where push can work. */
// eslint-disable-next-line @typescript-eslint/no-require-imports -- a static import would run in Expo Go
export const notifications: Library | null = Platform.OS === "web" || isRunningInExpoGo() ? null : (require("expo-notifications") as Library);
