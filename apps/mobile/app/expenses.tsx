import { addMonths, formatDate, formatMoney, inMonth, money, parseMoney, sumMinor, toCsv, todayIn, totalsBy, type Currency } from "@parentos/core";
import { useLocalSearchParams } from "expo-router";
import { ChevronLeft, ChevronRight, Download, Plus, Printer, Trash2, Wallet } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Platform, View } from "react-native";
import { act, client, useApp, useCan, useData, useFamily, useKids, useT } from "@/lib/core";
import { saveText } from "@/lib/device";
import { useDue } from "@/lib/due";
import { expenseCats } from "@/lib/lists";
import { printExpenses } from "@/lib/report";
import { Button, Card, Chips, Confirm, Empty, FormSheet, IconButton, Item, List, Load, Screen, Section, Switcher, Txt, useTheme } from "@/ui";
import { Bars } from "@/ui/charts";
export default function Expenses() {
  const p = useLocalSearchParams<{ add?: string; child?: string }>(),
    t = useT(),
    { c } = useTheme(),
    f = useFamily(),
    kids = useKids(),
    can = useCan(),
    due = useDue(),
    l = useApp((s) => s.locale),
    today = todayIn(f.family.timezone),
    cur = f.family.currency as Currency,
    core = can(null, "expenses"),
    [month, setMonth] = useState(today.slice(0, 7)),
    [who, setWho] = useState("all"),
    [form, setForm] = useState<"add" | "budget" | null>(null),
    [rep, setRep] = useState(false),
    [paid, setPaid] = useState(true),
    [gone, setGone] = useState<string | null>(null);
  useEffect(() => {
    if (p.add) setForm("add");
  }, [p.add]);
  const q = useData(["expenses", f.family.id], async () => {
      const [rows, budgets] = await Promise.all([
        client.rows("expenses", { family_id: f.family.id }, { order: "due_on", desc: true, limit: 1000 }),
        client.rows("budgets", { family_id: f.family.id }),
      ]);
      return { rows, budget: budgets.find((b) => !b.child_id && !b.category) };
    }),
    m$ = (n: number) => formatMoney(n, cur, l),
    kid = (id: string | null) => kids.find((k) => k.id === id)?.name ?? t("field.whole_family"),
    where = [...(core ? [{ id: "", label: t("field.whole_family") }] : []), ...kids.filter((k) => can(k.id, "expenses", true)).map((k) => ({ id: k.id, label: k.name }))],
    move = (n: number) => setMonth(addMonths(`${month}-01`, n).slice(0, 7));
  const add = where.length ? <Button icon={Plus} label={t("exp.add")} onPress={() => setForm("add")} /> : null;
  return (
    <Screen
      title={t("nav.expenses")}
      wide
      onRefresh={() => q.refetch()}
      right={where.length ? <IconButton icon={Plus} tone="brand" label={t("exp.add")} onPress={() => setForm("add")} /> : undefined}
    >
      <Load q={q}>
        {({ rows, budget }) => {
          if (!rows.length) return <Empty icon={Wallet} text={t("exp.empty")} action={add} />;
          const mine = rows.filter((x) => who === "all" || (x.child_id ?? "") === who),
            inM = mine.filter((x) => inMonth(x, month)),
            spent = sumMinor(
              inM.filter((x) => x.paid_on),
              cur,
            ),
            open = mine.filter((x) => !x.paid_on).sort((a, b) => a.due_on.localeCompare(b.due_on)),
            left = budget && who === "all" ? budget.amount_minor - spent : null,
            title = formatDate(`${month}-01`, l, { month: "long", year: "numeric" });
          const bars = (key: (x: (typeof rows)[number]) => string) =>
              [
                ...totalsBy(
                  inM.filter((x) => x.paid_on && x.currency === cur),
                  key,
                ),
              ]
                .map(([label, v]) => ({ label, value: v[cur] ?? 0, text: m$(v[cur] ?? 0) }))
                .sort((a, b) => b.value - a.value),
            cats = bars((x) => t(`ecat.${x.category}`)),
            by = bars((x) => kid(x.child_id)),
            year = sumMinor(
              mine.filter((x) => x.paid_on && x.due_on.startsWith(month.slice(0, 4))),
              cur,
            );
          return (
            <>
              {kids.length > 1 ? (
                <Chips
                  label={t("field.child")}
                  value={who}
                  onChange={setWho}
                  options={[{ id: "all", label: t("cal.everyone") }, ...kids.map((k) => ({ id: k.id, label: k.name }))]}
                />
              ) : null}
              <Card style={{ gap: 10 }}>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginHorizontal: -8 }}>
                  <IconButton icon={ChevronLeft} label={t("exp.prev")} onPress={() => move(-1)} />
                  <Txt bold>{title}</Txt>
                  <IconButton icon={ChevronRight} label={t("exp.next")} onPress={() => move(1)} />
                </View>
                <Txt v="display">{m$(spent)}</Txt>
                {left !== null ? (
                  <>
                    <View accessibilityRole="progressbar" accessibilityLabel={t("exp.budget")} style={{ height: 8, borderRadius: 4, backgroundColor: c.sunken }}>
                      <View
                        style={{ height: 8, borderRadius: 4, width: `${Math.min(100, (spent / budget!.amount_minor) * 100)}%`, backgroundColor: left < 0 ? c.danger : c.brand }}
                      />
                    </View>
                    <Txt tone={left < 0 ? "danger" : "muted"} v="caption">
                      {left < 0 ? t("exp.over", { amount: m$(-left) }) : t("exp.left", { amount: m$(left) })}
                    </Txt>
                  </>
                ) : null}
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap" }}>
                  <Txt v="caption" tone="muted">{`${t("exp.in_year", { year: month.slice(0, 4) })}: ${m$(year)}`}</Txt>
                  {core ? <Button small kind="plain" label={t("exp.set_budget")} onPress={() => setForm("budget")} /> : null}
                </View>
              </Card>
              {open.length ? (
                <Section title={t("exp.unpaid")}>
                  <List
                    data={open}
                    render={(x, z) => (
                      <Item
                        key={x.id}
                        last={z}
                        title={x.title}
                        detail={`${formatMoney(x.amount_minor, x.currency, l)} · ${due(today, x.due_on)} · ${kid(x.child_id)}`}
                        tone={x.due_on < today ? "danger" : "muted"}
                        right={
                          can(x.child_id, "expenses", true) ? (
                            <Button
                              small
                              kind="soft"
                              label={t("exp.mark_paid")}
                              onPress={() => act(() => client.edit("expenses", x.id, { paid_on: today }), ["expenses", "home"])}
                            />
                          ) : undefined
                        }
                      />
                    )}
                  />
                </Section>
              ) : null}
              {cats.length ? (
                <Section title={t("exp.by_category")}>
                  <Card>
                    <Bars rows={cats} />
                  </Card>
                </Section>
              ) : null}
              {by.length > 1 ? (
                <Section title={t("exp.by_child")}>
                  <Card>
                    <Bars rows={by} />
                  </Card>
                </Section>
              ) : null}
              <Section title={title}>
                <List
                  data={inM.filter((x) => x.paid_on)}
                  render={(x, z) => (
                    <Item
                      key={x.id}
                      last={z}
                      title={x.title}
                      detail={`${t(`ecat.${x.category}`)} · ${kid(x.child_id)} · ${formatDate(x.due_on, l)}`}
                      right={
                        <View style={{ flexDirection: "row", alignItems: "center" }}>
                          <Txt bold>{formatMoney(x.amount_minor, x.currency, l)}</Txt>
                          {can(x.child_id, "expenses", true) ? (
                            <IconButton icon={Trash2} tone="muted" label={`${t("act.delete")}, ${x.title}`} onPress={() => setGone(x.id)} />
                          ) : null}
                        </View>
                      }
                    />
                  )}
                />
              </Section>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                <Button
                  small
                  kind="soft"
                  icon={Download}
                  label={t("exp.export")}
                  onPress={() =>
                    act(() =>
                      saveText(
                        `expenses-${month}.csv`,
                        toCsv(
                          ["Date", "Title", "Category", "Child", "Amount", "Currency", "Paid on"],
                          inM.map((x) => [x.due_on, x.title, t(`ecat.${x.category}`), kid(x.child_id), (x.amount_minor / 100).toFixed(2), x.currency, x.paid_on]),
                        ),
                        "text/csv",
                      ),
                    )
                  }
                />
                {Platform.OS === "web" ? (
                  <Button
                    small
                    kind="soft"
                    icon={Printer}
                    label={t("exp.report")}
                    onPress={() =>
                      printExpenses({
                        title: `${f.family.name} · ${title}`,
                        total: m$(spent),
                        head: [t("field.date"), t("field.title"), t("field.category"), t("field.child"), t("field.amount")],
                        rows: inM.map((x) => [formatDate(x.due_on, l), x.title, t(`ecat.${x.category}`), kid(x.child_id), formatMoney(x.amount_minor, x.currency, l)]),
                      })
                    }
                  />
                ) : null}
              </View>
              <FormSheet
                open={form === "budget"}
                title={t("exp.budget")}
                onClose={() => setForm(null)}
                fields={[{ id: "amount", kind: "money", label: `${t("field.amount")} (${cur})`, initial: budget ? String(budget.amount_minor / 100) : "" }]}
                check={(v): Record<string, string> => (money.safeParse(v.amount).success ? {} : { amount: "form.money" })}
                onSubmit={(v) =>
                  act(
                    () =>
                      budget
                        ? client.edit("budgets", budget.id, { amount_minor: parseMoney(v.amount!)! })
                        : client.add("budgets", { family_id: f.family.id, amount_minor: parseMoney(v.amount!)!, currency: cur }),
                    ["expenses"],
                    "state.saved",
                  )
                }
              />
            </>
          );
        }}
      </Load>
      <FormSheet
        open={form === "add"}
        tz={f.family.timezone}
        title={t("exp.add")}
        onClose={() => setForm(null)}
        body={
          <>
            <Switcher label={t("exp.paid")} on={paid} onChange={setPaid} />
            <Switcher label={t("exp.repeat")} on={rep} onChange={setRep} />
          </>
        }
        fields={[
          { id: "title", label: t("field.title") },
          { id: "amount", kind: "money", label: `${t("field.amount")} (${cur})` },
          { id: "category", kind: "select", label: t("field.category"), initial: "school_fees", options: expenseCats.map((x) => ({ id: x, label: t(`ecat.${x}`) })) },
          { id: "child", kind: "select", optional: true, label: t("field.child"), initial: p.child ?? where[0]?.id ?? "", options: where },
          { id: "on", kind: "date", label: t("field.date"), initial: today },
        ]}
        check={(v): Record<string, string> => (money.safeParse(v.amount).success ? {} : { amount: "form.money" })}
        onSubmit={(v) =>
          act(
            () =>
              client.add("expenses", {
                family_id: f.family.id,
                child_id: v.child || null,
                title: v.title!,
                category: v.category as "books",
                amount_minor: parseMoney(v.amount!)!,
                currency: cur,
                due_on: v.on!,
                paid_on: paid ? v.on! : null,
                repeat_months: rep ? 1 : null,
              }),
            ["expenses", "home", "child-records"],
            "state.saved",
          )
        }
      />
      <Confirm
        open={!!gone}
        title={t("act.delete")}
        body={t("exp.remove_body")}
        yes={t("act.delete")}
        onClose={() => setGone(null)}
        onYes={async () => {
          if (await act(() => client.drop("expenses", gone!), ["expenses", "home"])) setGone(null);
        }}
      />
    </Screen>
  );
}
