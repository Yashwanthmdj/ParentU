import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { url } from "../../scripts/stack/config.mjs";
import { type Client, fails, family, grant, join, keys, linkChild, must, premium, sql } from "../helpers.ts";
const until = async (fn: () => boolean) => {
  for (let i = 0; i < 60 && !fn(); i++) await new Promise((r) => setTimeout(r, 50));
  return fn();
};
async function watch(db: Client, table: string) {
  const seen: { new: Record<string, unknown> }[] = [];
  await db.realtime.setAuth((await db.auth.getSession()).data.session!.access_token);
  const ch = db
    .channel(`t-${randomUUID()}`)
    .on("postgres_changes" as never, { event: "*", schema: "public", table } as never, (p: { new: Record<string, unknown> }) => seen.push(p));
  await new Promise<void>((ok, no) => ch.subscribe((s, e) => (s === "SUBSCRIBED" ? ok() : s === "CHANNEL_ERROR" ? no(e) : null)));
  return { seen, stop: () => db.removeChannel(ch) };
}
const hours = (n: number) => new Date(Date.now() + n * 36e5).toISOString();

describe("messaging", () => {
  it("delivers in real time to members and to nobody else (15, 16)", async () => {
    const f = await family(),
      p = await join(f, "parent", []),
      x = await join(f, "grandparent", [], { name: "Nani" }),
      c = await must(f.owner.db.rpc("start_conversation", { p_family: f.id, p_members: [p.member] }));
    const a = await watch(p.db, "messages"),
      b = await watch(x.db, "messages"),
      id = randomUUID();
    await must(f.owner.db.from("messages").insert({ id, conversation_id: c, family_id: f.id, sender_id: f.me, body: "Running late" }).select());
    expect(await until(() => a.seen.length > 0)).toBe(true);
    expect(a.seen[0]!.new.body).toBe("Running late");
    expect(b.seen).toEqual([]);
    expect(await must(x.db.from("messages").select("id"))).toEqual([]);
    expect(await must(p.db.rpc("conversation_list", { p_family: f.id }))).toMatchObject([{ unread: 1, last_body: "Running late" }]);
    const n = await must(p.db.from("notifications").select("template,params"));
    expect(JSON.stringify(n)).not.toContain("Running late");
    expect(n[0]!.params).toEqual({ sender: "Asha" });
    await p.db.rpc("mark_conversation", { p_conversation: c, p_read: true });
    expect(await must(p.db.rpc("conversation_list", { p_family: f.id }))).toMatchObject([{ unread: 0 }]);
    await a.stop();
    await b.stop();
  });
  it("treats a replayed offline message as the same message (17, 41)", async () => {
    const f = await family(),
      p = await join(f, "parent", []),
      c = await must(f.owner.db.rpc("start_conversation", { p_family: f.id, p_members: [p.member] })),
      m = { id: randomUUID(), conversation_id: c, family_id: f.id, sender_id: f.me, body: "Once" };
    const r = await Promise.all([1, 2, 3].map(() => f.owner.db.from("messages").insert(m)));
    expect(r.filter((x) => !x.error)).toHaveLength(1);
    expect(r.filter((x) => x.error?.code === "23505")).toHaveLength(2);
    expect(await fails(p.db.from("messages").insert({ ...m, id: randomUUID(), body: "forged" }))).toMatch(/row-level security/);
    expect(await fails(p.db.rpc("message_action", { p_message: m.id, p_action: "delete" }))).toBe("not_allowed");
    expect((await f.owner.db.rpc("message_action", { p_message: m.id, p_action: "delete" })).error).toBeNull();
    expect((await must(p.db.from("messages").select("body").single())).body).toBeNull();
  });
  it("restricts who may talk to a child, and stops at once when permission goes", async () => {
    const f = await family(),
      kid = await linkChild(f),
      g = await join(f, "grandparent", [grant(f.child, "messages")]),
      no = await join(f, "caregiver", [], { name: "Sitter", until: hours(24) });
    expect(await fails(no.db.rpc("start_conversation", { p_family: f.id, p_members: [kid.member] }))).toBe("child_contact_not_authorised");
    const c = await must(g.db.rpc("start_conversation", { p_family: f.id, p_members: [kid.member] }));
    await must(kid.db.from("messages").insert({ id: randomUUID(), conversation_id: c, family_id: f.id, sender_id: kid.member, kind: "quick", body: "home" }).select());
    expect(await must(g.db.from("messages").select("id"))).toHaveLength(1);
    await f.owner.db.rpc("set_grant", { p_member: g.member, p_child: f.child, p_scope: "messages", p_level: null });
    expect(await must(g.db.from("messages").select("id"))).toEqual([]);
  });
});

