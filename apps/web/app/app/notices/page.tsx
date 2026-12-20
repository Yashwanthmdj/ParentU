"use client";
import { formatDate, parseCircular, parseMoney, type CircularDraft, type Currency } from "@parentos/core";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Btn, Head, input, Load, Panel, Rows, Two } from "@/components/kit";
import { useApp, useQ } from "@/lib/app";
import { client } from "@/lib/db";
const sample =
  "Dear Parents, the Annual Science Fair is on Friday 15 January. Students should wear the white uniform and bring 2 chart papers, a water bottle and the project model. Please pay Rs 250 by 10 January.";
const lab = "grid gap-1.5 font-semibold",
  box = `${input} font-normal`;
export default function Notices() {
  const { f, t, l, kids, can, today, run, say } = useApp(),
    mine = kids.filter((k) => can(k.id, "education", true)),
    [child, setChild] = useState(mine[0]?.id ?? ""),
    [src, setSrc] = useState(""),
    [d, setD] = useState<CircularDraft | null>(null),
    [amount, setAmount] = useState(""),
    [over, setOver] = useState<string | null>(null),
    [tried, setTried] = useState(false),
    past = useQ(["circulars", child], () => client.rows("school_circulars", { child_id: child, status: "confirmed" }, { order: "created_at", desc: true, limit: 20 }), !!child),
    consent = useQ(["consents"], () => client.consents()),
    name = (c: { extracted: unknown }) => (c.extracted as { title?: string }).title ?? "";
  const load = (x: CircularDraft) => {
      setD(x);
      setTried(false);
      setAmount(x.amount_minor ? String(x.amount_minor / 100) : "");
      setOver(x.correction || x.cancelled ? (past.data?.find((c) => c.event_on && c.event_on === x.event_on)?.id ?? null) : null);
    },
    set = (x: Partial<CircularDraft>) => setD({ ...d!, ...x }),
    minor = amount.trim() ? parseMoney(amount) : null,
    bad = !!amount.trim() && minor === null;
  if (!mine.length)
    return (
      <>
        <Head title={t("circ.title")} />
        <p className="text-muted">{t("error.not_allowed")}</p>
      </>
    );
  return (
    <>
      <Head title={t("circ.title")} />
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Panel className="grid gap-4 p-5">
          <p className="text-muted">{t("circ.body")}</p>
          {mine.length > 1 ? (
            <label className={lab}>
              {t("field.child")}
              <select value={child} onChange={(e) => setChild(e.target.value)} className={box}>
                {mine.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label className={lab}>
            {t("circ.paste")}
            <textarea rows={7} value={src} onChange={(e) => setSrc(e.target.value)} className={box} />
          </label>
          <div className="flex flex-wrap gap-2">
            <Btn disabled={src.trim().length < 5} onClick={() => load(parseCircular(src, today, { country: f.family.country, currency: f.family.currency as Currency }))}>
              {t("circ.read")}
            </Btn>
            {consent.data?.some((c) => c.purpose === "ai_processing") ? (
              <Btn
                kind="soft"
                disabled={src.trim().length < 5}
                onClick={() =>
                  run(async () => {
                    const x = (await client.ai<Omit<CircularDraft, "doubts">>("circular", f.family.id, src, today)).output;
                    load({ ...x, doubts: x.event_on ? [] : ["no_date"] });
                  })
                }
              >
                {t("circ.use_ai")}
              </Btn>
            ) : null}
            <Btn kind="plain" onClick={() => setSrc(sample)}>
              {t("circ.sample")}
            </Btn>
          </div>
        </Panel>
        {d ? (
          <Panel title={t("circ.check")} className="pb-5">
            <div className="grid gap-4 px-5 pt-3">
              {d.doubts.length || d.cancelled ? (
                <ul className="rounded-xl bg-warm-soft p-4 text-on-warm">
                  {d.cancelled ? <li className="font-semibold">{t("circ.cancelled")}</li> : null}
                  {d.doubts.map((x) => (
                    <li key={x}>{t(`doubt.${x}`)}</li>
                  ))}
                </ul>
              ) : null}
              {past.data?.length && (d.correction || d.cancelled) ? (
                <label className={lab}>
                  {t("circ.replaces")}
                  <select value={over ?? ""} onChange={(e) => setOver(e.target.value || null)} className={box}>
                    <option value="">{t("circ.new_notice")}</option>
                    {past.data.map((c) => (
                      <option key={c.id} value={c.id}>
                        {name(c)}
                        {c.event_on ? `, ${formatDate(c.event_on, l)}` : ""}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              <label className={lab}>
                {t("field.title")}
                <input value={d.title} aria-invalid={tried && !d.title.trim()} onChange={(e) => set({ title: e.target.value })} className={box} />
                {tried && !d.title.trim() ? <span className="font-normal text-danger">{t("form.required")}</span> : null}
              </label>
              <label className={lab}>
                {t("circ.event_date")}
                <input type="date" value={d.event_on ?? ""} onChange={(e) => set({ event_on: e.target.value || null })} className={box} />
              </label>
              <label className={lab}>
                {t("circ.uniform")}
                <input value={d.uniform} onChange={(e) => set({ uniform: e.target.value })} className={box} />
              </label>
              <fieldset className="grid gap-2">
                <legend className="mb-1.5 font-semibold">{t("circ.items")}</legend>
                {d.items.map((x, i) => (
                  <div key={i} className="flex gap-2">
                    <input
                      aria-label={`${t("field.name")} ${i + 1}`}
                      value={x.label}
                      onChange={(e) => set({ items: d.items.map((y, j) => (j === i ? { ...y, label: e.target.value } : y)) })}
                      className={box}
                    />
                    <input
                      aria-label={`${t("circ.qty")} ${i + 1}`}
                      type="number"
                      min={1}
                      max={99}
                      value={x.quantity}
                      onChange={(e) => set({ items: d.items.map((y, j) => (j === i ? { ...y, quantity: Math.min(99, Math.max(1, Number(e.target.value) || 1)) } : y)) })}
                      className={`${box} w-20!`}
                    />
                    <Btn kind="plain" aria-label={`${t("act.remove")}, ${x.label}`} onClick={() => set({ items: d.items.filter((_, j) => j !== i) })}>
                      <Trash2 size={18} />
                    </Btn>
                  </div>
                ))}
                <Btn kind="plain" className="justify-self-start" onClick={() => set({ items: [...d.items, { label: "", quantity: 1 }] })}>
                  <Plus size={18} />
                  {t("act.add")}
                </Btn>
              </fieldset>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className={lab}>
                  {`${t("circ.amount")} (${d.currency})`}
                  <input inputMode="decimal" value={amount} aria-invalid={bad} onChange={(e) => setAmount(e.target.value)} className={box} />
                  {bad ? <span className="font-normal text-danger">{t("form.money")}</span> : null}
                </label>
                <label className={lab}>
                  {t("circ.pay_by")}
                  <input type="date" value={d.due_on ?? ""} onChange={(e) => set({ due_on: e.target.value || null })} className={box} />
                </label>
              </div>
              <label className={lab}>
                {t("circ.action")}
                <input value={d.action} onChange={(e) => set({ action: e.target.value })} className={box} />
              </label>
              <p className="text-sm text-muted">{t("circ.review_note")}</p>
              <Btn
                onClick={async () => {
                  setTried(true);
                  if (!d.title.trim() || bad) return;
                  const { doubts: _, ...rest } = d;
                  await run(async () => {
                    const r = await client.confirmCircular(
                      child,
                      src,
                      today,
                      { ...rest, title: d.title.trim(), amount_minor: minor, items: d.items.filter((i) => i.label.trim()) },
                      over,
                    );
                    say(r.duplicate ? t("circ.duplicate") : over ? t("circ.changed", { added: r.added ?? 0, changed: r.changed ?? 0, removed: r.removed ?? 0 }) : t("circ.saved"));
                    setD(null);
                    setSrc("");
                  });
                }}
              >
                {t("circ.confirm")}
              </Btn>
            </div>
          </Panel>
        ) : (
          <Panel title={t("web.past_notices")}>
            <Load q={past}>
              {(rows) => (
                <Rows data={rows} render={(c) => <Two a={name(c)} b={c.event_on ? formatDate(c.event_on, l, { day: "numeric", month: "long", year: "numeric" }) : null} />} />
              )}
            </Load>
          </Panel>
        )}
      </div>
    </>
  );
}
