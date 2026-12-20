import { useRouter } from "expo-router";
import { Phone } from "lucide-react-native";
import { act, client, db, enqueue, memberName, useData, useFamily, useT } from "@/lib/core";
import { call, uuid } from "@/lib/device";
import { Avatar, Button, Item, List, Load, Screen, Section, Tag, Txt, useTheme } from "@/ui";
import { View } from "react-native";
export default function Talk() {
  const t = useT(),
    { c } = useTheme(),
    r = useRouter(),
    f = useFamily(),
    q = useData(["conversations", f.family.id], () => client.conversations(f.family.id)),
    contacts = useData(["contacts", f.family.id], () => client.rows("emergency_contacts", { family_id: f.family.id }, { order: "priority" })),
    adults = f.members.filter((m) => (f.grants.length ? f.grants.some((g) => g.member_id === m.id && g.scope === "messages") : m.role !== "child"));
  const open = (m: string) =>
      act(async () => {
        r.push(`/messages/${await client.startConversation(f.family.id, [m])}`);
      }, ["conversations"]),
    quick = (code: string) =>
      act(
        async () => {
          const { data } = await db.auth.getSession();
          if (!data.session || !q.data?.length) throw new Error("not_allowed");
          for (const c of q.data) {
            const id = uuid();
            enqueue({ id, kind: "message", payload: { id, conversation_id: c.id, family_id: f.family.id, sender_id: f.me.id, kind: "quick", body: code } });
          }
        },
        ["conversations"],
        "kid.sent",
      );
  return (
    <Screen back={false} title={t("kid.family")} onRefresh={() => q.refetch()}>
      <Section title={t("kid.talk")}>
        <Load q={q}>
          {(rows) => (
            <>
              <List
                data={adults.filter((m) => m.id !== f.me.id)}
                empty={t("msg.empty")}
                render={(m, z) => {
                  const dm = rows.find((x) => x.kind === "direct" && x.member_ids.includes(m.id));
                  return (
                    <Item
                      key={m.id}
                      last={z}
                      left={<Avatar name={m.display_name} color="sky" />}
                      title={m.display_name}
                      detail={m.relationship}
                      right={Number(dm?.unread ?? 0) ? <Tag tone="danger" label={String(dm!.unread)} /> : undefined}
                      onPress={() => (dm ? r.push(`/messages/${dm.id}`) : void open(m.id))}
                    />
                  );
                }}
              />
              {rows.filter((x) => x.kind === "group").length ? (
                <List
                  data={rows.filter((x) => x.kind === "group")}
                  render={(x, z) => (
                    <Item
                      key={x.id}
                      last={z}
                      left={<Avatar name={x.title ?? "?"} color="sage" />}
                      title={x.title ?? memberName(f, x.last_sender)}
                      onPress={() => r.push(`/messages/${x.id}`)}
                    />
                  )}
                />
              ) : null}
              {rows.length ? (
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <Button style={{ flex: 1 }} kind="soft" label={t("quick.pickup")} onPress={() => quick("pickup")} />
                  <Button style={{ flex: 1 }} kind="soft" label={t("quick.call")} onPress={() => quick("call")} />
                </View>
              ) : null}
            </>
          )}
        </Load>
      </Section>
      <Section title={t("kid.contacts")}>
        <Load q={contacts} n={1}>
          {(rows) => (
            <List
              data={rows}
              empty={t("kid.no_contacts")}
              render={(x, z) => <Item key={x.id} last={z} title={x.name} detail={x.relationship} left={<Phone size={22} color={c.brand} />} onPress={() => void call(x.phone)} />}
            />
          )}
        </Load>
      </Section>
      <Txt v="caption" tone="muted">
        {t("kid.note")}
      </Txt>
    </Screen>
  );
}
