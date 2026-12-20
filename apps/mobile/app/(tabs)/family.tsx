import { ageOn, formatDate, todayIn } from "@parentos/core";
import { useLocalSearchParams, useRouter } from "expo-router";
import { UserPlus } from "lucide-react-native";
import { useEffect, useState } from "react";
import { act, client, useApp, useData, useFamily, useKids, useT } from "@/lib/core";
import { Avatar, Button, Card, Confirm, FormSheet, Item, List, Load, Screen, Section, Tag } from "@/ui";
const colours = ["sage", "apricot", "sky", "plum", "clay", "moss"];
export default function FamilyScreen() {
  const t = useT(),
    r = useRouter(),
    f = useFamily(),
    kids = useKids(),
    l = useApp((s) => s.locale),
    q = useLocalSearchParams<{ add?: string }>(),
    core = ["owner", "parent", "guardian"].includes(f.me.role),
    inv = useData(["invites", f.family.id], () => client.invitations(f.family.id), { enabled: core }),
    [add, setAdd] = useState(false),
    [out, setOut] = useState<string | null>(null),
    archived = f.children.filter((c) => c.archived_at);
  useEffect(() => {
    if (q.add) setAdd(true);
  }, [q.add]);
  return (
    <Screen back={false} title={f.family.name}>
      <Section title={t("home.children")} action={core ? { label: t("child.add"), onPress: () => setAdd(true) } : undefined}>
        <List
          data={kids}
          empty={t("home.no_children")}
          render={(k, last) => (
            <Item
              key={k.id}
              last={last}
              left={<Avatar name={k.name} color={k.avatar_color} />}
              title={k.name}
              detail={k.date_of_birth ? t("child.age", { count: ageOn(k.date_of_birth, todayIn(f.family.timezone)) }) : null}
              onPress={() => r.push(`/child/${k.id}`)}
            />
          )}
        />
        {archived.length ? (
          <Card style={{ paddingVertical: 4 }}>
            {archived.map((k, i) => (
              <Item
                key={k.id}
                last={i === archived.length - 1}
                title={k.name}
                detail={t("child.archive")}
                right={<Button small kind="plain" label={t("act.restore")} onPress={() => act(() => client.edit("children", k.id, { archived_at: null }), ["families"])} />}
              />
            ))}
          </Card>
        ) : null}
      </Section>
      <Section title={t("fam.members")}>
        <List
          data={f.members}
          render={(m, last) => (
            <Item
              key={m.id}
              last={last}
              left={<Avatar name={m.display_name} color={kids.find((k) => k.id === m.child_id)?.avatar_color ?? "sky"} />}
              title={m.display_name}
              detail={[m.relationship, t(`role.${m.role}`), m.expires_at ? t("fam.access_until", { date: formatDate(m.expires_at.slice(0, 10), l) }) : null]
                .filter(Boolean)
                .join(" · ")}
              onPress={() => r.push(`/member/${m.id}`)}
            />
          )}
        />
        {core ? <Button icon={UserPlus} label={t("fam.invite")} onPress={() => r.push("/member/invite")} /> : null}
      </Section>
      {core && inv.data?.length ? (
        <Section title={t("fam.invites")}>
          <Load q={inv}>
            {(x) => (
              <List
                data={x}
                render={(i, last) => (
                  <Item
                    key={i.id}
                    last={last}
                    title={i.relationship || t(`role.${i.role}`)}
                    detail={formatDate(i.expires_at.slice(0, 10), l)}
                    right={<Button small kind="plain" label={t("fam.revoke")} onPress={() => setOut(i.id)} />}
                  />
                )}
              />
            )}
          </Load>
        </Section>
      ) : null}
      {core ? (
        <Card style={{ paddingVertical: 4 }}>
          <Item last title={t("fam.activity")} onPress={() => r.push("/activity")} right={<Tag tone="plain" label={t(`role.${f.me.role}`)} />} />
        </Card>
      ) : null}
      <FormSheet
        open={add}
        title={t("child.add")}
        onClose={() => setAdd(false)}
        tz={f.family.timezone}
        fields={[
          { id: "name", label: t("field.name") },
          { id: "dob", kind: "date", label: t("field.dob"), optional: true },
        ]}
        onSubmit={(v) => act(() => client.createChild(f.family.id, v.name!, v.dob || null, colours[(kids.length + 1) % colours.length]!), ["families", "home"], "state.saved")}
      />
      <Confirm
        open={!!out}
        title={t("fam.revoke")}
        body={t("fam.invite_link")}
        yes={t("fam.revoke")}
        onClose={() => setOut(null)}
        onYes={async () => {
          if (await act(() => client.revokeInvite(out!), ["invites"])) setOut(null);
        }}
      />
    </Screen>
  );
}
