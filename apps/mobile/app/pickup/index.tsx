import { addDays, clock, formatDate, formatTime, localIn, todayIn, zonedToUtc } from "@parentos/core";
import { useRouter } from "expo-router";
import { CarFront } from "lucide-react-native";
import { useState } from "react";
import { act, client, memberName, useApp, useCan, useData, useFamily, useKids, useT } from "@/lib/core";
import { Avatar, Button, Card, Empty, Field, Item, Load, Screen, Sheet, Switcher, Tag, Txt } from "@/ui";
export default function Pickups() {
  const t = useT(),
    r = useRouter(),
    f = useFamily(),
    kids = useKids(),
    can = useCan(),
    l = useApp((s) => s.locale),
    tz = f.family.timezone,
    today = todayIn(tz),
    mine = kids.filter((k) => can(k.id, "pickup", true)),
    q = useData(["pickups", f.family.id], () => client.pickups(f.family.id)),
    [open, setOpen] = useState(false),
    [v, setV] = useState({ child: "", who: "", date: today, time: "15:30", place: "", notes: "" }),
    [weekly, setWeekly] = useState(false),
    [err, setErr] = useState<Record<string, string>>({});
  const set = (k: keyof typeof v) => (x: string) => {
      setV((o) => ({ ...o, [k]: x, ...(k === "child" && { who: "" }) }));
      setErr({});
    },
    child = v.child || mine[0]?.id || "",
    able = f.members.filter((m) => f.grants.some((g) => g.member_id === m.id && g.child_id === child && g.scope === "pickup"));
  const add = mine.length ? <Button icon={CarFront} label={t("pick.add")} onPress={() => setOpen(true)} /> : null;
  return (
    <Screen title={t("nav.pickup")} onRefresh={() => q.refetch()}>
      <Load q={q}>
        {(rows) =>
          rows.length ? (
            <>
              <Card style={{ paddingVertical: 4 }}>
                {rows.map((x, i) => {
                  const k = kids.find((c) => c.id === x.child_id);
                  return (
                    <Item
                      key={x.id}
                      last={i === rows.length - 1}
                      left={<Avatar name={k?.name ?? "?"} color={k?.avatar_color} size={40} />}
                      title={`${k?.name ?? ""} · ${formatDate(localIn(tz, new Date(x.window_start)).slice(0, 10), l)}, ${formatTime(new Date(x.window_start), tz, l)}`}
                      detail={`${memberName(f, x.assignee_id)} · ${x.place}`}
                      right={
                        <Tag
                          label={t(`pstat.${x.status}`)}
                          tone={
                            x.status === "declined"
                              ? "danger"
                              : ["pending", "reassigned"].includes(x.status)
                                ? "warm"
                                : ["cancelled", "expired", "completed"].includes(x.status)
                                  ? "plain"
                                  : "accent"
                          }
                        />
                      }
                      onPress={() => r.push(`/pickup/${x.id}`)}
                    />
                  );
                })}
              </Card>
              {add}
            </>
          ) : (
            <Empty icon={CarFront} text={t("pick.empty")} action={add} />
          )
        }
      </Load>
      <Txt v="caption" tone="muted">
        {t("pick.disclaimer")}
      </Txt>
      <Sheet open={open} title={t("pick.add")} onClose={() => setOpen(false)}>
        {mine.length > 1 ? <Field kind="select" label={t("field.child")} value={child} onChange={set("child")} options={mine.map((k) => ({ id: k.id, label: k.name }))} /> : null}
        {able.length ? (
          <Field kind="select" label={t("pick.who")} value={v.who} onChange={set("who")} error={err.who} options={able.map((m) => ({ id: m.id, label: m.display_name }))} />
        ) : (
          <Txt tone="muted">{t("pick.none_allowed")}</Txt>
        )}
        <Field kind="date" tz={tz} label={t("field.date")} value={v.date} onChange={set("date")} />
        <Field kind="time" label={t("field.time")} value={v.time} onChange={set("time")} error={err.time} />
        <Field label={t("field.place")} value={v.place} onChange={set("place")} error={err.place} />
        <Field label={t("field.notes")} optional value={v.notes} onChange={set("notes")} />
        <Switcher label={t("pick.weekly")} body={t("plan.premium")} on={weekly} onChange={setWeekly} />
        <Button
          label={t("pick.add")}
          onPress={async () => {
            const e: Record<string, string> = {};
            if (!v.who) e.who = "form.required";
            if (!v.place.trim()) e.place = "form.required";
            if (!clock.safeParse(v.time).success) e.time = "form.time";
            setErr(e);
            if (Object.keys(e).length) return;
            if (
              await act(
                () =>
                  client.createPickups(
                    child,
                    v.who,
                    (weekly ? [0, 7, 14, 21] : [0]).map((n) => zonedToUtc(`${addDays(v.date, n)}T${v.time}`, tz).toISOString()),
                    v.place.trim(),
                    v.notes.trim() || null,
                  ),
                ["pickups", "home"],
                "state.saved",
              )
            )
              setOpen(false);
          }}
        />
      </Sheet>
    </Screen>
  );
}
