import { formatTime } from "@parentos/core";
import { useLocalSearchParams } from "expo-router";
import { MapPin, Phone } from "lucide-react-native";
import { act, client, memberName, useApp, useData, useFamily, useT } from "@/lib/core";
import { call } from "@/lib/device";
import { Button, Card, Item, List, Load, Screen, Section, Tag, Txt, useTheme } from "@/ui";
import { MapView } from "@/ui/map";
import { View } from "react-native";
export default function Alert() {
  const { id } = useLocalSearchParams<{ id: string }>(),
    t = useT(),
    { c } = useTheme(),
    f = useFamily(),
    l = useApp((s) => s.locale),
    tz = f.family.timezone,
    number = f.family.country === "US" ? "911" : "112";
  const q = useData(
    ["alert", id],
    async () => {
      const [a, who, h] = await Promise.all([client.rows("emergency_alerts", { id }), client.alertStatus(id), client.rows("health_profiles", { family_id: f.family.id })]);
      if (!a[0]) throw new Error("not_allowed");
      return { a: a[0], who, card: h.find((x) => x.child_id === a[0]!.child_id && x.show_on_emergency_card) };
    },
    { every: 5000 },
  );
  return (
    <Screen title={t("sos.title")}>
      <Load q={q}>
        {({ a, who, card }) => {
          const name = memberName(f, a.raised_by),
            mine = a.raised_by === f.me.id,
            me = who.find((w) => w.member_id === f.me.id);
          return (
            <>
              <Card tone={a.resolved_at ? "accent" : a.is_test ? "warm" : "danger"} style={{ gap: 6 }}>
                <Txt v="heading" tone={a.resolved_at ? "onAccent" : a.is_test ? "onWarm" : "danger"}>
                  {a.resolved_at ? t("sos.resolved") : mine ? t(a.is_test ? "sos.test_sent" : "sos.sent") : t(a.is_test ? "sos.test_from" : "sos.from", { name })}
                </Txt>
                <Txt tone={a.resolved_at ? "onAccent" : a.is_test ? "onWarm" : "danger"}>{formatTime(new Date(a.created_at), tz, l)}</Txt>
              </Card>
              {a.is_test || a.resolved_at ? null : <Button kind="danger" icon={Phone} label={t("sos.call", { number })} onPress={() => call(number)} />}
              {!mine && me && !me.acknowledged_at ? <Button label={t("sos.ack")} onPress={() => act(() => client.respond(id, "acknowledge"), ["alert"])} /> : null}
              {a.resolved_at ? null : <Button kind="soft" label={t("sos.resolve")} onPress={() => act(() => client.respond(id, "resolve"), ["alert"])} />}
              {a.lat !== null && a.lng !== null ? (
                <View style={{ gap: 8 }}>
                  <MapView height={220} pins={[{ id: "a", lat: a.lat, lng: a.lng, label: name, person: true }]} />
                  <View style={{ flexDirection: "row", gap: 6 }}>
                    <MapPin size={16} color={c.muted} />
                    <Txt v="caption" tone="muted" style={{ flex: 1 }}>{`${a.location_at ? formatTime(new Date(a.location_at), tz, l) : ""} · ${t("map.disclaimer")}`}</Txt>
                  </View>
                </View>
              ) : null}
              {card ? (
                <Section title={t("health.profile")}>
                  <Card style={{ gap: 4 }}>
                    <Txt>{`${t("health.blood")}: ${card.blood_group ?? "–"}`}</Txt>
                    <Txt>{`${t("health.allergies")}: ${card.allergies.join(", ") || "–"}`}</Txt>
                    {card.emergency_notes ? <Txt>{card.emergency_notes}</Txt> : null}
                  </Card>
                </Section>
              ) : null}
              <Section title={t("sos.family_status")}>
                <List
                  data={who}
                  empty={t("sos.nobody")}
                  render={(w, z) => (
                    <Item
                      key={w.member_id}
                      last={z}
                      title={w.name}
                      detail={t(`del.${w.status}`)}
                      tone={["failed", "no_device"].includes(w.status) ? "warning" : "muted"}
                      right={w.acknowledged_at ? <Tag tone="success" label={formatTime(new Date(w.acknowledged_at), tz, l)} /> : undefined}
                    />
                  )}
                />
              </Section>
              <Txt v="caption" tone="muted">
                {t("sos.disclaimer")}
              </Txt>
            </>
          );
        }}
      </Load>
    </Screen>
  );
}
