import * as Crypto from "expo-crypto";
import Constants from "expo-constants";
import * as Haptics from "expo-haptics";
import * as Notifications from "expo-notifications";
import { Linking, Platform, Share } from "react-native";
import { client } from "./core";
export const uuid = () => Crypto.randomUUID();
export const tap = () => {
  if (Platform.OS !== "web") void Haptics.selectionAsync();
};
export const buzz = () => {
  if (Platform.OS !== "web") void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
};
export const call = (n: string) => Linking.openURL(`tel:${n.replace(/[^\d+]/g, "")}`);
export async function fileData(uri: string) {
  const b = await (await fetch(uri)).arrayBuffer();
  const h = await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, b);
  return { data: b, size: b.byteLength, sha256: [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, "0")).join("") };
}
/** Saves on the web, and opens the system share sheet on phones. */
export async function saveText(name: string, text: string, mime: string) {
  if (Platform.OS !== "web") {
    await Share.share({ message: text, title: name });
    return;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: mime }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export async function copy(text: string) {
  if (Platform.OS === "web") await navigator.clipboard.writeText(text);
  else await Share.share({ message: text });
}
export async function enablePush(): Promise<boolean> {
  const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
  if (Platform.OS === "web" || !projectId) return false;
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", { name: "ParentOS", importance: Notifications.AndroidImportance.DEFAULT });
    await Notifications.setNotificationChannelAsync("safety", { name: "Safety", importance: Notifications.AndroidImportance.MAX });
  }
  if (!(await Notifications.requestPermissionsAsync()).granted) return false;
  const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
  await client.db.rpc("register_push_token", { p_token: data, p_platform: Platform.OS as "ios" | "android" });
  return true;
}
