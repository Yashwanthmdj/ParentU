import { formatDate, formatMoney, parseCircular, parseMoney, todayIn, type CircularDraft } from "@parentos/core";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ShieldOff, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import { act, client, useApp, useCan, useData, useFamily, useKids, useT } from "@/lib/core";
import { Button, Card, Empty, Field, IconButton, Screen, Section, Switcher, Txt } from "@/ui";
const sample =
  "Dear Parents, the Annual Science Fair is on Friday 15 January. Students should wear the white uniform and bring 2 chart papers, a water bottle and the project model. Please pay Rs 250 by 10 January.";
export default function Circular() {
  const p = useLocalSearchParams<{ child?: string; text?: string }>(),
    t = useT(),
    r = useRouter(),
    f = useFamily(),
    l = useApp((s) => s.locale),
    kids = useKids(),
    can = useCan(),
    mine = kids.filter((k) => can(k.id, "education", true)),
    tz = f.family.timezone,
    today = todayIn(tz),
    cur = f.family.currency as "INR" | "USD";
  const [child, setChild] = useState(p.child ?? mine[0]?.id ?? ""),
    [src, setSrc] = useState(p.text ?? ""),
    [d, setD] = useState<CircularDraft | null>(null),
    [amount, setAmount] = useState(""),
    [tried, setTried] = useState(false),
    [over, setOver] = useState<string | null>(null),
    past = useData(["circulars", child], () => client.rows("school_circulars", { child_id: child, status: "confirmed" }, { order: "created_at", desc: true, limit: 20 }), {
      enabled: !!child,
    }),
    ai = useData(["consents"], () => client.consents());
  const load = (x: CircularDraft) => {
    setD(x);
    setAmount(x.amount_minor ? String(x.amount_minor / 100) : "");
    const words = (s: string) =>
        new Set(
          s
            .toLowerCase()
            .split(/\W+/)
            .filter((w) => w.length > 3),
        ),
      w = words(x.title),
      like =
        (past.data ?? []).find((c) => c.event_on && x.event_on && c.event_on === x.event_on) ??
        (past.data ?? []).find((c) => [...words((c.extracted as { title?: string }).title ?? "")].filter((y) => w.has(y)).length >= 2);
    setOver(x.correction || x.cancelled ? (like?.id ?? null) : null);
  };
  if (!mine.length)
    return (
      <Screen title={t("circ.title")}>
        <Empty icon={ShieldOff} text={t("error.not_allowed")} />
      </Screen>
    );
  const set = (x: Partial<CircularDraft>) => setD({ ...d!, ...x }),
    minor = amount.trim() ? parseMoney(amount) : null,
    badMoney = !!amount.trim() && minor === null,
    candidate = past.data?.find((c) => c.id === over) ?? past.data?.[0];
  const kidPick =
    mine.length > 1 ? <Field kind="select" label={t("field.child")} value={child} onChange={setChild} options={mine.map((k) => ({ id: k.id, label: k.name }))} /> : null;
  if (!d)
    return (
      <Screen title={t("circ.title")}>
        <Txt tone="muted">{t("circ.body")}</Txt>
        {kidPick}
        <Field kind="long" label={t("circ.paste")} value={src} onChange={setSrc} />
        <Button label={t("circ.read")} disabled={src.trim().length < 5} onPress={() => load(parseCircular(src, today, { country: f.family.country, currency: cur }))} />
        {ai.data?.some((c) => c.purpose === "ai_processing") ? (
          <Button
            kind="soft"
            disabled={src.trim().length < 5}
            label={t("circ.use_ai")}
            onPress={() =>
              act(async () => {
                const x = (await client.ai<Omit<CircularDraft, "doubts">>("circular", f.family.id, src, today)).output;
                load({ ...x, doubts: x.event_on ? [] : ["no_date"] });
              })
            }
          />
        ) : null}
        <Button kind="plain" label={t("circ.sample")} onPress={() => setSrc(sample)} />
      </Screen>
    );
  return (
    <Screen
      title={t("circ.check")}
      footer={
        <View style={{ gap: 8 }}>
          <Button
            label={t("circ.confirm")}
            onPress={async () => {
              setTried(true);
              if (!d.title.trim() || badMoney) return;
              const { doubts: _, ...rest } = d;
              let dup = false,
                made: Awaited<ReturnType<typeof client.confirmCircular>> | undefined;
              if (
                await act(async () => {
                  made = await client.confirmCircular(
                    child,
                    src,
                    today,
                    { ...rest, title: d.title.trim(), amount_minor: minor, items: d.items.filter((i) => i.label.trim()) },
                    over,
                  );
                  dup = made.duplicate;
                }, ["home", "education", "calendar", "expenses", "tasks", "circulars", "overview"])
              ) {
                useApp
                  .getState()
                  .say(
                    dup
                      ? t("circ.duplicate")
                      : over && made
                        ? t("circ.changed", { added: made.added ?? 0, changed: made.changed ?? 0, removed: made.removed ?? 0 })
                        : t("circ.saved"),
                  );
                r.replace(`/child/${child}?tab=education`);
              }
            }}
          />
          <Txt v="caption" tone="muted" style={{ textAlign: "center" }}>
            {t("circ.review_note")}
          </Txt>
        </View>
      }
    >
      {d.doubts.length ? (
        <Card tone="warm" style={{ gap: 6 }}>
          {d.doubts.map((x) => (
            <Txt key={x} tone="onWarm">
              {t(`doubt.${x}`)}
            </Txt>
          ))}
        </Card>
      ) : null}
      {d.cancelled ? (
        <Card tone="danger">
          <Txt bold tone="danger">
            {t("circ.cancelled")}
          </Txt>
        </Card>
      ) : null}
      {candidate && (over || d.correction || d.cancelled) ? (
        <Card>
          <Switcher
            label={t("circ.replaces")}
            body={`${(candidate.extracted as { title?: string }).title ?? ""}${candidate.event_on ? ` · ${formatDate(candidate.event_on, l)}` : ""}`}
            on={!!over}
            onChange={(v) => setOver(v ? candidate.id : null)}
          />
        </Card>
      ) : null}
      {kidPick}
      <Field label={t("field.title")} value={d.title} onChange={(v) => set({ title: v })} error={tried && !d.title.trim() ? "form.required" : undefined} />
      <Field kind="date" tz={tz} optional label={t("circ.event_date")} value={d.event_on ?? ""} onChange={(v) => set({ event_on: v || null })} />
      <Field optional label={t("circ.uniform")} value={d.uniform} onChange={(v) => set({ uniform: v })} />
      <Section title={t("circ.items")} action={{ label: t("act.add"), onPress: () => set({ items: [...d.items, { label: "", quantity: 1 }] }) }}>
        <Card style={{ gap: 8 }}>
          {d.items.length ? (
            d.items.map((x, i) => (
              <View key={i} style={{ flexDirection: "row", gap: 8, alignItems: "flex-end" }}>
                <View style={{ flex: 1 }}>
                  <Field label={`${t("field.name")} ${i + 1}`} value={x.label} onChange={(v) => set({ items: d.items.map((y, j) => (j === i ? { ...y, label: v } : y)) })} />
                </View>
                <View style={{ width: 64 }}>
                  <Field
                    kind="money"
                    label={t("circ.qty")}
                    value={String(x.quantity || "")}
                    onChange={(v) => set({ items: d.items.map((y, j) => (j === i ? { ...y, quantity: Math.min(99, Number(v.replace(/\D/g, "")) || 1) } : y)) })}
                  />
                </View>
                <IconButton icon={Trash2} tone="muted" label={`${t("act.remove")}, ${x.label}`} onPress={() => set({ items: d.items.filter((_, j) => j !== i) })} />
              </View>
            ))
          ) : (
            <Txt tone="muted">{t("bag.empty")}</Txt>
          )}
        </Card>
      </Section>
      <Field kind="money" optional label={`${t("circ.amount")} (${d.currency})`} value={amount} onChange={setAmount} error={badMoney ? "form.money" : undefined} />
      {minor ? (
        <>
          <Txt v="caption" tone="muted">
            {formatMoney(minor, d.currency, l)}
          </Txt>
          <Field kind="date" tz={tz} optional label={t("circ.pay_by")} value={d.due_on ?? ""} onChange={(v) => set({ due_on: v || null })} />
        </>
      ) : null}
      <Field optional label={t("circ.action")} value={d.action} onChange={(v) => set({ action: v })} />
      <Button kind="plain" label={t("act.back")} onPress={() => setD(null)} />
    </Screen>
  );
}
