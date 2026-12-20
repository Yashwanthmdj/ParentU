"use client";
import { clockLabel, dayPart, formatDate, formatMoney, formatTime, timeIn } from "@parentos/core";
import { avatar } from "@parentos/design-tokens";
import Link from "next/link";
import { Badge, Btn, Face, Load, Panel, Rows, Two } from "@/components/kit";
import { useApp, useQ } from "@/lib/app";
import { client } from "@/lib/db";
import { useDue } from "@/lib/due";
export default function Overview() {
  const { f, t, l, me, kids, tz, today, can, run } = useApp(),
    due = useDue(),
    q = useQ(["home", f.family.id], () => client.home(f)),
    kid = (id: string | null) => kids.find((k) => k.id === id),
    who = (id: string | null) => f.members.find((m) => m.id === id)?.display_name ?? "–",
    now = timeIn(tz, new Date());
  return (
    <>
      <h1 className="mb-6 font-display text-3xl font-bold tracking-tight md:text-4xl">{t(`greet.${dayPart(Number(now.slice(0, 2)))}`, { name: me.display_name })}</h1>
      <Load q={q}>
        {(h) => (
          <>
            {h.notices.map((n) => (
              <section key={n.id} className="mb-6 rounded-2xl bg-accent p-5 text-on-accent">
                <h2 className="font-semibold">{n.title}</h2>
                <p>{n.body}</p>
              </section>
            ))}
            <div className="grid items-start gap-6 xl:grid-cols-[1.25fr_1fr]">
              <div className="grid gap-6">
                <Panel
                  title={t("home.schedule")}
                  action={
                    <Link href="/app/calendar" className="font-semibold text-brand hover:underline">
                      {t("nav.calendar")}
                    </Link>
                  }
                >
                  {h.schedule.length ? (
                    <ol className="px-5 pb-3 pt-2">
                      {h.schedule.map((s, i) => {
                        const [bg, fg] = avatar(kid(s.child)?.avatar_color);
                        return (
                          <li key={s.key} className="grid grid-cols-[4.25rem_1.5rem_1fr] gap-2">
                            <span className="tnum text-sm font-semibold leading-6 text-muted">{s.time ? clockLabel(s.time, l) : t("cal.all_day")}</span>
                            <span className="relative flex justify-center">
                              <span className="z-10 mt-1.5 size-3.5 rounded-full border-[3px]" style={{ background: s.time && s.time < now ? bg : fg, borderColor: bg }} />
                              {i < h.schedule.length - 1 ? <span className="absolute bottom-0 top-3 w-0.5 bg-line" /> : null}
                            </span>
                            <div className="pb-5">
                              <p className="font-semibold">{s.title}</p>
                              {kid(s.child) ? <p className="text-sm text-muted">{kid(s.child)!.name}</p> : null}
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  ) : (
                    <p className="px-5 pb-5 text-muted">{t("home.schedule_empty")}</p>
                  )}
                </Panel>
                <Panel title={t("home.pending")}>
                  <Rows
                    empty={t("home.pending_empty")}
                    data={[
                      ...h.expenses.map((x) => ({
                        id: x.id,
                        on: x.due_on,
                        title: x.title,
                        more: formatMoney(x.amount_minor, x.currency, l),
                        child: x.child_id,
                        done: can(x.child_id, "expenses", true) ? () => client.edit("expenses", x.id, { paid_on: today }) : null,
                        label: t("exp.mark_paid"),
                      })),
                      ...h.assignments.map((x) => ({
                        id: x.id,
                        on: x.due_on,
                        title: x.title,
                        more: t(`edu.kind_${x.kind}`),
                        child: x.child_id as string | null,
                        done: can(x.child_id, "education", true) ? () => client.edit("assignments", x.id, { completed_at: new Date().toISOString() }) : null,
                        label: t("act.done"),
                      })),
                      ...h.tasks.map((x) => ({
                        id: x.id,
                        on: x.due_on ?? today,
                        title: x.title,
                        more: who(x.assignee_id),
                        child: x.child_id,
                        done: () => client.edit("tasks", x.id, { completed_at: new Date().toISOString() }),
                        label: t("act.done"),
                      })),
                    ].sort((a, b) => a.on.localeCompare(b.on))}
                    render={(x) => (
                      <>
                        <Two a={x.title} bad={x.on < today} b={[x.more === "–" ? null : x.more, kid(x.child)?.name, due(x.on)].filter(Boolean).join(" · ")} />
                        {x.done ? (
                          <Btn kind="soft" aria-label={`${x.label}: ${x.title}`} onClick={() => run(x.done!)}>
                            {x.label}
                          </Btn>
                        ) : null}
                      </>
                    )}
                  />
                </Panel>
              </div>
              <div className="grid gap-6">
                <Panel
                  title={t("home.pickup")}
                  action={
                    <Link href="/app/pickups" className="font-semibold text-brand hover:underline">
                      {t("act.see_all")}
                    </Link>
                  }
                >
                  <Rows
                    data={h.pickups.slice(0, 4)}
                    empty={t("pick.empty")}
                    render={(x) => (
                      <>
                        <Face name={kid(x.child_id)?.name ?? "?"} color={kid(x.child_id)?.avatar_color} />
                        <Two a={`${kid(x.child_id)?.name}, ${formatTime(new Date(x.window_start), tz, l)}`} b={`${who(x.assignee_id)} · ${x.place}`} />
                        <Badge tone={x.status === "declined" ? "danger" : ["pending", "reassigned"].includes(x.status) ? "warm" : "accent"}>{t(`pstat.${x.status}`)}</Badge>
                      </>
                    )}
                  />
                </Panel>
                <Panel
                  title={t("home.messages")}
                  action={
                    <Link href="/app/messages" className="font-semibold text-brand hover:underline">
                      {t("act.see_all")}
                    </Link>
                  }
                >
                  <Rows
                    data={h.conversations.slice(0, 3)}
                    empty={t("msg.empty")}
                    render={(x) => (
                      <>
                        <Two
                          a={x.title ?? who(x.member_ids.find((m) => m !== f.me.id) ?? null)}
                          b={x.last_sender ? `${who(x.last_sender)}: ${x.last_kind === "quick" ? t(`quick.${x.last_body}`) : (x.last_body ?? t("msg.photo"))}` : null}
                        />
                        {Number(x.unread) ? <Badge tone="danger">{Number(x.unread)}</Badge> : null}
                      </>
                    )}
                  />
                </Panel>
                {h.documents.length ? (
                  <Panel title={t("home.documents")}>
                    <Rows
                      data={h.documents}
                      render={(x) => <Two a={x.title} b={t("doc.expires", { date: formatDate(x.expires_on!, l, { day: "numeric", month: "long", year: "numeric" }) })} />}
                    />
                  </Panel>
                ) : null}
              </div>
            </div>
          </>
        )}
      </Load>
    </>
  );
}
