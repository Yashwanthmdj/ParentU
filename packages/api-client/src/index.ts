// The one data layer used by the mobile and web apps. Every call runs as the signed-in user under row level security.
import {
  addDays,
  circularKey,
  educationCategories,
  examSummary,
  expand,
  formatDate,
  formatMoney,
  inMonth,
  localIn,
  percent,
  subjectHistory,
  todayIn,
  understand,
  type CircularDraft,
  type Currency,
  type EventLike,
  type ExamLike,
  type Recurrence,
} from "@parentos/core";
import { createClient, type SupabaseClient, type SupabaseClientOptions } from "@supabase/supabase-js";
import type { Database, Json } from "./database.ts";
export type { Database, Json };
export type Db = SupabaseClient<Database>;
type Tables = Database["public"]["Tables"];
export type TableName = keyof Tables;
export type Row<N extends TableName> = Tables[N]["Row"];
export type Insert<N extends TableName> = Tables[N]["Insert"];
export type Rpc<N extends keyof Database["public"]["Functions"]> = Database["public"]["Functions"][N];

export const connect = (url: string, key: string, options?: SupabaseClientOptions<"public">): Db => createClient<Database>(url, key, options);
export async function ok<V>(p: PromiseLike<{ data: V; error: unknown }>): Promise<NonNullable<V>> {
  const { data, error } = await p;
  if (error) throw error;
  return data as NonNullable<V>;
}
async function done(p: PromiseLike<{ error: unknown }>): Promise<void> {
  const { error } = await p;
  if (error) throw error;
}
/** Server functions answer with {error: code}; surface the code rather than "non-2xx". */
export async function invoke<R>(db: Db, name: string, body: object): Promise<R> {
  const { data, error } = await db.functions.invoke(name, { body: body as Record<string, unknown> });
  if (!error) return data as R;
  const ctx = (error as { context?: Response }).context,
    code = ctx && "json" in ctx ? ((await ctx.json().catch(() => null)) as { error?: string } | null)?.error : undefined;
  throw new Error(code ?? (error as Error).message);
}
export interface FamilyContext {
  family: Row<"families">;
  me: Row<"family_members">;
  members: Row<"family_members">[];
  children: Row<"children">[];
  grants: Row<"permission_grants">[];
}
export type CalendarEvent = Omit<Row<"calendar_events">, "recurrence"> & EventLike;
export type Exam = Row<"examinations"> & ExamLike;
export interface Entitlements {
  plan: string;
  status: string;
  limits: { max_children: number; storage_mb: number; ai_monthly: number };
  features: string[];
  current_period_end: string | null;
  grace_until: string | null;
}
export interface Answer {
  text: { key: string; params?: Record<string, string | number> };
  rows: { title: string; detail: string; link: string }[];
}
export interface Upload {
  family: string;
  child: string | null;
  title: string;
  category: Row<"documents">["category"];
  mime: string;
  data: ArrayBuffer | Blob;
  size: number;
  sha256: string;
  document?: string;
  expires?: string | null;
}

