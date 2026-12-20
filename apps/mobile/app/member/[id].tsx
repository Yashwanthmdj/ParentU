import { formatDate, scopes } from "@parentos/core";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { act, client, useApp, useCan, useFamily, useKids, useT } from "@/lib/core";
import { Avatar, Button, Card, Confirm, Item, Screen, Section, Txt } from "@/ui";
import { Level3 } from "@/ui/permissions";
export default function Member() {
  const { id } = useLocalSearchParams<{ id: string }>(),
    t = useT(),
    r = useRouter(),
    f = useFamily(),
    kids = useKids(),
    can = useCan(),
    l = useApp((s) => s.locale),
    m = f.members.find((x) => x.id === id),
    [ask, setAsk] = useState<"remove" | "owner" | null>(null),
    core = ["owner", "parent", "guardian"].includes(f.me.role);
  if (!m)
    return (
      <Screen title={t("fam.members")}>
        <Txt tone="muted">{t("err.not_found")}</Txt>
      </Screen>
    );
  const self = m.id === f.me.id;
  return (
    <Screen title={m.display_name}>
      <View style={{ flexDirection: "row", gap: 14, alignItems: "center" }}>
        <Avatar name={m.display_name} color={kids.find((k) => k.id === m.child_id)?.avatar_color ?? "sky"} size={64} />
        <View style={{ flex: 1 }}>
          <Txt v="title">{m.relationship ?? t(`role.${m.role}`)}</Txt>
          <Txt tone="muted">{t(`role.${m.role}`)}</Txt>
          {m.expires_at ? (
            <Txt v="caption" tone="warning">
              {t("fam.access_until", { date: formatDate(m.expires_at.slice(0, 10), l) })}
            </Txt>
          ) : null}
        </View>
      </View>
      {m.role === "child" ? (
        <Card style={{ paddingVertical: 4 }}>
          <Item last title={t("child.permissions")} onPress={() => r.push(`/child/${m.child_id}?tab=permissions`)} />
        </Card>
      ) : (
        kids.map((k) => {
          const manage = can(k.id, "manage", true);
          return (
            <Section key={k.id} title={k.name}>
              <Card style={{ paddingVertical: 4 }}>
                {scopes.map((s, i) => (
                  <Level3
                    key={s}
                    last={i === scopes.length - 1}
                    label={t(`scope.${s}`)}
                    value={f.grants.find((g) => g.member_id === m.id && g.child_id === k.id && g.scope === s)?.level ?? null}
                    onChange={manage ? (v) => void act(() => client.setGrant(m.id, k.id, s, v), ["families"], "state.saved") : undefined}
                  />
                ))}
              </Card>
            </Section>
          );
        })
      )}
      {f.me.role === "owner" && !self && ["parent", "guardian"].includes(m.role) ? <Button kind="soft" label={t("fam.transfer")} onPress={() => setAsk("owner")} /> : null}
      {!self && core && m.role !== "owner" ? <Button kind="danger" label={t("act.remove")} onPress={() => setAsk("remove")} /> : null}
      <Confirm
        open={!!ask}
        title={t(ask === "owner" ? "fam.transfer" : "act.remove")}
        body={ask === "owner" ? m.display_name : t("fam.remove_body", { name: m.display_name })}
        yes={t("act.confirm")}
        onClose={() => setAsk(null)}
        onYes={async () => {
          if (await act(() => (ask === "owner" ? client.transferOwnership(f.family.id, m.id) : client.removeMember(m.id)), ["families", "conversations"])) {
            setAsk(null);
            if (ask === "remove") r.replace("/family");
          }
        }}
      />
    </Screen>
  );
}
