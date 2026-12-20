import { daysBetween, formatDate, todayIn } from "@parentos/core";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Camera, FilePlus2, FileText, Trash2 } from "lucide-react-native";
import { useDeferredValue, useEffect, useState } from "react";
import { Platform, View } from "react-native";
import type { Row } from "@parentos/api-client";
import { act, client, useApp, useCan, useData, useFamily, useKids, useT } from "@/lib/core";
import { fileData } from "@/lib/device";
import { docCats } from "@/lib/lists";
import { Button, Card, Chips, Empty, Field, IconButton, Item, Load, Screen, Sheet, Txt, useTheme } from "@/ui";
const mb = (n: number) => (n >= 1e9 ? `${(n / 1073741824).toFixed(1)} GB` : `${(n / 1048576).toFixed(n < 1e7 ? 1 : 0)} MB`);
export default function Documents() {
  const p = useLocalSearchParams<{ add?: string; child?: string }>(),
    r = useRouter(),
    t = useT(),
    { c } = useTheme(),
    f = useFamily(),
    kids = useKids(),
    can = useCan(),
    l = useApp((s) => s.locale),
    today = todayIn(f.family.timezone),
    [find, setFind] = useState(""),
    term = useDeferredValue(find),
    [who, setWho] = useState("all"),
    [trash, setTrash] = useState(false);
  const q = useData(["documents", f.family.id, term, trash], () => client.documents(f.family.id, { search: term, trash })),
    use = useData(["storage", f.family.id], () => client.storage(f.family.id)),
    where = [
      ...(can(null, "documents") ? [{ id: "", label: t("field.whole_family") }] : []),
      ...kids.filter((k) => can(k.id, "documents", true)).map((k) => ({ id: k.id, label: k.name })),
    ];
  const [file, setFile] = useState<{ uri: string; name: string; mime: string } | null>(null),
    [open, setOpen] = useState(false),
    [v, setV] = useState({ title: "", child: p.child ?? where[0]?.id ?? "", category: "school_record", expires: "" });
  useEffect(() => {
    if (p.add) setOpen(true);
  }, [p.add]);
  const took = (x: { uri: string; name?: string | null; mimeType?: string | null } | undefined) => {
    if (!x) return;
    const n = x.name ?? "photo.jpg";
    setFile({ uri: x.uri, name: n, mime: x.mimeType ?? "image/jpeg" });
    setV((o) => ({ ...o, title: o.title || n.replace(/\.\w+$/, "").replace(/[_-]+/g, " ") }));
  };
  const add = where.length ? <Button icon={FilePlus2} label={t("doc.add")} onPress={() => setOpen(true)} /> : null;
  return (
    <Screen
      title={t(trash ? "doc.trash" : "nav.documents")}
      onRefresh={() => q.refetch()}
      right={<IconButton icon={trash ? FileText : Trash2} label={t(trash ? "nav.documents" : "doc.trash")} onPress={() => setTrash(!trash)} />}
    >
      {trash ? (
        <Txt tone="muted">{t("doc.trash_body")}</Txt>
      ) : (
        <>
          <Field label={t("doc.search")} value={find} onChange={setFind} />
          {kids.length > 1 ? (
            <Chips label={t("field.child")} value={who} onChange={setWho} options={[{ id: "all", label: t("cal.everyone") }, ...kids.map((k) => ({ id: k.id, label: k.name }))]} />
          ) : null}
        </>
      )}
      <Load q={q}>
        {(all) => {
          const rows = all.filter((x) => who === "all" || x.child_id === who);
          return rows.length ? (
            <Card style={{ paddingVertical: 4 }}>
              {rows.map((x, i) => (
                <Item
                  key={x.id}
                  last={i === rows.length - 1}
                  left={
                    <View style={{ width: 40, height: 48, borderRadius: 8, backgroundColor: c.accent, alignItems: "center", justifyContent: "center" }}>
                      <FileText size={20} color={c.onAccent} />
                    </View>
                  }
                  title={x.title}
                  detail={[
                    t(`cat.${x.category}`),
                    kids.find((k) => k.id === x.child_id)?.name,
                    x.expires_on ? t("doc.expires", { date: formatDate(x.expires_on, l, { day: "numeric", month: "short", year: "numeric" }) }) : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  tone={x.expires_on && daysBetween(today, x.expires_on) < 30 ? "warning" : "muted"}
                  onPress={() => r.push(`/documents/${x.id}`)}
                />
              ))}
            </Card>
          ) : trash || term ? (
            <Card>
              <Txt tone="muted">{t("state.empty")}</Txt>
            </Card>
          ) : (
            <Empty icon={FileText} text={t("doc.empty")} />
          );
        }}
      </Load>
      {trash ? null : add}
      {use.data ? (
        <Txt v="caption" tone="muted">
          {t("doc.usage", { used: mb(use.data.used_bytes), limit: mb(use.data.limit_bytes) })}
        </Txt>
      ) : null}
      <Sheet
        open={open}
        title={t("doc.add")}
        onClose={() => {
          setOpen(false);
          setFile(null);
        }}
      >
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Button
            style={{ flex: 1 }}
            kind="soft"
            icon={FileText}
            label={file?.name ?? t("doc.choose")}
            onPress={async () =>
              took((await DocumentPicker.getDocumentAsync({ type: ["application/pdf", "image/jpeg", "image/png", "image/webp"], copyToCacheDirectory: true })).assets?.[0])
            }
          />
          {Platform.OS === "web" ? null : (
            <Button
              style={{ flex: 1 }}
              kind="soft"
              icon={Camera}
              label={t("doc.scan")}
              onPress={async () => {
                if ((await ImagePicker.requestCameraPermissionsAsync()).granted) {
                  const a = (await ImagePicker.launchCameraAsync({ quality: 0.8 })).assets?.[0];
                  took(a && { uri: a.uri, name: a.fileName, mimeType: a.mimeType });
                }
              }}
            />
          )}
        </View>
        <Field label={t("field.title")} value={v.title} onChange={(x) => setV({ ...v, title: x })} />
        <Field kind="select" label={t("field.child")} value={v.child} onChange={(x) => setV({ ...v, child: x })} options={where} />
        <Field
          kind="select"
          label={t("field.category")}
          value={v.category}
          onChange={(x) => setV({ ...v, category: x })}
          options={docCats.map((x) => ({ id: x, label: t(`cat.${x}`) }))}
        />
        <Field kind="date" optional label={t("field.expires")} value={v.expires} onChange={(x) => setV({ ...v, expires: x })} />
        <Button
          label={t("act.save")}
          disabled={!file || !v.title.trim()}
          onPress={() =>
            act(async () => {
              const d = await fileData(file!.uri),
                x = await client.upload({
                  family: f.family.id,
                  child: v.child || null,
                  title: v.title.trim(),
                  category: v.category as Row<"documents">["category"],
                  mime: file!.mime,
                  ...d,
                  expires: v.expires,
                });
              const s = useApp.getState();
              if (x.status !== "ready") s.say(t("doc.rejected"), true);
              else {
                s.say(t(x.duplicate_of ? "doc.duplicate" : "state.saved"));
                setOpen(false);
                setFile(null);
                setV({ ...v, title: "", expires: "" });
              }
            }, ["documents", "storage", "child-records", "home"])
          }
        />
      </Sheet>
    </Screen>
  );
}
