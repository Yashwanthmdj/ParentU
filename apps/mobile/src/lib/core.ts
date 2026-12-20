import NetInfo from "@react-native-community/netinfo";
import { api, canUse, connect, type FamilyContext, type Row } from "@parentos/api-client";
import { errorKey } from "@parentos/core";
import { isLocale, translator, type Locale, type T } from "@parentos/i18n";
import { onlineManager, QueryClient, useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { getLocales } from "expo-localization";
import { createContext, useContext, useEffect, useMemo } from "react";
import { Platform } from "react-native";
import { create } from "zustand";
import { authStorage, clearStore, readStore, writeStore } from "./store";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL,
  key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
if (!url || !key) throw new Error("Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY. Run pnpm db:start for local values.");
export const db = connect(url, key, {
  auth: { ...(authStorage && { storage: authStorage }), persistSession: true, autoRefreshToken: true, detectSessionInUrl: Platform.OS === "web" },
});
export const client = api(db);
export const queries = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, gcTime: 864e5, retry: (n, e) => n < 2 && errorKey(e) === "error.network", networkMode: "offlineFirst" },
    mutations: { networkMode: "always" },
  },
});

// ---- app state ----
interface AppState {
  ready: boolean;
  userId: string | null;
  familyId: string | null;
  locale: Locale;
  online: boolean;
  toast: { text: string; bad?: boolean; id: number } | null;
  set(p: Partial<AppState>): void;
  say(text: string, bad?: boolean): void;
}
const device = getLocales()[0]?.languageCode;
export const useApp = create<AppState>((set) => ({
  ready: false,
  userId: null,
  familyId: null,
  locale: isLocale(device) ? device : "en",
  online: true,
  toast: null,
  set,
  say: (text, bad) => set({ toast: { text, bad, id: Date.now() } }),
}));
export const useT = (): T => {
  const l = useApp((s) => s.locale);
  return useMemo(() => translator(l), [l]);
};
NetInfo.addEventListener((s) => {
  const online = s.isConnected !== false;
  onlineManager.setOnline(online);
  useApp.getState().set({ online });
  if (online) void flush();
});

