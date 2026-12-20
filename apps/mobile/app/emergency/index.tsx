import { useRouter } from "expo-router";
import { Phone, Siren } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Pressable, View } from "react-native";
import { client, refresh, useApp, useData, useFamily, useT } from "@/lib/core";
import { buzz, call, uuid } from "@/lib/device";
import { currentFix } from "@/lib/location";
import { Button, Card, IconButton, Item, List, Load, Screen, Section, Switcher, Txt, useTheme } from "@/ui";
const HOLD = 2000;
export default function Emergency() {
  const t = useT(),
    r = useRouter(),
    f = useFamily(),
    { c } = useTheme(),
    online = useApp((s) => s.online),
    number = f.family.country === "US" ? "911" : "112",
    [test, setTest] = useState(false),
    [state, setState] = useState<"idle" | "holding" | "sending" | "failed" | "nobody">("idle"),
    fill = useRef(new Animated.Value(0)).current,
    timer = useRef<ReturnType<typeof setTimeout>>(undefined),
    id = useRef(uuid()),
    contacts = useData(["contacts", f.family.id], () => client.rows("emergency_contacts", { family_id: f.family.id }, { order: "priority" }));
  useEffect(() => () => clearTimeout(timer.current), []);
  // The alert goes out first. Position is added only if it arrives quickly, so a slow GPS never delays help.
  const raise = async () => {
    setState("sending");
    buzz();
    try {
      const fix = await currentFix(2500).catch(() => null),
        n = await client.raise({ id: id.current, family: f.family.id, test, ...(fix && { lat: fix.lat, lng: fix.lng, at: fix.at }) });
      void refresh("notifications");
      if (!n) return setState("nobody");
      const x = id.current;
      id.current = uuid();
      setState("idle");
      r.push(`/emergency/${x}`);
    } catch {
      setState("failed");
    }
  };
  const down = () => {
      if (state === "sending") return;
      setState("holding");
      Animated.timing(fill, { toValue: 1, duration: HOLD, easing: Easing.linear, useNativeDriver: false }).start();
      timer.current = setTimeout(() => void raise(), HOLD);
    },
    up = () => {
      clearTimeout(timer.current);
      Animated.timing(fill, { toValue: 0, duration: 150, useNativeDriver: false }).start();
      setState((s) => (s === "holding" ? "idle" : s));
    };
  const words = state === "sending" ? t("del.sending") : state === "holding" ? t("sos.holding") : t(test ? "sos.test" : "sos.title");
  return (
    <Screen title={t("sos.title")}>
      <Button kind="danger" icon={Phone} label={t("sos.call", { number })} onPress={() => call(number)} />
      {state === "failed" || state === "nobody" ? (
        <Card tone="danger" style={{ gap: 12 }}>
          <Txt bold tone="danger" accessibilityLiveRegion="assertive">
            {t(state === "nobody" ? "sos.nobody" : "sos.not_sent")}
          </Txt>
          {state === "failed" ? <Button label={t("act.retry")} onPress={raise} /> : null}
        </Card>
      ) : null}
      {online ? null : (
        <Card tone="danger">
          <Txt bold tone="danger">
            {t("sos.offline")}
          </Txt>
        </Card>
      )}
      <View style={{ alignItems: "center", gap: 16, paddingVertical: 8 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${words}. ${t("sos.hold")}`}
          accessibilityActions={[{ name: "activate" }]}
          onAccessibilityAction={() => void raise()}
          onPressIn={down}
          onPressOut={up}
          onLongPress={() => {}}
          style={{
            width: 208,
            height: 208,
            borderRadius: 104,
            backgroundColor: test ? c.brand : c.danger,
            alignItems: "center",
            justifyContent: "center",
            overflow: "hidden",
            userSelect: "none",
          }}
        >
          <Animated.View
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: 0,
              height: fill.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }),
              backgroundColor: "rgba(0,0,0,0.25)",
            }}
          />
          <Siren size={64} color={c.card} />
          <Txt bold style={{ color: c.card, marginTop: 6 }}>
            {words}
          </Txt>
        </Pressable>
        <Txt bold style={{ textAlign: "center" }}>
          {t("sos.hold")}
        </Txt>
        <Txt v="caption" tone="muted" style={{ textAlign: "center", maxWidth: 360 }}>
          {t("sos.disclaimer")}
        </Txt>
      </View>
      <Card style={{ paddingVertical: 4 }}>
        <Switcher label={t("sos.test")} body={t("sos.test_body")} on={test} onChange={setTest} />
      </Card>
      <Section title={t("child.contacts")}>
        <Load q={contacts} n={1}>
          {(rows) => (
            <List
              data={rows}
              empty={t("sos.need_contacts")}
              render={(x, z) => (
                <Item
                  key={x.id}
                  last={z}
                  title={x.name}
                  detail={[x.relationship, x.phone].filter(Boolean).join(" · ")}
                  onPress={() => void call(x.phone)}
                  right={<IconButton icon={Phone} tone="brand" label={t("sos.call", { number: x.name })} onPress={() => void call(x.phone)} />}
                />
              )}
            />
          )}
        </Load>
      </Section>
    </Screen>
  );
}
