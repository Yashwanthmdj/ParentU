"use client";
import type { Row } from "@parentos/api-client";
import { formatDate, formatTime, localIn } from "@parentos/core";
import { ImagePlus, Plus, SendHorizontal, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Btn, Face, FormModal, Head, Load } from "@/components/kit";
import { useApp, useQ } from "@/lib/app";
import { client, db } from "@/lib/db";
type Msg = Row<"messages">;
const faces = { heart: "❤️", thumbs_up: "👍", laugh: "😄", wow: "😮", sad: "😢", thanks: "🙏" } as const;
export default function Messages() {
  const { f, t, run } = useApp(),
    [id, setId] = useState<string | null>(null),
    [add, setAdd] = useState(false),
    q = useQ(["conversations", f.family.id], () => client.conversations(f.family.id)),
    who = (m: string | null | undefined) => f.members.find((x) => x.id === m)?.display_name ?? "–",
    others = f.members.filter((m) => m.id !== f.me.id);
  const name = (x: { title: string | null; member_ids: string[] }) => x.title ?? who(x.member_ids.find((m) => m !== f.me.id));
  return (
    <>
      <Head title={t("nav.messages")}>
        <Btn onClick={() => setAdd(true)}>
          <Plus size={18} />
          {t("web.new_chat")}
        </Btn>
      </Head>
      <Load q={q}>
        {(rows) => {
          const open = rows.find((x) => x.id === id) ?? rows[0];
          return (
            <div className="grid overflow-hidden rounded-2xl border border-line bg-card md:h-[calc(100dvh-11rem)] md:min-h-[28rem] md:grid-cols-[18rem_1fr]">
              <ul aria-label={t("nav.messages")} className="overflow-y-auto border-line max-md:border-b md:border-r">
                {rows.length ? (
                  rows.map((x) => (
                    <li key={x.id}>
                      <button
                        aria-current={x.id === open?.id}
                        onClick={() => setId(x.id)}
                        className={`flex min-h-16 w-full items-center gap-3 px-4 py-2 text-left ${x.id === open?.id ? "bg-accent text-on-accent" : "hover:bg-sunken"}`}
                      >
                        <Face name={name(x)} color={x.kind === "group" ? "sage" : "sky"} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">{name(x)}</span>
                          <span className={`block truncate text-sm ${x.id === open?.id ? "" : "text-muted"}`}>
                            {x.last_kind === "quick"
                              ? t(`quick.${x.last_body}`)
                              : x.last_kind === "voice"
                                ? t("msg.voice")
                                : x.last_kind === "photo"
                                  ? t("msg.photo")
                                  : x.last_body}
                          </span>
                        </span>
                        {Number(x.unread) ? <span className="rounded-full bg-danger px-2 text-sm font-bold text-card">{Number(x.unread)}</span> : null}
                      </button>
                    </li>
                  ))
                ) : (
                  <li className="p-5 text-muted">{t("msg.empty")}</li>
                )}
              </ul>
              {open ? (
                <Thread key={open.id} id={open.id} title={name(open)} group={open.kind === "group"} />
              ) : (
                <p className="grid place-items-center p-10 text-muted">{t("web.pick_chat")}</p>
              )}
            </div>
          );
        }}
      </Load>
      <FormModal
        open={add}
        title={t("web.new_chat")}
        save={t("act.next")}
        onClose={() => setAdd(false)}
        fields={[...others.map((m) => ({ id: m.id, type: "check" as const, label: m.display_name })), { id: "title", optional: true, label: t("msg.group_name") }]}
        check={(v) => ({ title: others.some((m) => v[m.id]) ? undefined : "web.choose_person" })}
        onSave={(v) =>
          run(async () => {
            const ids = others.filter((m) => v[m.id]).map((m) => m.id);
            setId(await client.startConversation(f.family.id, ids, ids.length > 1 ? v.title || ids.map(who).join(", ") : undefined));
          })
        }
      />
    </>
  );
}
function Thread({ id, title, group }: { id: string; title: string; group: boolean }) {
  const { f, t, l, tz, run } = useApp(),
    me = f.me.id,
    [text, setText] = useState(""),
    [reply, setReply] = useState<Msg | null>(null),
    [typing, setTyping] = useState<string | null>(null),
    [older, setOlder] = useState<Msg[]>([]),
    [end, setEnd] = useState(false),
    foot = useRef<HTMLDivElement>(null),
    topic = useRef<ReturnType<typeof db.channel>>(null),
    ping = useRef(0),
    pend = useRef<string>(null),
    who = (m: string | null) => f.members.find((x) => x.id === m)?.display_name ?? "–";
  const q = useQ(["messages", id], async () => {
      const m = await client.messages(id),
        [rx, mem] = await Promise.all([
          m.length
            ? db
                .from("reactions")
                .select("*")
                .in(
                  "message_id",
                  m.map((x) => x.id),
                )
            : { data: [] },
          db.from("conversation_members").select("*").eq("conversation_id", id),
        ]);
      return { m, rx: rx.data ?? [], mem: mem.data ?? [] };
    }),
    newest = q.data?.m[0]?.id;
  useEffect(() => {
    if (!newest) return;
    foot.current?.scrollIntoView({ block: "nearest" });
    void client.mark(id, true).catch(() => {});
  }, [newest, id]);
  useEffect(() => {
    let h: ReturnType<typeof setTimeout>;
    const ch = db.channel(`conversation:${id}`, { config: { private: true } }).on("broadcast", { event: "typing" }, ({ payload }) => {
      const n = f.members.find((m) => m.id === (payload as { by: string }).by)?.display_name;
      if (!n) return;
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
  const post = (x: Partial<Msg> & { kind: "text" | "photo" }) =>
    client.send({ id: (pend.current ??= crypto.randomUUID()), conversation_id: id, family_id: f.family.id, sender_id: me, reply_to: reply?.id ?? null, ...x } as Msg);
  // The same id is reused until a send succeeds, so retrying after a dropped connection can't post twice.
  const say = async () => {
    const body = text.trim();
    if (body && (await run(() => post({ kind: "text", body })))) {
      pend.current = null;
      setText("");
      setReply(null);
    }
  };
  const photo = async (file: File | undefined) => {
    if (
      file &&
      (await run(async () => {
        const path = `${f.family.id}/msg/${id}/${crypto.randomUUID()}`;
        await client.uploadMedia(path, await shrink(file), "image/jpeg");
        await post({ kind: "photo", attachment_path: path, attachment_mime: "image/jpeg" });
      }))
    ) {
      pend.current = null;
      setReply(null);
    }
  };
  return (
    <section aria-label={title} className="flex min-h-0 flex-col max-md:h-[70dvh]">
      <header className="border-b border-line px-5 py-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        <p aria-live="polite" className="min-h-5 text-sm text-muted">
          {typing ? t("msg.typing", { name: typing }) : ""}
        </p>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto p-5">
        <Load q={q}>
          {({ m, rx, mem }) => {
            const all = [...m, ...older.filter((o) => !m.some((x) => x.id === o.id))],
              seen = (x: Msg) => {
                const o = mem.filter((y) => y.member_id !== me);
                return t(
                  o.length && o.every((y) => y.last_read_at >= x.created_at)
                    ? "msg.read"
                    : o.length && o.every((y) => y.last_delivered_at >= x.created_at)
                      ? "msg.delivered"
                      : "msg.sent",
                );
              };
            return (
              <>
                {!end && all.length >= 30 ? (
                  <div className="text-center">
                    <Btn
                      kind="plain"
                      onClick={() =>
                        run(async () => {
                          const x = await client.messages(id, all.at(-1)!.created_at);
                          setOlder((o) => [...o, ...x]);
                          if (x.length < 30) setEnd(true);
                        })
                      }
                    >
                      {t("msg.older")}
                    </Btn>
                  </div>
                ) : null}
                <ol className="grid gap-3">
                  {[...all].reverse().map((x, i, a) => {
                    const mine = x.sender_id === me,
                      day = localIn(tz, new Date(x.created_at)).slice(0, 10),
                      fresh = !i || localIn(tz, new Date(a[i - 1]!.created_at)).slice(0, 10) !== day,
                      quoted = x.reply_to ? all.find((y) => y.id === x.reply_to) : null,
                      r = rx.filter((y) => y.message_id === x.id);
                    return (
                      <li key={x.id} className={`group grid gap-1 ${mine ? "justify-items-end" : "justify-items-start"}`}>
                        {fresh ? <p className="w-full py-2 text-center text-sm text-muted">{formatDate(day, l)}</p> : null}
                        {group && !mine ? <p className="px-3 text-sm font-semibold text-muted">{who(x.sender_id)}</p> : null}
                        <div className={`max-w-[80%] rounded-2xl px-4 py-2.5 ${mine ? "rounded-br-md bg-brand text-on-brand" : "rounded-bl-md bg-sunken"}`}>
                          {quoted ? (
                            <p className="mb-1 border-l-2 border-current pl-2 text-sm opacity-80">{quoted.deleted_at ? t("msg.deleted") : (quoted.body ?? t("msg.photo"))}</p>
                          ) : null}
                          {x.deleted_at ? (
                            <em>{t("msg.deleted")}</em>
                          ) : x.attachment_path ? (
                            <Media path={x.attachment_path} voice={x.kind === "voice"} />
                          ) : (
                            <p className="whitespace-pre-wrap break-words">{x.kind === "quick" ? t(`quick.${x.body}`) : x.body}</p>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 px-2 text-sm text-muted">
                          {r.length ? (
                            <span aria-label={r.map((y) => `${who(y.member_id)} ${y.emoji}`).join(", ")}>{r.map((y) => faces[y.emoji as "heart"]).join(" ")}</span>
                          ) : null}
                          <span>
                            {formatTime(new Date(x.created_at), tz, l)}
                            {mine && !x.deleted_at ? ` · ${seen(x)}` : ""}
                          </span>
                          {x.deleted_at ? null : (
                            <details className="relative">
                              <summary className="cursor-pointer rounded px-1 hover:text-ink">{t("web.options")}</summary>
                              <div className="mt-1 flex flex-wrap items-center gap-1 rounded-xl border border-line bg-card p-1">
                                {(Object.keys(faces) as (keyof typeof faces)[]).map((e) => (
                                  <button
                                    key={e}
                                    aria-label={e.replace("_", " ")}
                                    onClick={() => run(() => client.react(x.id, me, e))}
                                    className="size-11 rounded-lg text-xl hover:bg-sunken"
                                  >
                                    {faces[e]}
                                  </button>
                                ))}
                                <Btn kind="plain" onClick={() => setReply(x)}>
                                  {t("msg.reply")}
                                </Btn>
                                <Btn kind="plain" onClick={() => run(() => client.messageAction(x.id, x.pinned_at ? "unpin" : "pin"))}>
                                  {t(x.pinned_at ? "msg.unpin" : "msg.pin")}
                                </Btn>
                                {mine ? (
                                  <Btn kind="plain" onClick={() => run(() => client.messageAction(x.id, "delete"))}>
                                    {t("act.delete")}
                                  </Btn>
                                ) : null}
                              </div>
                            </details>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </>
            );
          }}
        </Load>
        <div ref={foot} />
      </div>
      {reply ? (
        <div className="flex items-center gap-2 border-t border-line px-5 text-sm text-muted">
          <p className="flex-1 truncate">
            {who(reply.sender_id)}: {reply.body ?? t("msg.photo")}
          </p>
          <button aria-label={t("act.cancel")} onClick={() => setReply(null)} className="grid size-11 place-items-center">
            <X size={18} />
          </button>
        </div>
      ) : null}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void say();
        }}
        className="flex items-end gap-2 border-t border-line p-3"
      >
        <label className="grid size-12 shrink-0 cursor-pointer place-items-center rounded-xl hover:bg-sunken focus-within:outline-3 focus-within:outline-brand">
          <ImagePlus size={22} aria-hidden="true" />
          <span className="sr-only">{t("msg.photo_add")}</span>
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => {
              void photo(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
        <textarea
          rows={1}
          aria-label={t("msg.write")}
          placeholder={t("msg.write")}
          value={text}
          maxLength={4000}
          onChange={(e) => {
            setText(e.target.value);
            if (Date.now() - ping.current > 2000) {
              ping.current = Date.now();
              void topic.current?.send({ type: "broadcast", event: "typing", payload: { by: me } });
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void say();
            }
          }}
          className="min-h-12 flex-1 resize-none rounded-xl bg-sunken px-4 py-3 [field-sizing:content] max-h-36"
        />
        <Btn type="submit" aria-label={t("act.send")} disabled={!text.trim()} className="min-h-12">
          <SendHorizontal size={20} />
        </Btn>
      </form>
    </section>
  );
}
/** Re-encoding also removes the photo's embedded place and camera details. */
async function shrink(file: File): Promise<Blob> {
  const b = await createImageBitmap(file),
    k = Math.min(1, 1600 / Math.max(b.width, b.height)),
    c = document.createElement("canvas");
  c.width = Math.round(b.width * k);
  c.height = Math.round(b.height * k);
  c.getContext("2d")!.drawImage(b, 0, 0, c.width, c.height);
  return new Promise((y, n) => c.toBlob((x) => (x ? y(x) : n(new Error("failed"))), "image/jpeg", 0.8));
}
function Media({ path, voice }: { path: string; voice: boolean }) {
  const { t } = useApp(),
    u = useQ(["media", path], () => client.media(path)).data;
  return !u ? (
    <div className="skeleton size-40" />
  ) : voice ? (
    <audio controls src={u} aria-label={t("msg.voice")} className="max-w-full" />
  ) : (
    <img src={u} alt={t("msg.photo")} className="max-h-72 rounded-xl" />
  );
}
