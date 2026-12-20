"use client";
import { invoke } from "@parentos/api-client";
import { formatDate, formatMoney, type Currency } from "@parentos/core";
import { Check } from "lucide-react";
import { Badge, Btn, Head, Load } from "@/components/kit";
import { useApp, useQ } from "@/lib/app";
import { client, db } from "@/lib/db";
interface Plan {
  id: string;
  limits: { max_children: number; storage_mb: number; ai_monthly: number };
  prices: Partial<Record<Currency, { month: number; year: number }>>;
}
export default function PlanPage() {
  const { f, t, l, run, say } = useApp(),
    cur = f.family.currency as Currency,
    core = ["owner", "parent", "guardian"].includes(f.me.role),
    q = useQ(["plan", f.family.id], async () => {
      const [e, p] = await Promise.all([client.entitlements(f.family.id), db.from("plans").select("*").eq("active", true)]);
      if (p.error) throw p.error;
      return { e, plans: p.data as unknown as Plan[] };
    }),
    d = (s: string) => formatDate(s.slice(0, 10), l, { day: "numeric", month: "long", year: "numeric" });
  const buy = (period: "month" | "year") =>
    run(async () => {
      try {
        location.assign((await invoke<{ url: string }>(db, "checkout", { family_id: f.family.id, period })).url);
      } catch (x) {
        if ((x as Error).message === "payments_unavailable") return say(t("plan.unavailable"), true);
        throw x;
      }
    });
  return (
    <>
      <Head title={t("nav.plan")} />
      <Load q={q}>
        {({ e, plans }) => (
          <>
            <div className="grid gap-6 md:grid-cols-2">
              {[...plans]
                .sort((a) => (a.id === "free" ? -1 : 1))
                .map((p) => {
                  const on = e.plan === p.id,
                    price = p.prices[cur];
                  return (
                    <section key={p.id} className={`rounded-2xl border-2 bg-card p-6 ${on ? "border-brand" : "border-line"}`}>
                      <div className="flex items-center justify-between">
                        <h2 className="font-display text-2xl font-bold">{t(`plan.${p.id}`)}</h2>
                        {on ? <Badge>{t("plan.current")}</Badge> : null}
                      </div>
                      {price ? (
                        <p className="tnum mt-1">
                          {formatMoney(price.month, cur, l)} {t("plan.month")} · {formatMoney(price.year, cur, l)} {t("plan.year")}
                        </p>
                      ) : null}
                      <ul className="mt-5 grid gap-2.5">
                        {[
                          t("plan.children", { count: p.limits.max_children }),
                          t("plan.storage", { size: p.limits.storage_mb >= 1024 ? `${p.limits.storage_mb / 1024} GB` : `${p.limits.storage_mb} MB` }),
                          t("plan.ai", { count: p.limits.ai_monthly }),
                          ...(p.id === "premium" ? [t("plan.extra")] : []),
                        ].map((x) => (
                          <li key={x} className="flex gap-2.5">
                            <Check size={20} aria-hidden="true" className="mt-0.5 shrink-0 text-brand" />
                            {x}
                          </li>
                        ))}
                      </ul>
                      {on && e.grace_until ? (
                        <p className="mt-4 text-warning">{t("plan.grace", { date: d(e.grace_until) })}</p>
                      ) : on && e.current_period_end ? (
                        <p className="mt-4 text-muted">{t("plan.until", { date: d(e.current_period_end) })}</p>
                      ) : null}
                      {p.id === "premium" && !on && core && price ? (
                        <div className="mt-6 flex flex-wrap gap-2">
                          {(["year", "month"] as const).map((x) => (
                            <Btn key={x} kind={x === "year" ? "primary" : "soft"} onClick={() => buy(x)}>
                              {formatMoney(price[x], cur, l)} {t(`plan.${x}`)}
                            </Btn>
                          ))}
                        </div>
                      ) : null}
                    </section>
                  );
                })}
            </div>
            <div className="mt-6 rounded-2xl bg-accent p-5 text-on-accent">
              <p className="font-semibold">{t("plan.always_free")}</p>
              <p>{t("plan.kept")}</p>
            </div>
          </>
        )}
      </Load>
    </>
  );
}
