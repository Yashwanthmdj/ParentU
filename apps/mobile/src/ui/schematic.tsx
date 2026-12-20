import { MapPin } from "lucide-react-native";
import { View } from "react-native";
import { useT } from "@/lib/core";
import { Avatar, radius, Txt, useTheme } from "@/ui";
export interface Pin {
  id: string;
  lat: number;
  lng: number;
  label: string;
  color?: string | null;
  person?: boolean;
  note?: string;
  stale?: boolean;
  radius?: number;
}
const km = 111.32;
/** Places people and saved places by their real relative positions, with a scale bar. Used where no map provider is available. */
export function MapView({ pins, height = 340 }: { pins: Pin[]; height?: number; focus?: string | null }) {
  const { c } = useTheme(),
    t = useT();
  if (!pins.length) return null;
  const la = pins.map((p) => p.lat),
    lo = pins.map((p) => p.lng),
    midLa = (Math.min(...la) + Math.max(...la)) / 2,
    midLo = (Math.min(...lo) + Math.max(...lo)) / 2,
    k = Math.cos((midLa * Math.PI) / 180),
    span = Math.max((Math.max(...la) - Math.min(...la)) * km, (Math.max(...lo) - Math.min(...lo)) * km * k, 1) * 1.5;
  const nice = [0.1, 0.25, 0.5, 1, 2, 5, 10, 25, 50, 100, 250, 500, 1000, 2500].find((n) => n >= span / 5) ?? 5000,
    near = (p: Pin) => !p.person && pins.some((o) => o.person && Math.hypot((o.lat - p.lat) * km, (o.lng - p.lng) * km * k) < span / 8),
    pos = (p: Pin) => ({ left: `${50 + (((p.lng - midLo) * km * k) / span) * 100}%` as const, top: `${50 - (((p.lat - midLa) * km) / span) * 100}%` as const });
  return (
    <View style={{ gap: 8 }}>
      <View
        accessibilityLabel={pins.map((p) => `${p.label}${p.note ? `, ${p.note}` : ""}`).join(". ")}
        style={{ height, borderRadius: radius.lg, overflow: "hidden", backgroundColor: c.accent, borderWidth: 1, borderColor: c.line }}
      >
        {[20, 40, 60, 80].map((x) => (
          <View key={x}>
            <View style={{ position: "absolute", left: `${x}%`, height, width: 1, backgroundColor: c.line }} />
            <View style={{ position: "absolute", top: (height * x) / 100, left: 0, width: 2000, height: 1, backgroundColor: c.line }} />
          </View>
        ))}
        {[...pins]
          .sort((a, b) => Number(!!a.person) - Number(!!b.person))
          .map((p) => (
            <View
              key={p.id}
              style={{
                position: "absolute",
                ...pos(p),
                width: 120,
                marginLeft: -60,
                marginTop: p.person ? -20 : near(p) ? 42 : -8,
                alignItems: "center",
                opacity: p.stale ? 0.65 : 1,
              }}
            >
              {p.person ? (
                <Avatar name={p.label} color={p.color} size={40} ring />
              ) : (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
                  <MapPin size={16} color={c.brand} />
                  <Txt v="caption" numberOfLines={1} style={{ maxWidth: 96 }}>
                    {p.label}
                  </Txt>
                </View>
              )}
              {p.person ? (
                <View style={{ backgroundColor: c.card, borderRadius: 8, paddingHorizontal: 6, marginTop: 2 }}>
                  <Txt v="caption" bold numberOfLines={1}>
                    {p.label}
                  </Txt>
                </View>
              ) : null}
            </View>
          ))}
        <View style={{ position: "absolute", left: 12, bottom: 10 }}>
          <View style={{ width: `${(nice / span) * 100}%`, minWidth: 40, height: 5, borderWidth: 1.5, borderTopWidth: 0, borderColor: c.text }} />
          <Txt v="caption">{nice < 1 ? `${nice * 1000} m` : `${nice} km`}</Txt>
        </View>
      </View>
      <Txt v="caption" tone="muted">
        {t("map.no_tiles")}
      </Txt>
    </View>
  );
}