describe("pickup", () => {
  it("runs request, accept, travel, arrival, collection and drop-off in order (18)", async () => {
    const f = await family(),
      p = await join(f, "parent", [grant(f.child, "pickup")]),
      live = await watch(f.owner.db, "pickup_requests"),
      [id] = await must(f.owner.db.rpc("create_pickups", { p_child: f.child, p_assignee: p.member, p_starts: [hours(2)], p_minutes: 30, p_place: "School" }));
    let v = 1;
    for (const [action, status] of [
      ["accept", "accepted"],
      ["start", "on_the_way"],
      ["arrive", "arrived"],
      ["confirm", "confirmed"],
      ["complete", "completed"],
    ] as const)
      expect(await must(p.db.rpc("pickup_transition", { p_id: id!, p_action: action, p_version: v++ }))).toMatchObject({ status });
    expect(await until(() => live.seen.some((s) => s.new.status === "completed"))).toBe(true);
    expect(await must(f.owner.db.from("pickup_events").select("action").order("id"))).toHaveLength(6);
    expect(await fails(p.db.rpc("pickup_transition", { p_id: id!, p_action: "cancel", p_version: v }))).toBe("invalid_transition");
    await live.stop();
  });
  it("supports declining and asking someone else (19)", async () => {
    const f = await family(),
      p = await join(f, "parent", [grant(f.child, "pickup")]),
      g = await join(f, "grandparent", [grant(f.child, "pickup")], { name: "Nana" }),
      [id] = await must(f.owner.db.rpc("create_pickups", { p_child: f.child, p_assignee: p.member, p_starts: [hours(2)], p_minutes: 30, p_place: "School" }));
    await must(p.db.rpc("pickup_transition", { p_id: id!, p_action: "decline", p_version: 1 }));
    expect(await fails(g.db.rpc("pickup_transition", { p_id: id!, p_action: "reassign", p_version: 2, p_assignee: g.member }))).toBe("invalid_transition");
    expect(await must(f.owner.db.rpc("pickup_transition", { p_id: id!, p_action: "reassign", p_version: 2, p_assignee: g.member }))).toMatchObject({
      status: "reassigned",
      assignee_id: g.member,
    });
    expect(await fails(p.db.rpc("pickup_transition", { p_id: id!, p_action: "accept", p_version: 3 }))).toBe("invalid_transition");
  });
  it("lets one of several simultaneous plans win (20, 44)", async () => {
    const f = await family(),
      at = hours(3),
      r = await Promise.all([1, 2, 3, 4].map(() => f.owner.db.rpc("create_pickups", { p_child: f.child, p_assignee: f.me, p_starts: [at], p_minutes: 30, p_place: "School" })));
    expect(r.filter((x) => !x.error)).toHaveLength(1);
    expect(r.find((x) => x.error)!.error!.message).toBe("pickup_conflict");
    const id = r.find((x) => x.data)!.data![0]!,
      moves = await Promise.all([1, 2].map(() => f.owner.db.rpc("pickup_transition", { p_id: id, p_action: "start", p_version: 1 })));
    expect(moves.filter((m) => m.error).map((m) => m.error!.message)).toEqual(["stale_version"]);
  });
  it("only accepts an assignee whose permission lasts until the pickup", async () => {
    const f = await family(),
      c = await join(f, "caregiver", [grant(f.child, "pickup")], { until: hours(1) });
    expect(await fails(f.owner.db.rpc("create_pickups", { p_child: f.child, p_assignee: c.member, p_starts: [hours(5)], p_minutes: 30, p_place: "School" }))).toBe(
      "assignee_not_authorised",
    );
    expect(await fails(f.owner.db.rpc("create_pickups", { p_child: f.child, p_assignee: f.me, p_starts: [hours(5), hours(29)], p_minutes: 30, p_place: "School" }))).toBe(
      "premium_required",
    );
    await must(premium(f.id));
    expect(await must(f.owner.db.rpc("create_pickups", { p_child: f.child, p_assignee: f.me, p_starts: [hours(5), hours(29)], p_minutes: 30, p_place: "School" }))).toHaveLength(2);
  });
});

