import { formatTime, freshness } from "@parentos/core";
import { LocateFixed, MapPinOff, Navigation, Plus, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { Linking, Platform, View } from "react-native";
import { act, client, memberName, useApp, useData, useFamily, useKids, useT } from "@/lib/core";
import { currentFix, startUpdates, stopUpdates, type Fix } from "@/lib/location";
import { Avatar, Button, Card, Empty, Field, FormSheet, IconButton, Item, List, Load, Screen, Section, Sheet, Tag, Tick, Txt } from "@/ui";
import { MapView } from "@/ui/map";
const kinds = ["home", "school", "tuition", "office", "custom"] as const;
export default function MapScreen() {
  const t = useT(),
    f = useFamily(),
    kids = useKids(),
    l = useApp((s) => s.locale),
    say = useApp((s) => s.say),
    tz = f.family.timezone,
    core = ["owner", "parent", "guardian"].includes(f.me.role);
  const loc = useData(
    ["locations", f.family.id],
    async () => {
      const [at, shares, places] = await Promise.all([
        client.rows("latest_locations", { family_id: f.family.id }),
        client.shares(f.family.id),
        client.rows("saved_places", { family_id: f.family.id }, { order: "created_at" }),
      ]);
      return { at, shares, places };
    },
    { every: 60_000 },
  );
  const [focus, setFocus] = useState<string | null>(null),
    [share, setShare] = useState(false),
    [to, setTo] = useState<string[]>([]),
    [length, setLength] = useState("hour"),
    [place, setPlace] = useState(false),
    [here, setHere] = useState<Fix | null>(null),
    mine = loc.data?.shares.filter((s) => s.member_id === f.me.id) ?? [],
    people = f.members.filter((m) => m.id !== f.me.id && m.role !== "child");
  const colour = (id: string) => kids.find((k) => k.id === f.members.find((m) => m.id === id)?.child_id)?.avatar_color ?? "sky";
  const go = () =>
    act(async () => {
      await client.share(f.me.id, to, length === "hour" ? new Date(Date.now() + 36e5).toISOString() : null);
      if (!(await startUpdates())) {
        await client.stopSharing(f.me.id);
        say(t("map.denied"), true);
      }
      setShare(false);
    }, ["locations"]);
  return (
    <Screen back={false} title={t("nav.map")} wide onRefresh={() => loc.refetch()}>
      <Load q={loc} h={200}>
        {({ at, shares, places }) => {
          const seen = at.map((x) => ({ x, fr: freshness(x.recorded_at, x.received_at) })),
            when = (s: (typeof seen)[number]) =>
              s.fr.state === "live"
                ? t("map.live")
                : s.fr.state === "recent"
                  ? t("map.minutes_ago", { count: s.fr.minutes })
                  : t("map.stale", { time: formatTime(new Date(s.x.recorded_at), tz, l) });
          return (
            <>
              <Card tone={mine.length ? "accent" : undefined} style={{ gap: 12 }}>
                <Txt bold tone={mine.length ? "onAccent" : "text"}>
                  {mine.length ? t("map.sharing_with", { names: mine.map((s) => memberName(f, s.viewer_id)).join(", ") }) : t("map.share")}
                </Txt>
                {mine.length ? null : (
                  <Txt v="caption" tone="muted">
                    {t("map.share_body")}
                  </Txt>
                )}
                {mine.length ? (
                  <Button
                    kind="danger"
                    small
                    icon={MapPinOff}
                    label={t("map.stop")}
                    onPress={() =>
                      act(async () => {
                        await client.stopSharing(f.me.id);
                        await stopUpdates();
                      }, ["locations"])
                    }
                  />
                ) : (
                  <Button
                    small
                    icon={LocateFixed}
                    label={t("map.share")}
                    onPress={() => {
                      setTo(people.map((p) => p.id));
                      setShare(true);
                    }}
                  />
                )}
              </Card>
              <MapView
                focus={focus}
                pins={[
                  ...places.map((p) => ({ id: p.id, lat: p.lat, lng: p.lng, label: p.name, radius: p.radius_m })),
                  ...seen.map((s) => ({
                    id: s.x.member_id,
                    lat: s.x.lat,
                    lng: s.x.lng,
                    label: memberName(f, s.x.member_id),
                    color: colour(s.x.member_id),
                    person: true,
                    note: when(s),
                    stale: s.fr.state === "stale",
                  })),
                ]}
              />
              {focus ? <Button small kind="soft" label={t("map.recenter")} onPress={() => setFocus(null)} /> : null}
              <Section title={t("map.list")}>
                {seen.length ? (
                  <Card style={{ paddingVertical: 4 }}>
                    {seen.map((s, i) => (
                      <Item
                        key={s.x.member_id}
                        last={i === seen.length - 1}
                        left={<Avatar name={memberName(f, s.x.member_id)} color={colour(s.x.member_id)} size={44} />}
                        title={memberName(f, s.x.member_id)}
                        detail={[when(s), t("map.accuracy", { count: Math.round(s.x.accuracy_m) }), s.x.battery === null ? null : t("map.battery", { count: s.x.battery })]
                          .filter(Boolean)
                          .join(" · ")}
                        tone={s.fr.state === "stale" ? "warning" : "muted"}
                        onPress={() => setFocus(s.x.member_id)}
                        right={
                          <View style={{ flexDirection: "row", alignItems: "center" }}>
                            {s.fr.state === "live" ? <Tag tone="success" label={t("map.live")} /> : null}
                            <IconButton
                              icon={Navigation}
                              tone="brand"
                              label={`${t("map.directions")}, ${memberName(f, s.x.member_id)}`}
                              onPress={() =>
                                void Linking.openURL(
                                  Platform.OS === "ios"
                                    ? `maps://?daddr=${s.x.lat},${s.x.lng}`
                                    : Platform.OS === "android"
                                      ? `google.navigation:q=${s.x.lat},${s.x.lng}`
                                      : `https://www.openstreetmap.org/?mlat=${s.x.lat}&mlon=${s.x.lng}#map=16/${s.x.lat}/${s.x.lng}`,
                                )
                              }
                            />
                          </View>
                        }
                      />
                    ))}
                  </Card>
                ) : (
                  <Empty icon={MapPinOff} text={t("map.empty")} />
                )}
              </Section>
              {kids.map((k) => {
                const m = f.members.find((x) => x.child_id === k.id),
                  s = shares.filter((x) => x.member_id === m?.id);
                return m && s.length ? (
                  <Txt key={k.id} v="caption" tone="muted">{`${k.name}: ${t("map.sharing_with", { names: s.map((x) => memberName(f, x.viewer_id)).join(", ") })}`}</Txt>
                ) : null;
              })}
              <Section
                title={t("map.places")}
                action={
                  core
                    ? {
                        label: t("map.add_place"),
                        onPress: () => {
                          setHere(null);
                          setPlace(true);
                        },
                      }
                    : undefined
                }
              >
                <List
                  data={places}
                  render={(p, last) => (
                    <Item
                      key={p.id}
                      last={last}
                      title={p.name}
                      detail={`${p.radius_m} m`}
                      right={
                        core ? (
                          <IconButton icon={Trash2} label={`${t("act.delete")}, ${p.name}`} onPress={() => void act(() => client.drop("saved_places", p.id), ["locations"])} />
                        ) : undefined
                      }
                    />
                  )}
                />
              </Section>
              <Txt v="caption" tone="muted">
                {t("map.disclaimer")}
              </Txt>
            </>
          );
        }}
      </Load>
      <Sheet open={share} title={t("map.share")} onClose={() => setShare(false)}>
        <Txt tone="muted">{t("map.share_body")}</Txt>
        <Card style={{ paddingVertical: 4 }}>
          {people.map((p, i) => {
            const on = to.includes(p.id),
              flip = () => setTo(on ? to.filter((x) => x !== p.id) : [...to, p.id]);
            return (
              <Item
                key={p.id}
                last={i === people.length - 1}
                title={p.display_name}
                detail={p.relationship ?? t(`role.${p.role}`)}
                right={<Tick on={on} label={p.display_name} onPress={flip} />}
              />
            );
          })}
        </Card>
        <Field
          kind="select"
          label={t("field.time")}
          value={length}
          onChange={setLength}
          options={[
            { id: "hour", label: t("map.one_hour") },
            { id: "open", label: t("map.until_stop") },
          ]}
        />
        <Button label={t("map.share")} disabled={!to.length} onPress={go} />
      </Sheet>
      <FormSheet
        open={place}
        title={t("map.add_place")}
        onClose={() => setPlace(false)}
        submit={t("act.save")}
        body={
          <Button
            kind="soft"
            icon={Plus}
            label={here ? `${here.lat.toFixed(5)}, ${here.lng.toFixed(5)}` : t("map.use_here")}
            onPress={async () => {
              const x = await currentFix();
              if (x) setHere(x);
              else say(t("map.denied"), true);
            }}
          />
        }
        fields={[
          { id: "name", label: t("field.name") },
          { id: "kind", kind: "select", label: t("field.category"), initial: "home", options: kinds.map((k) => ({ id: k, label: t(`place.${k}`) })) },
        ]}
        check={(): Record<string, string> => (here ? {} : { name: "map.need_point" })}
        onSubmit={(v) =>
          act(
            () =>
              client.add("saved_places", {
                family_id: f.family.id,
                name: v.name!,
                kind: v.kind as (typeof kinds)[number],
                lat: here!.lat,
                lng: here!.lng,
                radius_m: 150,
                notify: true,
              }),
            ["locations"],
            "state.saved",
          )
        }
      />
    </Screen>
  );
}
