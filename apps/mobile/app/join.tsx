import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { act, client, refresh, useApp, useData, useProfile, useT } from "@/lib/core";
import { readStore, writeStore } from "@/lib/store";
import { Button, Card, Field, Load, Screen, Txt } from "@/ui";
export default function Join() {
  const t = useT(),
    r = useRouter(),
    q = useLocalSearchParams<{ token?: string }>().token,
    uid = useApp((s) => s.userId),
    name = useProfile().data?.display_name,
    [typed, setTyped] = useState(""),
    [as, setAs] = useState<string>();
  const saved = useData(["invite-token", q], async () => {
      if (q) await writeStore("invite", q);
      return q ?? (await readStore<string>("invite")) ?? "";
    }),
    token = saved.data || (typed.length > 40 ? typed.trim().replace(/^.*token=/, "") : ""),
    p = useData(["invite", token], async () => (await client.previewInvite(token)) ?? { family_name: "", role: "", status: "invalid" }, { enabled: !!token });
  if (!token)
    return (
      <Screen title={t("fam.join")}>
        <Field label={t("fam.invite_code")} value={typed} onChange={setTyped} />
      </Screen>
    );
  return (
    <Screen title={t("fam.join")}>
      <Load q={p} n={1}>
        {(i) =>
          i.status !== "valid" ? (
            <Card tone="danger">
              <Txt tone="danger">{t(`error.invitation_${i.status}`)}</Txt>
            </Card>
          ) : (
            <>
              <Txt v="display">{t("fam.join_title", { name: i.family_name })}</Txt>
              <Txt tone="muted">{t("fam.join_as", { role: t(`role.${i.role}`) })}</Txt>
              {uid ? (
                <>
                  <Field label={t("field.your_name")} value={as ?? name ?? ""} onChange={setAs} />
                  <Button
                    label={t("fam.join")}
                    onPress={() =>
                      act(async () => {
                        const f = await client.acceptInvite(token, (as ?? name ?? "").trim() || "–");
                        await client.saveProfile({ onboarded_at: new Date().toISOString() });
                        await writeStore("invite", "");
                        useApp.getState().set({ familyId: f });
                        await refresh("families", "profile");
                        r.replace("/home");
                      })
                    }
                  />
                </>
              ) : (
                <>
                  <Button label={t("auth.sign_up")} onPress={() => r.push("/sign?mode=up")} />
                  <Button kind="soft" label={t("auth.have_account")} onPress={() => r.push("/sign")} />
                </>
              )}
            </>
          )
        }
      </Load>
    </Screen>
  );
}
