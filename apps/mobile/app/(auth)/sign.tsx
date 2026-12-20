import { errorKey, fieldErrors, signInSchema, signUpSchema } from "@parentos/core";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { act, db, useData, useT } from "@/lib/core";
import { Button, Card, Field, Screen, Txt } from "@/ui";
export default function Sign() {
  const t = useT(),
    r = useRouter(),
    up = useLocalSearchParams<{ mode?: string }>().mode === "up",
    [v, setV] = useState({ name: "", email: "", password: "" }),
    [err, setErr] = useState<Record<string, string>>({}),
    [note, setNote] = useState("");
  const set = (k: keyof typeof v) => (x: string) => {
    setV((p) => ({ ...p, [k]: x }));
    setErr({});
  };
  const go = async () => {
    const p = (up ? signUpSchema : signInSchema).safeParse(v);
    if (!p.success) return setErr(fieldErrors(p));
    setNote("");
    const { data, error } = up
      ? await db.auth.signUp({ email: v.email.trim(), password: v.password, options: { data: { display_name: v.name.trim() } } })
      : await db.auth.signInWithPassword({ email: v.email.trim(), password: v.password });
    if (error) setErr({ password: errorKey(error) });
    else if (!data.session) setNote("auth.check_email"); // the gate moves on once the session exists
  };
  const providers = useData(["providers"], async () => {
    const x = await fetch(`${process.env.EXPO_PUBLIC_SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY! } });
    return ((await x.json()) as { external: Record<string, boolean> }).external;
  });
  return (
    <Screen title={t(up ? "auth.sign_up" : "auth.sign_in")}>
      {up ? <Field label={t("field.your_name")} value={v.name} onChange={set("name")} error={err.name} /> : null}
      <Field label={t("field.email")} kind="email" value={v.email} onChange={set("email")} error={err.email} />
      <Field label={t("field.password")} secure value={v.password} onChange={set("password")} error={err.password} />
      {note ? (
        <Card tone="accent">
          <Txt tone="onAccent">{t(note)}</Txt>
        </Card>
      ) : null}
      <Button label={t(up ? "auth.sign_up" : "auth.sign_in")} onPress={go} />
      {(["google", "apple"] as const)
        .filter((p) => providers.data?.[p])
        .map((p) => (
          <Button
            key={p}
            kind="soft"
            label={p === "google" ? "Google" : "Apple"}
            onPress={() =>
              act(async () => {
                const { error } = await db.auth.signInWithOAuth({ provider: p });
                if (error) throw error;
              })
            }
          />
        ))}
      {up ? null : <Button kind="plain" label={t("auth.forgot")} onPress={() => r.push("/forgot")} />}
      {providers.data && !providers.data.google && !providers.data.apple ? (
        <Txt v="caption" tone="muted">
          {t("auth.providers_off")}
        </Txt>
      ) : null}
    </Screen>
  );
}
