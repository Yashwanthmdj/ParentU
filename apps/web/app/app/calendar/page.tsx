"use client";
import { addDays, addMonths, clockLabel, formatDate, toIcs, weekday, type Recurrence } from "@parentos/core";
import { avatar } from "@parentos/design-tokens";
import type { CalendarEvent } from "@parentos/api-client";
import { ChevronLeft, ChevronRight, Download, Plus } from "lucide-react";
import { useState } from "react";
import { Btn, FormModal, Head, Load, Modal, Seg } from "@/components/kit";
import { useApp, useQ } from "@/lib/app";
import { client } from "@/lib/db";
import { save } from "@/lib/file";
const kinds = ["school", "exam", "meeting", "medical", "sports", "tuition", "birthday", "family", "holiday", "fee", "document"];
export default function Calendar() {
  const { f, t, l, kids, today, tz, can, run } = useApp(),
    [month, setMonth] = useState(today.slice(0, 7)),
    [who, setWho] = useState("all"),
    [add, setAdd] = useState<string | null>(null),
    [seen, setSeen] = useState<{ e: CalendarEvent; date: string } | null>(null),
    first = `${month}-01`,
    from = addDays(first, -((weekday(first) + 6) % 7)),
    q = useQ(["calendar", f.family.id, from], () => client.calendar(f.family.id, from, addDays(from, 41))),
    kid = (id: string | null) => kids.find((k) => k.id === id),
    days = Array.from({ length: addDays(from, 35).slice(0, 7) === month ? 42 : 35 }, (_, i) => addDays(from, i)),
    where = [
      ...(can(null, "calendar") ? [{ id: "", label: t("field.whole_family") }] : []),
      ...kids.filter((k) => can(k.id, "calendar", true)).map((k) => ({ id: k.id, label: k.name })),
    ];
  return (
    <>
      <Head title={t("nav.calendar")}>
        <Btn
          kind="plain"
          onClick={() =>
            run(async () =>
              save("parentos.ics", toIcs((await client.rows("calendar_events", { family_id: f.family.id, cancelled_at: null })) as unknown as CalendarEvent[]), "text/calendar"),
            )
          }
        >
          <Download size={18} />
          {t("cal.export")}
        </Btn>
        <Btn onClick={() => setAdd(today)}>
          <Plus size={18} />
          {t("cal.add")}
        </Btn>
      </Head>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <Btn kind="plain" aria-label={t("exp.prev")} onClick={() => setMonth(addMonths(first, -1).slice(0, 7))}>
            <ChevronLeft size={20} />
          </Btn>
          <h2 aria-live="polite" className="min-w-44 text-center text-xl font-semibold">
            {formatDate(first, l, { month: "long", year: "numeric" })}
          </h2>
          <Btn kind="plain" aria-label={t("exp.next")} onClick={() => setMonth(addMonths(first, 1).slice(0, 7))}>
            <ChevronRight size={20} />
          </Btn>
        </div>
        <Seg label={t("field.child")} value={who} set={setWho} options={[{ id: "all", label: t("cal.everyone") }, ...kids.map((k) => ({ id: k.id, label: k.name }))]} />
      </div>
      <Load q={q}>
        {(all) => {
          const rows = all.filter((o) => who === "all" || o.event.child_id === who);
          return (
            <div className="overflow-hidden rounded-2xl border border-line bg-card">
              <div className="hidden grid-cols-7 border-b border-line md:grid">
                {days.slice(0, 7).map((d) => (
                  <span key={d} className="px-3 py-2 text-sm font-semibold text-muted">
                    {formatDate(d, l, { weekday: "short" })}
                  </span>
                ))}
              </div>
              <div className="grid md:grid-cols-7">
                {days.map((d) => {
                  const mine = rows.filter((o) => o.date === d),
                    out = !d.startsWith(month);
                  return (
                    <div
                      key={d}
                      className={`min-h-28 border-line p-1.5 max-md:border-b md:border-b md:border-r md:[&:nth-child(7n)]:border-r-0 ${out ? "max-md:hidden" : ""} ${mine.length ? "" : "max-md:hidden"}`}
                    >
                      <button
                        onClick={() => setAdd(d)}
                        aria-label={`${t("cal.add")}, ${formatDate(d, l, { day: "numeric", month: "long" })}`}
                        disabled={!where.length}
                        className={`tnum min-h-8 rounded-lg px-2 text-sm hover:bg-sunken ${d === today ? "bg-brand font-bold text-on-brand hover:bg-brand-pressed" : out ? "text-muted" : "font-semibold"}`}
                      >
                        <span className="md:hidden">{formatDate(d, l)}</span>
                        <span className="max-md:hidden">{Number(d.slice(8))}</span>
                      </button>
                      <div className="mt-1 grid gap-1">
                        {mine.map((o) => {
                          const [bg, fg] = avatar(kid(o.event.child_id)?.avatar_color);
                          return (
                            <button
                              key={o.key}
                              onClick={() => setSeen({ e: o.event, date: o.date })}
                              style={{ background: bg, color: fg }}
                              className="truncate rounded-md px-2 py-1 text-left text-sm font-medium"
                              title={o.event.title}
                            >
                              {o.event.all_day ? "" : `${clockLabel(o.event.starts_local.slice(11, 16), l)} `}
                              {o.event.title}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        }}
      </Load>
      <FormModal
        open={!!add}
        title={t("cal.add")}
        onClose={() => setAdd(null)}
        fields={[
          { id: "title", label: t("field.title") },
          { id: "child", type: "select", optional: true, label: t("field.child"), options: where },
          { id: "kind", type: "select", label: t("field.category"), initial: "family", options: kinds.map((k) => ({ id: k, label: t(`cal.kind_${k}`) })) },
          { id: "date", type: "date", label: t("field.date"), initial: add ?? today },
          { id: "time", type: "time", optional: true, label: t("cal.leave_empty") },
          { id: "place", optional: true, label: t("field.place") },
          {
            id: "repeat",
            type: "select",
            label: t("cal.repeat"),
            initial: "never",
            options: ["never", "daily", "weekly", "monthly", "yearly"].map((k) => ({ id: k, label: t(`cal.${k}`) })),
          },
        ]}
        onSave={(v) =>
          run(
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
                remind_min: [1440],
              }),
            "state.saved",
          )
        }
      />
      <Modal open={!!seen} title={seen?.e.title ?? ""} onClose={() => setSeen(null)}>
        {seen ? (
          <>
            <p>
              {formatDate(seen.date, l, { weekday: "long", day: "numeric", month: "long" })}
              {seen.e.all_day ? "" : `, ${clockLabel(seen.e.starts_local.slice(11, 16), l)}`}
            </p>
            <p className="text-muted">{[kid(seen.e.child_id)?.name ?? t("field.whole_family"), t(`cal.kind_${seen.e.kind}`), seen.e.location].filter(Boolean).join(" · ")}</p>
            {seen.e.notes ? <p>{seen.e.notes}</p> : null}
            {can(seen.e.child_id, "calendar", true) ? (
              <div className="flex flex-wrap gap-2">
                {seen.e.recurrence ? (
                  <Btn
                    kind="soft"
                    onClick={async () => {
                      if (await run(() => client.add("event_exceptions", { event_id: seen.e.id, family_id: f.family.id, occurrence_on: seen.date }))) setSeen(null);
                    }}
                  >
                    {t("cal.skip_one")}
                  </Btn>
                ) : null}
                <Btn
                  kind="danger"
                  onClick={async () => {
                    if (await run(() => client.edit("calendar_events", seen.e.id, { cancelled_at: new Date().toISOString() }))) setSeen(null);
                  }}
                >
                  {t(seen.e.recurrence ? "cal.remove_all" : "act.delete")}
                </Btn>
              </div>
            ) : null}
          </>
        ) : null}
      </Modal>
    </>
  );
}
