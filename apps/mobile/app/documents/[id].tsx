import { formatDate, formatTime, localIn } from "@parentos/core";
import * as DocumentPicker from "expo-document-picker";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Download, Eye } from "lucide-react-native";
import { useState } from "react";
import { Linking, View } from "react-native";
import { act, client, useApp, useCan, useData, useFamily, useT } from "@/lib/core";
import { fileData } from "@/lib/device";
import { docCats } from "@/lib/lists";
import { Button, Confirm, FormSheet, Item, List, Load, radius, Screen, Section, Tag, Txt } from "@/ui";
export default function Document() {
  const { id } = useLocalSearchParams<{ id: string }>(),
    t = useT(),
    r = useRouter(),
    f = useFamily(),
    can = useCan(),
    l = useApp((s) => s.locale),
    tz = f.family.timezone,
    [img, setImg] = useState<string | null>(null),
    [ask, setAsk] = useState<"trash" | "forever" | null>(null),
    [edit, setEdit] = useState(false),
    d = (s: string) => formatDate(s, l, { day: "numeric", month: "short", year: "numeric" });
  const q = useData(["documents", "one", id], async () => {
    const [x, versions, log] = await Promise.all([
      client.rows("documents", { id }),
      client.rows("document_versions", { document_id: id }, { order: "version", desc: true }),
      client.rows("document_access_logs", { document_id: id }, { order: "id", desc: true, limit: 20 }),
    ]);
    if (!x[0]) throw new Error("not_allowed");
    return { x: x[0], versions, log };
  });
  const open = (a: "preview" | "download") =>
      act(async () => {
        const u = await client.documentUrl(id, a);
        if (a === "preview" && u.mime.startsWith("image/")) setImg(u.url);
        else await Linking.openURL(u.url);
      }, ["documents"]),
    names = ["documents", "storage", "child-records", "home"];
  return (
    <Screen title={t("nav.documents")}>
      <Load q={q}>
        {({ x, versions, log }) => {
          const may = can(x.child_id, "documents", true);
          return (
            <>
              <View style={{ gap: 8 }}>
                <Txt v="display">{x.title}</Txt>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  <Tag label={t(`cat.${x.category}`)} />
                  <Tag tone="plain" label={f.children.find((k) => k.id === x.child_id)?.name ?? t("field.whole_family")} />
                  {x.expires_on ? <Tag tone="warm" label={t("doc.expires", { date: d(x.expires_on) })} /> : null}
                </View>
                {x.notes ? <Txt>{x.notes}</Txt> : null}
              </View>
              {img ? (
                <Image accessibilityLabel={x.title} source={{ uri: img }} cachePolicy="none" contentFit="contain" style={{ width: "100%", height: 420, borderRadius: radius.lg }} />
              ) : null}
              {x.deleted_at ? (
                may ? (
                  <View style={{ gap: 10 }}>
                    <Button label={t("act.restore")} onPress={() => act(() => client.edit("documents", id, { deleted_at: null }), names)} />
                    <Button kind="danger" label={t("doc.delete_forever")} onPress={() => setAsk("forever")} />
                  </View>
                ) : null
              ) : (
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <Button style={{ flex: 1 }} icon={Eye} label={t("act.open")} onPress={() => open("preview")} />
                  <Button style={{ flex: 1 }} kind="soft" icon={Download} label={t("act.download")} onPress={() => open("download")} />
                </View>
              )}
              <Section
                title={t("doc.versions")}
                action={
                  may && !x.deleted_at
                    ? {
                        label: t("doc.new_version"),
                        onPress: () =>
                          void act(async () => {
                            const a = (await DocumentPicker.getDocumentAsync({ type: ["application/pdf", "image/jpeg", "image/png", "image/webp"] })).assets?.[0];
                            if (!a) return;
                            const u = await client.upload({
                              family: f.family.id,
                              child: x.child_id,
                              title: x.title,
                              category: x.category,
                              mime: a.mimeType ?? "application/pdf",
                              ...(await fileData(a.uri)),
                              document: id,
                            });
                            if (u.status !== "ready") throw new Error("rejected");
                            setImg(null);
                          }, names),
                      }
                    : undefined
                }
              >
                <List
                  data={versions}
                  render={(w, z) => (
                    <Item key={w.id} last={z} title={`v${w.version}`} detail={`${d(w.created_at.slice(0, 10))} · ${Math.max(1, Math.round(w.size_bytes / 1024))} KB`} />
                  )}
                />
              </Section>
              {log.length ? (
                <Section title={t("doc.access")}>
                  <List
                    data={log}
                    render={(w, z) => (
                      <Item
                        key={w.id}
                        last={z}
                        title={f.members.find((m) => m.user_id === w.user_id)?.display_name ?? "–"}
                        detail={`${t(`doc.access_${w.action}`)} · ${formatDate(localIn(tz, new Date(w.created_at)).slice(0, 10), l)}, ${formatTime(new Date(w.created_at), tz, l)}`}
                      />
                    )}
                  />
                </Section>
              ) : null}
              {may && !x.deleted_at ? (
                <View style={{ gap: 10 }}>
                  <Button kind="soft" label={t("act.edit")} onPress={() => setEdit(true)} />
                  <Button kind="danger" label={t("doc.move_trash")} onPress={() => setAsk("trash")} />
                </View>
              ) : null}
              <FormSheet
                open={edit}
                tz={tz}
                title={t("doc.details")}
                onClose={() => setEdit(false)}
                fields={[
                  { id: "title", label: t("field.title"), initial: x.title },
                  { id: "category", kind: "select", label: t("field.category"), initial: x.category, options: docCats.map((c) => ({ id: c, label: t(`cat.${c}`) })) },
                  { id: "expires", kind: "date", optional: true, label: t("field.expires"), initial: x.expires_on ?? "" },
                  { id: "notes", kind: "long", optional: true, label: t("field.notes"), initial: x.notes ?? "" },
                ]}
                onSubmit={(v) =>
                  act(
                    () => client.edit("documents", id, { title: v.title!, category: v.category as "other", expires_on: v.expires || null, notes: v.notes || null }),
                    names,
                    "state.saved",
                  )
                }
              />
              <Confirm
                open={!!ask}
                title={t(ask === "forever" ? "doc.delete_forever" : "doc.move_trash")}
                body={t(ask === "forever" ? "doc.forever_body" : "doc.remove_body")}
                yes={t("act.confirm")}
                onClose={() => setAsk(null)}
                onYes={async () => {
                  if (
                    await act(
                      () => (ask === "forever" ? client.drop("documents", id) : client.edit("documents", id, { deleted_at: new Date().toISOString() })),
                      ask === "forever" ? ["storage"] : names,
                    )
                  ) {
                    setAsk(null);
                    r.replace("/documents");
                  }
                }}
              />
            </>
          );
        }}
      </Load>
    </Screen>
  );
}
