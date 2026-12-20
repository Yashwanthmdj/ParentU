import { randomUUID } from "node:crypto";
import { prices } from "../../apps/web/lib/site.ts";
import { describe, expect, it } from "vitest";
import { fails, family, grant, join, linkChild, make, must, premium, service, sql, user } from "../helpers.ts";

describe("accounts and families", () => {
  it("creates an account, a family and several children (1, 2, 3)", async () => {
    const f = await family("Asha", ["Mira", "Dev"]);
    const kids = await must(f.owner.db.from("children").select("name").order("name"));
    expect(kids.map((k) => k.name)).toEqual(["Dev", "Mira"]);
    expect(await must(f.owner.db.from("permission_grants").select("scope").eq("child_id", f.child))).toHaveLength(11);
  });
  it("limits the free plan to one child, even for simultaneous requests", async () => {
    const f = await family("Free", []);
    const r = await Promise.all(["A", "B", "C"].map((n) => f.owner.db.rpc("create_child", { p_family: f.id, p_name: n })));
    expect(r.filter((x) => !x.error)).toHaveLength(1);
    expect(r.find((x) => x.error)!.error!.message).toBe("plan_limit_children");
  });
  it("lets a second parent join with only the access they were given (4)", async () => {
    const f = await family();
    await must(f.owner.db.from("assignments").insert({ family_id: f.id, child_id: f.child, title: "Reading", due_on: "2027-01-05" }).select());
    await must(f.owner.db.from("health_records").insert({ family_id: f.id, child_id: f.child, kind: "history", title: "Asthma", recorded_on: "2026-01-01" }).select());
    const p = await join(f, "parent", [grant(f.child, "profile"), grant(f.child, "education")]);
    expect(await must(p.db.from("assignments").select("title"))).toEqual([{ title: "Reading" }]);
    expect(await must(p.db.from("health_records").select("id"))).toEqual([]);
    expect(await fails(p.db.from("assignments").insert({ family_id: f.id, child_id: f.child, title: "x", due_on: "2027-01-05" }))).toMatch(/row-level security/);
  });
  it("gives no record access from a role or relationship label alone", async () => {
    const f = await family(),
      p = await join(f, "parent", []);
    for (const t of ["children", "assignments", "health_records", "pickup_requests"] as const) expect(await must(p.db.from(t).select("*"))).toEqual([]);
  });
  it("rejects expired, reused, revoked and wrong-person invitations (5)", async () => {
    const f = await family(),
      make1 = async (email: string | null = null) =>
        (await must(f.owner.db.rpc("create_invitation", { p_family: f.id, p_role: "grandparent", p_relationship: null, p_email: email, p_grants: [] }))) as {
          id: string;
          token: string;
        };
    const u = await user("Guest"),
      accept = (token: string) => u.db.rpc("accept_invitation", { p_token: token, p_display_name: "Guest" });
    const expired = await make1();
    await sql("update family_invitations set expires_at = now() - interval '1 minute' where id=$1", [expired.id]);
    expect(await fails(accept(expired.token))).toBe("invitation_expired");
    const revoked = await make1();
    await must(f.owner.db.rpc("revoke_invitation", { p_id: revoked.id }).then((r) => ({ ...r, data: true })));
    expect(await fails(accept(revoked.token))).toBe("invitation_revoked");
    expect(await fails(accept((await make1("someone@example.test")).token))).toBe("invitation_other_email");
    const good = await make1();
    await must(accept(good.token));
    expect(await fails((await user("Other")).db.rpc("accept_invitation", { p_token: good.token, p_display_name: "x" }))).toBe("invitation_used");
    expect(await fails(accept("nope"))).toBe("invitation_invalid");
  });
  it("cuts a removed member off immediately, on the same session (7)", async () => {
    const f = await family(),
      p = await join(f, "parent", [grant(f.child, "profile")]);
    expect(await must(p.db.from("children").select("id"))).toHaveLength(1);
    await f.owner.db.rpc("remove_member", { p_member: p.member });
    for (const t of ["children", "families", "family_members"] as const) expect(await must(p.db.from(t).select("id"))).toEqual([]);
  });
  it("links a child device with a one-time code and keeps it supervised (8)", async () => {
    const f = await family(),
      kid = await linkChild(f);
    expect(await must(kid.db.from("children").select("name"))).toEqual([{ name: "Mira" }]);
    const other = make();
    await other.auth.signInAnonymously();
    expect((await other.rpc("redeem_child_link_code", { p_code: kid.code })).data).toBeNull();
    expect(await fails(kid.db.rpc("create_family", { p_name: "x", p_country: "IN", p_currency: "INR", p_timezone: "UTC", p_display_name: "x" }))).toBe("not_allowed");
    expect(await must(kid.db.from("expenses").select("id"))).toEqual([]);
    await must(f.owner.db.from("assignments").insert({ family_id: f.id, child_id: f.child, title: "Maths", due_on: "2027-01-05" }).select());
    const a = (await must(kid.db.from("assignments").select("id").single())).id;
    expect((await kid.db.from("assignments").update({ title: "hacked" }).eq("id", a).select()).data).toEqual([]);
    expect((await kid.db.rpc("child_set_done", { p_kind: "assignment", p_id: a, p_done: true })).error).toBeNull();
    expect((await must(f.owner.db.from("assignments").select("completed_at").single())).completed_at).not.toBeNull();
    await f.owner.db.rpc("remove_member", { p_member: kid.member });
    expect(await must(kid.db.from("children").select("id"))).toEqual([]);
  });
  it("limits guesses at a link code", async () => {
    const db = make();
    await db.auth.signInAnonymously();
    for (let i = 0; i < 5; i++) expect((await db.rpc("redeem_child_link_code", { p_code: `WRONG${i}` })).data).toBeNull();
    expect(await fails(db.rpc("redeem_child_link_code", { p_code: "WRONG9" }))).toBe("rate_limited");
  });
  it("ends temporary caregiver access at its expiry (21)", async () => {
    const f = await family(),
      until = new Date(Date.now() + 864e5).toISOString(),
      c = await join(f, "caregiver", [grant(f.child, "profile"), grant(f.child, "pickup")], { until });
    expect(await must(c.db.from("children").select("id"))).toHaveLength(1);
    await sql("update family_members set expires_at = now() - interval '1 second' where id=$1", [c.member]);
    expect(await must(c.db.from("children").select("id"))).toEqual([]);
    expect(await fails(f.owner.db.rpc("create_invitation", { p_family: f.id, p_role: "caregiver", p_relationship: null, p_email: null, p_grants: [] }))).toBe("expiry_required");
  });
  it("keeps a permanent manager for every child and protects ownership", async () => {
    const f = await family();
    expect(await fails(f.owner.db.rpc("set_grant", { p_member: f.me, p_child: f.child, p_scope: "manage", p_level: null }))).toBe("last_manager");
    expect(await fails(f.owner.db.rpc("set_grant", { p_member: f.me, p_child: f.child, p_scope: "manage", p_level: "view" }))).toBe("last_manager");
    expect(await fails(f.owner.db.rpc("remove_member", { p_member: f.me }))).toBe("owner_must_transfer");
  });
  it("stops an owner reading a child whose grants were taken away (separated parents)", async () => {
    const f = await family(),
      p = await join(f, "parent", [grant(f.child, "profile", "edit"), grant(f.child, "manage", "edit"), grant(f.child, "health", "edit")]);
    await must(p.db.from("health_records").insert({ family_id: f.id, child_id: f.child, kind: "history", title: "Private", recorded_on: "2026-01-01" }).select());
    expect((await p.db.rpc("set_grant", { p_member: f.me, p_child: f.child, p_scope: "health", p_level: null })).error).toBeNull();
    expect(await must(f.owner.db.from("health_records").select("id"))).toEqual([]);
  });
  it("lists and revokes individual sessions (42)", async () => {
    const u = await user(),
      second = make();
    await second.auth.signInWithPassword({ email: u.email, password: u.password });
    const s = await must(u.db.rpc("my_sessions"));
    expect(s).toHaveLength(2);
    const other = s.find((x) => !x.is_current)!;
    expect(await must(u.db.rpc("revoke_session", { p_id: other.id }))).toBe(true);
    const refreshed = await second.auth.refreshSession();
    expect(refreshed.error).not.toBeNull();
    expect((await u.db.auth.refreshSession()).error).toBeNull();
  });
});

