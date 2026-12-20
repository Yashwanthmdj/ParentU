import { formatDate, formatTime, localIn } from "@parentos/core";
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder } from "expo-audio";
import { Image } from "expo-image";
import * as ImageManipulator from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ArrowLeft, Bell, BellOff, ImagePlus, Mic, Pause, Pin, Play, Search, SendHorizontal, Square, X } from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Row } from "@parentos/api-client";
import { act, client, db, discard, enqueue, flush, memberName, refresh, useApp, useData, useFamily, useOutbox, useT } from "@/lib/core";
import { fileData, uuid } from "@/lib/device";
import { Avatar, Button, Card, Field, IconButton, Item, Problem, radius, Screen, Sheet, Skeleton, Txt, useTheme } from "@/ui";
type Msg = Row<"messages">;
const faces = { heart: "❤️", thumbs_up: "👍", laugh: "😄", wow: "😮", sad: "😢", thanks: "🙏" } as const;
export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>(),
    r = useRouter(),
    t = useT(),
    f = useFamily(),
    { c } = useTheme(),
    ins = useSafeAreaInsets(),
    l = useApp((s) => s.locale),
    online = useApp((s) => s.online),
    tz = f.family.timezone,
    me = f.me.id,
    list = useData(["conversations", f.family.id], () => client.conversations(f.family.id)),
    conv = list.data?.find((x) => x.id === id);
  const [older, setOlder] = useState<Msg[]>([]),
    [end, setEnd] = useState(false),
    q = useData(["messages", id], async () => {
      const m = await client.messages(id),
        ids = m.map((x) => x.id);
      const [rx, mem] = await Promise.all([
        ids.length ? db.from("reactions").select("*").in("message_id", ids) : { data: [] },
        db.from("conversation_members").select("*").eq("conversation_id", id),
      ]);
      return { m, rx: rx.data ?? [], mem: mem.data ?? [] };
    });
  const out = useOutbox((s) => s.items).filter((p) => p.kind === "message" && p.payload.conversation_id === id),
    [text, setText] = useState(""),
    [reply, setReply] = useState<Msg | null>(null),
    [menu, setMenu] = useState<Msg | null>(null),
    [find, setFind] = useState<string | null>(null),
    [typing, setTyping] = useState<string | null>(null),
    topic = useRef<ReturnType<typeof db.channel>>(null),
    lastPing = useRef(0);
  const newest = q.data?.m[0]?.id;
  useEffect(() => {
    if (newest)
      void client
        .mark(id, true)
        .then(() => refresh("conversations", "home"))
        .catch(() => {});
  }, [newest, id]);
  useEffect(() => {
    let h: ReturnType<typeof setTimeout>;
    const ch = db.channel(`conversation:${id}`, { config: { private: true } }).on("broadcast", { event: "typing" }, ({ payload }) => {
      const n = memberName(f, (payload as { by: string }).by);
      if (n === "–") return;
      setTyping(n);
      clearTimeout(h);
      h = setTimeout(() => setTyping(null), 3500);
    });
    ch.subscribe();
    topic.current = ch;
    return () => {
      clearTimeout(h);
      void db.removeChannel(ch);
    };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps -- one channel per conversation
  const send = (p: Partial<Msg> & { kind: string }) => {
    const mid = uuid();
    enqueue({ id: mid, kind: "message", payload: { id: mid, conversation_id: id, family_id: f.family.id, sender_id: me, reply_to: reply?.id ?? null, ...p } });
    setReply(null);
  };
  const say = () => {
    const b = text.trim();
    if (!b) return;
    setText("");
    send({ kind: "text", body: b });
  };
  const media = (uri: string, kind: "photo" | "voice", mime: string, ms?: number) =>
    act(async () => {
      const d = await fileData(uri),
        path = `${f.family.id}/msg/${id}/${uuid()}`;
      await client.uploadMedia(path, d.data, mime);
      send({ kind, attachment_path: path, attachment_mime: mime, duration_ms: ms ?? null });
    });
  const photo = async () => {
    const x = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1 });
    const a = x.assets?.[0];
    if (!a) return;
    const small = await ImageManipulator.manipulateAsync(a.uri, (a.width ?? 0) > 1600 ? [{ resize: { width: 1600 } }] : [], {
      compress: 0.75,
      format: ImageManipulator.SaveFormat.JPEG,
    });
    await media(small.uri, "photo", "image/jpeg");
  };
  const sent = useMemo(() => [...(q.data?.m ?? []), ...older.filter((o) => !q.data?.m.some((m) => m.id === o.id))], [q.data, older]);
  const shown: (Msg & { state?: "sending" | "failed" })[] = [
    ...out
      .filter((p) => !sent.some((m) => m.id === p.id))
      .reverse()
      .map((p) => ({ ...(p.payload as Msg), created_at: new Date().toISOString(), state: p.failed ? ("failed" as const) : ("sending" as const) })),
    ...sent,
  ].filter((m) => !find || (m.body ?? "").toLowerCase().includes(find.toLowerCase()));
  const name =
      conv?.title ??
      memberName(
        f,
        conv?.member_ids.find((m) => m !== me),
      ),
    muted = conv?.muted_until && Date.parse(conv.muted_until) > Date.now(),
    pinned = sent.filter((m) => m.pinned_at && !m.deleted_at);
  const status = (m: Msg) => {
    const o = q.data?.mem.filter((x) => x.member_id !== me) ?? [];
    return t(
      o.length && o.every((x) => x.last_read_at >= m.created_at) ? "msg.read" : o.length && o.every((x) => x.last_delivered_at >= m.created_at) ? "msg.delivered" : "msg.sent",
    );
  };
  if (q.data === undefined) return <Screen title={name}>{q.error ? <Problem error={q.error} retry={() => void q.refetch()} /> : <Skeleton h={56} n={5} />}</Screen>;
  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ flex: 1, width: "100%", maxWidth: 760, alignSelf: "center" }}>
        <View style={{ paddingTop: ins.top, flexDirection: "row", alignItems: "center", paddingHorizontal: 4, borderBottomWidth: 1, borderColor: c.line, backgroundColor: c.bg }}>
          <IconButton icon={ArrowLeft} label={t("act.back")} onPress={() => (r.canGoBack() ? r.back() : r.replace("/messages"))} />
          <Avatar name={name} color={conv?.kind === "group" ? "sage" : "sky"} size={36} />
          <View style={{ flex: 1, paddingLeft: 10, minHeight: 56, justifyContent: "center" }}>
            <Txt v="title" numberOfLines={1}>
              {name}
            </Txt>
            <Txt v="caption" tone={typing ? "brand" : "muted"} numberOfLines={1} accessibilityLiveRegion="polite">
              {typing ? t("msg.typing", { name: typing }) : online ? (conv?.member_ids ?? []).map((m) => memberName(f, m)).join(", ") : t("state.offline")}
            </Txt>
          </View>
          <IconButton icon={Search} label={t("nav.search")} onPress={() => setFind(find === null ? "" : null)} />
          <IconButton
            icon={muted ? BellOff : Bell}
            label={t(muted ? "msg.unmute" : "msg.mute")}
            onPress={() => void act(() => client.mute(id, muted ? null : new Date(Date.now() + 8 * 36e5).toISOString()), ["conversations"])}
          />
        </View>
        {find !== null ? (
          <View style={{ padding: 12 }}>
            <Field label={t("nav.search")} value={find} onChange={setFind} autoFocus />
          </View>
        ) : null}
        {pinned.length && find === null ? (
          <View style={{ flexDirection: "row", gap: 8, padding: 12, backgroundColor: c.warmSoft, alignItems: "center" }}>
            <Pin size={16} color={c.onWarm} />
            <Txt v="caption" tone="onWarm" numberOfLines={2} style={{ flex: 1 }}>
              {pinned[0]!.kind === "quick" ? t(`quick.${pinned[0]!.body}`) : (pinned[0]!.body ?? t("msg.photo"))}
            </Txt>
          </View>
        ) : null}
        <FlatList
          data={shown}
          inverted={shown.length > 0}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ padding: 16, gap: 10 }}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <Txt tone="muted" style={{ textAlign: "center", padding: 32 }}>
              {t("state.empty")}
            </Txt>
          }
          ListFooterComponent={
            !end && sent.length >= 30 ? (
              <Button
                small
                kind="plain"
                label={t("msg.older")}
                onPress={() =>
                  act(async () => {
                    const m = await client.messages(id, sent.at(-1)!.created_at);
                    setOlder((o) => [...o, ...m]);
                    if (m.length < 30) setEnd(true);
                  })
                }
              />
            ) : undefined
          }
          renderItem={({ item: m, index }) => {
            const mine = m.sender_id === me,
              prev = shown[index + 1],
              day = localIn(tz, new Date(m.created_at)).slice(0, 10),
              newDay = !prev || localIn(tz, new Date(prev.created_at)).slice(0, 10) !== day,
              rx = q.data!.rx.filter((x) => x.message_id === m.id),
              quoted = m.reply_to && sent.find((x) => x.id === m.reply_to);
            return (
              <View>
                {newDay ? (
                  <Txt v="caption" tone="muted" style={{ textAlign: "center", paddingVertical: 10 }}>
                    {formatDate(day, l)}
                  </Txt>
                ) : null}
                <View style={{ alignItems: mine ? "flex-end" : "flex-start" }}>
                  {!mine && conv?.kind === "group" ? (
                    <Txt v="caption" bold tone="muted" style={{ paddingLeft: 12 }}>
                      {memberName(f, m.sender_id)}
                    </Txt>
                  ) : null}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${memberName(f, m.sender_id)}: ${m.deleted_at ? t("msg.deleted") : m.kind === "quick" ? t(`quick.${m.body}`) : (m.body ?? t(m.kind === "voice" ? "msg.voice" : "msg.photo"))}`}
                    onPress={() => (m.state === "failed" ? void flush(true) : undefined)}
                    onLongPress={() => !m.deleted_at && setMenu(m)}
                    {...(Platform.OS === "web" && {
                      onContextMenu: (e: Event) => {
                        e.preventDefault();
                        if (!m.deleted_at) setMenu(m);
                      },
                    })}
                    style={{
                      maxWidth: "82%",
                      backgroundColor: mine ? c.brand : c.card,
                      borderRadius: radius.lg,
                      borderBottomRightRadius: mine ? 6 : radius.lg,
                      borderBottomLeftRadius: mine ? radius.lg : 6,
                      borderWidth: mine ? 0 : 1,
                      borderColor: c.line,
                      paddingHorizontal: 14,
                      paddingVertical: 9,
                      gap: 4,
                    }}
                  >
                    {quoted ? (
                      <View style={{ borderLeftWidth: 3, borderColor: mine ? c.onBrand : c.brand, paddingLeft: 8, opacity: 0.85 }}>
                        <Txt v="caption" tone={mine ? "onBrand" : "muted"} numberOfLines={2}>
                          {quoted.deleted_at ? t("msg.deleted") : (quoted.body ?? t("msg.photo"))}
                        </Txt>
                      </View>
                    ) : null}
                    {m.deleted_at ? (
                      <Txt tone={mine ? "onBrand" : "muted"} style={{ fontStyle: "italic" }}>
                        {t("msg.deleted")}
                      </Txt>
                    ) : m.kind === "photo" && m.attachment_path ? (
                      <Photo path={m.attachment_path} />
                    ) : m.kind === "voice" && m.attachment_path ? (
                      <Voice path={m.attachment_path} ms={m.duration_ms} mine={mine} />
                    ) : (
                      <Txt bold={m.kind === "quick"} tone={mine ? "onBrand" : "text"} selectable>
                        {m.kind === "quick" ? t(`quick.${m.body}`) : m.body}
                      </Txt>
                    )}
                  </Pressable>
                  {rx.length ? (
                    <View
                      style={{
                        flexDirection: "row",
                        gap: 4,
                        marginTop: -6,
                        marginHorizontal: 10,
                        backgroundColor: c.card,
                        borderRadius: radius.pill,
                        borderWidth: 1,
                        borderColor: c.line,
                        paddingHorizontal: 8,
                      }}
                    >
                      <Txt v="caption" accessibilityLabel={rx.map((x) => `${memberName(f, x.member_id)} ${x.emoji}`).join(", ")}>
                        {rx.map((x) => faces[x.emoji as keyof typeof faces]).join(" ")}
                      </Txt>
                    </View>
                  ) : null}
                  <View style={{ flexDirection: "row", gap: 8, alignItems: "center", paddingHorizontal: 8 }}>
                    <Txt v="caption" tone={m.state === "failed" ? "danger" : "muted"}>
                      {m.state ? t(`msg.${m.state}`) : `${formatTime(new Date(m.created_at), tz, l)}${mine && !m.deleted_at ? ` · ${status(m)}` : ""}`}
                    </Txt>
                    {m.state === "failed" ? <Button small kind="plain" label={t("act.delete")} onPress={() => discard(m.id)} /> : null}
                  </View>
                </View>
              </View>
            );
          }}
        />
        {reply ? (
          <View style={{ flexDirection: "row", alignItems: "center", paddingLeft: 16, borderTopWidth: 1, borderColor: c.line }}>
            <Txt v="caption" tone="muted" numberOfLines={1} style={{ flex: 1 }}>{`${memberName(f, reply.sender_id)}: ${reply.body ?? t("msg.photo")}`}</Txt>
            <IconButton icon={X} label={t("act.cancel")} onPress={() => setReply(null)} />
          </View>
        ) : null}
        <View
          style={{
            flexDirection: "row",
            alignItems: "flex-end",
            gap: 4,
            padding: 8,
            paddingBottom: ins.bottom + 8,
            borderTopWidth: 1,
            borderColor: c.line,
            backgroundColor: c.card,
          }}
        >
          <IconButton icon={ImagePlus} label={t("msg.photo_add")} onPress={() => void photo()} />
          <TextInput
            accessibilityLabel={t("msg.write")}
            placeholder={t("msg.write")}
            placeholderTextColor={c.muted}
            value={text}
            multiline
            rows={1}
            maxLength={4000}
            onChangeText={(v) => {
              setText(v);
              if (Date.now() - lastPing.current > 2000) {
                lastPing.current = Date.now();
                void topic.current?.send({ type: "broadcast", event: "typing", payload: { by: me } });
              }
            }}
            onKeyPress={(e) => {
              const n = e.nativeEvent as unknown as { key: string; shiftKey?: boolean };
              if (Platform.OS === "web" && n.key === "Enter" && !n.shiftKey) {
                e.preventDefault();
                say();
              }
            }}
            style={{
              flex: 1,
              minHeight: 48,
              maxHeight: 130,
              borderRadius: radius.lg,
              backgroundColor: c.sunken,
              color: c.text,
              fontSize: 16,
              paddingHorizontal: 16,
              paddingVertical: 12,
            }}
          />
          {text.trim() ? (
            <IconButton filled icon={SendHorizontal} tone="brand" label={t("act.send")} onPress={say} />
          ) : (
            <Recorder onDone={(uri, ms) => void media(uri, "voice", Platform.OS === "web" ? "audio/webm" : "audio/mp4", ms)} />
          )}
        </View>
      </View>
      <Sheet open={!!menu} title={t("nav.messages")} onClose={() => setMenu(null)}>
        {menu ? (
          <>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              {(Object.keys(faces) as (keyof typeof faces)[]).map((e) => (
                <Pressable
                  key={e}
                  accessibilityRole="button"
                  accessibilityLabel={e.replace("_", " ")}
                  onPress={() => {
                    void act(() => client.react(menu.id, me, e), ["messages"]);
                    setMenu(null);
                  }}
                  style={{ width: 48, height: 48, alignItems: "center", justifyContent: "center" }}
                >
                  <Txt style={{ fontSize: 28, lineHeight: 36 }}>{faces[e]}</Txt>
                </Pressable>
              ))}
            </View>
            <Card style={{ paddingVertical: 4 }}>
              <Item
                title={t("msg.reply")}
                onPress={() => {
                  setReply(menu);
                  setMenu(null);
                }}
              />
              <Item
                last={menu.sender_id !== me}
                title={t(menu.pinned_at ? "msg.unpin" : "msg.pin")}
                onPress={() => {
                  void act(() => client.messageAction(menu.id, menu.pinned_at ? "unpin" : "pin"), ["messages"]);
                  setMenu(null);
                }}
              />
              {menu.sender_id === me ? (
                <Item
                  last
                  title={t("act.delete")}
                  onPress={() => {
                    void act(() => client.messageAction(menu.id, "delete"), ["messages"]);
                    setMenu(null);
                  }}
                />
              ) : null}
            </Card>
          </>
        ) : null}
      </Sheet>
    </KeyboardAvoidingView>
  );
}
const useMedia = (path: string) => useData(["media", path], () => client.media(path), { every: 240_000 }).data;
function Photo({ path }: { path: string }) {
  const u = useMedia(path),
    t = useT();
  return u ? (
    <Image accessibilityLabel={t("msg.photo")} source={{ uri: u, cacheKey: path }} cachePolicy="memory" style={{ width: 220, height: 220, borderRadius: 12 }} contentFit="cover" />
  ) : (
    <View style={{ width: 220, height: 220 }} />
  );
}
function Voice({ path, ms, mine }: { path: string; ms: number | null; mine: boolean }) {
  const u = useMedia(path),
    t = useT(),
    p = useAudioPlayer(u),
    s = useAudioPlayerStatus(p);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", minWidth: 150 }}>
      <IconButton
        icon={s.playing ? Pause : Play}
        tone={mine ? "onBrand" : "brand"}
        label={t("msg.voice")}
        onPress={() => {
          if (s.playing) p.pause();
          else {
            if (s.didJustFinish || s.currentTime >= s.duration) void p.seekTo(0);
            p.play();
          }
        }}
      />
      <Txt tone={mine ? "onBrand" : "text"}>{`${Math.max(1, Math.round((ms ?? 0) / 1000))} s`}</Txt>
    </View>
  );
}
function Recorder({ onDone }: { onDone: (uri: string, ms: number) => void }) {
  const t = useT(),
    rec = useAudioRecorder(RecordingPresets.HIGH_QUALITY),
    [on, setOn] = useState(false),
    from = useRef(0),
    say = useApp((s) => s.say);
  const toggle = async () => {
    if (on) {
      setOn(false);
      await rec.stop();
      if (rec.uri && Date.now() - from.current > 600) onDone(rec.uri, Date.now() - from.current);
      return;
    }
    try {
      if (!(await AudioModule.requestRecordingPermissionsAsync()).granted) return say(t("msg.mic_off"), true);
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await rec.prepareToRecordAsync();
      rec.record();
      from.current = Date.now();
      setOn(true);
    } catch {
      say(t("msg.mic_off"), true);
    }
  };
  return <IconButton filled={on} icon={on ? Square : Mic} tone={on ? "danger" : "text"} label={t(on ? "msg.stop" : "msg.record")} onPress={() => void toggle()} />;
}
