import { formatDate, formatTime, localIn, pickupActions } from "@parentos/core";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { act, client, memberName, useApp, useCan, useData, useFamily, useT } from "@/lib/core";
import { Avatar, Button, Card, Item, List, Load, Screen, Section, Sheet, Tag, Txt, useTheme } from "@/ui";
const path = ["accepted", "on_the_way", "arrived", "confirmed", "completed"] as const;
export default function Pickup() {
  const { id } = useLocalSearchParams<{ id: string }>(),
    t = useT(),
    f = useFamily(),
    can = useCan(),
    { c } = useTheme(),
    l = useApp((s) => s.locale),
    tz = f.family.timezone,
    [who, setWho] = useState(false);
  const q = useData(["pickups", "one", id], async () => {
    const [p, log] = await Promise.all([client.rows("pickup_requests", { id }), client.rows("pickup_events", { pickup_id: id }, { order: "id" })]);
    if (!p[0]) throw new Error("not_allowed");
    return { p: p[0], log };
  });
  return (
    <Screen title={t("nav.pickup")} onRefresh={() => q.refetch()}>
      <Load q={q}>
        {({ p, log }) => {
          const k = f.children.find((x) => x.id === p.child_id),
            acts = pickupActions(p.status, { assignee: p.assignee_id === f.me.id, editor: can(p.child_id, "pickup", true) }),
            at = path.indexOf(p.status as "accepted"),
            step = (a: string, o = {}) => act(() => client.pickupStep(p.id, a, p.version, o), ["pickups", "home"]),
            able = f.members.filter((m) => m.id !== p.assignee_id && f.grants.some((g) => g.member_id === m.id && g.child_id === p.child_id && g.scope === "pickup"));
          return (
            <>
              <View style={{ flexDirection: "row", gap: 16, alignItems: "center" }}>
                <Avatar name={k?.name ?? "?"} color={k?.avatar_color} size={64} />
                <View style={{ flex: 1 }}>
                  <Txt v="heading">{k?.name}</Txt>
                  <Txt>{`${formatDate(localIn(tz, new Date(p.window_start)).slice(0, 10), l)}, ${formatTime(new Date(p.window_start), tz, l)}`}</Txt>
                  <Txt tone="muted">{p.place}</Txt>
                </View>
              </View>
              <Card tone={p.status === "declined" ? "danger" : ["pending", "reassigned"].includes(p.status) ? "warm" : "accent"} style={{ gap: 8 }}>
                {["pending", "reassigned", "declined"].includes(p.status) ? null : <Tag tone="plain" label={t(`pstat.${p.status}`)} />}
                <Txt bold tone={p.status === "declined" ? "danger" : ["pending", "reassigned"].includes(p.status) ? "onWarm" : "onAccent"}>
                  {["pending", "reassigned"].includes(p.status)
                    ? t("pick.asked", { name: memberName(f, p.assignee_id) })
                    : p.status === "declined"
                      ? t("pick.declined_by", { name: memberName(f, p.assignee_id) })
                      : t("pick.by", { name: memberName(f, p.assignee_id) })}
                </Txt>
                {p.late_minutes ? <Txt tone="onAccent">{t("pick.late_by", { count: p.late_minutes })}</Txt> : null}
              </Card>
              {at >= 0 ? (
                <View accessibilityLabel={t(`pstat.${p.status}`)} style={{ flexDirection: "row", gap: 6 }}>
                  {path.map((x, i) => (
                    <View key={x} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: i <= at ? c.brand : c.line }} />
                  ))}
                </View>
              ) : null}
              {p.notes ? <Txt>{p.notes}</Txt> : null}
              <View style={{ gap: 10 }}>
                {acts.map((a, i) => (
                  <Button
                    key={a}
                    kind={a === "cancel" || a === "decline" ? "danger" : i === 0 ? "primary" : "soft"}
                    label={t(`pact.${a}`)}
                    onPress={() => (a === "reassign" ? setWho(true) : step(a, a === "late" ? { late: 10 } : {}))}
                  />
                ))}
              </View>
              <Section title={t("pick.history")}>
                <List
                  data={log}
                  render={(e, z) => (
                    <Item
                      key={e.id}
                      last={z}
                      title={t(`pact.${e.action}`) === `pact.${e.action}` ? t(`pstat.${e.to_status}`) : t(`pact.${e.action}`)}
                      detail={`${e.actor_id ? memberName(f, f.members.find((m) => m.id === e.actor_id || m.user_id === e.actor_id)?.id) : "ParentOS"} · ${formatTime(new Date(e.created_at), tz, l)}`}
                    />
                  )}
                />
              </Section>
              <Txt v="caption" tone="muted">
                {t("pick.disclaimer")}
              </Txt>
              <Sheet open={who} title={t("pact.reassign")} onClose={() => setWho(false)}>
                <List
                  data={able}
                  empty={t("pick.none_allowed")}
                  render={(m, z) => (
                    <Item
                      key={m.id}
                      last={z}
                      left={<Avatar name={m.display_name} color="sky" size={40} />}
                      title={m.display_name}
                      onPress={() => {
                        setWho(false);
                        void step("reassign", { assignee: m.id });
                      }}
                    />
                  )}
                />
              </Sheet>
            </>
          );
        }}
      </Load>
    </Screen>
  );
}
