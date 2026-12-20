// Fictional data for LOCAL use only. Everything is created through the public API, so the seed also exercises the real rules.
import { createClient } from "@supabase/supabase-js";
import { createHash, randomUUID } from "node:crypto";
import pg from "pg";
import { pgConfig, secrets, url } from "../../scripts/stack/config.mjs";
const s = secrets(),
  make = (k = s.anon) => createClient(url, k, { auth: { persistSession: false, autoRefreshToken: false } });
const ok = async (p) => {
  const { data, error } = await p;
  if (error) throw new Error(error.message ?? JSON.stringify(error));
  return data;
};
export const password = "parentos-demo";
const tz = "Asia/Kolkata",
  day = (n) => new Date(Date.now() + 5.5 * 36e5 + n * 864e5).toISOString().slice(0, 10),
  at = (d, t) => new Date(`${day(d)}T${t}:00+05:30`).toISOString();
const sign = async (name) => {
  const db = make(),
    email = `${name.toLowerCase()}@example.test`,
    r = await ok(db.auth.signUp({ email, password, options: { data: { display_name: name } } }));
  await ok(
    db
      .from("profiles")
      .update({ onboarded_at: new Date().toISOString(), avatar_color: { Ananya: "plum", Vikram: "sky", Lakshmi: "clay" }[name] ?? "sage" })
      .eq("user_id", r.user.id),
  );
  return { db, id: r.user.id };
};
const [ana, vik, lak, , adm] = await Promise.all(["Ananya", "Vikram", "Lakshmi", "Newparent", "Admin"].map(sign));
const c = new pg.Client(pgConfig());
await c.connect();
await c.query("insert into platform_admins values ($1,'super')", [adm.id]);
await c.query("update profiles set onboarded_at=null where display_name='Newparent'");
await c.query("update feature_flags set enabled=true, regions='{IN}' where key='child_location'");
const F = await ok(ana.db.rpc("create_family", { p_name: "Reddy family", p_country: "IN", p_currency: "INR", p_timezone: tz, p_display_name: "Ananya" }));
await ok(
  make(s.service).rpc("process_billing_event", {
    p_provider: "sandbox",
    p_event_id: `seed-${randomUUID()}`,
    p_type: "activated",
    p_family: F,
    p_period: "year",
    p_period_end: at(300, "00:00"),
    p_occurred_at: at(-60, "00:00"),
    p_amount_minor: 49900,
    p_currency: "INR",
    p_ref: null,
    p_sandbox: true,
  }),
);
const aarav = await ok(ana.db.rpc("create_child", { p_family: F, p_name: "Aarav", p_dob: "2015-06-14", p_color: "apricot" })),
  mira = await ok(ana.db.rpc("create_child", { p_family: F, p_name: "Mira", p_dob: "2019-02-03", p_color: "moss" }));
const scopes = ["profile", "education", "health", "documents", "location", "expenses", "pickup", "memories", "calendar", "messages"],
  g = (k, list, level) => list.map((scope) => ({ child_id: k, scope, level }));
const join = async (u, role, rel, name, grants) => {
  const i = await ok(ana.db.rpc("create_invitation", { p_family: F, p_role: role, p_relationship: rel, p_email: null, p_grants: grants }));
  await ok(u.db.rpc("accept_invitation", { p_token: i.token, p_display_name: name }));
  return (await ok(u.db.from("family_members").select("id").eq("user_id", u.id).single())).id;
};
const vm = await join(vik, "parent", "Father", "Vikram", [...g(aarav, scopes, "edit"), ...g(mira, scopes, "edit")]),
  lm = await join(lak, "grandparent", "Grandmother", "Lakshmi", [
    ...g(aarav, ["profile", "calendar", "memories", "messages", "pickup"], "view"),
    ...g(mira, ["profile", "calendar", "memories", "messages", "pickup"], "view"),
  ]);
const me = (await ok(ana.db.from("family_members").select("id").eq("user_id", ana.id).single())).id,
  A = { family_id: F, child_id: aarav },
  M = { family_id: F, child_id: mira },
  put = (t, rows) => ok(ana.db.from(t).insert(rows, { defaultToNull: false }).select());
await put("schools", [
  { ...A, name: "Greenfield School", class_name: "6", section: "B", academic_year: "2026-27" },
  { ...M, name: "Greenfield School", class_name: "2", section: "A", academic_year: "2026-27" },
]);
await put(
  "subjects",
  [
    ["Mathematics", "Ms Rao", 85],
    ["Science", "Mr Khan", 80],
    ["English", "Ms Thomas", null],
    ["Telugu", "Mr Prasad", null],
    ["Social Studies", "Ms Iyer", null],
  ].map(([name, teacher, goal_percent]) => ({ ...A, name, teacher, goal_percent })),
);
for (const [k, end] of [
  [A, "15:30"],
  [M, "14:30"],
])
  await put(
    "timetable_slots",
    [0, 1, 2, 3, 4, 5, 6].filter((w) => w > 0).map((weekday) => ({ ...k, weekday, starts: "08:30", ends: end, title: "School", kind: "school" })),
  );