// ---- offline copy: only what is useful without a connection, encrypted on phones ----
const keep = new Set(["profile", "families", "home", "contacts", "kid"]);
queries.getQueryCache().subscribe((e) => {
  if (e.type === "updated" && e.action.type === "success" && keep.has(String(e.query.queryKey[0]))) void writeStore(`q:${JSON.stringify(e.query.queryKey)}`, e.query.state.data);
});
/** A key must always hold the same shape: two screens that load different data need different keys. The first part is what `refresh` matches. */
export function useData<V>(k: readonly unknown[], fn: () => Promise<V>, o: { enabled?: boolean; every?: number } = {}): UseQueryResult<V> {
  const qc = useQueryClient(),
    id = JSON.stringify(k);
  useEffect(() => {
    if (keep.has(String(k[0])) && qc.getQueryData(k) === undefined)
      void readStore<V>(`q:${id}`).then((v) => {
        if (v !== null && qc.getQueryData(k) === undefined) qc.setQueryData(k, v, { updatedAt: 1 });
      });
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps -- id is the serialised key
  return useQuery({ queryKey: k, queryFn: fn, enabled: o.enabled, refetchInterval: o.every });
}
export const refresh = (...names: string[]) => Promise.all(names.map((n) => queries.invalidateQueries({ queryKey: [n] })));
/** Runs a change, reports the result honestly, then refreshes what it touched. */
export async function act(fn: () => Promise<unknown>, names: string[] = [], success?: string): Promise<boolean> {
  const s = useApp.getState(),
    t = translator(s.locale);
  try {
    await fn();
    if (success) s.say(t(success));
    void refresh(...names);
    return true;
  } catch (e) {
    const k = errorKey(e);
    s.say(t(k), true);
    if (k === "error.stale_version") void refresh(...names);
    return false;
  }
}

// ---- outbox: messages and ticks made offline ----
export type Pending =
  | { id: string; kind: "message"; payload: Parameters<typeof client.send>[0]; failed?: boolean }
  | { id: string; kind: "done"; payload: ["assignment" | "packing" | "task", string, boolean]; failed?: boolean };
export const useOutbox = create<{ items: Pending[] }>(() => ({ items: [] }));
const setItems = (items: Pending[]) => {
  useOutbox.setState({ items });
  void writeStore("outbox", items);
};
export function enqueue(p: Pending) {
  setItems([...useOutbox.getState().items.filter((x) => x.id !== p.id), p]);
  void flush();
}
export const discard = (id: string) => setItems(useOutbox.getState().items.filter((x) => x.id !== id));
let flushing = false;
export async function flush(retryFailed = false) {
  if (flushing || !useApp.getState().userId) return;
  flushing = true;
  try {
    for (const p of [...useOutbox.getState().items]) {
      if (p.failed && !retryFailed) continue;
      try {
        await (p.kind === "message" ? client.send(p.payload) : client.childDone(...p.payload));
        discard(p.id);
      } catch (e) {
        if (errorKey(e) === "error.network") break;
        setItems(useOutbox.getState().items.map((x) => (x.id === p.id ? { ...x, failed: true } : x)));
      } // refused by the server: shown as not sent
    }
    await refresh("messages", "conversations", "kid");
  } finally {
    flushing = false;
  }
}
setInterval(() => {
  if (useOutbox.getState().items.some((x) => !x.failed)) void flush();
}, 8000);

// ---- session ----
export async function boot() {
  const s = useApp.getState(),
    [outbox, familyId] = await Promise.all([readStore<Pending[]>("outbox"), readStore<string>("family")]);
  if (outbox) useOutbox.setState({ items: outbox });
  const { data } = await db.auth.getSession();
  s.set({ userId: data.session?.user.id ?? null, familyId, ready: true });
  db.auth.onAuthStateChange((event, session) => {
    const before = useApp.getState().userId,
      now = session?.user.id ?? null;
    if (before !== now) {
      useApp.getState().set({ userId: now, ...(now ? {} : { familyId: null }) });
      if (!now || before) {
        queries.clear();
        void clearStore();
        useOutbox.setState({ items: [] });
      }
    }
    if (event === "SIGNED_IN") void flush();
  });
}
export const useProfile = () => {
  const u = useApp((s) => s.userId);
  return useData(["profile", u], () => client.profile(), { enabled: !!u });
};
export function useFamilies() {
  const u = useApp((s) => s.userId);
  return useData(["families", u], () => client.families(), { enabled: !!u, every: 60_000 }); // access can end at any moment, so never trust a saved copy for long
}
/**
 * What the signed-in gate checked, handed down to the screens it lets through. Screens must not read these from the query cache themselves:
 * when access ends, a screen could then redraw with the emptied list a moment before the gate takes it away, and crash the app.
 */
export const Session = createContext<{ profile: Row<"profiles">; families: FamilyContext[] } | null>(null);
export function useMe(): Row<"profiles"> {
  const s = useContext(Session);
  if (!s) throw new Error("no_session");
  return s.profile;
}
/** The family on screen. Only render under the signed-in gate, which guarantees one exists. */
export function useFamily(): FamilyContext {
  const all = useContext(Session)?.families,
    id = useApp((s) => s.familyId),
    x = all?.find((f) => f.family.id === id) ?? all?.[0];
  if (!x) throw new Error("no_family");
  return x;
}
export const useKids = () => useFamily().children.filter((c) => !c.archived_at);
export const useCan = () => {
  const f = useFamily();
  return (child: string | null, scope: Row<"permission_grants">["scope"], edit = false) => canUse(f, child, scope, edit);
};
export const memberName = (f: FamilyContext, id: string | null | undefined) => f.members.find((m) => m.id === id)?.display_name ?? "–";

/** Live updates arrive as a hint to refetch, so every row still passes through the database's own checks. */
const watched: [string, string[]][] = [
  ["messages", ["messages", "conversations", "home"]],
  ["reactions", ["messages"]],
  ["conversation_members", ["messages", "conversations"]],
  ["notifications", ["notifications"]],
  ["pickup_requests", ["pickups", "home", "kid"]],
  ["latest_locations", ["locations"]],
  ["location_shares", ["locations", "kid"]],
  ["check_ins", ["home"]],
  ["emergency_deliveries", ["alert"]],
  ["emergency_alerts", ["alert"]],
  ["packing_items", ["home", "packing", "kid"]],
  ["calendar_events", ["home", "calendar"]],
  ["tasks", ["home", "tasks", "kid"]],
  ["family_members", ["families"]],
];
export function useLive(userId: string | null) {
  useEffect(() => {
    if (!userId) return;
    let ch = db.channel(`live:${userId}`),
      timer: ReturnType<typeof setTimeout> | undefined;
    const dirty = new Set<string>();
    for (const [table, names] of watched)
      ch = ch.on("postgres_changes", { event: "*", schema: "public", table }, () => {
        names.forEach((n) => dirty.add(n));
        clearTimeout(timer);
        timer = setTimeout(() => {
          void refresh(...dirty);
          dirty.clear();
        }, 150);
      });
    // Anything that changed before the connection was up, or while it was down, was missed: ask again once it is live.
    ch.subscribe((st) => void (st === "SUBSCRIBED" && queries.invalidateQueries()));
    return () => {
      clearTimeout(timer);
      void db.removeChannel(ch);
    };
  }, [userId]);
}
