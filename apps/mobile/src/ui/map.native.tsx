import { useEffect, useRef } from "react";
import Constants from "expo-constants";
import { Platform, View } from "react-native";
import Maps, { Circle, Marker } from "react-native-maps";
import { Avatar, radius, useTheme } from "@/ui";
import { MapView as Schematic, type Pin } from "./schematic";
export type { Pin };
/** Apple Maps on iOS. Android needs a Google Maps key, and without one shows the relative view instead of a blank map. */
export function MapView(p: { pins: Pin[]; height?: number; focus?: string | null }) {
  const { c, dark } = useTheme(),
    ref = useRef<Maps>(null),
    ids = p.pins.map((x) => x.id).join(),
    focus = p.focus,
    tiles = Platform.OS === "ios" || !!Constants.expoConfig?.android?.config?.googleMaps?.apiKey;
  const fit = () => {
    const one = p.pins.find((x) => x.id === focus),
      all = one ? [one] : p.pins;
    if (one) ref.current?.animateToRegion({ latitude: one.lat, longitude: one.lng, latitudeDelta: 0.01, longitudeDelta: 0.01 });
    else if (all.length)
      ref.current?.fitToCoordinates(
        all.map((x) => ({ latitude: x.lat, longitude: x.lng })),
        { edgePadding: { top: 60, right: 50, bottom: 50, left: 50 }, animated: true },
      );
  };
  useEffect(fit, [ids, focus]); // eslint-disable-line react-hooks/exhaustive-deps -- refit only when people or focus change
  if (!tiles) return <Schematic {...p} />;
  if (!p.pins.length) return null;
  return (
    <View style={{ height: p.height ?? 340, borderRadius: radius.lg, overflow: "hidden" }}>
      <Maps ref={ref} style={{ flex: 1 }} onMapReady={fit} userInterfaceStyle={dark ? "dark" : "light"}>
        {p.pins.map((x) => (
          <Marker
            key={x.id}
            coordinate={{ latitude: x.lat, longitude: x.lng }}
            title={x.label}
            description={x.note}
            opacity={x.stale ? 0.6 : 1}
            pinColor={x.person ? undefined : c.brand}
          >
            {x.person ? <Avatar name={x.label} color={x.color} size={40} ring /> : null}
          </Marker>
        ))}
        {p.pins
          .filter((x) => x.radius)
          .map((x) => (
            <Circle key={`r${x.id}`} center={{ latitude: x.lat, longitude: x.lng }} radius={x.radius!} strokeColor={c.brand} fillColor="rgba(49,92,83,0.12)" />
          ))}
      </Maps>
    </View>
  );
}