await put(
  "timetable_slots",
  [2, 4, 0].map((weekday) => ({ ...A, weekday, starts: "18:00", ends: "19:00", title: "Mathematics tuition", kind: "tuition" })),
);
await put("assignments", [
  { ...A, title: "Science project: water cycle model", kind: "project", due_on: day(1) },
  { ...A, title: "Fractions worksheet", due_on: day(2) },
  { ...A, title: "Read chapter 7", kind: "reading", due_on: day(-1), completed_at: at(-1, "19:00") },
  { ...M, title: "Draw your favourite animal", due_on: day(3) },
]);
const marks = [
  ["Unit test 1", -150, [34, 40, 41, 38, 36], 50],
  ["Half-yearly", -80, [74, 81, 78, 80, 71], 100],
  ["Unit test 2", -20, [42, 37, 40, 41, 33], 50],
];
for (const [name, d, m, max] of marks) {
  const [x] = await put("examinations", [{ ...A, name, held_on: day(d), confirmed_at: at(d + 7, "18:00") }]);
  await put(
    "examination_results",
    ["Mathematics", "Science", "English", "Telugu", "Social Studies"].map((subject, i) => ({ ...A, exam_id: x.id, subject, marks: m[i], max_marks: max })),
  );
}
await put(
  "attendance",
  Array.from({ length: 30 }, (_, i) => -i - 1)
    .filter((n) => new Date(`${day(n)}T00:00Z`).getUTCDay() > 0)
    .map((n) => ({ ...A, day: day(n), status: n === -9 ? "absent" : n === -16 ? "late" : "present" })),
);
await put("calendar_events", [
  { ...A, title: "Mathematics exam", kind: "exam", starts_local: `${day(12)}T09:00`, duration_min: 120, timezone: tz },
  { ...A, title: "Parent-teacher meeting", kind: "meeting", starts_local: `${day(5)}T10:30`, duration_min: 30, timezone: tz, location: "Greenfield School" },
  { ...M, title: "Swimming", kind: "sports", starts_local: `${day(0)}T17:00`, duration_min: 45, timezone: tz, recurrence: { freq: "weekly" } },
  { family_id: F, title: "Dinner at Nani's", kind: "family", starts_local: `${day(3)}T19:30`, duration_min: 120, timezone: tz },
  { ...M, title: "Mira's birthday", kind: "birthday", starts_local: "2019-02-03T00:00", all_day: true, duration_min: 0, timezone: tz, recurrence: { freq: "yearly" } },
]);
await put("tasks", [
  { family_id: F, title: "Renew Aarav's passport", due_on: day(20), priority: "high", assignee_id: vm },
  { ...A, title: "Pack art kit", due_on: day(0) },
]);
const E = (child, title, category, amount, d, paid = true, extra = {}) => ({
  family_id: F,
  child_id: child,
  title,
  category,
  amount_minor: amount,
  currency: "INR",
  due_on: day(d),
  paid_on: paid ? day(d) : null,
  repeat_months: null,
  ...extra,
});
await put("expenses", [
  E(aarav, "Term 3 school fee", "school_fees", 2450000, 3, false),
  E(aarav, "Mathematics tuition", "tuition", 350000, -5, false, { repeat_months: 1 }),
  E(aarav, "Science textbooks", "books", 124000, -8),
  E(mira, "Swimming classes", "sports", 220000, -10),
  E(mira, "School shoes", "clothing", 149900, -12),
  E(null, "School van", "transportation", 180000, -4),
  E(aarav, "Dental check-up", "healthcare", 80000, -38),
  E(mira, "Crayons and paper", "stationery", 45050, -2),
]);
await put("budgets", [{ family_id: F, amount_minor: 1500000, currency: "INR" }]);
await put("health_profiles", [{ ...A, blood_group: "B+", allergies: ["Peanuts"], show_on_emergency_card: true }]);
await put("health_records", [{ ...A, kind: "vaccination", title: "Typhoid booster", provider: "City Children's Clinic", recorded_on: day(-200), next_due_on: day(160) }]);
await put(
  "growth_measurements",
  [
    [-360, 1382, 32500],
    [-180, 1411, 34200],
    [-10, 1436, 35600],
  ].map(([d, height_mm, weight_g]) => ({ ...A, measured_on: day(d), height_mm, weight_g })),
);
await put("medical_appointments", [{ ...M, doctor: "Dr Shah", place: "City Children's Clinic", reason: "Annual check-up", starts_at: at(8, "11:00") }]);
await put("memories", [
  { ...M, kind: "first_day", title: "First day of Class 2", body: "Walked in without looking back, then ran out to hug her teacher.", happened_on: day(-190) },
  { ...A, kind: "achievement", title: "Won the inter-house chess final", body: "Forty-one moves. He explained every one of them at dinner.", happened_on: day(-25) },
  { family_id: F, kind: "note", title: "Beach trip to Vizag", body: "Mira found eleven shells and named them all.", happened_on: day(-365) },
]);
await put("emergency_contacts", [
  { family_id: F, name: "Dr Shah (clinic)", relationship: "Doctor", phone: "+91 00000 00001", priority: 2 },
  { family_id: F, name: "Vikram", relationship: "Father", phone: "+91 00000 00002", priority: 1 },
]);
await put("saved_places", [
  { family_id: F, name: "Home", kind: "home", lat: 17.4239, lng: 78.4483 },
  { family_id: F, name: "Greenfield School", kind: "school", lat: 17.4126, lng: 78.4347, radius_m: 200 },
]);
await put(
  "packing_items",
  [
    ["Chart papers", 2],
    ["White uniform", 1],
    ["Water bottle", 1],
  ].map(([label, quantity], i) => ({ ...A, for_day: day(1), label, quantity, packed_at: i === 2 ? at(0, "00:05") : null })),
);
const pick = new Date(Date.now() + 2 * 36e5);
pick.setMinutes(30, 0, 0);
await ok(
  ana.db.rpc("create_pickups", {
    p_child: aarav,
    p_assignee: vm,
    p_starts: [pick.toISOString()],
    p_minutes: 30,
    p_place: "Greenfield School, gate 2",
    p_notes: "I have a client meeting until 5.",
  }),
);
const chat = await ok(ana.db.rpc("start_conversation", { p_family: F, p_members: [vm, lm], p_title: "Reddy family" })),
  say = (u, sender_id, body) => ok(u.db.from("messages").insert({ id: randomUUID(), conversation_id: chat, family_id: F, sender_id, body }).select());
