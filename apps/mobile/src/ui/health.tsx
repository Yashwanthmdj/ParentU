import { clock, formatDate, formatTime, todayIn, zonedToUtc } from "@parentos/core";
import type { Row } from "@parentos/api-client";
import { HeartPulse, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import { act, client, useApp, useData, useFamily, useT } from "@/lib/core";
import { Card, FormSheet, IconButton, Item, List, Load, Section, Switcher, Tag, Txt, useTheme } from "@/ui";
const kinds = ["history", "vaccination", "prescription", "hospital", "insurance"] as const,
  groups = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"],
  split = (v: string | undefined) =>
    (v ?? "")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
export function Health({ child, edit }: { child: Row<"children">; edit: boolean }) {
  const t = useT(),
    f = useFamily(),
    { c } = useTheme(),
    l = useApp((s) => s.locale),
    tz = f.family.timezone,
    today = todayIn(tz),
    id = child.id,
    base = { family_id: f.family.id, child_id: id },
    [form, setForm] = useState<"basics" | "record" | "visit" | "growth" | "med" | null>(null),
    [sure, setSure] = useState(false),
    close = () => setForm(null);
  const q = useData(["health", id], async () => {
    const [p, rec, visits, growth, meds] = await Promise.all([
      client.rows("health_profiles", { child_id: id }),
      client.rows("health_records", { child_id: id }, { order: "recorded_on", desc: true }),
      client.rows("medical_appointments", { child_id: id }, { order: "starts_at" }),
      client.rows("growth_measurements", { child_id: id }, { order: "measured_on", desc: true }),
      client.rows("medication_reminders", { child_id: id }, { order: "starts_on", desc: true }),
    ]);
    return { p: p[0], rec, visits: visits.filter((v) => Date.parse(v.starts_at) > Date.now() - 864e5), growth, meds };
  });
  const save = (fn: () => Promise<unknown>) => act(fn, ["health"], "state.saved"),
    add = (k: typeof form) =>
      edit
        ? {
            label: t("act.add"),
            onPress: () => {
              setSure(false);
              setForm(k);
            },
          }
        : undefined,
    bin = (tb: "health_records" | "medical_appointments" | "growth_measurements" | "medication_reminders", x: string, nm: string) =>
      edit ? <IconButton icon={Trash2} tone="muted" label={`${t("act.delete")}, ${nm}`} onPress={() => void save(() => client.drop(tb, x))} /> : undefined;
  return (
    <Load q={q}>
      {({ p, rec, visits, growth, meds }) => (
        <>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <HeartPulse size={20} color={c.muted} />
            <Txt v="caption" tone="muted" style={{ flex: 1 }}>
              {t("health.body")}
            </Txt>
          </View>
          <Section title={t("health.profile")} action={edit ? { label: t("act.edit"), onPress: () => setForm("basics") } : undefined}>
            <Card style={{ gap: 12 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Txt tone="muted">{t("health.blood")}</Txt>
                <Txt bold>{p?.blood_group ?? "–"}</Txt>
              </View>
              <View style={{ gap: 6 }}>
                <Txt tone="muted">{t("health.allergies")}</Txt>
                {p?.allergies.length ? (
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                    {p.allergies.map((x) => (
                      <Tag key={x} tone="danger" label={x} />
                    ))}
                  </View>
                ) : (
                  <Txt>–</Txt>
                )}
              </View>
              {p?.conditions ? <Txt>{p.conditions}</Txt> : null}
              {p?.emergency_notes ? <Txt>{p.emergency_notes}</Txt> : null}
              {edit && p ? (
                <Switcher
                  label={t("health.card")}
                  on={p.show_on_emergency_card}
                  onChange={(v) =>
                    act(async () => {
                      const { error } = await client.db.from("health_profiles").update({ show_on_emergency_card: v }).eq("child_id", id);
                      if (error) throw error;
                    }, ["health", "contacts"])
                  }
                />
              ) : null}
            </Card>
          </Section>
          <Section title={t("health.appointments")} action={add("visit")}>
            <List
              data={visits}
              render={(x, z) => (
                <Item
                  key={x.id}
                  last={z}
                  title={x.doctor}
                  detail={[`${formatDate(todayIn(tz, new Date(x.starts_at)), l)}, ${formatTime(new Date(x.starts_at), tz, l)}`, x.place, x.reason].filter(Boolean).join(" · ")}
                  right={bin("medical_appointments", x.id, x.doctor)}
                />
              )}
            />
          </Section>
          <Section title={t("health.records")} action={add("record")}>
            <List
              data={rec}
              render={(x, z) => (
                <Item
                  key={x.id}
                  last={z}
                  title={x.title}
                  detail={[
                    t(`health.${x.kind}`),
                    x.provider,
                    formatDate(x.recorded_on, l, { day: "numeric", month: "short", year: "numeric" }),
                    x.next_due_on ? t("health.next_due", { date: formatDate(x.next_due_on, l, { day: "numeric", month: "short", year: "numeric" }) }) : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  right={bin("health_records", x.id, x.title)}
                />
              )}
            />
          </Section>
          <Section title={t("health.medication")} action={add("med")}>
            <List
              data={meds}
              render={(x, z) => (
                <Item
                  key={x.id}
                  last={z}
                  title={x.name}
                  detail={[x.times.map((y) => y.slice(0, 5)).join(", "), x.instructions].filter(Boolean).join(" · ")}
                  right={bin("medication_reminders", x.id, x.name)}
                />
              )}
            />
          </Section>
          <Section title={t("health.growth")} action={add("growth")}>
            <List
              data={growth}
              render={(x, z) => (
                <Item
                  key={x.id}
                  last={z}
                  title={[x.height_mm ? `${x.height_mm / 10} cm` : null, x.weight_g ? `${x.weight_g / 1000} kg` : null].filter(Boolean).join(" · ")}
                  detail={formatDate(x.measured_on, l, { day: "numeric", month: "short", year: "numeric" })}
                  right={bin("growth_measurements", x.id, x.measured_on)}
                />
              )}
            />
          </Section>
          <FormSheet
            open={form === "basics"}
            title={t("health.profile")}
            onClose={close}
            fields={[
              { id: "blood", kind: "select", optional: true, label: t("health.blood"), initial: p?.blood_group ?? "", options: groups.map((g) => ({ id: g, label: g })) },
              { id: "allergies", optional: true, label: t("health.allergies"), placeholder: t("health.comma"), initial: p?.allergies.join(", ") },
              { id: "conditions", kind: "long", optional: true, label: t("health.conditions"), initial: p?.conditions ?? "" },
              { id: "notes", kind: "long", optional: true, label: t("health.emergency_notes"), initial: p?.emergency_notes ?? "" },
            ]}
            onSubmit={(v) =>
              save(async () => {
                const { error } = await client.db
                  .from("health_profiles")
                  .upsert({
                    ...base,
                    blood_group: (v.blood || null) as "A+" | null,
                    allergies: split(v.allergies),
                    conditions: v.conditions || null,
                    emergency_notes: v.notes || null,
                  });
                if (error) throw error;
              })
            }
          />
          <FormSheet
            open={form === "visit"}
            title={t("health.appointments")}
            tz={tz}
            onClose={close}
            fields={[
              { id: "doctor", label: t("health.doctor") },
              { id: "date", kind: "date", label: t("field.date"), initial: today },
              { id: "time", kind: "time", label: t("field.time"), placeholder: "11:00" },
              { id: "place", label: t("field.place"), optional: true },
              { id: "reason", label: t("health.reason"), optional: true },
            ]}
            check={(v): Record<string, string> => (clock.safeParse(v.time).success ? {} : { time: "form.time" })}
            onSubmit={(v) =>
              save(() =>
                client.add("medical_appointments", {
                  ...base,
                  doctor: v.doctor!,
                  place: v.place || null,
                  reason: v.reason || null,
                  starts_at: zonedToUtc(`${v.date}T${v.time}`, tz).toISOString(),
                }),
              )
            }
          />
          <FormSheet
            open={form === "record"}
            title={t("health.add_record")}
            tz={tz}
            onClose={close}
            fields={[
              { id: "kind", kind: "select", label: t("field.category"), initial: "vaccination", options: kinds.map((k) => ({ id: k, label: t(`health.${k}`) })) },
              { id: "title", label: t("field.title") },
              { id: "provider", label: t("field.place"), optional: true },
              { id: "on", kind: "date", label: t("field.date"), initial: today },
              { id: "next", kind: "date", optional: true, label: t("health.next_on") },
              { id: "details", kind: "long", optional: true, label: t("field.notes") },
            ]}
            onSubmit={(v) =>
              save(() =>
                client.add("health_records", {
                  ...base,
                  kind: v.kind as "history",
                  title: v.title!,
                  provider: v.provider || null,
                  recorded_on: v.on!,
                  next_due_on: v.next || null,
                  details: v.details || null,
                }),
              )
            }
          />
          <FormSheet
            open={form === "growth"}
            title={t("health.add_growth")}
            tz={tz}
            onClose={close}
            fields={[
              { id: "on", kind: "date", label: t("field.date"), initial: today },
              { id: "h", kind: "money", optional: true, label: t("health.height") },
              { id: "w", kind: "money", optional: true, label: t("health.weight") },
            ]}
            check={(v): Record<string, string> => {
              const h = Number(v.h),
                w = Number(v.w);
              return !v.h && !v.w ? { h: "form.required" } : v.h && !(h >= 30 && h <= 250) ? { h: "form.number" } : v.w && !(w >= 1 && w <= 300) ? { w: "form.number" } : {};
            }}
            onSubmit={(v) =>
              save(() =>
                client.add("growth_measurements", {
                  ...base,
                  measured_on: v.on!,
                  height_mm: v.h ? Math.round(Number(v.h) * 10) : null,
                  weight_g: v.w ? Math.round(Number(v.w) * 1000) : null,
                }),
              )
            }
          />
          <FormSheet
            open={form === "med"}
            title={t("health.add_med")}
            tz={tz}
            onClose={close}
            body={<Switcher label={t("health.confirm_med")} on={sure} onChange={setSure} />}
            fields={[
              { id: "name", label: t("field.name") },
              { id: "how", kind: "long", optional: true, label: t("health.instructions") },
              { id: "times", label: t("health.times"), placeholder: "08:00, 20:00" },
              { id: "from", kind: "date", label: t("field.date"), initial: today },
              { id: "to", kind: "date", optional: true, label: t("health.ends") },
            ]}
            check={(v): Record<string, string> =>
              !split(v.times).length || split(v.times).some((x) => !clock.safeParse(x).success) ? { times: "form.time" } : !sure ? { name: "health.confirm_med" } : {}
            }
            onSubmit={(v) =>
              save(() =>
                client.add("medication_reminders", {
                  ...base,
                  name: v.name!,
                  instructions: v.how || null,
                  times: split(v.times),
                  starts_on: v.from!,
                  ends_on: v.to || null,
                  confirmed_by_guardian: true,
                }),
              )
            }
          />
        </>
      )}
    </Load>
  );
}
