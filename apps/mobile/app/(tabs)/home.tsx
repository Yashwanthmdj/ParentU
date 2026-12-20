import { daysBetween, dayPart, formatDate, formatMoney, formatTime, freshness, timeIn } from "@parentos/core";
import { avatar } from "@parentos/design-tokens";
import { useRouter } from "expo-router";
import {
  Backpack,
  Bell,
  CalendarPlus,
  ChevronDown,
  ChevronUp,
  FilePlus2,
  ListChecks,
  MessageSquareText,
  Search,
  Siren,
  SlidersHorizontal,
  UserRoundPlus,
} from "lucide-react-native";
import { useState, type ReactNode } from "react";
import { Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import { act, client, memberName, useApp, useCan, useData, useFamilies, useFamily, useKids, useProfile, useT } from "@/lib/core";
import { useDue } from "@/lib/due";
import { Avatar, Button, Card, DayLine, Empty, IconButton, Item, List, Load, radius, Screen, Section, Sheet, Tag, Txt, useTheme } from "@/ui";
type Home = Awaited<ReturnType<typeof client.home>>;
const all = ["children", "schedule", "pending", "pickup", "messages", "documents"];
export default function HomeScreen() {
  const t = useT(),
    r = useRouter(),
    f = useFamily(),
    fams = useFamilies().data ?? [],
    p = useProfile().data,
    locale = useApp((s) => s.locale),
    kids = useKids(),
    can = useCan(),
    { c } = useTheme(),
    due = useDue(),
    wide = useWindowDimensions().width >= 1100,
    tz = f.family.timezone;
  const q = useData(["home", f.family.id], () => client.home(f), { every: 60_000 }),
    notes = useData(["notifications"], () => client.notifications()),
    loc = useData(["locations", f.family.id, "latest"], () => client.rows("latest_locations", { family_id: f.family.id })),
    [arrange, setArrange] = useState(false),
    [pick, setPick] = useState(false);
  const layout = Array.isArray(p?.dashboard_layout) ? (p.dashboard_layout as string[]) : all,
    hour = Number(timeIn(tz, new Date()).slice(0, 2)),
    kid = (id: string | null) => kids.find((k) => k.id === id),
    unread = notes.data?.filter((n) => !n.read_at).length;
  const actions = [
    { i: MessageSquareText, k: "nav.circular", to: "/circular" },
    { i: CalendarPlus, k: "cal.add", to: "/calendar?add=1" },
    { i: FilePlus2, k: "doc.add", to: "/documents?add=1" },
    { i: ListChecks, k: "pick.add", to: "/pickup" },
  ];
  const save = (next: string[]) => act(() => client.saveProfile({ dashboard_layout: next }), ["profile"]);
  const sections: Record<string, (h: Home) => ReactNode> = {
    children: (h) =>
      kids.length ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
          {kids.map((k) => {
            const m = f.members.find((x) => x.child_id === k.id),
              l = loc.data?.find((x) => x.member_id === m?.id),
              ci = h.checkIns.find((x) => x.child_id === k.id),
              fr = l && freshness(l.recorded_at, l.received_at);
            const [bg] = avatar(k.avatar_color);
            const what = ci && formatTime(new Date(ci.created_at), tz, locale);
            return (
              <Pressable
                key={k.id}
                accessibilityRole="button"
                onPress={() => r.push(`/child/${k.id}`)}
                style={({ pressed }) => ({
                  flexGrow: 1,
                  flexBasis: 150,
                  backgroundColor: c.card,
                  borderRadius: radius.lg,
                  borderWidth: 1,
                  borderColor: c.line,
                  overflow: "hidden",
                  opacity: pressed ? 0.8 : 1,
                })}
              >
                <View style={{ height: 8, backgroundColor: bg }} />
                <View style={{ padding: 14, gap: 10 }}>
                  <Avatar name={k.name} color={k.avatar_color} />
                  <View>
                    <Txt v="title">{k.name}</Txt>
                    <Txt v="caption" tone="muted">
                      {ci
                        ? t("home.checked_in", {
                            what: t(`quick.${{ reached_home: "home", reached_school: "school", boarded_bus: "bus", at_tuition: "tuition", ok: "home" }[ci.code]}`),
                            time: what,
                          })
                        : fr
                          ? fr.state === "live"
                            ? t("map.live")
                            : fr.state === "recent"
                              ? t("map.minutes_ago", { count: fr.minutes })
                              : t("map.stale", { time: formatTime(new Date(l.recorded_at), tz, locale) })
                          : t("home.no_status")}
                    </Txt>
                  </View>
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <Empty
          icon={UserRoundPlus}
          text={t("home.no_children")}
          action={can(null, "profile") ? <Button label={t("child.add")} onPress={() => r.push("/family?add=1")} /> : undefined}
        />
      ),
    schedule: (h) => (
      <Section title={t("home.schedule")} action={{ label: t("nav.calendar"), onPress: () => r.push("/calendar") }}>
        {h.schedule.length ? (
          <Card>
            <DayLine
              rows={h.schedule.map((s) => ({ ...s, time: s.time, who: kid(s.child)?.name, color: kid(s.child)?.avatar_color, past: !!s.time && s.time < timeIn(tz, new Date()) }))}
              allDay={t("cal.all_day")}
            />
          </Card>
        ) : (
          <Card>
            <Txt tone="muted">{t("home.schedule_empty")}</Txt>
          </Card>
        )}
      </Section>
    ),
    pending: (h) => {
      const rows = [
          ...h.expenses.map((e) => ({
            id: e.id,
            d: e.due_on,
            title: e.title,
            detail: `${formatMoney(e.amount_minor, e.currency, locale)} · ${due(h.today, e.due_on)}`,
            to: "/expenses",
          })),
          ...h.assignments.map((a) => ({
            id: a.id,
            d: a.due_on,
            title: a.title,
            detail: `${kid(a.child_id)?.name ?? ""} · ${due(h.today, a.due_on)}`,
            to: `/child/${a.child_id}?tab=education`,
          })),
          ...h.tasks.map((x) => ({ id: x.id, d: x.due_on ?? "", title: x.title, detail: x.due_on ? due(h.today, x.due_on) : "", to: "/calendar?view=tasks" })),
        ].sort((a, b) => a.d.localeCompare(b.d)),
        bags = kids.map((k) => ({ k, b: h.bag.filter((i) => i.child_id === k.id) })).filter((x) => x.b.length);
      return (
        <Section title={t("home.pending")}>
          <List
            data={rows.slice(0, 5)}
            empty={t("home.pending_empty")}
            render={(x, last) => (
              <Item
                key={x.id}
                last={last}
                title={x.title}
                detail={x.detail}
                tone={x.d < h.today ? "danger" : x.d === h.today ? "warning" : "muted"}
                onPress={() => r.push(x.to as "/")}
              />
            )}
          />
          {bags.map(({ k, b }) => (
            <Pressable key={k.id} accessibilityRole="button" onPress={() => r.push(`/child/${k.id}?tab=education`)}>
              <Card tone="warm" style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
                <Backpack size={24} color={c.onWarm} />
                <View style={{ flex: 1 }}>
                  <Txt bold tone="onWarm">{`${t("home.bag")} · ${k.name}`}</Txt>
                  <Txt v="caption" tone="onWarm">
                    {t("home.bag_line", { done: b.filter((i) => i.packed_at).length, total: b.length })}
                  </Txt>
                </View>
              </Card>
            </Pressable>
          ))}
        </Section>
      );
    },
    pickup: (h) => (
      <Section title={t("home.pickup")} action={{ label: t("pick.add"), onPress: () => r.push("/pickup") }}>
        <List
          data={h.pickups.slice(0, 3)}
          empty={t("pick.empty")}
          render={(x, last) => (
            <Item
              key={x.id}
              last={last}
              left={<Avatar name={kid(x.child_id)?.name ?? "?"} color={kid(x.child_id)?.avatar_color} size={40} />}
              title={`${kid(x.child_id)?.name ?? ""} · ${formatTime(new Date(x.window_start), tz, locale)}`}
              detail={
                x.status === "pending" || x.status === "reassigned"
                  ? t("pick.asked", { name: memberName(f, x.assignee_id) })
                  : x.status === "declined"
                    ? t("pick.declined_by", { name: memberName(f, x.assignee_id) })
                    : t("pick.by", { name: memberName(f, x.assignee_id) })
              }
              right={<Tag label={t(`pstat.${x.status}`)} tone={x.status === "declined" ? "danger" : ["pending", "reassigned"].includes(x.status) ? "warm" : "accent"} />}
              onPress={() => r.push(`/pickup/${x.id}`)}
            />
          )}
        />
      </Section>
    ),
    messages: (h) => (
      <Section title={t("home.messages")} action={{ label: t("act.see_all"), onPress: () => r.push("/messages") }}>
        <List
          data={h.conversations.slice(0, 2)}
          empty={t("msg.empty")}
          render={(x, last) => {
            const other = x.member_ids.find((m) => m !== f.me.id),
              nm = x.title ?? memberName(f, other);
            return (
              <Item
                key={x.id}
                last={last}
                left={<Avatar name={nm} color={x.kind === "group" ? "sage" : "sky"} size={40} />}
                title={nm}
                detail={x.last_sender ? `${memberName(f, x.last_sender)}: ${x.last_kind === "quick" ? t(`quick.${x.last_body}`) : (x.last_body ?? t("msg.photo"))}` : ""}
                right={Number(x.unread) ? <Tag label={String(x.unread)} tone="danger" /> : undefined}
                onPress={() => r.push(`/messages/${x.id}`)}
              />
            );
          }}
        />
      </Section>
    ),
    documents: (h) =>
      h.documents.length ? (
        <Section title={t("home.documents")}>
          <List
            data={h.documents}
            render={(x, last) => (
              <Item
                key={x.id}
                last={last}
                title={x.title}
                detail={t("doc.expires", { date: formatDate(x.expires_on!, locale, { day: "numeric", month: "long" }) })}
                tone={daysBetween(h.today, x.expires_on!) < 30 ? "warning" : "muted"}
                onPress={() => r.push(`/documents/${x.id}`)}
              />
            )}
          />
        </Section>
      ) : null,
  };
  return (
    <Screen back={false} wide={wide} onRefresh={() => Promise.all([q.refetch(), loc.refetch()])} right={undefined}>
      <View style={{ gap: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <Pressable
            disabled={fams.length < 2}
            accessibilityRole="button"
            accessibilityLabel={`${t("nav.family")}: ${f.family.name}`}
            onPress={() => setPick(true)}
            style={{ flexDirection: "row", alignItems: "center", gap: 4, flex: 1, minHeight: 44 }}
          >
            <Txt tone="muted" bold numberOfLines={1} style={{ flexShrink: 1 }}>
              {f.family.name}
            </Txt>
            {fams.length > 1 ? <ChevronDown size={18} color={c.muted} /> : null}
          </Pressable>
          <IconButton icon={Search} label={t("nav.search")} onPress={() => r.push("/assistant")} />
          <IconButton icon={Bell} label={t("nav.notifications")} badge={unread} onPress={() => r.push("/notifications")} />
          <IconButton icon={Siren} tone="danger" label={t("sos.title")} onPress={() => r.push("/emergency")} />
        </View>
        <Txt v="display">{t(`greet.${dayPart(hour)}`, { name: p?.display_name || f.me.display_name })}</Txt>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ flexGrow: 0 }}>
        {actions.map((a) => (
          <Button key={a.k} small kind="soft" icon={a.i} label={t(a.k)} onPress={() => r.push(a.to as "/")} />
        ))}
      </ScrollView>
      <Load q={q}>
        {(h) => (
          <>
            {h.notices.map((n) => (
              <Card key={n.id} tone="accent" style={{ gap: 4 }}>
                <Txt bold tone="onAccent">
                  {n.title}
                </Txt>
                <Txt tone="onAccent">{n.body}</Txt>
              </Card>
            ))}
            {layout
              .filter((k) => sections[k])
              .map((k) => (
                <View key={k}>{sections[k]!(h)}</View>
              ))}
            <Txt v="caption" tone="muted">{`${t("home.week")}: ${t("home.week_line", h.week)}`}</Txt>
          </>
        )}
      </Load>
      <Button kind="plain" small icon={SlidersHorizontal} label={t("home.customise")} onPress={() => setArrange(true)} />
      <Sheet open={arrange} title={t("home.customise")} onClose={() => setArrange(false)}>
        <Card style={{ paddingVertical: 4 }}>
          {[...layout, ...all.filter((k) => !layout.includes(k))].map((k, i, arr) => {
            const on = layout.includes(k),
              ix = layout.indexOf(k),
              move = (d: number) => {
                const n = [...layout];
                n.splice(ix, 1);
                n.splice(ix + d, 0, k);
                void save(n);
              };
            return (
              <Item
                key={k}
                last={i === arr.length - 1}
                title={t(`home.${k}`)}
                right={
                  <View style={{ flexDirection: "row" }}>
                    {on && ix > 0 ? <IconButton icon={ChevronUp} label={`${t(`home.${k}`)} ↑`} onPress={() => move(-1)} /> : null}
                    {on && ix < layout.length - 1 ? <IconButton icon={ChevronDown} label={`${t(`home.${k}`)} ↓`} onPress={() => move(1)} /> : null}
                    <Button small kind="plain" label={t(on ? "act.remove" : "act.add")} onPress={() => save(on ? layout.filter((x) => x !== k) : [...layout, k])} />
                  </View>
                }
              />
            );
          })}
        </Card>
      </Sheet>
      <Sheet open={pick} title={t("nav.family")} onClose={() => setPick(false)}>
        <Card style={{ paddingVertical: 4 }}>
          {fams.map((x, i) => (
            <Item
              key={x.family.id}
              last={i === fams.length - 1}
              title={x.family.name}
              detail={t(`role.${x.me.role}`)}
              onPress={() => {
                useApp.getState().set({ familyId: x.family.id });
                setPick(false);
              }}
            />
          ))}
        </Card>
      </Sheet>
    </Screen>
  );
}