await say(lak, lm, "I can keep Mira on Saturday if you both have work.");
await say(ana, me, "That would be lovely, thank you.");
await say(vik, vm, "I'll drop her at ten.");
const pdf = new TextEncoder().encode(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]/Contents 4 0 R/Resources<</Font<</F<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>>>>>>>endobj 4 0 obj<</Length 52>>stream\nBT /F 14 Tf 30 100 Td (Fictional sample document) Tj ET\nendstream endobj\ntrailer<</Root 1 0 R>>\n%%EOF",
);
for (const [title, category, child, expires] of [
  ["Aarav passport", "passport", aarav, day(25)],
  ["Half-yearly report card", "report_card", aarav, null],
  ["Mira birth certificate", "birth_certificate", mira, null],
  ["Family health insurance", "insurance", null, day(70)],
]) {
  const b = new Uint8Array([...pdf, ...new TextEncoder().encode(`\n%${title}`)]),
    d = await ok(
      ana.db.rpc("begin_document_upload", {
        p_family: F,
        p_child: child,
        p_title: title,
        p_category: category,
        p_mime: "application/pdf",
        p_size: b.length,
        p_sha256: createHash("sha256").update(b).digest("hex"),
        p_expires_on: expires,
      }),
    );
  await ok(ana.db.storage.from("vault").upload(d.path, new Blob([b], { type: "application/pdf" }), { contentType: "application/pdf" }));
  await ok(ana.db.functions.invoke("document-finalize", { body: { version_id: d.version_id } }));
}
await ok(vik.db.rpc("share_location", { p_member: vm, p_viewers: [me] }));
await ok(vik.db.rpc("report_location", { p_lat: 17.4301, p_lng: 78.4412, p_accuracy: 14, p_battery: 72, p_recorded_at: new Date().toISOString() }));
await ok(lak.db.rpc("share_location", { p_member: lm, p_viewers: [me, vm] }));
await ok(lak.db.rpc("report_location", { p_lat: 17.4239, p_lng: 78.4484, p_accuracy: 22, p_battery: 41, p_recorded_at: at(0, "00:01") }));
await ok(lak.db.rpc("check_in", { p_family: F, p_code: "reached_home" }));
await c.end();
console.log(`Seeded the fictional Reddy family. Sign in as ananya@, vikram@, lakshmi@, newparent@ or admin@example.test with "${password}".`);
