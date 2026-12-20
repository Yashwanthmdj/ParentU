import { formatDate, formatTime, localIn, todayIn } from "@parentos/core";
import { useRouter } from "expo-router";
import { BellOff, MessageCirclePlus } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import { act, client, memberName, useApp, useData, useFamily, useKids, useT } from "@/lib/core";
import { Avatar, Button, Card, Empty, Field, IconButton, Item, Load, Screen, Sheet, Tag, Tick, Txt, useTheme } from "@/ui";
export default function Messages() {
  const t = useT(),
    r = useRouter(),
    f = useFamily(),
    kids = useKids(),
    { c } = useTheme(),
    l = useApp((s) => s.locale),
    tz = f.family.timezone,
    q = useData(["conversations", f.family.id], () => client.conversations(f.family.id), { every: 60_000 }),
    [make, setMake] = useState(false),
    [who, setWho] = useState<string[]>([]),
    [name, setName] = useState(""),
    others = f.members.filter((m) => m.id !== f.me.id);
  const start = (
    <Button
      icon={MessageCirclePlus}
      label={t("msg.new")}
      onPress={() => {
        setWho([]);
        setName("");
        setMake(true);
      }}
    />
  );
  return (
    <Screen
      back={false}
      title={t("nav.messages")}
      onRefresh={() => q.refetch()}
      right={
        <IconButton
          icon={MessageCirclePlus}
          tone="brand"
          label={t("msg.new")}
          onPress={() => {
            setWho([]);
            setName("");
            setMake(true);
          }}
        />
      }
    >
      <Load q={q}>
        {(list) =>
          list.length ? (
            <Card style={{ paddingVertical: 4 }}>
              {list.map((x, i) => {
                const o = f.members.find((m) => m.id === x.member_ids.find((y) => y !== f.me.id)),
                  nm = x.title ?? o?.display_name ?? "–",
                  day = localIn(tz, new Date(x.last_message_at)).slice(0, 10),
                  last =
                    x.last_kind === "quick"
                      ? t(`quick.${x.last_body}`)
                      : x.last_kind === "voice"
                        ? t("msg.voice")
                        : x.last_kind === "photo"
                          ? t("msg.photo")
                          : x.last_kind
                            ? (x.last_body ?? t("msg.deleted"))
                            : "";
                return (
                  <Item
                    key={x.id}
                    last={i === list.length - 1}
                    left={<Avatar name={nm} color={x.kind === "group" ? "sage" : (kids.find((k) => k.id === o?.child_id)?.avatar_color ?? "sky")} />}
                    title={nm}
                    detail={last ? `${x.kind === "group" || x.last_sender === f.me.id ? `${memberName(f, x.last_sender)}: ` : ""}${last}` : null}
                    onPress={() => r.push(`/messages/${x.id}`)}
                    right={
                      <View style={{ alignItems: "flex-end", gap: 2 }}>
                        <Txt v="caption" tone="muted">
                          {day === todayIn(tz) ? formatTime(new Date(x.last_message_at), tz, l) : formatDate(day, l, { day: "numeric", month: "short" })}
                        </Txt>
                        {Number(x.unread) ? (
                          <Tag tone="danger" label={String(x.unread)} />
                        ) : x.muted_until && Date.parse(x.muted_until) > Date.now() ? (
                          <BellOff size={16} color={c.muted} />
                        ) : null}
                      </View>
                    }
                  />
                );
              })}
            </Card>
          ) : (
            <Empty icon={MessageCirclePlus} text={t("msg.empty")} action={start} />
          )
        }
      </Load>
      <Sheet open={make} title={t("msg.new")} onClose={() => setMake(false)}>
        <Card style={{ paddingVertical: 4 }}>
          {others.map((m, i) => {
            const on = who.includes(m.id);
            return (
              <Item
                key={m.id}
                last={i === others.length - 1}
                left={<Avatar name={m.display_name} color={kids.find((k) => k.id === m.child_id)?.avatar_color ?? "sky"} size={40} />}
                title={m.display_name}
                detail={m.relationship ?? t(`role.${m.role}`)}
                right={<Tick on={on} label={m.display_name} onPress={() => setWho(on ? who.filter((x) => x !== m.id) : [...who, m.id])} />}
              />
            );
          })}
        </Card>
        {others.length ? null : <Txt tone="muted">{t("fam.invite_body")}</Txt>}
        {who.length > 1 ? <Field label={t("msg.group_name")} value={name} onChange={setName} /> : null}
        <Button
          label={t("act.next")}
          disabled={!who.length || (who.length > 1 && !name.trim())}
          onPress={() =>
            act(async () => {
              const id = await client.startConversation(f.family.id, who, who.length > 1 ? name.trim() : undefined);
              setMake(false);
              r.push(`/messages/${id}`);
            }, ["conversations"])
          }
        />
      </Sheet>
    </Screen>
  );
}