export function api(db: Db) {
  const list = <N extends TableName>(t: N) => db.from(t as "children").select("*") as unknown as ReturnType<ReturnType<Db["from"]>["select"]>;
  const calendar = async (family: string, from: string, to: string, child?: string | null) => {
    let q = db
      .from("calendar_events")
      .select("*")
      .eq("family_id", family)
      .is("cancelled_at", null)
      .lte("starts_local", `${to}T23:59`)
      .or(`recurrence.not.is.null,starts_local.gte.${addDays(from, -14)}`)
      .limit(1000);
    if (child) q = q.eq("child_id", child);
    const [events, skips] = await Promise.all([ok(q), ok(db.from("event_exceptions").select("event_id,occurrence_on").eq("family_id", family))]);
    return expand(events as unknown as CalendarEvent[], from, to, new Set(skips.map((x) => `${x.event_id}:${x.occurrence_on}`)));
  };
  const exams = async (child: string): Promise<Exam[]> => {
    const [e, r] = await Promise.all([
      ok(db.from("examinations").select("*").eq("child_id", child).order("held_on")),
      ok(db.from("examination_results").select("*").eq("child_id", child).order("subject")),
    ]);
    return e.map((x) => ({ ...x, results: r.filter((y) => y.exam_id === x.id) }));
  };
  return {
    db,
    // ---- generic record access ----
    async rows<N extends TableName>(t: N, match: Partial<Row<N>>, o: { order?: keyof Row<N> & string; desc?: boolean; limit?: number } = {}): Promise<Row<N>[]> {
      let q = list(t);
      for (const [k, v] of Object.entries(match)) q = v === null ? q.is(k, null) : q.eq(k, v as never);
      if (o.order) q = q.order(o.order, { ascending: !o.desc });
      return (await ok(q.limit(o.limit ?? 500))) as unknown as Row<N>[];
    },
    async add<N extends TableName>(t: N, row: Insert<N> | Insert<N>[]): Promise<Row<N>[]> {
      return (await ok(
        db
          .from(t as "children")
          .insert(row as never, { defaultToNull: false })
          .select(),
      )) as unknown as Row<N>[];
    },
    async edit<N extends TableName>(t: N, id: string, patch: Partial<Row<N>>): Promise<void> {
      const r = await ok(
        db
          .from(t as "children")
          .update(patch as never)
          .eq("id", id)
          .select("id"),
      );
      if (!r.length) throw new Error("not_allowed");
    },
    async drop(t: TableName, id: string): Promise<void> {
      const r = await ok(
        db
          .from(t as "children")
          .delete()
          .eq("id", id)
          .select("id"),
      );
      if (!r.length) throw new Error("not_allowed");
    },
    // ---- account and family ----
    async profile() {
      const { data } = await db.auth.getSession();
      if (!data.session) throw new Error("session");
      return ok(db.from("profiles").select("*").eq("user_id", data.session.user.id).single());
    },
    async saveProfile(patch: Tables["profiles"]["Update"]) {
      const { data } = await db.auth.getSession();
      if (!data.session) throw new Error("session");
      return done(db.from("profiles").update(patch).eq("user_id", data.session.user.id));
    },
    async families(): Promise<FamilyContext[]> {
      const { data } = await db.auth.getSession(),
        uid = data.session?.user.id;
      if (!uid) throw new Error("session");
      const [f, m, c, g] = await Promise.all([
        ok(db.from("families").select("*").order("created_at")),
        ok(db.from("family_members").select("*").eq("status", "active").order("created_at")),
        ok(db.from("children").select("*").order("created_at")),
        ok(db.from("permission_grants").select("*").is("revoked_at", null)),
      ]);
      return f.flatMap((family) => {
        const members = m.filter((x) => x.family_id === family.id),
          me = members.find((x) => x.user_id === uid);
        return me ? [{ family, me, members, children: c.filter((x) => x.family_id === family.id), grants: g.filter((x) => x.family_id === family.id) }] : [];
      });
    },
    createFamily: (name: string, country: "IN" | "US", display: string, timezone: string) =>
      ok(db.rpc("create_family", { p_name: name, p_country: country, p_currency: country === "IN" ? "INR" : "USD", p_timezone: timezone, p_display_name: display })),
    createChild: (family: string, name: string, dob: string | null, color: string) => ok(db.rpc("create_child", { p_family: family, p_name: name, p_dob: dob, p_color: color })),
    invite: async (i: { family: string; role: Row<"family_members">["role"]; relationship: string; grants: Json; until: string | null }) =>
      (await ok(
        db.rpc("create_invitation", { p_family: i.family, p_role: i.role, p_relationship: i.relationship, p_email: null, p_grants: i.grants, p_member_expires_at: i.until }),
      )) as { id: string; token: string },
    previewInvite: async (token: string) => (await db.rpc("preview_invitation", { p_token: token })).data as { family_name: string; role: string; status: string } | null,
    acceptInvite: (token: string, name: string) => ok(db.rpc("accept_invitation", { p_token: token, p_display_name: name })),
    invitations: (family: string) =>
      ok(
        db
          .from("family_invitations")
          .select("id,role,relationship,expires_at,created_at")
          .eq("family_id", family)
          .is("accepted_at", null)
          .is("revoked_at", null)
          .gt("expires_at", new Date().toISOString()),
      ),
    revokeInvite: (id: string) => done(db.rpc("revoke_invitation", { p_id: id })),
    removeMember: (id: string) => done(db.rpc("remove_member", { p_member: id })),
    transferOwnership: (family: string, member: string) => done(db.rpc("transfer_ownership", { p_family: family, p_member: member })),
    setGrant: (member: string, child: string, scope: Row<"permission_grants">["scope"], level: "view" | "edit" | null) =>
      done(db.rpc("set_grant", { p_member: member, p_child: child, p_scope: scope, p_level: level })),
    childCode: (child: string) => ok(db.rpc("create_child_link_code", { p_child: child })),
    async linkDevice(code: string) {
      const { data } = await db.auth.getSession();
      if (!data.session) await ok(db.auth.signInAnonymously());
      const r = await db.rpc("redeem_child_link_code", { p_code: code });
      if (r.error) throw r.error;
      return r.data;
    },
    consents: () => ok(db.from("consent_records").select("*").is("withdrawn_at", null)),
    setConsent: (purpose: string, granted: boolean, child?: string) => done(db.rpc("set_consent", { p_purpose: purpose, p_granted: granted, p_child: child ?? null })),
    entitlements: async (family: string) => (await ok(db.rpc("my_entitlements", { p_family: family }))) as unknown as Entitlements,
    sessions: () => ok(db.rpc("my_sessions")),
    revokeSession: (id: string) => ok(db.rpc("revoke_session", { p_id: id })),
    exportData: (family: string) => ok(db.rpc("export_my_data", { p_family: family })),
    deletionPreview: async () => (await ok(db.rpc("deletion_preview"))) as unknown as { blocked_families: string[]; families_to_delete: string[] },
    deleteAccount: (password: string) => invoke<{ deleted: true }>(db, "account-delete", { password }),
    // ---- planning ----
    calendar,
    exams,
    childDone: (kind: "assignment" | "packing" | "task", id: string, v: boolean) => done(db.rpc("child_set_done", { p_kind: kind, p_id: id, p_done: v })),
    packing: (child: string, day: string) => ok(db.from("packing_items").select("*").eq("child_id", child).eq("for_day", day).is("removed_at", null).order("created_at")),
    confirmCircular: async (child: string, source: string, today: string, draft: Omit<CircularDraft, "doubts">, supersedes: string | null) =>
      (await ok(
        db.rpc("confirm_circular", { p_child: child, p_source: source, p_fingerprint: circularKey(source, today), p: draft as unknown as Json, p_supersedes: supersedes }),
      )) as { circular_id: string; duplicate: boolean; added?: number; changed?: number; removed?: number },
    ai: <R>(feature: "circular" | "report_card" | "translate" | "summarize", family: string, text: string, today: string, target?: string) =>
      invoke<{ output: R; cached: boolean }>(db, "ai", { feature, family_id: family, text, today, target }),
    async saveExam(
      family: string,
      child: string,
      exam: { name: string; held_on: string },
      results: { subject: string; marks: number | null; max_marks: number | null; grade: string | null }[],
    ) {
      const x = await ok(
        db
          .from("examinations")
          .insert({ family_id: family, child_id: child, ...exam, confirmed_at: new Date().toISOString() })
          .select()
          .single(),
      );
      const r = await db.from("examination_results").insert(results.map((y) => ({ family_id: family, child_id: child, exam_id: x.id, ...y })));
      if (r.error) {
        await db.from("examinations").delete().eq("id", x.id);
        throw r.error;
      }
    },
    // ---- documents ----
    documents: async (family: string, o: { child?: string; trash?: boolean; search?: string } = {}) => {
      let q = db.from("documents").select("*").eq("family_id", family).order("created_at", { ascending: false }).limit(200);
      q = o.trash ? q.not("deleted_at", "is", null) : q.is("deleted_at", null);
      if (o.child) q = q.eq("child_id", o.child);
      const s = o.search?.replace(/[%_,()\\"*]/g, " ").trim();
      if (s) q = q.or(`title.ilike."%${s}%",ocr_text.ilike."%${s}%"`);
      return ok(q);
    },
    storage: async (family: string) => (await ok(db.rpc("storage_usage", { p_family: family }))) as { used_bytes: number; limit_bytes: number },
    async upload(u: Upload) {
      const r = (await ok(
        db.rpc("begin_document_upload", {
          p_family: u.family,
          p_child: u.child,
          p_title: u.title,
          p_category: u.category,
          p_mime: u.mime,
          p_size: u.size,
          p_sha256: u.sha256,
          p_document: u.document ?? null,
          p_expires_on: u.expires || null,
        }),
      )) as { document_id: string; version_id: string; path: string; duplicate_of: string | null };
      await ok(db.storage.from("vault").upload(r.path, u.data, { contentType: u.mime }));
      const f = await invoke<{ status: string }>(db, "document-finalize", { version_id: r.version_id });
      return { ...r, status: f.status };
    },
    documentUrl: (id: string, action: "preview" | "download") => invoke<{ url: string; mime: string }>(db, "document-url", { document_id: id, action }),
    async media(path: string) {
      return (await ok(db.storage.from("media").createSignedUrl(path, 300))).signedUrl;
    },
    uploadMedia: (path: string, data: ArrayBuffer | Blob, mime: string) => ok(db.storage.from("media").upload(path, data, { contentType: mime })),
    // ---- messages ----
    conversations: (family: string) => ok(db.rpc("conversation_list", { p_family: family })),
    startConversation: (family: string, members: string[], title?: string) => ok(db.rpc("start_conversation", { p_family: family, p_members: members, p_title: title ?? null })),
    messages: (conversation: string, before?: string) => {
      let q = db.from("messages").select("*").eq("conversation_id", conversation).order("created_at", { ascending: false }).limit(30);
      if (before) q = q.lt("created_at", before);
      return ok(q);
    },
    /** A duplicate id means an earlier attempt already arrived, which is success. */
    async send(m: Insert<"messages">) {
      const { error } = await db.from("messages").insert(m);
      if (error && error.code !== "23505") throw error;
    },
    messageAction: (id: string, action: "delete" | "pin" | "unpin") => done(db.rpc("message_action", { p_message: id, p_action: action })),
    react: (message: string, member: string, emoji: Row<"reactions">["emoji"]) => done(db.from("reactions").upsert({ message_id: message, member_id: member, emoji })),
    mark: (conversation: string, read: boolean) => done(db.rpc("mark_conversation", { p_conversation: conversation, p_read: read })),
    mute: (conversation: string, until: string | null) => done(db.rpc("mute_conversation", { p_conversation: conversation, p_until: until })),
    // ---- pickup, location, safety ----
    pickups: (family: string, from = new Date(Date.now() - 12 * 36e5).toISOString()) =>
      ok(db.from("pickup_requests").select("*").eq("family_id", family).gte("window_start", from).order("window_start").limit(100)),
    createPickups: (child: string, assignee: string, starts: string[], place: string, notes: string | null) =>
      ok(db.rpc("create_pickups", { p_child: child, p_assignee: assignee, p_starts: starts, p_minutes: 30, p_place: place, p_notes: notes })),
    pickupStep: (id: string, action: string, version: number, o: { assignee?: string; late?: number } = {}) =>
      ok(db.rpc("pickup_transition", { p_id: id, p_action: action, p_version: version, p_assignee: o.assignee ?? null, p_late: o.late ?? null })),
    share: (member: string, viewers: string[], expires: string | null) => ok(db.rpc("share_location", { p_member: member, p_viewers: viewers, p_expires_at: expires })),
    stopSharing: (member: string) => done(db.rpc("stop_sharing", { p_member: member })),
    reportLocation: async (p: { lat: number; lng: number; accuracy: number; battery: number | null; at: string }) => {
      const { data, error } = await db.rpc("report_location", { p_lat: p.lat, p_lng: p.lng, p_accuracy: p.accuracy, p_battery: p.battery, p_recorded_at: p.at });
      if (error) throw error;
      return data;
    },
    shares: (family: string) =>
      ok(db.from("location_shares").select("*").eq("family_id", family).is("revoked_at", null).or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)),
    checkIn: (family: string, code: string) => ok(db.rpc("check_in", { p_family: family, p_code: code })),
    raise: async (a: { id: string; family: string; test: boolean; lat?: number; lng?: number; at?: string }) => {
      const { data, error } = await db.rpc("raise_emergency", {
        p_id: a.id,
        p_family: a.family,
        p_is_test: a.test,
        p_lat: a.lat ?? null,
        p_lng: a.lng ?? null,
        p_location_at: a.at ?? null,
      });
      if (error) throw error;
      return data;
    },
    respond: (id: string, action: "acknowledge" | "resolve") => done(db.rpc("respond_emergency", { p_alert: id, p_action: action })),
    alertStatus: (id: string) => ok(db.rpc("emergency_status", { p_alert: id })),
    // ---- notifications ----
    notifications: () => ok(db.from("notifications").select("*").order("created_at", { ascending: false }).limit(100)),
    readAll: () => done(db.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null)),
    /** Everything the home screen needs, in one round of parallel requests. */
    async home(x: FamilyContext, now = new Date()) {
      const f = x.family.id,
        today = todayIn(x.family.timezone, now),
        soon = addDays(today, 7);
      const [events, week, slots, assignments, expenses, tasks, pickups, conversations, documents, checkIns, bag] = await Promise.all([
        calendar(f, today, today),
        calendar(f, today, addDays(today, 6)),
        ok(
          db
            .from("timetable_slots")
            .select("*")
            .eq("family_id", f)
            .eq("weekday", new Date(`${today}T00:00Z`).getUTCDay())
            .order("starts"),
        ),
        ok(db.from("assignments").select("*").eq("family_id", f).is("completed_at", null).lte("due_on", soon).order("due_on").limit(20)),
        ok(db.from("expenses").select("*").eq("family_id", f).is("paid_on", null).lte("due_on", soon).order("due_on").limit(20)),
        ok(db.from("tasks").select("*").eq("family_id", f).is("completed_at", null).lte("due_on", soon).order("due_on").limit(20)),
        ok(
          db
            .from("pickup_requests")
            .select("*")
            .eq("family_id", f)
            .gte("window_end", new Date(now.getTime() - 2 * 36e5).toISOString())
            .lte("window_start", new Date(now.getTime() + 7 * 864e5).toISOString())
            .not("status", "in", "(cancelled,expired,completed)")
            .order("window_start"),
        ),
        ok(db.rpc("conversation_list", { p_family: f })),
        ok(
          db
            .from("documents")
            .select("id,title,expires_on")
            .eq("family_id", f)
            .is("deleted_at", null)
            .gte("expires_on", today)
            .lte("expires_on", addDays(today, 60))
            .order("expires_on")
            .limit(5),
        ),
        ok(
          db
            .from("check_ins")
            .select("*")
            .eq("family_id", f)
            .gte("created_at", new Date(now.getTime() - 864e5).toISOString())
            .order("created_at", { ascending: false })
            .limit(50),
        ),
        ok(db.from("packing_items").select("*").eq("family_id", f).eq("for_day", addDays(today, 1)).is("removed_at", null)),
      ]);
      const schedule = [
        ...events.map((o) => ({ key: o.key, time: o.event.all_day ? null : localIn(x.family.timezone, o.start).slice(11), title: o.event.title, child: o.event.child_id })),
        ...slots.map((s) => ({ key: s.id, time: s.starts.slice(0, 5), title: s.title, child: s.child_id as string | null })),
      ].sort((a, b) => (a.time ?? "").localeCompare(b.time ?? ""));
      const notices = await ok(db.from("announcements").select("id,title,body").order("starts_at", { ascending: false }).limit(2));
      return {
        notices,
        today,
        schedule,
        assignments,
        expenses,
        tasks,
        pickups,
        conversations,
        documents,
        checkIns,
        bag,
        week: { events: week.length, tasks: assignments.length + tasks.length, pickups: pickups.length },
      };
    },
    /** Answers from rows this person may read. No model is involved, so nothing can be invented. */
    async answer(q: string, x: FamilyContext, selected: string | null, locale: string): Promise<Answer> {
      const f = x.family.id,
        today = todayIn(x.family.timezone),
        kids = x.children.filter((c) => !c.archived_at),
        subjects = (await ok(db.from("subjects").select("name").eq("family_id", f))).map((s) => s.name),
        u = understand(q, kids, subjects, selected),
        who = (id: string | null) => kids.find((k) => k.id === id)?.name ?? "",
        d = (s: string) => formatDate(s, locale);
      const none: Answer = { text: { key: "ai.none" }, rows: [] },
        found = (rows: Answer["rows"]): Answer => (rows.length ? { text: { key: "ai.a_count", params: { count: rows.length } }, rows } : none);
      if (!u.childId && ["next_exam", "report_card", "compare_subject", "carry_tomorrow"].includes(u.intent) && kids.length > 1)
        return { text: { key: "ai.which_child" }, rows: [] };
      const child = u.childId!,
        link = `/child/${child}`;
      switch (u.intent) {
        case "next_exam": {
          const e = (await calendar(f, today, addDays(today, 365), child)).find((o) => o.event.kind === "exam");
          return e
            ? {
                text: { key: "ai.a_exam", params: { name: e.event.title, date: d(e.date) } },
                rows: [{ title: e.event.title, detail: `${who(child)} · ${d(e.date)}`, link: "/calendar" }],
              }
            : none;
        }
        case "report_card": {
          const e = (await exams(child)).at(-1);
          if (!e) return none;
          return {
            text: { key: "ai.a_percent", params: { exam: e.name, percent: examSummary(e).percent ?? "–" } },
            rows: e.results.map((r) => ({ title: r.subject, detail: r.marks === null ? (r.grade ?? "") : `${r.marks}/${r.max_marks} · ${percent(r)}%`, link })),
          };
        }
        case "compare_subject":
          return found(
            subjectHistory(await exams(child), u.subject ?? "Mathematics")
              .slice(-3)
              .map((h) => ({ title: h.exam, detail: `${h.percent}% · ${d(h.held_on)}`, link })),
          );
        case "spend_month": {
          const r = (
            await ok(
              db
                .from("expenses")
                .select("*")
                .eq("family_id", f)
                .gte("due_on", `${today.slice(0, 7)}-01`)
                .lt("due_on", `${addDays(`${today.slice(0, 7)}-28`, 5).slice(0, 7)}-01`)
                .limit(1000),
            )
          ).filter(
            (e) =>
              e.paid_on &&
              inMonth({ due_on: e.due_on }, today.slice(0, 7)) &&
              (!selected || e.child_id === selected) &&
              (!u.category || (u.category === "education" ? educationCategories.includes(e.category) : e.category === u.category)),
          );
          const cur = x.family.currency as Currency;
          return {
            text: {
              key: "ai.a_spend",
              params: {
                amount: formatMoney(
                  r.filter((e) => e.currency === cur).reduce((n, e) => n + e.amount_minor, 0),
                  cur,
                  locale,
                ),
              },
            },
            rows: r.map((e) => ({ title: e.title, detail: `${formatMoney(e.amount_minor, e.currency, locale)} · ${d(e.due_on)}`, link: "/expenses" })),
          };
        }
        case "carry_tomorrow":
          return found(
            (await ok(db.from("packing_items").select("*").eq("child_id", child).eq("for_day", addDays(today, 1)).is("removed_at", null))).map((p) => ({
              title: `${p.quantity > 1 ? `${p.quantity} × ` : ""}${p.label}`,
              detail: d(p.for_day),
              link,
            })),
          );
        case "expiring_documents":
          return found(
            (
              await ok(
                db.from("documents").select("*").eq("family_id", f).is("deleted_at", null).gte("expires_on", today).lte("expires_on", addDays(today, 90)).order("expires_on"),
              )
            ).map((r) => ({ title: r.title, detail: d(r.expires_on!), link: `/documents/${r.id}` })),
          );
        case "pending_assignments": {
          let k = db.from("assignments").select("*").eq("family_id", f).is("completed_at", null).order("due_on");
          if (u.childId) k = k.eq("child_id", child);
          return found((await ok(k)).map((a) => ({ title: a.title, detail: `${who(a.child_id)} · ${d(a.due_on)}`, link: `/child/${a.child_id}` })));
        }
        case "pickup_today":
          return found(
            (
              await ok(
                db
                  .from("pickup_requests")
                  .select("*")
                  .eq("family_id", f)
                  .gte("window_start", `${addDays(today, -1)}T00:00Z`)
                  .lte("window_start", `${addDays(today, 1)}T23:59Z`)
                  .not("status", "in", "(cancelled,expired)"),
              )
            )
              .filter((p) => todayIn(x.family.timezone, new Date(p.window_start)) === today)
              .map((p) => ({
                title: `${x.members.find((m) => m.id === p.assignee_id)?.display_name ?? ""} → ${who(p.child_id)}`,
                detail: `${localIn(x.family.timezone, new Date(p.window_start)).slice(11)} · ${p.place}`,
                link: `/pickup/${p.id}`,
              })),
          );
        case "schedule":
          return found(
            (await calendar(f, today, addDays(today, 7), selected))
              .slice(0, 20)
              .map((o) => ({ title: o.event.title, detail: `${d(o.date)}${o.event.all_day ? "" : ` · ${o.event.starts_local.slice(11, 16)}`}`, link: "/calendar" })),
          );
        default: {
          const w = q.replace(/[%_,()\\"*?]/g, " ").trim();
          if (w.length < 2) return none;
          const like = `%${w}%`;
          const [docs, ev, as, mem] = await Promise.all([
            ok(db.from("documents").select("id,title").eq("family_id", f).is("deleted_at", null).ilike("title", like).limit(10)),
            ok(db.from("calendar_events").select("id,title,starts_local").eq("family_id", f).is("cancelled_at", null).ilike("title", like).limit(10)),
            ok(db.from("assignments").select("id,title,due_on,child_id").eq("family_id", f).ilike("title", like).limit(10)),
            ok(db.from("memories").select("id,title,happened_on").eq("family_id", f).ilike("title", like).limit(10)),
          ]);
          return found([
            ...docs.map((r) => ({ title: r.title, detail: "", link: `/documents/${r.id}` })),
            ...ev.map((r) => ({ title: r.title, detail: d(r.starts_local.slice(0, 10)), link: "/calendar" })),
            ...as.map((r) => ({ title: r.title, detail: d(r.due_on), link: `/child/${r.child_id}` })),
            ...mem.map((r) => ({ title: r.title, detail: d(r.happened_on), link: "/memories" })),
          ]);
        }
      }
    },
  };
}
export type Api = ReturnType<typeof api>;
/** Whether this person may use a scope. Used only to hide controls; the database is what enforces it. */
export function canUse(x: FamilyContext, child: string | null, scope: Row<"permission_grants">["scope"], edit = false): boolean {
  if (!child) return ["owner", "parent", "guardian"].includes(x.me.role);
  return (
    x.grants.some(
      (g) => g.member_id === x.me.id && g.child_id === child && g.scope === scope && (!edit || g.level === "edit") && (!g.expires_at || Date.parse(g.expires_at) > Date.now()),
    ) ||
    (!edit && x.me.child_id === child && ["profile", "education", "calendar", "pickup"].includes(scope))
  );
}
export type { Recurrence };
