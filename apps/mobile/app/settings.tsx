import { clock, formatDate } from "@parentos/core";
import { locales } from "@parentos/i18n";
import Constants from "expo-constants";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Linking, Platform, View } from "react-native";
import { act, client, db, useApp, useData, useFamily, useProfile, useT } from "@/lib/core";
import { enablePush, saveText } from "@/lib/device";
import { hasLock, setLock } from "@/lib/lock";
import { stopUpdates } from "@/lib/location";
import { Button, Card, Field, FormSheet, Item, List, Load, Screen, Section, Sheet, Switcher, Txt } from "@/ui";
const device = (u: string | null) => {
  const s = u ?? "";
  return /iPhone|iPad/.test(s)
    ? "iPhone / iPad"
    : /Android|okhttp/i.test(s)
      ? "Android"
      : /Macintosh/.test(s)
        ? "Mac"
        : /Windows/.test(s)
          ? "Windows"
          : /Linux/.test(s)
            ? "Linux"
            : s.split("/")[0] || "–";
};
export default function Settings() {
  const go = useLocalSearchParams<{ go?: string }>().go,
    t = useT(),
    f = useFamily(),
    p = useProfile().data!,
    l = useApp((s) => s.locale),
    say = useApp((s) => s.say),
    [sheet, setSheet] = useState<"quiet" | "pin" | "support" | "delete" | "name" | null>(null),
    [pw, setPw] = useState(""),
    [locked, setLocked] = useState(false),
    adult = f.me.role !== "child",
    site = process.env.EXPO_PUBLIC_SITE_URL;
  const sessions = useData(["sessions"], () => client.sessions()),
    consents = useData(["consents"], () => client.consents()),
    tickets = useData(["tickets"], () => client.rows("support_tickets", {}, { order: "created_at", desc: true, limit: 10 })),
    gone = useData(["deletion"], () => client.deletionPreview(), { enabled: sheet === "delete" });
  useEffect(() => {
    if (go === "support") setSheet("support");
    void hasLock().then(setLocked);
  }, [go]);
  const save = (x: Parameters<typeof client.saveProfile>[0]) => act(() => client.saveProfile(x), ["profile"]),
    ai = consents.data?.some((c) => c.purpose === "ai_processing") ?? false;
  return (
    <Screen title={t("nav.settings")}>
      <Section title={t("set.account")}>
        <Card style={{ paddingVertical: 4 }}>
          <Item title={p.display_name} detail={t("field.your_name")} onPress={() => setSheet("name")} />
          <View style={{ paddingVertical: 12, gap: 16 }}>
            <Field
              kind="select"
              label={t("set.language")}
              value={l}
              options={locales}
              onChange={(v) => {
                useApp.getState().set({ locale: v as "en" });
                void save({ locale: v as "en" });
              }}
            />
            <Field
              kind="select"
              label={t("set.theme")}
              value={p.theme}
              options={["system", "light", "dark"].map((x) => ({ id: x, label: t(`set.theme_${x}`) }))}
              onChange={(v) => void save({ theme: v as "system" })}
            />
          </View>
        </Card>
      </Section>
      <Section title={t("nav.notifications")}>
        <Card style={{ paddingVertical: 4 }}>
          <Item
            title={t("set.notifications")}
            right={
              <Button
                small
                kind="soft"
                label={t("set.on")}
                onPress={async () => {
                  if (await enablePush().catch(() => false)) say(t("state.saved"));
                  else say(t("set.push_off"), true);
                }}
              />
            }
          />
          <Item
            last
            title={t("set.quiet")}
            detail={p.quiet_start && p.quiet_end ? `${p.quiet_start.slice(0, 5)} – ${p.quiet_end.slice(0, 5)} · ${t("set.quiet_body")}` : t("set.quiet_body")}
            onPress={() => setSheet("quiet")}
          />
        </Card>
      </Section>
      <Section title={t("set.lock")}>
        <Card style={{ paddingVertical: 4 }}>
          {Platform.OS === "web" ? (
            <Item last title={t("set.lock")} detail={t("set.not_web")} />
          ) : (
            <Switcher
              label={t("set.lock")}
              body={t("set.lock_body")}
              on={locked}
              onChange={async (v) => {
                if (v) setSheet("pin");
                else {
                  await setLock(null);
                  setLocked(false);
                }
              }}
            />
          )}
        </Card>
      </Section>
      <Section title={t("set.privacy")}>
        <Card style={{ paddingVertical: 4 }}>
          {adult ? (
            <Switcher label={t("set.consent_ai")} body={t("set.consent_ai_body")} on={ai} onChange={(v) => act(() => client.setConsent("ai_processing", v), ["consents"])} />
          ) : null}
          <Item
            title={t("set.export")}
            onPress={() =>
              void act(
                async () => {
                  saveText("parentos-export.json", JSON.stringify(await client.exportData(f.family.id), null, 2), "application/json");
                },
                [],
                "set.export_ready",
              )
            }
          />
          {site ? <Item title={t("set.policy")} onPress={() => void Linking.openURL(`${site}/privacy`)} /> : null}
          <Item
            last
            title={t("set.delete")}
            detail={t("set.delete_body")}
            onPress={() => {
              setPw("");
              setSheet("delete");
            }}
          />
        </Card>
      </Section>
      <Section title={t("set.devices")}>
        <Load q={sessions} n={1}>
          {(rows) => (
            <List
              data={rows}
              render={(s, z) => (
                <Item
                  key={s.id}
                  last={z}
                  title={device(s.user_agent)}
                  detail={s.is_current ? t("set.this_device") : formatDate((s.refreshed_at ?? s.created_at).slice(0, 10), l)}
                  right={s.is_current ? undefined : <Button small kind="plain" label={t("act.remove")} onPress={() => act(() => client.revokeSession(s.id), ["sessions"])} />}
                />
              )}
            />
          )}
        </Load>
      </Section>
      <Section title={t("set.support")}>
        <Load q={tickets} n={1}>
          {(rows) => (rows.length ? <List data={rows} render={(x, z) => <Item key={x.id} last={z} title={x.subject} detail={x.reply ?? t("set.waiting")} />} /> : null)}
        </Load>
        <Button kind="soft" label={t("set.support")} onPress={() => setSheet("support")} />
      </Section>
      <Button
        kind="soft"
        label={t("auth.sign_out")}
        onPress={async () => {
          await stopUpdates();
          await db.auth.signOut({ scope: "local" });
        }}
      />
      <Button
        kind="plain"
        label={t("set.sign_out_all")}
        onPress={async () => {
          await stopUpdates();
          await db.auth.signOut({ scope: "global" });
        }}
      />
      <Txt v="caption" tone="muted" style={{ textAlign: "center" }}>
        {t("set.version", { version: Constants.expoConfig?.version ?? "" })}
      </Txt>
      <FormSheet
        open={sheet === "name"}
        title={t("field.your_name")}
        onClose={() => setSheet(null)}
        fields={[{ id: "n", label: t("field.your_name"), initial: p.display_name }]}
        onSubmit={(v) => save({ display_name: v.n! })}
      />
      <FormSheet
        open={sheet === "quiet"}
        title={t("set.quiet")}
        body={<Txt tone="muted">{t("set.quiet_body")}</Txt>}
        onClose={() => setSheet(null)}
        fields={[
          { id: "a", kind: "time", optional: true, label: t("set.quiet_from"), placeholder: "22:00", initial: p.quiet_start?.slice(0, 5) ?? "22:00" },
          { id: "b", kind: "time", optional: true, label: t("set.quiet_to"), placeholder: "07:00", initial: p.quiet_end?.slice(0, 5) ?? "07:00" },
        ]}
        check={(v): Record<string, string> => (!v.a && !v.b ? {} : !clock.safeParse(v.a).success ? { a: "form.time" } : !clock.safeParse(v.b).success ? { b: "form.time" } : {})}
        onSubmit={(v) => save({ quiet_start: v.a || null, quiet_end: v.b || null })}
      />
      <FormSheet
        open={sheet === "pin"}
        title={t("set.lock_set")}
        onClose={() => setSheet(null)}
        fields={[{ id: "pin", label: t("set.pin"), secure: true }]}
        check={(v): Record<string, string> => (/^\d{6}$/.test(v.pin ?? "") ? {} : { pin: "set.pin_bad" })}
        onSubmit={(v) =>
          act(
            async () => {
              await setLock(v.pin!);
              setLocked(true);
            },
            [],
            "state.saved",
          )
        }
      />
      <FormSheet
        open={sheet === "support"}
        title={t("set.support")}
        submit={t("act.send")}
        onClose={() => setSheet(null)}
        fields={[
          { id: "s", label: t("set.subject") },
          { id: "b", kind: "long", label: t("set.message") },
        ]}
        onSubmit={(v) => act(() => client.add("support_tickets", { subject: v.s!, body: v.b! }), ["tickets"], "set.support_sent")}
      />
      <Sheet open={sheet === "delete"} title={t("set.delete")} onClose={() => setSheet(null)}>
        <Load q={gone} n={1}>
          {(g) =>
            g.blocked_families.length ? (
              <Card tone="warm">
                <Txt tone="onWarm">{t("set.delete_blocked", { names: g.blocked_families.join(", ") })}</Txt>
              </Card>
            ) : (
              <>
                <Txt>{t("set.delete_body")}</Txt>
                {g.families_to_delete.map((x) => (
                  <Txt key={x} bold tone="danger">
                    {x}
                  </Txt>
                ))}
                <Field secure label={t("set.delete_confirm")} value={pw} onChange={setPw} />
                <Button
                  kind="danger"
                  disabled={!pw}
                  label={t("set.delete")}
                  onPress={async () => {
                    if (await act(() => client.deleteAccount(pw))) {
                      await stopUpdates();
                      await db.auth.signOut({ scope: "local" });
                    }
                  }}
                />
              </>
            )
          }
        </Load>
      </Sheet>
    </Screen>
  );
}
