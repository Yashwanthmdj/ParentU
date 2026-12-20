import {
  addDays,
  attendanceRate,
  clock,
  compareExams,
  examSummary,
  formatDate,
  insights,
  isDate,
  parseReportCard,
  percent,
  subjectHistory,
  todayIn,
  type DraftRow,
} from "@parentos/core";
import type { Row } from "@parentos/api-client";
import { useRouter } from "expo-router";
import { Trash2 } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import { act, client, enqueue, useApp, useData, useFamily, useT } from "@/lib/core";
import { Button, Card, Chips, Field, FormSheet, IconButton, Item, List, Load, Section, Sheet, Tag, Tick, Txt } from "@/ui";
import { Trend } from "@/ui/charts";
export const weekdayName = (l: string, w: number, style: "long" | "short" = "long") =>
  new Intl.DateTimeFormat(`${l}-IN`, { weekday: style, timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 7 + w)));
export function Education({ child, edit }: { child: Row<"children">; edit: boolean }) {
  const t = useT(),
    r = useRouter(),
    f = useFamily(),
    l = useApp((s) => s.locale),
    tz = f.family.timezone,
    today = todayIn(tz),
    id = child.id,
    base = { family_id: f.family.id, child_id: id },
    d = (s: string) => formatDate(s, l, { day: "numeric", month: "short" });
  const q = useData(["education", id], async () => {
    const [school, subjects, slots, work, att, circ, exams, bag] = await Promise.all([
      client.rows("schools", { child_id: id }, { order: "is_current", desc: true }),
      client.rows("subjects", { child_id: id }, { order: "name" }),
      client.rows("timetable_slots", { child_id: id }, { order: "starts" }),
      client.rows("assignments", { child_id: id }, { order: "due_on", desc: true, limit: 30 }),
      client.rows("attendance", { child_id: id }, { order: "day", desc: true, limit: 60 }),
      client.rows("school_circulars", { child_id: id }, { order: "created_at", desc: true, limit: 10 }),
      client.exams(id),
      client.packing(id, addDays(today, 1)),
    ]);
    return { school, subjects, slots, work, att, circ, exams, bag };
  });
  const [form, setForm] = useState<"work" | "slot" | "school" | "subject" | "bag" | null>(null),
    [scan, setScan] = useState(false),
    [subj, setSubj] = useState(""),
    [day, setDay] = useState(String(new Date(`${today}T00:00Z`).getUTCDay())),
    close = () => setForm(null),
    save = (fn: () => Promise<unknown>) => act(fn, ["education", "home"], "state.saved");
  return (
    <Load q={q}>
      {({ school, subjects, slots, work, att, circ, exams, bag }) => {
        const s = school[0],
          a = attendanceRate(att),
          last = exams.at(-1),
          prev = exams.at(-2),
          tips = insights(exams, Object.fromEntries(subjects.map((x) => [x.name, x.goal_percent === null ? null : Number(x.goal_percent)]))),
          names = [...new Set(exams.flatMap((e) => e.results.map((x) => x.subject)))],
          chosen = names.includes(subj) ? subj : (names[0] ?? ""),
          hist = chosen ? subjectHistory(exams, chosen) : [],
          goal = subjects.find((x) => x.name.toLowerCase() === chosen.toLowerCase())?.goal_percent,
          open = work.filter((w) => !w.completed_at).reverse(),
          doneRows = work.filter((w) => w.completed_at).slice(0, 3),
          sum = last && examSummary(last),
          marked = att.find((x) => x.day === today);
        const tick = (w: (typeof work)[number]) => {
          if (edit) void act(() => client.edit("assignments", w.id, { completed_at: w.completed_at ? null : new Date().toISOString() }), ["education", "home"]);
          else enqueue({ id: w.id, kind: "done", payload: ["assignment", w.id, !w.completed_at] });
        };
        return (
          <>
            <Card style={{ paddingVertical: 4 }}>
              <Item
                last
                title={s?.name ?? t("edu.school")}
                detail={s ? [s.class_name && `${t("edu.class")} ${s.class_name}${s.section ? ` ${s.section}` : ""}`, s.academic_year].filter(Boolean).join(" · ") : null}
                right={edit ? <Button small kind="plain" label={t(s ? "act.edit" : "act.add")} onPress={() => setForm("school")} /> : undefined}
              />
            </Card>
            <Section title={t("bag.title")} action={edit ? { label: t("bag.add"), onPress: () => setForm("bag") } : undefined}>
              <Txt v="caption" tone="muted">
                {formatDate(addDays(today, 1), l)}
              </Txt>
              <List
                data={bag}
                empty={t("bag.empty")}
                render={(b, z) => (
                  <Item
                    key={b.id}
                    last={z}
                    strike={!!b.packed_at}
                    left={<Tick on={!!b.packed_at} label={b.label} onPress={() => enqueueBag(b, edit)} />}
                    title={`${b.quantity > 1 ? `${b.quantity} × ` : ""}${b.label}`}
                    detail={b.changed_note ? (b.changed_note === "added" ? t("bag.added") : t("bag.changed", { note: b.changed_note })) : null}
                    tone="warning"
                    right={
                      edit ? (
                        <IconButton
                          icon={Trash2}
                          tone="muted"
                          label={`${t("act.remove")}, ${b.label}`}
                          onPress={() => void act(() => client.edit("packing_items", b.id, { removed_at: new Date().toISOString() }), ["education", "home"])}
                        />
                      ) : undefined
                    }
                  />
                )}
              />
            </Section>
            <Section title={t("edu.homework")} action={edit ? { label: t("act.add"), onPress: () => setForm("work") } : undefined}>
              <List
                data={[...open, ...doneRows]}
                render={(w, z) => (
                  <Item
                    key={w.id}
                    last={z}
                    strike={!!w.completed_at}
                    left={<Tick on={!!w.completed_at} label={w.title} onPress={() => tick(w)} />}
                    title={w.title}
                    detail={`${t(`edu.kind_${w.kind}`)} · ${d(w.due_on)}`}
                    tone={!w.completed_at && w.due_on < today ? "danger" : "muted"}
                  />
                )}
              />
            </Section>
            <Section title={t("edu.exams")} action={edit ? { label: t("edu.exam_add"), onPress: () => setScan(true) } : undefined}>
              {last && sum ? (
                <>
                  <Card style={{ gap: 12 }}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", gap: 12 }}>
                      <View style={{ flexShrink: 1 }}>
                        <Txt v="title">{last.name}</Txt>
                        <Txt v="caption" tone="muted">
                          {d(last.held_on)}
                        </Txt>
                      </View>
                      {sum.percent === null ? null : <Txt v="display">{`${sum.percent}%`}</Txt>}
                    </View>
                    {sum.gradeOnly ? (
                      <Txt v="caption" tone="muted">
                        {t("edu.grade_only", { count: sum.gradeOnly })}
                      </Txt>
                    ) : null}
                    {last.results.map((x, i) => {
                      const c = prev && compareExams(prev, last).find((y) => y.subject === x.subject);
                      return (
                        <Item
                          key={x.subject}
                          last={i === last.results.length - 1}
                          title={x.subject}
                          detail={c ? `${prev.name}: ${c.from}%` : null}
                          right={
                            <View style={{ alignItems: "flex-end" }}>
                              <Txt bold>{x.marks === null ? (x.grade ?? "–") : `${Number(x.marks)} / ${Number(x.max_marks)}`}</Txt>
                              <Txt v="caption" tone="muted">
                                {percent(x) === null ? "" : `${percent(x)}%`}
                              </Txt>
                            </View>
                          }
                        />
                      );
                    })}
                  </Card>
                  {tips.improved.length ? (
                    <Card tone="accent" style={{ gap: 4 }}>
                      <Txt bold tone="onAccent">
                        {t("edu.improved")}
                      </Txt>
                      {tips.improved.map((x) => (
                        <Txt key={x.subject} tone="onAccent">
                          {t("edu.delta", { subject: x.subject, from: x.from, to: x.to })}
                        </Txt>
                      ))}
                    </Card>
                  ) : null}
                  {tips.support.length ? (
                    <Card tone="warm" style={{ gap: 4 }}>
                      <Txt bold tone="onWarm">
                        {t("edu.support")}
                      </Txt>
                      {tips.support.map((x) => {
                        const was = prev && compareExams(prev, last).find((y) => y.subject === x.subject);
                        return (
                          <Txt key={x.subject} tone="onWarm">
                            {x.reason === "below_goal"
                              ? t("edu.below_goal", { subject: x.subject, percent: x.percent, goal: x.goal ?? "" })
                              : t("edu.delta", { subject: x.subject, from: was?.from ?? "", to: x.percent })}
                          </Txt>
                        );
                      })}
                    </Card>
                  ) : null}
                  {hist.length > 1 ? (
                    <Card style={{ gap: 12 }}>
                      <Txt bold>{t("edu.trend", { subject: chosen })}</Txt>
                      <Chips label={t("edu.subject")} options={names.map((n) => ({ id: n, label: n }))} value={chosen} onChange={setSubj} />
                      <Trend
                        points={hist.map((h) => ({ label: h.exam, detail: d(h.held_on), value: h.percent }))}
                        goal={goal == null ? null : Number(goal)}
                        goalLabel={t("edu.goal").replace(" (%)", "")}
                      />
                    </Card>
                  ) : null}
                </>
              ) : (
                <Card>
                  <Txt tone="muted">{t("state.empty")}</Txt>
                </Card>
              )}
            </Section>
            <Section title={t("edu.timetable")} action={edit ? { label: t("act.add"), onPress: () => setForm("slot") } : undefined}>
              <Chips label={t("edu.day")} value={day} onChange={setDay} options={[1, 2, 3, 4, 5, 6, 0].map((w) => ({ id: String(w), label: weekdayName(l, w, "short") }))} />
              <List
                data={slots.filter((x) => String(x.weekday) === day)}
                render={(x, z) => (
                  <Item
                    key={x.id}
                    last={z}
                    title={x.title}
                    detail={[`${x.starts.slice(0, 5)} – ${x.ends.slice(0, 5)}`, x.location].filter(Boolean).join(" · ")}
                    right={
                      edit ? (
                        <IconButton icon={Trash2} tone="muted" label={`${t("act.delete")}, ${x.title}`} onPress={() => void save(() => client.drop("timetable_slots", x.id))} />
                      ) : undefined
                    }
                  />
                )}
              />
            </Section>
            <Section title={t("edu.attendance")}>
              <Card style={{ gap: 12 }}>
                {a.percent === null ? (
                  <Txt tone="muted">{t("state.empty")}</Txt>
                ) : (
                  <View style={{ flexDirection: "row", gap: 12, alignItems: "baseline" }}>
                    <Txt v="heading">{`${a.percent}%`}</Txt>
                    <Txt tone="muted" style={{ flexShrink: 1 }}>
                      {t("edu.attendance_line", { present: a.present, total: a.total })}
                    </Txt>
                  </View>
                )}
                {edit ? (
                  <Field
                    kind="select"
                    label={t("att.mark")}
                    value={marked?.status ?? ""}
                    options={(["present", "late", "absent", "holiday"] as const).map((x) => ({ id: x, label: t(`att.${x}`) }))}
                    onChange={(v) =>
                      void save(() =>
                        marked ? client.edit("attendance", marked.id, { status: v as "present" }) : client.add("attendance", { ...base, day: today, status: v as "present" }),
                      )
                    }
                  />
                ) : null}
              </Card>
            </Section>
            <Section title={t("edu.subjects")} action={edit ? { label: t("act.add"), onPress: () => setForm("subject") } : undefined}>
              <List
                data={subjects}
                render={(x, z) => (
                  <Item
                    key={x.id}
                    last={z}
                    title={x.name}
                    detail={[x.teacher, x.goal_percent === null ? null : `${t("edu.goal")}: ${Number(x.goal_percent)}`].filter(Boolean).join(" · ")}
                    right={
                      edit ? (
                        <IconButton icon={Trash2} tone="muted" label={`${t("act.delete")}, ${x.name}`} onPress={() => void save(() => client.drop("subjects", x.id))} />
                      ) : undefined
                    }
                  />
                )}
              />
            </Section>
            <Section title={t("edu.circulars")} action={edit ? { label: t("act.add"), onPress: () => r.push(`/circular?child=${id}`) } : undefined}>
              <List
                data={circ}
                render={(x, z) => (
                  <Item
                    key={x.id}
                    last={z}
                    title={(x.extracted as { title?: string }).title ?? t("circ.title")}
                    detail={x.event_on ? formatDate(x.event_on, l) : d(x.created_at.slice(0, 10))}
                    right={x.status === "confirmed" ? undefined : <Tag tone="plain" label={t(x.status === "cancelled" ? "pstat.cancelled" : "act.change")} />}
                  />
                )}
              />
            </Section>
            <FormSheet
              open={form === "work"}
              title={t("edu.homework_add")}
              tz={tz}
              onClose={close}
              fields={[
                { id: "title", label: t("field.title") },
                {
                  id: "kind",
                  kind: "select",
                  label: t("field.category"),
                  initial: "homework",
                  options: ["homework", "project", "reading", "other"].map((k) => ({ id: k, label: t(`edu.kind_${k}`) })),
                },
                { id: "due", kind: "date", label: t("field.due"), initial: addDays(today, 1) },
              ]}
              onSubmit={(v) => save(() => client.add("assignments", { ...base, title: v.title!, kind: v.kind as "homework", due_on: v.due! }))}
            />
            <FormSheet
              open={form === "slot"}
              title={t("edu.timetable_add")}
              onClose={close}
              fields={[
                { id: "title", label: t("field.title") },
                {
                  id: "kind",
                  kind: "select",
                  label: t("field.category"),
                  initial: "class",
                  options: ["school", "class", "tuition", "activity"].map((k) => ({ id: k, label: t(`edu.kind_${k}`) })),
                },
                { id: "day", kind: "select", label: t("edu.day"), initial: day, options: [1, 2, 3, 4, 5, 6, 0].map((w) => ({ id: String(w), label: weekdayName(l, w, "short") })) },
                { id: "starts", kind: "time", label: t("edu.start"), placeholder: "16:30" },
                { id: "ends", kind: "time", label: t("edu.end"), placeholder: "17:30" },
              ]}
              check={(v) =>
                ({
                  ...(clock.safeParse(v.starts).success ? {} : { starts: "form.time" }),
                  ...(clock.safeParse(v.ends).success && v.ends! > v.starts! ? {} : { ends: "form.time" }),
                }) as Record<string, string>
              }
              onSubmit={(v) =>
                save(() => client.add("timetable_slots", { ...base, title: v.title!, kind: v.kind as "class", weekday: Number(v.day), starts: v.starts!, ends: v.ends! }))
              }
            />
            <FormSheet
              open={form === "school"}
              title={t("edu.school")}
              onClose={close}
              fields={[
                { id: "name", label: t("field.name"), initial: s?.name },
                { id: "class_name", label: t("edu.class"), optional: true, initial: s?.class_name ?? "" },
                { id: "academic_year", label: t("edu.year"), optional: true, initial: s?.academic_year ?? "" },
                { id: "phone", kind: "phone", label: t("field.phone"), optional: true, initial: s?.phone ?? "" },
              ]}
              onSubmit={(v) =>
                save(() => {
                  const p = { name: v.name!, class_name: v.class_name || null, academic_year: v.academic_year || null, phone: v.phone || null };
                  return s ? client.edit("schools", s.id, p) : client.add("schools", { ...base, ...p });
                })
              }
            />
            <FormSheet
              open={form === "subject"}
              title={t("edu.subject")}
              onClose={close}
              fields={[
                { id: "name", label: t("field.name") },
                { id: "teacher", label: t("edu.teacher"), optional: true },
                { id: "goal", kind: "money", label: t("edu.goal"), optional: true },
              ]}
              check={(v): Record<string, string> => (v.goal && !(Number(v.goal) > 0 && Number(v.goal) <= 100) ? { goal: "form.number" } : {})}
              onSubmit={(v) => save(() => client.add("subjects", { ...base, name: v.name!, teacher: v.teacher || null, goal_percent: v.goal ? Number(v.goal) : null }))}
            />
            <FormSheet
              open={form === "bag"}
              title={t("bag.add")}
              tz={tz}
              onClose={close}
              fields={[
                { id: "label", label: t("field.name") },
                { id: "day", kind: "date", label: t("field.date"), initial: addDays(today, 1) },
              ]}
              onSubmit={(v) => save(() => client.add("packing_items", { ...base, label: v.label!, for_day: v.day! }))}
            />
            <Results open={scan} onClose={() => setScan(false)} child={id} today={today} />
          </>
        );
      }}
    </Load>
  );
}
export const enqueueBag = (b: Row<"packing_items">, edit: boolean) => {
  if (edit) void act(() => client.edit("packing_items", b.id, { packed_at: b.packed_at ? null : new Date().toISOString() }), ["education", "home"]);
  else enqueue({ id: b.id, kind: "done", payload: ["packing", b.id, !b.packed_at] });
};
interface R {
  subject: string;
  marks: string;
  max: string;
  grade: string;
  unsure: boolean;
}
const toR = (x: DraftRow): R => ({
  subject: x.subject,
  marks: x.marks === null ? "" : String(x.marks),
  max: x.max_marks === null ? "" : String(x.max_marks),
  grade: x.grade ?? "",
  unsure: x.uncertain,
});
/** Nothing read from a report card is stored until every row has been shown and confirmed. */
function Results({ open, onClose, child, today }: { open: boolean; onClose: () => void; child: string; today: string }) {
  const t = useT(),
    f = useFamily(),
    [name, setName] = useState(""),
    [on, setOn] = useState(today),
    [text, setText] = useState(""),
    [rows, setRows] = useState<R[]>([]),
    [none, setNone] = useState(false),
    [tried, setTried] = useState(false),
    blank: R = { subject: "", marks: "", max: "", grade: "", unsure: false },
    set = (i: number, p: Partial<R>) => setRows(rows.map((x, j) => (j === i ? { ...x, ...p, unsure: false } : x)));
  const n = (v: string) => (v.trim() === "" ? null : Number(v)),
    bad = (x: R) => !x.subject.trim() || (n(x.marks) === null ? !x.grade.trim() : !(n(x.max)! > 0) || !(n(x.marks)! >= 0) || n(x.marks)! > n(x.max)!),
    ready = name.trim() && isDate(on) && rows.length && !rows.some(bad);
  const read = (d: DraftRow[]) => {
    setRows(d.map(toR));
    setNone(!d.length);
  };
  return (
    <Sheet open={open} title={t("edu.exam_add")} onClose={onClose}>
      <Field label={t("edu.exam_name")} value={name} onChange={setName} error={tried && !name.trim() ? "form.required" : undefined} />
      <Field kind="date" tz={f.family.timezone} label={t("field.date")} value={on} onChange={setOn} />
      {rows.length ? null : (
        <>
          <Field kind="long" optional label={t("edu.scan")} value={text} onChange={setText} />
          <Txt v="caption" tone="muted">
            {t("edu.scan_body")}
          </Txt>
          {none ? (
            <Card tone="warm">
              <Txt tone="onWarm">{t("edu.scan_none")}</Txt>
            </Card>
          ) : null}
          <Button kind="soft" label={t("edu.scan")} disabled={!text.trim()} onPress={() => read(parseReportCard(text))} />
          <Button kind="plain" label={t("edu.add_row")} onPress={() => setRows([blank])} />
        </>
      )}
      {rows.length ? (
        <>
          <Txt bold>{t("edu.scan_review")}</Txt>
          {rows.map((x, i) => (
            <Card key={i} tone={x.unsure ? "warm" : undefined} style={{ gap: 10 }}>
              {x.unsure ? <Tag tone="warm" label={t("edu.uncertain")} /> : null}
              <Field label={t("edu.subject")} value={x.subject} onChange={(v) => set(i, { subject: v })} error={tried && !x.subject.trim() ? "form.required" : undefined} />
              <View style={{ flexDirection: "row", gap: 8 }}>
                {(
                  [
                    ["marks", "edu.marks"],
                    ["max", "edu.max"],
                    ["grade", "edu.grade"],
                  ] as const
                ).map(([k, lab]) => (
                  <View key={k} style={{ flex: 1, minWidth: 0 }}>
                    <Field label={t(lab)} kind={k === "grade" ? "text" : "money"} value={x[k]} onChange={(v) => set(i, { [k]: v })} />
                  </View>
                ))}
              </View>
              {tried && x.subject.trim() && bad(x) ? (
                <Txt v="caption" tone="danger">
                  {t("form.number")}
                </Txt>
              ) : null}
              <Button small kind="plain" label={t("act.remove")} onPress={() => setRows(rows.filter((_, j) => j !== i))} />
            </Card>
          ))}
          <Button kind="soft" label={t("edu.add_row")} onPress={() => setRows([...rows, blank])} />
          <Button
            label={t("act.save")}
            onPress={async () => {
              setTried(true);
              if (
                ready &&
                (await act(
                  () =>
                    client.saveExam(
                      f.family.id,
                      child,
                      { name: name.trim(), held_on: on },
                      rows.map((x) => ({ subject: x.subject.trim(), marks: n(x.marks), max_marks: n(x.marks) === null ? null : n(x.max), grade: x.grade.trim() || null })),
                    ),
                  ["education"],
                  "state.saved",
                ))
              ) {
                setRows([]);
                setName("");
                setText("");
                setTried(false);
                onClose();
              }
            }}
          />
        </>
      ) : null}
    </Sheet>
  );
}
