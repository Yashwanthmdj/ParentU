import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { fails, family, make, must, sql, user } from "../helpers.ts";

describe("tenant isolation (6)", () => {
  it("every public table has RLS on, and none is readable without signing in except plans", async () => {
    expect(await sql("select relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and relkind='r' and not relrowsecurity")).toEqual([]);
    expect(
      (await sql<{ t: string }>("select distinct table_name t from information_schema.role_table_grants where grantee='anon' and table_schema='public'")).map((x) => x.t),
    ).toEqual(["plans"]);
  });
  it("another family sees and changes nothing in any table", async () => {
    const a = await family("Victim"),
      b = await family("Attacker"),
      f = { family_id: a.id, child_id: a.child };
    await must(
      a.owner.db
        .from("health_records")
        .insert({ ...f, kind: "history", title: "x", recorded_on: "2026-01-01" })
        .select(),
    );
    await must(
      a.owner.db
        .from("expenses")
        .insert({ ...f, title: "x", category: "food", amount_minor: 1, currency: "INR", due_on: "2026-01-01" })
        .select(),
    );
    await must(
      a.owner.db
        .from("calendar_events")
        .insert({ ...f, title: "x", starts_local: "2026-01-01T10:00", timezone: "UTC" })
        .select(),
    );
    await must(
      a.owner.db
        .from("memories")
        .insert({ ...f, title: "x", happened_on: "2026-01-01" })
        .select(),
    );
    const tables = (
      await sql<{ t: string }>(
        "select table_name t from information_schema.columns where table_schema='public' and column_name='family_id' and table_name in (select distinct table_name from information_schema.role_table_grants where grantee='authenticated' and privilege_type='SELECT')",
      )
    ).map((x) => x.t);
    expect(tables.length).toBeGreaterThan(40);
    for (const t of tables) {
      const r = await b.owner.db
        .from(t as "children")
        .select("*")
        .eq("family_id", a.id);
      if (t === "family_invitations") continue;
      expect(r.error, t).toBeNull();
      expect(r.data, t).toEqual([]);
    }
    for (const t of ["health_records", "expenses", "calendar_events", "memories", "assignments"] as const)
      expect((await b.owner.db.from(t).delete().eq("family_id", a.id).select()).data).toEqual([]);
    expect(await fails(b.owner.db.from("expenses").insert({ ...f, title: "x", category: "food", amount_minor: 1, currency: "INR", due_on: "2026-01-01" }))).toMatch(
      /row-level security/,
    );
  });
  it("cannot attach one family's child to another family's row", async () => {
    const a = await family("A"),
      b = await family("B");
    expect(await fails(b.owner.db.from("assignments").insert({ family_id: b.id, child_id: a.child, title: "x", due_on: "2026-01-01" }))).toBeTruthy();
  });
  it("cannot write membership, grants or audit rows directly", async () => {
    const a = await family("A"),
      u = await user("Mallory");
    expect(await fails(u.db.from("family_members").insert({ family_id: a.id, user_id: u.id, role: "owner", display_name: "x" }))).toMatch(/permission denied/);
    expect(await fails(u.db.from("permission_grants").insert({ family_id: a.id, child_id: a.child, member_id: a.me, scope: "health" }))).toMatch(/permission denied/);
    expect(await fails(u.db.rpc("set_grant", { p_member: a.me, p_child: a.child, p_scope: "health", p_level: "edit" }))).toBe("not_allowed");
    expect(await fails(a.owner.db.from("audit_logs").delete().eq("family_id", a.id))).toMatch(/permission denied/);
  });
  it("keeps server-only functions away from users", async () => {
    const u = await user();
    for (const [fn, args] of [
      [
        "process_billing_event",
        {
          p_provider: "x",
          p_event_id: "x",
          p_type: "activated",
          p_family: u.id,
          p_period: "month",
          p_period_end: "2099-01-01",
          p_occurred_at: "2026-01-01",
          p_amount_minor: 0,
          p_currency: "INR",
          p_ref: "",
          p_sandbox: false,
        },
      ],
      ["prepare_account_deletion", { p_user: u.id }],
      ["claim_deliveries", { p_limit: 1 }],
      ["run_due_jobs", {}],
      ["finish_delivery", { p_id: u.id, p_ok: true }],
    ] as const)
      expect(await fails(u.db.rpc(fn as "run_due_jobs", args as never)), fn).toMatch(/permission denied/);
  });
  it("accepts a forged token from nobody", async () => {
    const db = make();
    const r = await db.from("children").select("id").setHeader("Authorization", "Bearer eyJhbGciOiJub25lIn0.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.");
    expect(r.error).not.toBeNull();
  });
});

