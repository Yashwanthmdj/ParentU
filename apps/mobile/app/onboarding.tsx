import { locales } from "@parentos/i18n";
import { childSchema, fieldErrors } from "@parentos/core";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { act, client, refresh, useApp, useFamilies, useProfile, useT } from "@/lib/core";
import { readStore } from "@/lib/store";
import { Button, Card, Chips, Field, Item, Screen, Tick, Txt, useTheme } from "@/ui";
const picks = ["schedule", "pending", "pickup", "messages", "documents"] as const;
export default function Onboarding() {
  const t = useT(),
    r = useRouter(),
    { c } = useTheme(),
    { locale, set } = useApp(),
    p = useProfile().data!,
    fam = useFamilies().data?.[0],
    [step, setStep] = useState(fam ? 1 : 0),
    [v, setV] = useState({ you: p?.display_name ?? "", name: "", country: "IN", child: "", dob: "" }),
    [err, setErr] = useState<Record<string, string>>({}),
    [first, setFirst] = useState<string[]>(["schedule"]);
  const up = (k: keyof typeof v) => (x: string) => {
      setV((o) => ({ ...o, [k]: x }));
      setErr({});
    },
    finish = () =>
      act(async () => {
        const order = [...first, ...["children", ...picks].filter((x) => !first.includes(x))];
        await client.saveProfile({ locale, onboarded_at: new Date().toISOString(), dashboard_layout: ["children", ...order.filter((x) => x !== "children")] });
        await refresh("profile", "families");
      });
  const dots = (
    <View accessibilityLabel={`${step + 1} / 3`} style={{ flexDirection: "row", gap: 6 }}>
      {[0, 1, 2].map((i) => (
        <View key={i} style={{ height: 6, width: i === step ? 28 : 12, borderRadius: 3, backgroundColor: i <= step ? c.brand : c.line }} />
      ))}
    </View>
  );
  if (step === 0)
    return (
      <Screen back={false}>
        {dots}
        <View style={{ gap: 8 }}>
          <Txt v="display">{t("onb.family_title")}</Txt>
          <Txt tone="muted">{t("onb.family_body")}</Txt>
        </View>
        <View style={{ gap: 8 }}>
          <Txt v="caption" bold>
            {t("onb.language")}
          </Txt>
          <Chips label={t("onb.language")} options={locales} value={locale} onChange={(l) => set({ locale: l })} />
        </View>
        <Field label={t("field.your_name")} value={v.you} onChange={up("you")} error={err.you} />
        <Field label={t("onb.family_name")} value={v.name} onChange={up("name")} error={err.name} />
        <Field
          kind="select"
          label={t("onb.country")}
          options={[
            { id: "IN", label: "India" },
            { id: "US", label: "United States" },
          ]}
          value={v.country}
          onChange={up("country")}
        />
        <Button
          label={t("act.next")}
          onPress={async () => {
            const e = Object.fromEntries((["you", "name"] as const).filter((k) => !v[k].trim()).map((k) => [k, "form.required"]));
            if (Object.keys(e).length) return setErr(e);
            if (await act(() => client.createFamily(v.name, v.country as "IN", v.you, Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata"), ["profile"])) setStep(1);
          }}
        />
        <Button
          kind="plain"
          label={t("onb.join")}
          onPress={async () => {
            await readStore("invite");
            r.push("/join");
          }}
        />
      </Screen>
    );
  if (step === 1)
    return (
      <Screen back={false}>
        {dots}
        <View style={{ gap: 8 }}>
          <Txt v="display">{t("onb.child_title")}</Txt>
          <Txt tone="muted">{t("onb.child_body")}</Txt>
        </View>
        <Field label={t("field.name")} value={v.child} onChange={up("child")} error={err.name} />
        <Field kind="date" optional label={t("field.dob")} value={v.dob} onChange={up("dob")} />
        <Button
          label={t("act.next")}
          onPress={async () => {
            const s = childSchema.safeParse({ name: v.child, date_of_birth: v.dob });
            if (!s.success) return setErr(fieldErrors(s));
            if (
              await act(async () => {
                const f = (await client.families())[0]!;
                await client.createChild(f.family.id, v.child, v.dob || null, "apricot");
              })
            )
              setStep(2);
          }}
        />
        <Button kind="plain" label={t("act.skip")} onPress={() => setStep(2)} />
      </Screen>
    );
  return (
    <Screen back={false}>
      {dots}
      <View style={{ gap: 8 }}>
        <Txt v="display">{t("onb.features_title")}</Txt>
        <Txt tone="muted">{t("onb.features_body")}</Txt>
      </View>
      <Card style={{ paddingVertical: 4 }}>
        {picks.map((k, i) => {
          const on = first.includes(k),
            flip = () => setFirst((o) => (on ? o.filter((x) => x !== k) : [...o, k]));
          return <Item key={k} last={i === picks.length - 1} title={t(`home.${k}`)} right={<Tick on={on} label={t(`home.${k}`)} onPress={flip} />} />;
        })}
      </Card>
      <Button label={t("act.done")} onPress={finish} />
    </Screen>
  );
}
