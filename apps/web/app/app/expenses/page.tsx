"use client";
import { addMonths, formatDate, formatMoney, inMonth, parseMoney, sumMinor, toCsv, totalsBy, type Currency } from "@parentos/core";
import { ChevronLeft, ChevronRight, Download, Plus, Printer, Trash2 } from "lucide-react";
import { useState } from "react";
import { Bars, Btn, FormModal, Head, Load, Panel, Rows, Seg, Two } from "@/components/kit";
import { useApp, useQ } from "@/lib/app";
import { client } from "@/lib/db";
import { expenseCats, useDue } from "@/lib/due";
import { save } from "@/lib/file";
export default function Expenses() {
  const { f, t, l, kids, today, can, run } = useApp(),
    due = useDue(),
    cur = f.family.currency as Currency,
    [month, setMonth] = useState(today.slice(0, 7)),
    [who, setWho] = useState("all"),
    [form, setForm] = useState<"add" | "budget" | null>(null),
    plan = useQ(["entitlements", f.family.id], () => client.entitlements(f.family.id)),
    q = useQ(["expenses", f.family.id], async () => {
      const [rows, b] = await Promise.all([
        client.rows("expenses", { family_id: f.family.id }, { order: "due_on", desc: true, limit: 1000 }),
        client.rows("budgets", { family_id: f.family.id }),
      ]);
      return { rows, budget: b.find((x) => !x.child_id && !x.category) };
    }),
    m$ = (n: number) => formatMoney(n, cur, l),
    kid = (id: string | null) => kids.find((k) => k.id === id)?.name ?? t("field.whole_family"),
    where = [
      ...(can(null, "expenses") ? [{ id: "", label: t("field.whole_family") }] : []),
      ...kids.filter((k) => can(k.id, "expenses", true)).map((k) => ({ id: k.id, label: k.name })),
    ],
    title = formatDate(`${month}-01`, l, { month: "long", year: "numeric" });
  return (
    <>
      <Head title={t("nav.expenses")}>
        {where.length ? (
          <Btn onClick={() => setForm("add")}>
            <Plus size={18} />
            {t("exp.add")}
          </Btn>
        ) : null}
      </Head>
      <Load q={q}>
        {({ rows, budget }) => {
          const mine = rows.filter((x) => who === "all" || x.child_id === who),
            inM = mine.filter((x) => inMonth(x, month)),
            paid = inM.filter((x) => x.paid_on),
            spent = sumMinor(paid, cur),
            open = mine.filter((x) => !x.paid_on).sort((a, b) => a.due_on.localeCompare(b.due_on)),
            left = budget && who === "all" ? budget.amount_minor - spent : null,
            bars = (key: (x: (typeof rows)[number]) => string) =>
              [
                ...totalsBy(
                  paid.filter((x) => x.currency === cur),
                  key,
                ),
              ]
                .map(([label, v]) => ({ label, value: v[cur] ?? 0, text: m$(v[cur] ?? 0) }))
                .sort((a, b) => b.value - a.value);
          return (
            <>
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3 print:hidden">
                <div className="flex items-center gap-1">
                  <Btn kind="plain" aria-label={t("exp.prev")} onClick={() => setMonth(addMonths(`${month}-01`, -1).slice(0, 7))}>
                    <ChevronLeft size={20} />
                  </Btn>
                  <h2 aria-live="polite" className="min-w-44 text-center text-xl font-semibold">
                    {title}
                  </h2>
                  <Btn kind="plain" aria-label={t("exp.next")} onClick={() => setMonth(addMonths(`${month}-01`, 1).slice(0, 7))}>
                    <ChevronRight size={20} />
                  </Btn>
                </div>
                <Seg label={t("field.child")} value={who} set={setWho} options={[{ id: "all", label: t("cal.everyone") }, ...kids.map((k) => ({ id: k.id, label: k.name }))]} />
              </div>
              <div className="grid items-start gap-6 xl:grid-cols-[1fr_22rem]">
                <div className="grid gap-6 xl:order-1">
                  {open.length ? (
                    <Panel title={t("exp.unpaid")}>
                      <Rows
                        data={open}
                        render={(x) => (
                          <>
                            <Two a={x.title} bad={x.due_on < today} b={`${kid(x.child_id)} · ${due(x.due_on)}`} />
                            <span className="tnum font-semibold">{formatMoney(x.amount_minor, x.currency, l)}</span>
                            {can(x.child_id, "expenses", true) ? (
                              <Btn kind="soft" aria-label={`${t("exp.mark_paid")}: ${x.title}`} onClick={() => run(() => client.edit("expenses", x.id, { paid_on: today }))}>
                                {t("exp.mark_paid")}
                              </Btn>
                            ) : null}
                          </>
                        )}
                      />
                    </Panel>
                  ) : null}
                  <Panel
                    title={title}
                    action={
                      <span className="flex">
                        <Btn
                          kind="plain"
                          onClick={() =>
                            save(
                              `expenses-${month}.csv`,
                              toCsv(
                                ["Date", "Title", "Category", "Child", "Amount", "Currency", "Paid on"],
                                inM.map((x) => [x.due_on, x.title, t(`ecat.${x.category}`), kid(x.child_id), (x.amount_minor / 100).toFixed(2), x.currency, x.paid_on]),
                              ),
                              "text/csv",
                            )
                          }
                        >
                          <Download size={18} />
                          {t("exp.export")}
                        </Btn>
                        {plan.data?.features.includes("expense_reports") ? (
                          <Btn kind="plain" onClick={() => window.print()}>
                            <Printer size={18} />
                            {t("exp.report")}
                          </Btn>
                        ) : null}
                      </span>
                    }
                  >
                    <div className="relative overflow-x-auto">
                      <table className="w-full min-w-[36rem] text-left">
                        <thead className="text-sm text-muted">
                          <tr>
                            {["field.date", "field.title", "field.category", "field.child"].map((k) => (
                              <th key={k} scope="col" className="px-5 py-2 font-semibold">
                                {t(k)}
                              </th>
                            ))}
                            <th scope="col" className="px-5 py-2 text-right font-semibold">
                              {t("field.amount")}
                            </th>
                            <th>
                              <span className="sr-only">{t("act.delete")}</span>
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line border-t border-line">
                          {paid.map((x) => (
                            <tr key={x.id}>
                              <td className="whitespace-nowrap px-5 py-3">{formatDate(x.due_on, l, { day: "numeric", month: "short" })}</td>
                              <th scope="row" className="px-5 font-semibold">
                                {x.title}
                              </th>
                              <td className="px-5">{t(`ecat.${x.category}`)}</td>
                              <td className="px-5">{kid(x.child_id)}</td>
                              <td className="tnum px-5 text-right">{formatMoney(x.amount_minor, x.currency, l)}</td>
                              <td className="print:hidden">
                                {can(x.child_id, "expenses", true) ? (
                                  <Btn
                                    kind="plain"
                                    aria-label={`${t("act.delete")}: ${x.title}`}
                                    onClick={() =>
                                      run(async () => {
                                        if (window.confirm(t("exp.remove_body"))) await client.drop("expenses", x.id);
                                      })
                                    }
                                  >
                                    <Trash2 size={18} />
                                  </Btn>
                                ) : null}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {paid.length ? null : <p className="p-5 text-muted">{t("state.empty")}</p>}
                    </div>
                  </Panel>
                </div>
                <div className="grid gap-6 xl:order-2">
                  <Panel>
                    <div className="p-5">
                      <p className="text-muted">{t("exp.paid")}</p>
                      <p className="tnum font-display text-4xl font-bold">{m$(spent)}</p>
                      {left !== null ? (
                        <>
                          <div className="mt-4 h-2 rounded-full bg-sunken">
                            <div
                              className={`h-2 rounded-full ${left < 0 ? "bg-danger" : "bg-brand"}`}
                              style={{ width: `${Math.min(100, (spent / budget!.amount_minor) * 100)}%` }}
                            />
                          </div>
                          <p className={`mt-2 ${left < 0 ? "text-danger" : "text-muted"}`}>{t(left < 0 ? "exp.over" : "exp.left", { amount: m$(Math.abs(left)) })}</p>
                        </>
                      ) : null}
                      {can(null, "expenses") ? (
                        <Btn kind="plain" className="-ml-4 mt-2" onClick={() => setForm("budget")}>
                          {t("exp.set_budget")}
                        </Btn>
                      ) : null}
                    </div>
                  </Panel>
                  {paid.length ? (
                    <>
                      <Panel title={t("exp.by_category")}>
                        <Bars rows={bars((x) => t(`ecat.${x.category}`))} />
                      </Panel>
                      <Panel title={t("exp.by_child")}>
                        <Bars rows={bars((x) => kid(x.child_id))} />
                      </Panel>
                    </>
                  ) : null}
                </div>
              </div>
              <FormModal
                open={form === "budget"}
                title={t("exp.budget")}
                onClose={() => setForm(null)}
                fields={[{ id: "amount", label: `${t("field.amount")} (${cur})`, initial: budget ? String(budget.amount_minor / 100) : "" }]}
                check={(v) => ({ amount: parseMoney(v.amount!) === null ? "form.money" : undefined })}
                onSave={(v) =>
                  run(
                    () =>
                      budget
                        ? client.edit("budgets", budget.id, { amount_minor: parseMoney(v.amount!)! })
                        : client.add("budgets", { family_id: f.family.id, amount_minor: parseMoney(v.amount!)!, currency: cur }),
                    "state.saved",
                  )
                }
              />
            </>
          );
        }}
      </Load>
      <FormModal
        open={form === "add"}
        title={t("exp.add")}
        onClose={() => setForm(null)}
        fields={[
          { id: "title", label: t("field.title") },
          { id: "amount", label: `${t("field.amount")} (${cur})` },
          { id: "category", type: "select", label: t("field.category"), options: expenseCats.map((c) => ({ id: c, label: t(`ecat.${c}`) })) },
          { id: "child", type: "select", optional: true, label: t("field.child"), options: where },
          { id: "on", type: "date", label: t("field.date"), initial: today },
          { id: "paid", type: "check", label: t("exp.paid"), initial: "1" },
          { id: "repeat", type: "check", label: t("exp.repeat") },
        ]}
        check={(v) => ({ amount: parseMoney(v.amount!) === null ? "form.money" : undefined })}
        onSave={(v) =>
          run(
            () =>
              client.add("expenses", {
                family_id: f.family.id,
                child_id: v.child || null,
                title: v.title!,
                category: v.category as "books",
                amount_minor: parseMoney(v.amount!)!,
                currency: cur,
                due_on: v.on!,
                paid_on: v.paid ? v.on! : null,
                repeat_months: v.repeat ? 1 : null,
              }),
            "state.saved",
          )
        }
      />
    </>
  );
}