const totp = (secret: string) => {
  const a = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567",
    bits = [...secret].map((c) => a.indexOf(c).toString(2).padStart(5, "0")).join(""),
    key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2))),
    m = Buffer.alloc(8);
  m.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = createHmac("sha1", key).update(m).digest(),
    o = h[19]! & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, "0");
};
describe("administrators (45)", () => {
  it("need a role and a second factor, get aggregates only, and are audited", async () => {
    const f = await family("Private"),
      admin = await user("Admin");
    expect(await fails(admin.db.rpc("admin_overview"))).toBe("mfa_required");
    await sql("insert into platform_admins values ($1,'super')", [admin.id]);
    expect(await fails(admin.db.rpc("admin_overview"))).toBe("mfa_required");
    const e = await admin.db.auth.mfa.enroll({ factorType: "totp" });
    if (e.error) throw e.error;
    const v = await admin.db.auth.mfa.challengeAndVerify({ factorId: e.data.id, code: totp(e.data.totp.secret) });
    expect(v.error).toBeNull();
    const o = (await must(admin.db.rpc("admin_overview"))) as Record<string, unknown>;
    expect(o.families).toBeGreaterThan(0);
    expect(JSON.stringify(o)).not.toContain("Mira");
    for (const t of ["children", "health_records", "latest_locations", "messages", "documents", "families", "expenses"] as const)
      expect(await must(admin.db.from(t).select("*"))).toEqual([]);
    expect(await fails(admin.db.rpc("admin_find_account", { p_email: f.owner.email, p_reason: "hi" }))).toBe("reason_required");
    const a = (await must(admin.db.rpc("admin_find_account", { p_email: f.owner.email, p_reason: "Ticket 12: cannot sign in" }))) as Record<string, unknown>;
    expect(Object.keys(a).sort()).toEqual(["created_at", "email_confirmed", "family_count", "suspended", "user_id"]);
    expect((await admin.db.rpc("admin_action", { p_action: "account.suspend", p_subject: f.owner.id, p_value: { reason: "Ticket 12: compromised" } })).error).toBeNull();
    expect((await make().auth.signInWithPassword(f.owner)).error).not.toBeNull();
    await admin.db.rpc("admin_action", { p_action: "account.restore", p_subject: f.owner.id, p_value: {} });
    expect((await make().auth.signInWithPassword(f.owner)).error).toBeNull();
    // Website messages carry the address the visitor typed. Tickets from signed-in people never do.
    await must(
      make()
        .rpc("submit_public_form", { p_kind: "contact", p_email: "visitor@example.test", p_client: admin.id, p_subject: `Web ${admin.id}`, p_body: "Hello" })
        .then((r) => ({ ...r, data: true })),
    );
    await must(
      f.owner.db
        .from("support_tickets")
        .insert({ subject: `App ${admin.id}`, body: "Hello" })
        .select(),
    );
    const tickets = (await must(admin.db.rpc("admin_list", { p_kind: "tickets" }))) as { subject: string; contact_email: string | null }[];
    expect(tickets.find((x) => x.subject === `Web ${admin.id}`)?.contact_email).toBe("visitor@example.test");
    expect(tickets.find((x) => x.subject === `App ${admin.id}`)?.contact_email).toBeNull();
    expect(((await must(admin.db.rpc("admin_list", { p_kind: "audit" }))) as { action: string }[]).map((x) => x.action)).toEqual(
      expect.arrayContaining(["account.lookup", "account.suspend", "account.restore"]),
    );
  });
});
describe("table-wide reads", () => {
  it("narrow to the caller's own rows before any per-row permission check", async () => {
    const open = (
      await sql(`select t.tablename from pg_tables t where t.schemaname = 'public'
        and exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = t.tablename)
        and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = t.tablename and p.permissive = 'RESTRICTIVE')
        and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = t.tablename and p.qual like '%user_id = auth.uid()%') order by 1`)
    ).map((r) => r.tablename);
    // Shared by everyone, or found by who created the row. A new family table here means a missing family_first policy.
    expect(open).toEqual(["announcements", "feature_flags", "plans"]);
  });
});
