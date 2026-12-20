import { addDays, clock, clockLabel, formatDate, todayIn, toIcs, type Recurrence } from "@parentos/core";
import { avatar } from "@parentos/design-tokens";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Download, Plus } from "lucide-react-native";
import { useEffect, useState } from "react";
import { useWindowDimensions, View } from "react-native";
import type { CalendarEvent } from "@parentos/api-client";
import { act, client, memberName, useApp, useCan, useData, useFamily, useKids, useT } from "@/lib/core";
import { saveText } from "@/lib/device";
import { useDue } from "@/lib/due";
import { Avatar, Button, Card, Chips, FormSheet, IconButton, Item, List, Load, MonthGrid, Screen, Section, Sheet, Tag, Tick, Txt } from "@/ui";
const kinds = ["school", "exam", "meeting", "medical", "sports", "tuition", "birthday", "family", "holiday", "fee", "document"] as const;
export default function Calendar() {
  const p = useLocalSearchParams<{ add?: string; child?: string; view?: string }>(),
    r = useRouter(),
    t = useT(),
    f = useFamily(),
    kids = useKids(),
    can = useCan(),
    due = useDue(),
    l = useApp((s) => s.locale),
    wide = useWindowDimensions().width >= 900,
    tz = f.family.timezone,
    today = todayIn(tz);
  const [view, setView] = useState(p.view ?? "month"),
    [day, setDay] = useState(today),
    [who, setWho] = useState("all"),
    [add, setAdd] = useState<"event" | "task" | null>(null),
    [seen, setSeen] = useState<{ e: CalendarEvent; date: string } | null>(null);
  useEffect(() => {
    if (p.add) setAdd("event");
  }, [p.add]);
  const from = view === "month" ? `${day.slice(0, 7)}-01` : view === "week" ? addDays(day, -((new Date(`${day}T00:00Z`).getUTCDay() + 6) % 7)) : day,
    to = view === "month" ? addDays(from, 41) : view === "week" ? addDays(from, 6) : view === "agenda" ? addDays(day, 60) : day,
    tasksView = view === "tasks";
  const q = useData(["calendar", f.family.id, from, to], () => client.calendar(f.family.id, from, to), { enabled: !tasksView }),
    tasks = useData(["tasks", f.family.id], () => client.rows("tasks", { family_id: f.family.id }, { order: "due_on", limit: 200 }), { enabled: tasksView });
  const kid = (id: string | null) => kids.find((k) => k.id === id),
    mine = (id: string | null) => who === "all" || id === who,
    places = [
      ...(can(null, "calendar") ? [{ id: "", label: t("field.whole_family") }] : []),
      ...kids.filter((k) => can(k.id, "calendar", true)).map((k) => ({ id: k.id, label: k.name })),
    ];
  const list = (from2: string, to2: string) => {
    const rows = (q.data ?? []).filter((o) => mine(o.event.child_id) && o.date >= from2 && o.date <= to2);
    return (
      <List
        data={rows}
        empty={t("cal.empty")}
        render={(o, z) => (
          <Item
            key={o.key}
            last={z}
            left={<View style={{ width: 6, alignSelf: "stretch", borderRadius: 3, backgroundColor: avatar(kid(o.event.child_id)?.avatar_color)[1] }} />}
            title={o.event.title}
            detail={[
              from2 === to2 ? null : formatDate(o.date, l),
              o.event.all_day ? t("cal.all_day") : clockLabel(o.event.starts_local.slice(11, 16), l),
              kid(o.event.child_id)?.name,
              o.event.location,
            ]
              .filter(Boolean)
              .join(" · ")}
            onPress={() => setSeen({ e: o.event, date: o.date })}
          />
        )}
      />
    );
  };
  const marks = new Map<string, string[]>();
  for (const o of q.data ?? []) if (mine(o.event.child_id)) marks.set(o.date, [...(marks.get(o.date) ?? []), avatar(kid(o.event.child_id)?.avatar_color)[1]]);
  const month = (
    <Card>
      <MonthGrid key={day.slice(0, 7)} tz={tz} value={day} marks={marks} onPick={setDay} onMonth={(m) => setDay(m === today.slice(0, 7) ? today : `${m}-01`)} />
    </Card>
  );
  return (
    <Screen
      title={t("nav.calendar")}
      wide
      onRefresh={() => Promise.all([q.refetch(), tasks.refetch()])}
      right={
        <>
          <IconButton
            icon={Download}
            label={t("cal.export")}
            onPress={() =>
              void act(async () =>
                saveText(
                  "parentos.ics",
                  toIcs((await client.rows("calendar_events", { family_id: f.family.id, cancelled_at: null })) as unknown as CalendarEvent[]),
                  "text/calendar",
                ),
              )
            }
          />
          <IconButton icon={Plus} tone="brand" label={t(tasksView ? "task.add" : "cal.add")} onPress={() => setAdd(tasksView ? "task" : "event")} />
        </>
      }
    >
      <View style={{ gap: 8 }}>
        <Chips
          label={t("nav.calendar")}
          value={view}
          onChange={setView}
          options={[...["day", "week", "month", "agenda"].map((x) => ({ id: x, label: t(`cal.${x}`) })), { id: "tasks", label: t("nav.tasks") }]}
        />
        {kids.length > 1 ? (
          <Chips label={t("field.child")} value={who} onChange={setWho} options={[{ id: "all", label: t("cal.everyone") }, ...kids.map((k) => ({ id: k.id, label: k.name }))]} />
        ) : null}
      </View>
      {tasksView ? (
        <Load q={tasks}>
          {(rows) => {
            const open = rows.filter((x) => !x.completed_at && mine(x.child_id)),
              done = rows.filter((x) => x.completed_at && mine(x.child_id)).slice(-8),
              row = (x: (typeof rows)[number], z: boolean) => (
                <Item
                  key={x.id}
                  last={z}
                  strike={!!x.completed_at}
                  left={
                    <Tick
                      on={!!x.completed_at}
                      label={x.title}
                      onPress={() => void act(() => client.edit("tasks", x.id, { completed_at: x.completed_at ? null : new Date().toISOString() }), ["tasks", "home"])}
                    />
                  }
                  title={x.title}
                  detail={[x.due_on && !x.completed_at ? due(today, x.due_on) : null, x.assignee_id ? memberName(f, x.assignee_id) : null, kid(x.child_id)?.name]
                    .filter(Boolean)
                    .join(" · ")}
                  tone={x.due_on && x.due_on < today && !x.completed_at ? "danger" : "muted"}
                  right={
                    x.completed_at ? undefined : (
                      <View style={{ alignItems: "flex-end" }}>
                        {x.priority === "high" ? <Tag tone="warm" label={t("task.priority_high")} /> : null}
                        <Button
                          small
                          kind="plain"
                          label={t("task.snooze")}
                          onPress={() => act(() => client.edit("tasks", x.id, { due_on: addDays(today, 1) }), ["tasks", "home"])}
                        />
                      </View>
                    )
                  }
                />
              );
            return (
              <>
                <List data={open} empty={t("task.empty")} render={row} />
                {done.length ? (
                  <Section title={t("task.done")}>
                    <List data={done} render={row} />
                  </Section>
                ) : null}
              </>
            );
          }}
        </Load>
      ) : (
        <Load q={q}>
          {() =>
            view === "month" ? (
              <View style={wide ? { flexDirection: "row", gap: 24, alignItems: "flex-start" } : { gap: 24 }}>
                <View style={wide ? { width: 420 } : undefined}>{month}</View>
                <View style={wide ? { flex: 1 } : undefined}>
                  <Section title={formatDate(day, l, { weekday: "long", day: "numeric", month: "long" })}>{list(day, day)}</Section>
                </View>
              </View>
            ) : view === "week" ? (
              <>
                {Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((d) => (
                  <Section key={d} title={formatDate(d, l, { weekday: "long", day: "numeric", month: "long" })}>
                    {list(d, d)}
                  </Section>
                ))}
              </>
            ) : (
              <>
                {view === "day" ? <Field3 day={day} set={setDay} /> : null}
                {list(from, to)}
              </>
            )
          }
        </Load>
      )}
      <FormSheet
        open={add === "event"}
        tz={tz}
        title={t("cal.add")}
        onClose={() => setAdd(null)}
        fields={[
          { id: "title", label: t("field.title") },
          { id: "child", kind: "select", optional: true, label: t("field.child"), options: places, initial: p.child ?? places[0]?.id ?? "" },
          { id: "kind", kind: "select", label: t("field.category"), initial: "family", options: kinds.map((k) => ({ id: k, label: t(`cal.kind_${k}`) })) },
          { id: "date", kind: "date", label: t("field.date"), initial: day },
          { id: "time", kind: "time", optional: true, label: t("cal.leave_empty"), placeholder: "16:30" },
          { id: "place", optional: true, label: t("field.place") },
          {
            id: "repeat",
            kind: "select",
            label: t("cal.repeat"),
            initial: "never",
            options: ["never", "daily", "weekly", "monthly", "yearly"].map((k) => ({ id: k, label: t(`cal.${k}`) })),
          },
          {
            id: "remind",
            kind: "select",
            label: t("cal.remind"),
            initial: "1440",
            options: [
              { id: "1440", label: t("cal.remind_day") },
              { id: "60", label: t("cal.remind_hour") },
              { id: "", label: t("cal.remind_none") },
            ],
            optional: true,
          },
        ]}
        check={(v): Record<string, string> => (v.time && !clock.safeParse(v.time).success ? { time: "form.time" } : {})}
        onSubmit={(v) =>
          act(
            () =>
              client.add("calendar_events", {
                family_id: f.family.id,
                child_id: v.child || null,
                title: v.title!,
                kind: v.kind as "family",
                starts_local: `${v.date}T${v.time || "00:00"}`,
                all_day: !v.time,
                duration_min: v.time ? 60 : 0,
                timezone: tz,
                location: v.place || null,
                recurrence: v.repeat === "never" ? null : { freq: v.repeat as Recurrence["freq"] },
                remind_min: v.remind ? [Number(v.remind)] : [],
              }),
            ["calendar", "home", "overview"],
            "state.saved",
          )
        }
      />
      <FormSheet
        open={add === "task"}
        tz={tz}
        title={t("task.add")}
        onClose={() => setAdd(null)}
        fields={[
          { id: "title", label: t("field.title") },
          { id: "child", kind: "select", optional: true, label: t("field.child"), options: places, initial: places[0]?.id ?? "" },
          {
            id: "who",
            kind: "select",
            optional: true,
            label: t("task.assign"),
            options: [{ id: "", label: t("task.nobody") }, ...f.members.map((m) => ({ id: m.id, label: m.display_name }))],
          },
          { id: "due", kind: "date", optional: true, label: t("field.due"), initial: today },
          { id: "priority", kind: "select", label: t("task.priority"), initial: "normal", options: ["normal", "high"].map((k) => ({ id: k, label: t(`task.priority_${k}`) })) },
        ]}
        onSubmit={(v) =>
          act(
            () =>
              client.add("tasks", {
                family_id: f.family.id,
                child_id: v.child || null,
                assignee_id: v.who || null,
                title: v.title!,
                due_on: v.due || null,
                priority: v.priority as "normal",
              }),
            ["tasks", "home"],
            "state.saved",
          )
        }
      />
      <Sheet open={!!seen} title={seen?.e.title ?? ""} onClose={() => setSeen(null)}>
        {seen ? (
          <>
            <Txt>{`${formatDate(seen.date, l, { weekday: "long", day: "numeric", month: "long" })}${seen.e.all_day ? "" : `, ${seen.e.starts_local.slice(11, 16)}`}`}</Txt>
            <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
              <Tag label={t(`cal.kind_${seen.e.kind}`)} />
              {kid(seen.e.child_id) ? (
                <>
                  <Avatar name={kid(seen.e.child_id)!.name} color={kid(seen.e.child_id)!.avatar_color} size={28} />
                  <Txt>{kid(seen.e.child_id)!.name}</Txt>
                </>
              ) : null}
            </View>
            {seen.e.location ? <Txt>{seen.e.location}</Txt> : null}
            {seen.e.notes ? <Txt>{seen.e.notes}</Txt> : null}
            {seen.e.recurrence ? <Txt tone="muted">{`${t("cal.repeat")}: ${t(`cal.${seen.e.recurrence.freq}`)}`}</Txt> : null}
            {seen.e.child_id && kid(seen.e.child_id) ? (
              <Button
                kind="soft"
                label={kid(seen.e.child_id)!.name}
                onPress={() => {
                  setSeen(null);
                  r.push(`/child/${seen.e.child_id}`);
                }}
              />
            ) : null}
            {can(seen.e.child_id, "calendar", true) ? (
              <>
                {seen.e.recurrence ? (
                  <Button
                    kind="soft"
                    label={t("cal.skip_one")}
                    onPress={async () => {
                      if (await act(() => client.add("event_exceptions", { event_id: seen.e.id, family_id: f.family.id, occurrence_on: seen.date }), ["calendar", "home"]))
                        setSeen(null);
                    }}
                  />
                ) : null}
                <Button
                  kind="danger"
                  label={t(seen.e.recurrence ? "cal.remove_all" : "act.delete")}
                  onPress={async () => {
                    if (await act(() => client.edit("calendar_events", seen.e.id, { cancelled_at: new Date().toISOString() }), ["calendar", "home", "overview"])) setSeen(null);
                  }}
                />
              </>
            ) : null}
          </>
        ) : null}
      </Sheet>
    </Screen>
  );
}
function Field3({ day, set }: { day: string; set: (d: string) => void }) {
  const t = useT(),
    l = useApp((s) => s.locale);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
      <Button small kind="plain" label={t("cal.prev_day")} onPress={() => set(addDays(day, -1))} />
      <Txt bold style={{ flexShrink: 1, textAlign: "center" }}>
        {formatDate(day, l)}
      </Txt>
      <Button small kind="plain" label={t("cal.next_day")} onPress={() => set(addDays(day, 1))} />
    </View>
  );
}
