import { formatDate, todayIn } from "@parentos/core";
import { Image } from "expo-image";
import * as ImageManipulator from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams } from "expo-router";
import { Images, ImagePlus, Plus, Trash2 } from "lucide-react-native";
import { useEffect, useState } from "react";
import { View } from "react-native";
import type { Row } from "@parentos/api-client";
import { act, client, memberName, useApp, useCan, useData, useFamily, useKids, useT } from "@/lib/core";
import { fileData, uuid } from "@/lib/device";
import { Avatar, Button, Card, Chips, Empty, Field, FormSheet, IconButton, Load, radius, Screen, Tag, Txt } from "@/ui";
const kinds = ["note", "milestone", "achievement", "first_day", "birthday"] as const;
export default function Memories() {
  const p = useLocalSearchParams<{ add?: string; child?: string }>(),
    t = useT(),
    f = useFamily(),
    kids = useKids(),
    can = useCan(),
    today = todayIn(f.family.timezone),
    [who, setWho] = useState(p.child ?? "all"),
    [open, setOpen] = useState(false),
    [pic, setPic] = useState<string | null>(null),
    where = [
      ...(can(null, "memories") ? [{ id: "", label: t("field.whole_family") }] : []),
      ...kids.filter((k) => can(k.id, "memories", true)).map((k) => ({ id: k.id, label: k.name })),
    ];
  useEffect(() => {
    if (p.add) setOpen(true);
  }, [p.add]);
  const q = useData(["memories", f.family.id], async () => {
      const [m, c] = await Promise.all([
        client.rows("memories", { family_id: f.family.id }, { order: "happened_on", desc: true, limit: 200 }),
        client.rows("memory_comments", { family_id: f.family.id }, { order: "created_at" }),
      ]);
      return { m, c };
    }),
    add = where.length ? <Button icon={Plus} label={t("mem.add")} onPress={() => setOpen(true)} /> : null;
  const choose = async () => {
    const a = (await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1 })).assets?.[0];
    if (a)
      setPic((await ImageManipulator.manipulateAsync(a.uri, a.width > 1800 ? [{ resize: { width: 1800 } }] : [], { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG })).uri);
  };
  return (
    <Screen title={t("nav.memories")} onRefresh={() => q.refetch()}>
      <Load q={q}>
        {({ m, c }) => {
          const rows = m.filter((x) => who === "all" || x.child_id === who),
            past = rows.filter((x) => x.happened_on.slice(5) === today.slice(5) && x.happened_on < today);
          return (
            <>
              {kids.length > 1 && m.length ? (
                <Chips
                  label={t("field.child")}
                  value={who}
                  onChange={setWho}
                  options={[{ id: "all", label: t("cal.everyone") }, ...kids.map((k) => ({ id: k.id, label: k.name }))]}
                />
              ) : null}
              {past.length ? (
                <Card tone="warm" style={{ gap: 4 }}>
                  <Txt bold tone="onWarm">
                    {t("mem.on_this_day")}
                  </Txt>
                  {past.map((x) => (
                    <Txt key={x.id} tone="onWarm">{`${x.happened_on.slice(0, 4)}: ${x.title}`}</Txt>
                  ))}
                </Card>
              ) : null}
              {rows.length ? (
                <>
                  {add}
                  {rows.map((x) => (
                    <Memory key={x.id} x={x} notes={c.filter((y) => y.memory_id === x.id)} edit={can(x.child_id, "memories", true)} />
                  ))}
                </>
              ) : (
                <Empty icon={Images} text={t("mem.empty")} action={add} />
              )}
            </>
          );
        }}
      </Load>
      <FormSheet
        open={open}
        tz={f.family.timezone}
        title={t("mem.add")}
        onClose={() => {
          setOpen(false);
          setPic(null);
        }}
        body={
          pic ? (
            <Image source={{ uri: pic }} accessibilityLabel={t("msg.photo")} style={{ height: 180, borderRadius: radius.md }} contentFit="cover" />
          ) : (
            <Button kind="soft" icon={ImagePlus} label={t("mem.photo")} onPress={choose} />
          )
        }
        fields={[
          { id: "title", label: t("mem.what") },
          { id: "body", kind: "long", optional: true, label: t("field.notes") },
          { id: "child", kind: "select", optional: true, label: t("field.child"), initial: p.child ?? where[0]?.id ?? "", options: where },
          { id: "kind", kind: "select", label: t("field.category"), initial: "note", options: kinds.map((k) => ({ id: k, label: t(`mem.kind_${k}`) })) },
          { id: "on", kind: "date", label: t("field.date"), initial: today },
        ]}
        onSubmit={(v) =>
          act(
            async () => {
              let path: string | null = null;
              if (pic) {
                path = `${f.family.id}/mem/${v.child || "family"}/${uuid()}`;
                await client.uploadMedia(path, (await fileData(pic)).data, "image/jpeg");
              }
              await client.add("memories", {
                family_id: f.family.id,
                child_id: v.child || null,
                title: v.title!,
                body: v.body || null,
                happened_on: v.on!,
                kind: pic && v.kind === "note" ? "photo" : (v.kind as "note"),
                media_path: path,
                media_mime: path ? "image/jpeg" : null,
              });
            },
            ["memories", "child-records"],
            "state.saved",
          )
        }
      />
    </Screen>
  );
}
function Memory({ x, notes, edit }: { x: Row<"memories">; notes: Row<"memory_comments">[]; edit: boolean }) {
  const t = useT(),
    f = useFamily(),
    l = useApp((s) => s.locale),
    k = f.children.find((c) => c.id === x.child_id),
    [say, setSay] = useState(""),
    [talk, setTalk] = useState(false),
    u = useData(["media", x.media_path], () => client.media(x.media_path!), { enabled: !!x.media_path, every: 240_000 }).data;
  return (
    <Card style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
        <Avatar name={k?.name ?? f.family.name} color={k?.avatar_color} size={40} />
        <View style={{ flex: 1 }}>
          <Txt v="title">{x.title}</Txt>
          <Txt v="caption" tone="muted">
            {formatDate(x.happened_on, l, { day: "numeric", month: "long", year: "numeric" })}
          </Txt>
        </View>
        {edit ? (
          <IconButton icon={Trash2} tone="muted" label={`${t("act.delete")}, ${x.title}`} onPress={() => void act(() => client.drop("memories", x.id), ["memories"])} />
        ) : null}
      </View>
      {u ? (
        <Image
          source={{ uri: u, cacheKey: x.media_path! }}
          cachePolicy="memory"
          accessibilityLabel={x.title}
          style={{ width: "100%", height: 280, borderRadius: radius.md }}
          contentFit="cover"
        />
      ) : null}
      {x.body ? <Txt>{x.body}</Txt> : null}
      {["note", "photo"].includes(x.kind) ? null : <Tag tone="warm" label={t(`mem.kind_${x.kind}`)} />}
      {notes.map((n) => (
        <Txt key={n.id} v="caption">
          <Txt v="caption" bold>{`${memberName(f, n.member_id)}  `}</Txt>
          {n.body}
        </Txt>
      ))}
      {talk ? (
        <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-end" }}>
          <View style={{ flex: 1 }}>
            <Field autoFocus label={t("mem.comment")} value={say} onChange={setSay} />
          </View>
          {say.trim() ? (
            <Button
              label={t("act.send")}
              onPress={async () => {
                if (await act(() => client.add("memory_comments", { memory_id: x.id, family_id: f.family.id, member_id: f.me.id, body: say.trim() }), ["memories"])) {
                  setSay("");
                  setTalk(false);
                }
              }}
            />
          ) : null}
        </View>
      ) : (
        <Button small kind="plain" style={{ alignSelf: "flex-start", paddingHorizontal: 0 }} label={t("mem.comment")} onPress={() => setTalk(true)} />
      )}
    </Card>
  );
}
