"use client";
import { canUse, type FamilyContext, type Row } from "@parentos/api-client";
import { errorKey, todayIn } from "@parentos/core";
import { translator, type Locale, type T } from "@parentos/i18n";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { Failed, Skeleton } from "@/components/kit";
import { client, db } from "./db";
interface Ctx {
  f: FamilyContext;
  all: FamilyContext[];
  pick(id: string): void;
  me: Row<"profiles">;
  t: T;
  l: Locale;
  today: string;
  tz: string;
  kids: Row<"children">[];
  can(child: string | null, scope: Row<"permission_grants">["scope"], edit?: boolean): boolean;
  run(fn: () => Promise<unknown>, ok?: string): Promise<boolean>;
  say(text: string, bad?: boolean): void;
  note: { text: string; bad?: boolean } | null;
}
const C = createContext<Ctx | null>(null);
export const useApp = () => {
  const c = useContext(C);
  if (!c) throw new Error("useApp outside AppProvider");
  return c;
};
const qc = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: (n, e) => n < 2 && errorKey(e) === "error.network" } } });
export const useQ = <V,>(key: unknown[], fn: () => Promise<V>, on = true) => useQuery({ queryKey: key, queryFn: fn, enabled: on });
export function AppProvider({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={qc}>
      <Gate>{children}</Gate>
    </QueryClientProvider>
  );
}
/** Nothing under /app renders without a signed-in adult who has a family. The database enforces the same rules again on every request. */
function Gate({ children }: { children: ReactNode }) {
  const r = useRouter(),
    [uid, setUid] = useState<string | null>(),
    [fid, setFid] = useState<string>(),
    [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null),
    say = useCallback((text: string, bad?: boolean) => setNote({ text, bad }), []);
  useEffect(() => {
    const { data } = db.auth.onAuthStateChange((_, s) => {
      setUid((old) => {
        const id = s?.user.id ?? null;
        if (old && old !== id) qc.clear();
        return id;
      });
    });
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (uid === null) r.replace("/login");
  }, [uid, r]);
  useEffect(() => {
    if (!note) return;
    const h = setTimeout(() => setNote(null), note.bad ? 6000 : 2800);
    return () => clearTimeout(h);
  }, [note]);
  const p = useQ(["profile", uid], () => client.profile(), !!uid),
    q = useQ(["families", uid], () => client.families(), !!uid),
    theme = p.data?.theme;
  useEffect(() => {
    if (!theme) return;
    if (theme === "system") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
  }, [theme]);
  useEffect(() => {
    if (p.data) document.documentElement.lang = p.data.locale;
  }, [p.data]);
  useEffect(() => {
    if (!uid) return;
    let h: ReturnType<typeof setTimeout>,
      ch = db.channel(`web:${uid}`);
    for (const table of ["messages", "notifications", "pickup_requests", "calendar_events", "tasks", "packing_items", "check_ins", "family_members"])
      ch = ch.on("postgres_changes", { event: "*", schema: "public", table }, () => {
        clearTimeout(h);
        h = setTimeout(() => void qc.invalidateQueries(), 200);
      });
    ch.subscribe((st) => void (st === "SUBSCRIBED" && qc.invalidateQueries())); // catch up on anything missed while not connected
    return () => {
      clearTimeout(h);
      void db.removeChannel(ch);
    };
  }, [uid]);
  const t = translator((p.data?.locale ?? "en") as Locale),
    bad = (p.data ? null : p.error) ?? (q.data ? null : q.error);
  if (bad)
    return (
      <main className="mx-auto max-w-xl p-8">
        <Failed
          text={t(errorKey(bad))}
          again={t("act.retry")}
          retry={() => {
            void p.refetch();
            void q.refetch();
          }}
        />
      </main>
    );
  if (!uid || !p.data || !q.data)
    return (
      <main className="mx-auto max-w-5xl p-8">
        <Skeleton />
      </main>
    );
  const f = q.data.find((x) => x.family.id === fid) ?? q.data[0];
  if (!f) return <Start t={t} done={() => void qc.invalidateQueries()} name={p.data.display_name} />;
  if (f.me.role === "child")
    return (
      <main className="mx-auto max-w-xl p-8">
        <h1 className="font-display text-2xl font-bold">{t("kid.hello", { name: f.me.display_name })}</h1>
        <p className="mt-3">{t("web.kid_app")}</p>
      </main>
    );
  const run: Ctx["run"] = async (fn, ok) => {
    try {
      await fn();
      if (ok) say(t(ok));
      await qc.invalidateQueries();
      return true;
    } catch (e) {
      say(t(errorKey(e)), true);
      return false;
    }
  };
  const c: Ctx = {
    f,
    all: q.data,
    pick: setFid,
    me: p.data,
    t,
    l: p.data.locale as Locale,
    today: todayIn(f.family.timezone),
    tz: f.family.timezone,
    kids: f.children.filter((k) => !k.archived_at),
    can: (k, s, e) => canUse(f, k, s, e),
    run,
    say,
    note,
  };
  return (
    <C.Provider value={c}>
      {children}
      {note && !(note.bad && document.querySelector("dialog[open]")) ? (
        <div
          role="alert"
          className={`fixed bottom-6 left-1/2 z-[60] -translate-x-1/2 rounded-xl px-5 py-3 font-semibold ${note.bad ? "bg-danger-soft text-danger" : "bg-ink text-bg"}`}
        >
          {note.text}
        </div>
      ) : null}
    </C.Provider>
  );
}
function Start({ t, done, name }: { t: T; done: () => void; name: string }) {
  const [err, setErr] = useState("");
  return (
    <main className="mx-auto max-w-md p-6 pt-20">
      <h1 className="font-display text-3xl font-bold">{t("onb.family_title")}</h1>
      <p className="mt-2 text-muted">{t("onb.family_body")}</p>
      <form
        className="mt-8 grid gap-5"
        onSubmit={async (e) => {
          e.preventDefault();
          const v = new FormData(e.currentTarget),
            s = (k: string) => String(v.get(k) ?? "").trim();
          if (!s("you") || !s("fam")) return setErr("form.required");
          try {
            const id = await client.createFamily(s("fam"), s("country") as "IN", s("you"), Intl.DateTimeFormat().resolvedOptions().timeZone);
            if (s("child")) await client.createChild(id, s("child"), null, "apricot");
            await client.saveProfile({ onboarded_at: new Date().toISOString() });
            done();
          } catch (x) {
            setErr(errorKey(x));
          }
        }}
      >
        {(
          [
            ["you", "field.your_name", name],
            ["fam", "onb.family_name", ""],
            ["child", "onb.child_title", ""],
          ] as const
        ).map(([k, lab, v]) => (
          <label key={k} className="grid gap-1.5 font-semibold">
            {t(lab)}
            <input name={k} defaultValue={v} className="min-h-12 rounded-xl border border-control bg-card px-4 font-normal" />
          </label>
        ))}
        <label className="grid gap-1.5 font-semibold">
          {t("onb.country")}
          <select name="country" className="min-h-12 rounded-xl border border-control bg-card px-4 font-normal">
            <option value="IN">India</option>
            <option value="US">United States</option>
          </select>
        </label>
        {err ? (
          <p role="alert" className="text-danger">
            {t(err)}
          </p>
        ) : null}
        <button className="min-h-12 rounded-xl bg-brand font-semibold text-on-brand">{t("act.next")}</button>
      </form>
    </main>
  );
}
