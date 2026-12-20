import { roles, scopes, suggestedGrants, type Level, type Role, type Scope } from "@parentos/core";
import { useState } from "react";
import { Platform, View } from "react-native";
import * as Linking from "expo-linking";
import { act, client, useCan, useFamily, useKids, useT } from "@/lib/core";
import { copy } from "@/lib/device";
import { Button, Card, Field, Screen, Section, Txt } from "@/ui";
import { Level3 } from "@/ui/permissions";
type R = Exclude<Role, "owner" | "child">;
export default function Invite() {
  const t = useT(),
    f = useFamily(),
    kids = useKids(),
    can = useCan(),
    mine = kids.filter((k) => can(k.id, "manage", true)),
    [role, setRole] = useState<R>("grandparent"),
    [rel, setRel] = useState(""),
    [until, setUntil] = useState(""),
    [link, setLink] = useState<string | null>(null),
    [err, setErr] = useState("");
  const base = (r: R) =>
    Object.fromEntries(mine.map((k) => [k.id, Object.fromEntries(suggestedGrants[r].map((g) => [g.scope, g.level]))])) as Record<string, Partial<Record<Scope, Level>>>;
  const [g, setG] = useState(() => base("grandparent"));
  const temporary = role === "caregiver";
  if (link)
    return (
      <Screen title={t("fam.invite")}>
        <Card tone="accent" style={{ gap: 12 }}>
          <Txt tone="onAccent">{t("fam.invite_link")}</Txt>
          <Txt selectable bold tone="onAccent">
            {link}
          </Txt>
        </Card>
        <Button label={t(Platform.OS === "web" ? "fam.copy" : "act.share")} onPress={() => act(() => copy(link), [], Platform.OS === "web" ? "act.copied" : undefined)} />
      </Screen>
    );
  return (
    <Screen title={t("fam.invite")}>
      <Txt tone="muted">{t("fam.invite_body")}</Txt>
      <Field
        kind="select"
        label={t("field.role")}
        value={role}
        onChange={(x) => {
          setRole(x as R);
          setG(base(x as R));
        }}
        options={roles.filter((r) => r !== "owner" && r !== "child").map((r) => ({ id: r, label: t(`role.${r}`) }))}
      />
      <Field label={t("fam.relationship")} optional value={rel} onChange={setRel} />
      <Field
        kind="date"
        tz={f.family.timezone}
        label={t("fam.until")}
        optional={!temporary}
        value={until}
        onChange={(v) => {
          setUntil(v);
          setErr("");
        }}
        error={err}
      />
      {mine.map((k) => (
        <Section key={k.id} title={k.name}>
          <Card style={{ paddingVertical: 4 }}>
            {scopes
              .filter((s) => s !== "manage")
              .map((s, i, a) => (
                <Level3
                  key={s}
                  last={i === a.length - 1}
                  label={t(`scope.${s}`)}
                  value={g[k.id]?.[s] ?? null}
                  onChange={(v) =>
                    setG((o) => {
                      const n = { ...o[k.id] };
                      if (v) n[s] = v;
                      else delete n[s];
                      return { ...o, [k.id]: n };
                    })
                  }
                />
              ))}
          </Card>
        </Section>
      ))}
      <View>
        <Button
          label={t("act.next")}
          onPress={() => {
            if (temporary && !until) return setErr("error.expiry_required");
            return act(async () => {
              const r = await client.invite({
                family: f.family.id,
                role,
                relationship: rel.trim() || t(`role.${role}`),
                until: until ? `${until}T23:59:00Z` : null,
                grants: Object.entries(g).flatMap(([child_id, m]) => Object.entries(m).map(([scope, level]) => ({ child_id, scope, level }))),
              });
              const site = process.env.EXPO_PUBLIC_SITE_URL;
              setLink(site ? `${site}/join?token=${r.token}` : Linking.createURL("/join", { queryParams: { token: r.token } }));
            }, ["invites"]);
          }}
        />
      </View>
    </Screen>
  );
}
