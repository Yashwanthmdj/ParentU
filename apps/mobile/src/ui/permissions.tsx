import type { Level } from "@parentos/core";
import { View, Pressable } from "react-native";
import { useT } from "@/lib/core";
import { radius, Txt, useTheme } from "@/ui";
/** None, view or edit for one kind of record. */
export function Level3({ label, value, onChange, last }: { label: string; value: Level | null; onChange?: (v: Level | null) => void; last?: boolean }) {
  const t = useT(),
    { c } = useTheme(),
    o = [
      [null, "fam.no_access"],
      ["view", "fam.view"],
      ["edit", "fam.edit"],
    ] as const;
  return (
    <View style={{ paddingVertical: 10, gap: 6, borderBottomWidth: last ? 0 : 1, borderColor: c.line }}>
      <Txt bold>{label}</Txt>
      {onChange ? (
        <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: "row", backgroundColor: c.sunken, borderRadius: radius.md, padding: 3 }}>
          {o.map(([v, k]) => {
            const on = v === value;
            return (
              <Pressable
                key={k}
                accessibilityRole="radio"
                aria-checked={on}
                accessibilityState={{ checked: on }}
                accessibilityLabel={`${label}: ${t(k)}`}
                onPress={() => onChange(v)}
                style={{ flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.sm, backgroundColor: on ? c.card : "transparent" }}
              >
                <Txt v="caption" bold={on} tone={on ? "brand" : "muted"}>
                  {t(k)}
                </Txt>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <Txt v="caption" tone="muted">
          {t(o.find(([v]) => v === value)![1])}
        </Txt>
      )}
    </View>
  );
}
