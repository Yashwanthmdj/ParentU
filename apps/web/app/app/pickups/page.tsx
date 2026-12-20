"use client";
import { addDays, formatDate, formatTime, localIn, pickupActions, zonedToUtc } from "@parentos/core";
import { Plus } from "lucide-react";
import { useState } from "react";
import { Badge, Btn, Face, FormModal, Head, input, Load, Modal, Panel, Rows, Two } from "@/components/kit";
import { useApp, useQ } from "@/lib/app";
import { client } from "@/lib/db";
const steps = ["accepted", "on_the_way", "arrived", "confirmed", "completed"];
export default function Pickups() {
  const { f, t, l, tz, today, kids, can, run } = useApp(),
    [child, setChild] = useState<string | null>(null),
    [id, setId] = useState<string | null>(null),
    [move, setMove] = useState(false),
    q = useQ(["pickups", f.family.id], () => client.pickups(f.family.id)),
    log = useQ(["pickup-log", id], () => client.rows("pickup_events", { pickup_id: id! }, { order: "id" }), !!id),
    mine = kids.filter((k) => can(k.id, "pickup", true)),
    who = (m: string | null) => f.members.find((x) => x.id === m || x.user_id === m)?.display_name ?? "ParentOS",
    able = (c: string, not?: string) =>
      f.members
        .filter((m) => m.id !== not && f.grants.some((g) => g.member_id === m.id && g.child_id === c && g.scope === "pickup"))
        .map((m) => ({ id: m.id, label: m.display_name }));
  const x = q.data?.find((p) => p.id === id),
    kid = kids.find((k) => k.id === x?.child_id),
    step = (a: string, o = {}) => run(() => client.pickupStep(x!.id, a, x!.version, o)),
    when = (s: string) => `${formatDate(localIn(tz, new Date(s)).slice(0, 10), l)}, ${formatTime(new Date(s), tz, l)}`,
    tone = (s: string) =>
      (s === "declined" ? "danger" : ["pending", "reassigned"].includes(s) ? "warm" : ["cancelled", "expired", "completed"].includes(s) ? "plain" : "accent") as "warm";
  return (
    <>
      <Head title={t("nav.pickup")}>
        {mine.map((k) => (
          <Btn key={k.id} kind={k === mine[0] ? "primary" : "soft"} onClick={() => setChild(k.id)}>
            <Plus size={18} />
            {t("web.pickup_for", { name: k.name })}
          </Btn>
        ))}
      </Head>
      <Load q={q}>
        {(rows) => (
          <Panel className="py-2">
            <Rows
              data={rows}
              empty={t("pick.empty")}
              render={(p) => {
                const k = kids.find((y) => y.id === p.child_id);
                return (
                  <>
                    <Face name={k?.name ?? "?"} color={k?.avatar_color} />
                    <Two a={`${k?.name ?? ""}, ${when(p.window_start)}`} b={`${who(p.assignee_id)} · ${p.place}`} />
                    <Badge tone={tone(p.status)}>{t(`pstat.${p.status}`)}</Badge>
                    <Btn
                      kind="plain"
                      aria-label={`${t("act.open")}: ${k?.name}, ${when(p.window_start)}`}
                      onClick={() => {
                        setId(p.id);
                        setMove(false);
                      }}
                    >
                      {t("act.open")}
                    </Btn>
                  </>
                );
              }}
            />
          </Panel>
        )}
      </Load>
      <p className="mt-4 max-w-2xl text-sm text-muted">{t("pick.disclaimer")}</p>
      <FormModal
        open={!!child}
        title={t("pick.add")}
        onClose={() => setChild(null)}
        fields={[
          { id: "who", type: "select", label: t("pick.who"), options: child ? able(child) : [], hint: child && !able(child).length ? t("pick.none_allowed") : undefined },
          { id: "date", type: "date", label: t("field.date"), initial: today },
          { id: "time", type: "time", label: t("field.time"), initial: "15:30" },
          { id: "place", label: t("field.place") },
          { id: "notes", optional: true, label: t("field.notes") },
          { id: "weekly", type: "check", label: `${t("pick.weekly")} (${t("plan.premium")})` },
        ]}
        onSave={(v) =>
          run(
            () =>
              client.createPickups(
                child!,
                v.who!,
                (v.weekly ? [0, 7, 14, 21] : [0]).map((n) => zonedToUtc(`${addDays(v.date!, n)}T${v.time}`, tz).toISOString()),
                v.place!,
                v.notes || null,
              ),
            "state.saved",
          )
        }
      />
      <Modal open={!!x} title={kid ? `${kid.name}, ${when(x!.window_start)}` : ""} onClose={() => setId(null)}>
        {x ? (
          <>
            <p>
              {x.status === "declined"
                ? t("pick.declined_by", { name: who(x.assignee_id) })
                : ["pending", "reassigned"].includes(x.status)
                  ? t("pick.asked", { name: who(x.assignee_id) })
                  : t("pick.by", { name: who(x.assignee_id) })}
            </p>
            <p className="text-muted">
              {x.place}
              {x.notes ? ` · ${x.notes}` : ""}
              {x.late_minutes ? ` · ${t("pick.late_by", { count: x.late_minutes })}` : ""}
            </p>
            {steps.includes(x.status) ? (
              <div role="img" aria-label={t(`pstat.${x.status}`)} className="flex gap-1.5">
                {steps.map((s, i) => (
                  <span key={s} className={`h-1.5 flex-1 rounded-full ${i <= steps.indexOf(x.status) ? "bg-brand" : "bg-line"}`} />
                ))}
              </div>
            ) : null}
            <div className="flex flex-wrap gap-2">
              {pickupActions(x.status, { assignee: x.assignee_id === f.me.id, editor: can(x.child_id, "pickup", true) }).map((a, i) => (
                <Btn
                  key={a}
                  kind={a === "cancel" || a === "decline" ? "danger" : i ? "soft" : "primary"}
                  onClick={() => (a === "reassign" ? setMove(true) : step(a, a === "late" ? { late: 10 } : {}))}
                >
                  {t(`pact.${a}`)}
                </Btn>
              ))}
            </div>
            {move ? (
              <label className="font-semibold">
                {t("pact.reassign")}
                <select
                  className={`${input} mt-1.5 font-normal`}
                  defaultValue=""
                  onChange={(e) => {
                    setMove(false);
                    void step("reassign", { assignee: e.target.value });
                  }}
                >
                  <option value="" disabled>
                    {t("pick.who")}
                  </option>
                  {able(x.child_id, x.assignee_id).map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <Panel title={t("pick.history")}>
              <Rows
                data={log.data ?? []}
                render={(e) => <Two a={t(`pstat.${e.to_status}`)} b={`${e.actor_id ? who(e.actor_id) : "ParentOS"} · ${formatTime(new Date(e.created_at), tz, l)}`} />}
              />
            </Panel>
          </>
        ) : null}
      </Modal>
    </>
  );
}
