"use client";
import { addDays, examSummary, formatDate, insights, localIn, parseMoney, percent, subjectHistory } from "@parentos/core";
import { Plus, Trash2 } from "lucide-react";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Bars, Btn, Face, FormModal, Head, input, Load, Modal, Panel, Rows, Two } from "@/components/kit";
import { useApp, useQ } from "@/lib/app";
import { client } from "@/lib/db";
import { useDue } from "@/lib/due";
export default function Child() {
  const { id } = useParams<{ id: string }>(),
    { f, t, l, kids, can, run, today, tz } = useApp(),
    due = useDue(),
    k = kids.find((x) => x.id === id),
    edit = can(id, "education", true),
    see = can(id, "education"),
    well = can(id, "health"),
    [form, setForm] = useState<"work" | "exam" | null>(null),
    [subject, setSubject] = useState(""),
    school = useQ(["school", id], () => client.rows("schools", { child_id: id, is_current: true }), !!k);
  const q = useQ(
      ["child", id],
      async () => {
        const [work, exams, subjects, bag, slots] = await Promise.all([
          client.rows("assignments", { child_id: id }, { order: "due_on", desc: true, limit: 60 }),
          client.exams(id),
          client.rows("subjects", { child_id: id }),
          client.packing(id, addDays(today, 1)),
          client.rows("timetable_slots", { child_id: id }, { order: "starts" }),
        ]);
        return { work, exams, subjects, bag, slots };
      },
      !!k && see,
    ),
    h = useQ(
      ["child-health", id],
      async () => {
        const [records, meds, appts] = await Promise.all([
          client.rows("health_records", { child_id: id }, { order: "recorded_on", desc: true }),
          client.rows("medication_reminders", { child_id: id }),
          client.rows("medical_appointments", { child_id: id }, { order: "starts_at" }),
        ]);
        return { records, meds, appts };
      },
      !!k && well,
    );
  if (!k) return <p className="text-muted">{t("err.not_found")}</p>;
  return (
    <>
      <Head title={k.name}>
        {edit ? (
          <>
            <Btn kind="soft" onClick={() => setForm("work")}>
              <Plus size={18} />
              {t("web.add_work")}
            </Btn>
            <Btn onClick={() => setForm("exam")}>
              <Plus size={18} />
              {t("edu.exam_add")}
            </Btn>
          </>
        ) : null}
      </Head>
      <div className="mb-6 flex items-center gap-4">
        <Face name={k.name} color={k.avatar_color} size={56} />
        <p className="text-muted">
          {[school.data?.[0]?.name, school.data?.[0]?.class_name && `${t("edu.class")} ${school.data[0].class_name}${school.data[0].section ?? ""}`].filter(Boolean).join(" · ")}
        </p>
      </div>
      {see ? (
        <Load q={q}>
          {({ work, exams, subjects, bag, slots }) => {
            const i = insights(exams, Object.fromEntries(subjects.filter((s) => s.goal_percent !== null).map((s) => [s.name, Number(s.goal_percent)]))),
              names = [...new Set(exams.flatMap((e) => e.results.map((r) => r.subject)))],
              pick = names.includes(subject) ? subject : names[0],
              hist = pick ? subjectHistory(exams, pick) : [];
            return (
              <div className="grid items-start gap-6 xl:grid-cols-2">
                <Panel title={t("edu.kind_homework")}>
                  <Rows
                    data={work.filter((x) => !x.completed_at)}
                    empty={t("home.pending_empty")}
                    render={(x) => (
                      <>
                        <Two a={x.title} bad={x.due_on < today} b={`${t(`edu.kind_${x.kind}`)} · ${due(x.due_on)}`} />
                        {edit ? (
                          <Btn
                            kind="soft"
                            aria-label={`${t("act.done")}: ${x.title}`}
                            onClick={() => run(() => client.edit("assignments", x.id, { completed_at: new Date().toISOString() }))}
                          >
                            {t("act.done")}
                          </Btn>
                        ) : null}
                      </>
                    )}
                  />
                </Panel>
                <Panel title={`${t("web.bag")}, ${formatDate(addDays(today, 1), l)}`}>
                  <Rows
                    data={bag}
                    empty={t("bag.empty")}
                    render={(x) => <Two a={`${x.quantity > 1 ? `${x.quantity} × ` : ""}${x.label}`} b={x.packed_at ? t("act.done") : null} />}
                  />
                </Panel>
                {[...exams]
                  .reverse()
                  .slice(0, 3)
                  .map((e) => {
                    const s = examSummary(e);
                    return (
                      <Panel key={e.id} title={e.name} action={s.percent !== null ? <span className="tnum font-display text-2xl font-bold">{s.percent}%</span> : null}>
                        <p className="px-5 text-sm text-muted">{formatDate(e.held_on, l, { day: "numeric", month: "long", year: "numeric" })}</p>
                        <table className="mt-2 w-full text-left">
                          <tbody className="divide-y divide-line">
                            {e.results.map((r) => (
                              <tr key={r.subject}>
                                <th scope="row" className="px-5 py-2.5 font-medium">
                                  {r.subject}
                                </th>
                                <td className="tnum px-5 text-right">{r.marks === null ? r.grade : `${r.marks} / ${r.max_marks}`}</td>
                                <td className="tnum w-20 px-5 text-right font-semibold">{r.marks === null ? "" : `${percent(r)}%`}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </Panel>
                    );
                  })}
                {hist.length > 1 ? (
                  <Panel
                    title={t("edu.trend")}
                    action={
                      <select
                        aria-label={t("edu.subjects")}
                        value={pick}
                        onChange={(e) => setSubject(e.target.value)}
                        className="min-h-11 rounded-xl border border-control bg-card px-3"
                      >
                        {names.map((n) => (
                          <option key={n}>{n}</option>
                        ))}
                      </select>
                    }
                  >
                    <Bars rows={hist.map((x) => ({ label: x.exam, value: x.percent, text: `${x.percent}%` }))} />
                  </Panel>
                ) : null}
                {i.improved.length ? (
                  <Panel title={t("edu.improved")}>
                    <Rows data={i.improved} render={(x) => <Two a={x.subject} b={t("edu.delta", { from: x.from, to: x.to })} />} />
                  </Panel>
                ) : null}
                <Panel title={t("edu.timetable")}>
                  <Rows
                    data={[...slots].sort((a, b) => a.weekday - b.weekday || a.starts.localeCompare(b.starts))}
                    render={(s) => (
                      <Two a={s.title} b={`${formatDate(addDays("2026-12-20", s.weekday), l, { weekday: "long" })}, ${s.starts.slice(0, 5)} – ${s.ends.slice(0, 5)}`} />
                    )}
                  />
                </Panel>
              </div>
            );
          }}
        </Load>
      ) : null}
      {well ? (
        <div className="mt-6">
          <Load q={h}>
            {({ records, meds, appts }) => (
              <Panel title={t("child.health")}>
                <Rows
                  data={[
                    ...appts
                      .filter((x) => x.starts_at.slice(0, 10) >= today)
                      .map((x) => ({ a: x.doctor, b: [formatDate(localIn(tz, new Date(x.starts_at)).slice(0, 10), l), x.place].filter(Boolean).join(" · ") })),
                    ...meds.map((m) => ({ a: m.name, b: t("health.medication") })),
                    ...records.map((r) => ({ a: r.title, b: `${t(`health.${r.kind}`)} · ${formatDate(r.recorded_on, l, { day: "numeric", month: "short", year: "numeric" })}` })),
                  ]}
                  render={(x) => <Two {...x} />}
                />
              </Panel>
            )}
          </Load>
        </div>
      ) : null}
      <FormModal
        open={form === "work"}
        title={t("web.add_work")}
        onClose={() => setForm(null)}
        fields={[
          { id: "title", label: t("field.title") },
          { id: "kind", type: "select", label: t("field.category"), options: ["homework", "project", "reading", "other"].map((x) => ({ id: x, label: t(`edu.kind_${x}`) })) },
          { id: "due", type: "date", label: t("field.date"), initial: addDays(today, 1) },
        ]}
        onSave={(v) => run(() => client.add("assignments", { family_id: f.family.id, child_id: id, title: v.title!, kind: v.kind as "homework", due_on: v.due! }), "state.saved")}
      />
      <Exam open={form === "exam"} child={id} subjects={q.data?.subjects.map((s) => s.name) ?? []} onClose={() => setForm(null)} />
    </>
  );
}
function Exam({ open, child, subjects, onClose }: { open: boolean; child: string; subjects: string[]; onClose: () => void }) {
  const { t } = useApp();
  return (
    <Modal open={open} title={t("edu.exam_add")} onClose={onClose}>
      <ExamForm child={child} subjects={subjects} onClose={onClose} />
    </Modal>
  );
}
function ExamForm({ child, subjects, onClose }: { child: string; subjects: string[]; onClose: () => void }) {
  const { f, t, today, run } = useApp(),
    [name, setName] = useState(""),
    [on, setOn] = useState(today),
    [rows, setRows] = useState(() => (subjects.length ? subjects : [""]).map((subject) => ({ subject, marks: "", max: "100" }))),
    [err, setErr] = useState(""),
    set = (i: number, x: object) => setRows((r) => r.map((y, j) => (j === i ? { ...y, ...x } : y))),
    n = (s: string) => {
      const m = parseMoney(s);
      return m === null ? null : m / 100;
    };
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const used = rows.filter((r) => r.subject.trim() && r.marks.trim());
        if (!name.trim() || !used.length) return setErr("form.required");
        if (used.some((r) => n(r.marks) === null || !n(r.max) || n(r.marks)! > n(r.max)!)) return setErr("form.number");
        setErr("");
        void run(
          () =>
            client.saveExam(
              f.family.id,
              child,
              { name: name.trim(), held_on: on },
              used.map((r) => ({ subject: r.subject.trim(), marks: n(r.marks), max_marks: n(r.max), grade: null })),
            ),
          "state.saved",
        ).then((x) => x && onClose());
      }}
    >
      <label className="font-semibold">
        {t("edu.exam_name")}
        <input value={name} onChange={(e) => setName(e.target.value)} className={`${input} mt-1.5 font-normal`} />
      </label>
      <label className="font-semibold">
        {t("field.date")}
        <input type="date" value={on} onChange={(e) => setOn(e.target.value)} className={`${input} mt-1.5 font-normal`} />
      </label>
      <div className="grid gap-2">
        {rows.map((r, i) => (
          <div key={i} className="grid grid-cols-[1fr_5rem_5rem_2.75rem] gap-2">
            <input
              aria-label={`${t("edu.subject")} ${i + 1}`}
              placeholder={t("edu.subject")}
              value={r.subject}
              onChange={(e) => set(i, { subject: e.target.value })}
              className={input}
            />
            <input
              aria-label={`${t("edu.marks")}, ${r.subject}`}
              placeholder={t("edu.marks")}
              inputMode="decimal"
              value={r.marks}
              onChange={(e) => set(i, { marks: e.target.value })}
              className={input}
            />
            <input aria-label={`${t("edu.max")}, ${r.subject}`} inputMode="decimal" value={r.max} onChange={(e) => set(i, { max: e.target.value })} className={input} />
            <button
              type="button"
              aria-label={`${t("act.remove")}, ${r.subject}`}
              onClick={() => setRows((x) => x.filter((_, j) => j !== i))}
              className="grid place-items-center rounded-lg hover:bg-sunken"
            >
              <Trash2 size={18} />
            </button>
          </div>
        ))}
        <Btn kind="plain" className="justify-self-start" onClick={() => setRows((r) => [...r, { subject: "", marks: "", max: "100" }])}>
          <Plus size={18} />
          {t("edu.add_row")}
        </Btn>
      </div>
      {err ? (
        <p role="alert" className="text-danger">
          {t(err)}
        </p>
      ) : null}
      <Btn type="submit">{t("act.save")}</Btn>
    </form>
  );
}
