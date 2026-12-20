import { getBatteryLevelAsync } from "expo-battery";
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { Platform } from "react-native";
import { translator } from "@parentos/i18n";
import { client, useApp } from "./core";
const TASK = "parentos-location";
export interface Fix {
  lat: number;
  lng: number;
  accuracy: number;
  at: string;
}
const toFix = (l: Location.LocationObject): Fix => ({
  lat: l.coords.latitude,
  lng: l.coords.longitude,
  accuracy: l.coords.accuracy ?? 100,
  at: new Date(l.timestamp).toISOString(),
});
async function report(f: Fix) {
  const b = await getBatteryLevelAsync().catch(() => -1),
    viewers = await client.reportLocation({ ...f, battery: b < 0 ? null : Math.round(b * 100) });
  if (viewers === 0) await stopUpdates(); // nobody may see it, so stop collecting it
}
if (Platform.OS !== "web")
  TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
    const l = data?.locations.at(-1);
    if (!error && l) await report(toFix(l)).catch(() => {});
  });
export async function currentFix(timeout = 12_000): Promise<Fix | null> {
  if (!(await Location.requestForegroundPermissionsAsync()).granted) return null;
  return Promise.race([Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).then(toFix), new Promise<null>((r) => setTimeout(() => r(null), timeout))]).catch(
    () => null,
  );
}
/** Starts visible, permission-based sharing. Returns false when the person said no. */
export async function startUpdates(): Promise<boolean> {
  const f = await currentFix();
  if (!f) return false;
  await report(f);
  if (Platform.OS === "web") return true;
  const bg = await Location.requestBackgroundPermissionsAsync().catch(() => null),
    t = translator(useApp.getState().locale);
  if (bg?.granted && !(await Location.hasStartedLocationUpdatesAsync(TASK).catch(() => false)))
    await Location.startLocationUpdatesAsync(TASK, {
      accuracy: Location.Accuracy.Balanced,
      distanceInterval: 75,
      timeInterval: 120_000,
      deferredUpdatesInterval: 120_000,
      pausesUpdatesAutomatically: true,
      showsBackgroundLocationIndicator: true,
      foregroundService: { notificationTitle: "ParentOS", notificationBody: t("nav.map"), notificationColor: "#315C53" },
    });
  return true;
}
export async function stopUpdates() {
  if (Platform.OS !== "web" && (await Location.hasStartedLocationUpdatesAsync(TASK).catch(() => false))) await Location.stopLocationUpdatesAsync(TASK);
}
export const refreshFix = async () => {
  if ((await Location.getForegroundPermissionsAsync()).granted) {
    const f = await currentFix();
    if (f) await report(f);
  }
};