describe("location", () => {
  const home = { lat: 17.385, lng: 78.4867 },
    at = (db: Client, lat: number, lng: number, o: { acc?: number; ago?: number; bat?: number } = {}) =>
      must(
        db.rpc("report_location", { p_lat: lat, p_lng: lng, p_accuracy: o.acc ?? 10, p_battery: o.bat ?? 80, p_recorded_at: new Date(Date.now() - (o.ago ?? 0)).toISOString() }),
      );
  it("shows a position only to chosen people and erases it on stop (22, 24)", async () => {
    const f = await family(),
      a = await join(f, "parent", []),
      b = await join(f, "parent", [], { name: "Other" });
    expect((await f.owner.db.rpc("report_location", { p_lat: 1, p_lng: 1, p_accuracy: 5, p_battery: 50, p_recorded_at: new Date().toISOString() })).data).toBe(0);
    await must(f.owner.db.rpc("share_location", { p_member: f.me, p_viewers: [a.member] }));
    expect(await at(f.owner.db, home.lat, home.lng)).toBe(1);
    expect(await must(a.db.from("latest_locations").select("member_id"))).toHaveLength(1);
    expect(await must(b.db.from("latest_locations").select("member_id"))).toEqual([]);
    await f.owner.db.rpc("stop_sharing", { p_member: f.me });
    expect(await must(a.db.from("latest_locations").select("member_id"))).toEqual([]);
    expect(await sql("select 1 from latest_locations where member_id=$1", [f.me])).toEqual([]);
  });
  it("ignores older points and clamps a fast clock (25)", async () => {
    const f = await family(),
      a = await join(f, "parent", []);
    await must(f.owner.db.rpc("share_location", { p_member: f.me, p_viewers: [a.member] }));
    await at(f.owner.db, 10, 10, { ago: -36e5 });
    await at(f.owner.db, 20, 20, { ago: 6e5 });
    const l = await must(a.db.from("latest_locations").select("lat,recorded_at").single());
    expect(l.lat).toBe(10);
    expect(Date.parse(l.recorded_at)).toBeLessThanOrEqual(Date.now() + 2000);
  });
  it("announces one arrival and suppresses repeats and edge jitter (26, 27)", async () => {
    const f = await family(),
      a = await join(f, "parent", []);
    await must(
      f.owner.db
        .from("saved_places")
        .insert({ family_id: f.id, name: "School", kind: "school", ...home, radius_m: 150 })
        .select(),
    );
    await must(f.owner.db.rpc("share_location", { p_member: f.me, p_viewers: [a.member] }));
    await at(f.owner.db, home.lat + 0.02, home.lng, { ago: 6e4 });
    await at(f.owner.db, home.lat, home.lng, { ago: 5e4 });
    await at(f.owner.db, home.lat, home.lng, { ago: 4e4 });
    await at(f.owner.db, home.lat + 0.0014, home.lng, { ago: 3e4 });
    await at(f.owner.db, home.lat, home.lng, { acc: 900, ago: 2e4 });
    expect((await must(a.db.from("notifications").select("template,params"))).map((n) => n.template)).toEqual(["location.arrived"]);
    expect(await must(a.db.from("geofence_events").select("kind"))).toEqual([{ kind: "arrived" }]);
  });
  it("keeps a child's location off until region, consent and permission all allow it", async () => {
    const f = await family(),
      kid = await linkChild(f),
      g = await join(f, "grandparent", [grant(f.child, "profile")]),
      share = (v: string) => f.owner.db.rpc("share_location", { p_member: kid.member, p_viewers: [v] });
    await sql("update families set country='US' where id=$1", [f.id]);
    await sql("update feature_flags set enabled=true, regions='{IN}' where key='child_location'");
    expect(await fails(share(f.me))).toBe("region_not_enabled");
    await sql("update families set country='IN' where id=$1", [f.id]);
    expect(await fails(share(f.me))).toBe("consent_required");
    await f.owner.db.rpc("set_consent", { p_purpose: "child_location", p_granted: true, p_child: f.child });
    expect(await fails(share(g.member))).toBe("viewer_not_authorised");
    await must(share(f.me));
    expect(await at(kid.db, 1, 1)).toBe(1);
    expect(await must(kid.db.from("location_shares").select("viewer_id"))).toEqual([{ viewer_id: f.me }]);
    await f.owner.db.rpc("set_consent", { p_purpose: "child_location", p_granted: false, p_child: f.child });
    expect(await must(f.owner.db.from("latest_locations").select("lat"))).toEqual([]);
  });
});

describe("emergency", () => {
  const run = () => fetch(`${url}/functions/v1/jobs`, { method: "POST", headers: { "x-jobs-secret": keys.jobs } });
  it("raises a marked test once, reports each delivery honestly and records acknowledgement (28, 29)", async () => {
    const f = await family(),
      kid = await linkChild(f),
      p = await join(f, "parent", [grant(f.child, "messages")]),
      q = await join(f, "grandparent", [grant(f.child, "messages")], { name: "Nani" }),
      id = randomUUID(),
      raise = () => kid.db.rpc("raise_emergency", { p_id: id, p_family: f.id, p_is_test: true });
    await p.db.rpc("register_push_token", { p_token: `local-ok-${id}`, p_platform: "android" });
    await q.db.rpc("register_push_token", { p_token: `local-fail-${id}`, p_platform: "ios" });
    expect(await must(raise())).toBe(3);
    expect(await must(raise())).toBe(3);
    expect((await must(p.db.from("notifications").select("template"))).map((n) => n.template)).toEqual(["sos.test"]);
    for (let i = 0; i < 5; i++) {
      await run();
      await sql("update notification_deliveries set next_attempt_at = now() where status='queued'");
    }
    const s = () => must(kid.db.rpc("emergency_status", { p_alert: id })).then((r) => Object.fromEntries(r.map((x) => [x.name, x.status])));
    expect(await s()).toEqual({ Asha: "no_device", Ravi: "sent", Nani: "failed" });
    await p.db.rpc("respond_emergency", { p_alert: id, p_action: "acknowledge" });
    expect((await s()).Ravi).toBe("acknowledged");
  });
  it("says plainly when nobody can be reached, on the free plan too", async () => {
    const f = await family("Solo");
    expect((await f.owner.db.rpc("raise_emergency", { p_id: randomUUID(), p_family: f.id, p_is_test: true })).data).toBe(0);
  });
});
