import { useState } from "react";
import { Pressable, View } from "react-native";
import Svg, { Circle, Line as Rule, Polyline } from "react-native-svg";
import { radius, Txt, useTheme } from "@/ui";
/** One measure over time, 0 to 100. Few points, so each is labelled; pressing one shows its name and date. */
export function Trend({ points, goal, goalLabel }: { points: { label: string; detail: string; value: number }[]; goal?: number | null; goalLabel?: string }) {
  const { c } = useTheme(),
    [w, setW] = useState(0),
    [pick, setPick] = useState(points.length - 1),
    h = 150,
    pad = 26,
    lo = Math.max(0, Math.floor((Math.min(...points.map((p) => p.value), goal ?? 100) - 10) / 10) * 10),
    y = (v: number) => 24 + (h - 44) * (1 - (v - lo) / (100 - lo)),
    x = (i: number) => (points.length < 2 ? w / 2 : pad + ((w - pad * 2) * i) / (points.length - 1)),
    on = points[Math.min(pick, points.length - 1)]!;
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ gap: 4 }}>
      <View accessible accessibilityRole="image" accessibilityLabel={points.map((p) => `${p.label}: ${p.value}%`).join(", ")} style={{ height: h }}>
        {w ? (
          <Svg width={w} height={h}>
            {[lo, 100].map((v) => (
              <Rule key={v} x1={0} x2={w} y1={y(v)} y2={y(v)} stroke={c.line} strokeWidth={1} />
            ))}
            {goal ? <Rule x1={0} x2={w} y1={y(goal)} y2={y(goal)} stroke={c.muted} strokeWidth={1} strokeDasharray="4 4" /> : null}
            <Polyline points={points.map((p, i) => `${x(i)},${y(p.value)}`).join(" ")} fill="none" stroke={c.brand} strokeWidth={2} strokeLinejoin="round" />
            {points.map((p, i) => (
              <Circle key={i} cx={x(i)} cy={y(p.value)} r={i === pick ? 7 : 5} fill={c.brand} stroke={c.card} strokeWidth={2} />
            ))}
          </Svg>
        ) : null}
        {w
          ? points.map((p, i) => (
              <Pressable
                key={i}
                accessibilityLabel={`${p.label}, ${p.value}%`}
                onPress={() => setPick(i)}
                onHoverIn={() => setPick(i)}
                style={{ position: "absolute", left: x(i) - 26, top: y(p.value) - 28, width: 52, height: 52, alignItems: "center" }}
              >
                <Txt v="caption" bold={i === pick}>{`${p.value}%`}</Txt>
              </Pressable>
            ))
          : null}
      </View>
      <Txt v="caption" tone="muted">{`${on.label} · ${on.detail}${goal && goalLabel ? ` · ${goalLabel}: ${goal}%` : ""}`}</Txt>
    </View>
  );
}
/** Amounts by name, largest first, one hue. */
export function Bars({ rows }: { rows: { label: string; value: number; text: string }[] }) {
  const { c } = useTheme(),
    top = Math.max(...rows.map((r) => r.value), 1);
  return (
    <View style={{ gap: 12 }}>
      {rows.map((r) => (
        <View key={r.label} style={{ gap: 4 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
            <Txt v="caption" style={{ flexShrink: 1 }}>
              {r.label}
            </Txt>
            <Txt v="caption" bold>
              {r.text}
            </Txt>
          </View>
          <View style={{ height: 8, borderRadius: radius.pill, backgroundColor: c.sunken }}>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: c.brand, width: `${Math.max(1, (r.value / top) * 100)}%` }} />
          </View>
        </View>
      ))}
    </View>
  );
}
