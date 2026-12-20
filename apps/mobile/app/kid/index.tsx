import { formatTime, timeIn, todayIn } from "@parentos/core";
import { useRouter } from "expo-router";
import { Bus, GraduationCap, House, MapPin, MapPinOff, School, Siren } from "lucide-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { act, client, memberName, useApp, useData, useFamily, useT } from "@/lib/core";
import { buzz } from "@/lib/device";
import { startUpdates } from "@/lib/location";
import { Avatar, Button, Card, DayLine, Load, radius, Screen, Section, Txt, useTheme } from "@/ui";
const codes = [
  ["reached_home", "quick.home", House],
  ["reached_school", "quick.school", School],
  ["boarded_bus", "quick.bus", Bus],
  ["at_tuition", "quick.tuition", GraduationCap],
] as const;
export default function Kid() {
  const t = useT(),
    r = useRouter(),
    f = useFamily(),
    { c } = useTheme(),
    l = useApp((s) => s.locale),
    say = useApp((s) => s.say),
    tz = f.family.timezone,
    me = f.children.find((k) => k.id === f.me.child_id),
    q = useData(
      ["kid", f.family.id],
      async () => {
        const [h, s] = await Promise.all([client.home(f), client.shares(f.family.id)]);
        return { h, shares: s.filter((x) => x.member_id === f.me.id) };
      },
      { every: 60_000 },
    ),
    [told, setTold] = useState<string | null>(null);
  return (
    <Screen back={false} onRefresh={() => q.refetch()}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <Avatar name={f.me.display_name} color={me?.avatar_color} size={60} />
        <Txt v="display" style={{ flex: 1 }}>
          {t("kid.hello", { name: me?.name ?? f.me.display_name })}
        </Txt>
      </View>
      <Section title={t("kid.checkin")}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
          {codes.map(([code, k, I]) => (
            <Pressable
              key={code}
              accessibilityRole="button"
              accessibilityLabel={t(k)}
              onPress={() =>
                void act(async () => {
                  await client.checkIn(f.family.id, code);
                  setTold(code);
                  buzz();
                  say(t("kid.sent"));
                }, ["kid"])
              }
              style={({ pressed }) => ({
                flexGrow: 1,
                flexBasis: 140,
                minHeight: 104,
                borderRadius: radius.lg,
                backgroundColor: told === code ? c.brand : c.accent,
                padding: 16,
                justifyContent: "space-between",
                gap: 10,
                opacity: pressed ? 0.8 : 1,
              })}
            >
              <I size={30} color={told === code ? c.onBrand : c.onAccent} />
              <Txt bold tone={told === code ? "onBrand" : "onAccent"}>
                {t(k)}
              </Txt>
            </Pressable>
          ))}
        </View>
      </Section>
      <Load q={q}>
        {({ h, shares }) => {
          const mine = h.pickups.filter((x) => todayIn(tz, new Date(x.window_start)) === h.today)[0];
          return (
            <>
              <Section title={t("kid.pickup")}>
                <Card tone={mine ? "warm" : undefined}>
                  {mine ? (
                    <>
                      <Txt v="title" tone="onWarm">
                        {t("pick.by", { name: memberName(f, mine.assignee_id) })}
                      </Txt>
                      <Txt tone="onWarm">{`${formatTime(new Date(mine.window_start), tz, l)} · ${mine.place} · ${t(`pstat.${mine.status}`)}`}</Txt>
                    </>
                  ) : (
                    <Txt tone="muted">{t("kid.no_pickup")}</Txt>
                  )}
                </Card>
              </Section>
              <Section title={t("kid.today")}>
                <Card>
                  {h.schedule.length ? (
                    <DayLine allDay={t("cal.all_day")} rows={h.schedule.map((s) => ({ ...s, color: me?.avatar_color, past: !!s.time && s.time < timeIn(tz, new Date()) }))} />
                  ) : (
                    <Txt tone="muted">{t("home.schedule_empty")}</Txt>
                  )}
                </Card>
              </Section>
              <Card style={{ gap: 10 }}>
                <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
                  {shares.length ? <MapPin size={20} color={c.brand} /> : <MapPinOff size={20} color={c.muted} />}
                  <Txt style={{ flex: 1 }}>{shares.length ? t("kid.sharing_on", { names: shares.map((s) => memberName(f, s.viewer_id)).join(", ") }) : t("kid.sharing_off")}</Txt>
                </View>
                {shares.length ? (
                  <Button
                    small
                    kind="soft"
                    label={t("kid.share")}
                    onPress={async () => {
                      if (!(await startUpdates().catch(() => false))) say(t("map.denied"), true);
                      else say(t("state.saved"));
                    }}
                  />
                ) : null}
              </Card>
            </>
          );
        }}
      </Load>
      <Button kind="danger" icon={Siren} label={t("kid.help")} onPress={() => r.push("/emergency")} />
    </Screen>
  );
}
