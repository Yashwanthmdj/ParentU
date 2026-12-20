import { formatDate, formatMoney, type Currency } from "@parentos/core";
import { Check } from "lucide-react-native";
import { Platform, View } from "react-native";
import { act, client, db, useApp, useData, useFamily, useT } from "@/lib/core";
import { offers, purchasesReady, restore } from "@/lib/purchases";
import { Button, Card, Load, Screen, Tag, Txt, useTheme } from "@/ui";
interface Plan {
  id: string;
  limits: { max_children: number; storage_mb: number; ai_monthly: number };
  prices: Partial<Record<Currency, { month: number; year: number }>>;
}
export default function PlanScreen() {
  const t = useT(),
    { c } = useTheme(),
    f = useFamily(),
    l = useApp((s) => s.locale),
    cur = f.family.currency as Currency,
    core = ["owner", "parent", "guardian"].includes(f.me.role),
    q = useData(["plan", f.family.id], async () => {
      const [e, p] = await Promise.all([client.entitlements(f.family.id), db.from("plans").select("*").eq("active", true)]);
      if (p.error) throw p.error;
      return { e, plans: p.data as unknown as Plan[], offers: purchasesReady ? await offers(f.family.id).catch(() => []) : [] };
    });
  const d = (s: string) => formatDate(s.slice(0, 10), l, { day: "numeric", month: "long", year: "numeric" });
  return (
    <Screen title={t("nav.plan")} onRefresh={() => q.refetch()}>
      <Load q={q}>
        {({ e, plans, offers: o }) => (
          <>
            {[...plans]
              .sort((a) => (a.id === "free" ? -1 : 1))
              .map((p) => {
                const on = e.plan === p.id,
                  price = p.prices[cur];
                return (
                  <Card key={p.id} style={{ gap: 12, borderWidth: on ? 2 : 1, borderColor: on ? c.brand : c.line }}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                      <Txt v="heading">{t(`plan.${p.id}`)}</Txt>
                      {on ? <Tag label={t("plan.current")} /> : null}
                    </View>
                    {price ? <Txt>{`${formatMoney(price.month, cur, l)} ${t("plan.month")} · ${formatMoney(price.year, cur, l)} ${t("plan.year")}`}</Txt> : null}
                    {[
                      t("plan.children", { count: p.limits.max_children }),
                      t("plan.storage", { size: p.limits.storage_mb >= 1024 ? `${p.limits.storage_mb / 1024} GB` : `${p.limits.storage_mb} MB` }),
                      t("plan.ai", { count: p.limits.ai_monthly }),
                      ...(p.id === "premium" ? [t("plan.extra")] : []),
                    ].map((x) => (
                      <View key={x} style={{ flexDirection: "row", gap: 10 }}>
                        <Check size={20} color={c.brand} />
                        <Txt style={{ flex: 1 }}>{x}</Txt>
                      </View>
                    ))}
                    {on && e.grace_until ? (
                      <Txt tone="warning">{t("plan.grace", { date: d(e.grace_until) })}</Txt>
                    ) : on && e.current_period_end ? (
                      <Txt v="caption" tone="muted">
                        {t("plan.until", { date: d(e.current_period_end) })}
                      </Txt>
                    ) : null}
                    {p.id === "premium" && !on && core ? (
                      o.length ? (
                        o.map((x) => (
                          <Button
                            key={x.period}
                            kind={x.period === "year" ? "primary" : "soft"}
                            label={`${x.price ?? formatMoney(price?.[x.period] ?? 0, cur, l)} ${t(`plan.${x.period}`)}`}
                            onPress={async () => {
                              try {
                                await x.buy();
                                await q.refetch();
                              } catch {
                                useApp.getState().say(t("plan.unavailable"), true);
                              }
                            }}
                          />
                        ))
                      ) : (
                        <Txt v="caption" tone="muted">
                          {t("plan.unavailable")}
                        </Txt>
                      )
                    ) : null}
                  </Card>
                );
              })}
            <Card tone="accent" style={{ gap: 6 }}>
              <Txt bold tone="onAccent">
                {t("plan.always_free")}
              </Txt>
              <Txt tone="onAccent">{t("plan.kept")}</Txt>
            </Card>
            {Platform.OS !== "web" && purchasesReady ? <Button kind="plain" label={t("plan.restore")} onPress={() => act(() => restore(f.family.id), ["plan"])} /> : null}
          </>
        )}
      </Load>
    </Screen>
  );
}