describe("subscriptions", () => {
  const ev = (f: string, over: Record<string, unknown> = {}) =>
    service.rpc("process_billing_event", {
      p_provider: "sandbox",
      p_event_id: crypto.randomUUID(),
      p_type: "activated",
      p_family: f,
      p_period: "month",
      p_period_end: new Date(Date.now() + 864e5).toISOString(),
      p_occurred_at: new Date().toISOString(),
      p_amount_minor: 4900,
      p_currency: "INR",
      p_ref: null,
      p_sandbox: true,
      ...over,
    } as never);
  it("grants entitlements once from a verified event and ignores repeats and stale events (37, 38)", async () => {
    const f = await family("Sub", []),
      id = crypto.randomUUID();
    const first = await Promise.all([1, 2, 3].map(() => ev(f.id, { p_event_id: id })));
    expect(first.map((r) => r.data).sort()).toEqual(["applied", "duplicate", "duplicate"]);
    expect((await must(f.owner.db.rpc("my_entitlements", { p_family: f.id }))) as object).toMatchObject({ plan: "premium", status: "active" });
    expect((await ev(f.id, { p_type: "expired", p_occurred_at: new Date(Date.now() - 864e5).toISOString() })).data).toBe("stale");
  });
  it("never lets a signed-in user grant themselves a plan", async () => {
    const f = await family("Cheat", []);
    const forged = {
      p_provider: "sandbox",
      p_event_id: randomUUID(),
      p_type: "activated",
      p_family: f.id,
      p_period: "year",
      p_period_end: "2099-01-01T00:00:00Z",
      p_occurred_at: new Date().toISOString(),
      p_amount_minor: 49900,
      p_currency: "INR",
      p_ref: null,
      p_sandbox: true,
    };
    expect(await fails(f.owner.db.rpc("process_billing_event", forged as never))).toMatch(/permission denied/); // a complete, valid event, refused because of who sent it
    expect((await must(f.owner.db.rpc("my_entitlements", { p_family: f.id }))) as object).toMatchObject({ plan: "free" });
    expect(
      await fails(
        f.owner.db.from("subscriptions").insert({ family_id: f.id, status: "active", provider: "sandbox", current_period_end: "2099-01-01", last_event_at: "2026-01-01" }),
      ),
    ).toMatch(/permission denied/);
  });
  it("advertises exactly the prices billing uses", async () => {
    const plan = (await must(make().from("plans").select("prices").eq("id", "premium").single())).prices as Record<string, { month: number; year: number }>;
    for (const p of Object.values(prices)) expect(plan[p.currency]).toEqual({ month: p.month, year: p.year });
  });
  it("keeps every record after expiry and only blocks adding more (39)", async () => {
    const f = await family("Keep", ["A", "B"]);
    await must(premium(f.id));
    await ev(f.id, { p_type: "expired", p_period_end: new Date(Date.now() - 1000).toISOString(), p_occurred_at: new Date(Date.now() + 1000).toISOString() });
    expect((await must(f.owner.db.rpc("my_entitlements", { p_family: f.id }))) as object).toMatchObject({ plan: "free" });
    expect(await must(f.owner.db.from("children").select("id"))).toHaveLength(2);
    expect(await fails(f.owner.db.rpc("create_child", { p_family: f.id, p_name: "C" }))).toBe("plan_limit_children");
  });
});
