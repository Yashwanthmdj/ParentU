import type { Answer } from "@parentos/api-client";
import { useRouter } from "expo-router";
import { SendHorizontal, Sparkles } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import { act, client, useApp, useData, useFamily, useKids, useProfile, useT } from "@/lib/core";
import { Button, Card, Chips, Empty, Field, IconButton, Item, Load, Screen, Txt } from "@/ui";
/** Questions are answered from records the person may already read. The history is theirs and can be erased. */
export default function Assistant() {
  const t = useT(),
    r = useRouter(),
    f = useFamily(),
    kids = useKids(),
    uid = useProfile().data!.user_id,
    l = useApp((s) => s.locale),
    [who, setWho] = useState("all"),
    [text, setText] = useState("");
  const q = useData(["assistant", f.family.id], async () => {
    const c = (await client.rows("ai_conversations", { family_id: f.family.id, user_id: uid }, { order: "created_at", desc: true, limit: 1 }))[0];
    return { id: c?.id, rows: c ? await client.rows("ai_messages", { conversation_id: c.id }, { order: "created_at", limit: 60 }) : [] };
  });
  const ask = (s: string) =>
    act(async () => {
      const a = await client.answer(s, f, who === "all" ? null : who, l);
      let id = q.data?.id;
      if (!id) id = (await client.add("ai_conversations", { family_id: f.family.id, user_id: uid, title: s.slice(0, 80) }))[0]!.id;
      const now = Date.now();
      await client.add("ai_messages", [
        { conversation_id: id, role: "user", body: s, created_at: new Date(now).toISOString() },
        { conversation_id: id, role: "assistant", body: JSON.stringify(a.text), sources: a.rows as never, created_at: new Date(now + 1).toISOString() },
      ]);
      setText("");
      await q.refetch();
    });
  const say = (b: string) => {
    try {
      const x = JSON.parse(b) as Answer["text"];
      return t(x.key, x.params);
    } catch {
      return b;
    }
  };
  return (
    <Screen
      title={t("ai.title")}
      right={q.data?.id ? <Button small kind="plain" label={t("ai.clear")} onPress={() => act(() => client.drop("ai_conversations", q.data!.id!), ["assistant"])} /> : undefined}
      footer={
        <View style={{ gap: 4 }}>
          <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Field label={t("ai.ask")} value={text} onChange={setText} />
            </View>
            <IconButton
              filled
              icon={SendHorizontal}
              tone="brand"
              label={t("act.send")}
              onPress={() => {
                if (text.trim()) void ask(text.trim());
              }}
            />
          </View>
          <Txt v="caption" tone="muted">
            {t("ai.local")}
          </Txt>
        </View>
      }
    >
      {kids.length > 1 ? (
        <Chips label={t("field.child")} value={who} onChange={setWho} options={[{ id: "all", label: t("cal.everyone") }, ...kids.map((k) => ({ id: k.id, label: k.name }))]} />
      ) : null}
      <Load q={q}>
        {({ rows }) =>
          rows.length ? (
            <View style={{ gap: 12 }}>
              {rows.map((m) => {
                const src = m.sources as unknown as Answer["rows"];
                return m.role === "user" ? (
                  <View key={m.id} style={{ alignItems: "flex-end" }}>
                    <Card tone="accent" style={{ maxWidth: "88%" }}>
                      <Txt tone="onAccent">{m.body}</Txt>
                    </Card>
                  </View>
                ) : (
                  <Card key={m.id} style={{ gap: 4 }}>
                    <Txt bold>{say(m.body)}</Txt>
                    {src.length ? (
                      <>
                        <Txt v="caption" tone="muted">
                          {t("ai.sources")}
                        </Txt>
                        {src.map((s, i) => (
                          <Item key={i} last={i === src.length - 1} title={s.title} detail={s.detail} onPress={() => r.push(s.link as "/")} />
                        ))}
                      </>
                    ) : null}
                  </Card>
                );
              })}
            </View>
          ) : (
            <Empty
              icon={Sparkles}
              text={t("ai.empty")}
              action={
                <View style={{ gap: 8 }}>
                  {["ai.ex_exam", "ai.ex_bag", "ai.ex_spend", "ai.ex_pickup"].map((k) => (
                    <Button key={k} small kind="soft" label={t(k)} onPress={() => ask(t(k))} />
                  ))}
                </View>
              }
            />
          )
        }
      </Load>
    </Screen>
  );
}
