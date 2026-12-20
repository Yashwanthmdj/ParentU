// Times the busiest reads as a signed-in parent, through PostgREST and row-level security, with a lot of other families in the database.
// Writes bulk rows: run it on a throwaway stack (PARENTOS_PORT_BASE + PARENTOS_STACK_DIR), never on one you care about.
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import pg from "pg";
import { pgConfig, secrets, url } from "./stack/config.mjs";
if (!process.env.PARENTOS_PORT_BASE) throw new Error("Refusing to fill the normal development database. Set PARENTOS_PORT_BASE to a throwaway stack.");
const FAM = 5000,
  c = new pg.Client(pgConfig());
await c.connect();
const db = createClient(url, secrets().anon, { auth: { persistSession: false } }),
  email = `perf.${randomUUID().slice(0, 8)}@example.test`;
const me = (await db.auth.signUp({ email, password: "parentos-demo" })).data.user.id;
const must = async (q) => {
  const r = await q;
  if (r.error) throw new Error(r.error.message);
  return r.data;
};
const fam = await must(db.rpc("create_family", { p_name: "Perf", p_country: "IN", p_currency: "INR", p_timezone: "Asia/Kolkata", p_display_name: "Perf" }));
const child = await must(db.rpc("create_child", { p_family: fam, p_name: "Mira" }));
const mine = (await c.query("select id from family_members where user_id=$1", [me])).rows[0].id;
const conv = (await c.query("insert into conversations(family_id,kind,title,created_by) values ($1,'group','All',$2) returning id", [fam, me])).rows[0].id;
await c.query("insert into conversation_members(conversation_id,member_id,family_id) values ($1,$2,$3)", [conv, mine, fam]);
await c.query("set session_replication_role = replica"); // bulk filler: skip triggers
await c.query(
  `insert into families(id,name,country,currency,timezone,created_by) select gen_random_uuid(),'Filler '||g,'IN','INR','Asia/Kolkata',$1 from generate_series(1,${FAM}) g`,
  [me],
);
await c.query(
  `insert into expenses(family_id,title,category,amount_minor,currency,due_on,created_by) select f.id,'Fee','books',1000+g,'INR',current_date-g,$1 from families f, generate_series(1,20) g`,
  [me],
);
await c.query(
  `insert into expenses(family_id,title,category,amount_minor,currency,due_on,created_by) select $2,'Fee '||g,'books',1000+g,'INR',current_date-g%700,$1 from generate_series(1,2000) g`,
  [me, fam],
);
await c.query(
  `insert into messages(id,conversation_id,family_id,sender_id,body,created_at) select gen_random_uuid(),$1,$2,$3,'Message '||g,now()-g*interval '1 minute' from generate_series(1,20000) g`,
  [conv, fam, mine],
);
await c.query("set session_replication_role = origin");
await c.query("analyze");
const counts = (await c.query("select (select count(*) from families)::int families,(select count(*) from expenses)::int expenses,(select count(*) from messages)::int messages"))
  .rows[0];
const tests = {
  "expenses, newest 50": () => db.from("expenses").select("*").eq("family_id", fam).order("due_on", { ascending: false }).limit(50),
  "messages, newest 50": () => db.from("messages").select("*").eq("conversation_id", conv).order("created_at", { ascending: false }).limit(50),
  "conversation list": () => db.rpc("conversation_list", { p_family: fam }),
  children: () => db.from("children").select("*").eq("family_id", fam),
  entitlements: () => db.rpc("my_entitlements", { p_family: fam }),
  "expenses with no family filter (RLS alone)": () => db.from("expenses").select("id").limit(50),
};
const out = {},
  other = createClient(url, secrets().anon, { auth: { persistSession: false } });
if ((await other.auth.signUp({ email: `x${email}`, password: "parentos-demo" })).error) throw new Error("sign up");
tests["a stranger, no filter (must be empty)"] = () => other.from("expenses").select("id").limit(50);
for (const [n, f] of Object.entries(tests)) {
  const t = [];
  let rows;
  for (let i = 0; i < 40; i++) {
    const s = performance.now();
    rows = (await must(f()))?.length ?? 1;
    t.push(performance.now() - s);
  }
  t.sort((a, b) => a - b);
  out[n] = { rows, "median ms": +t[20].toFixed(1), "p95 ms": +t[37].toFixed(1) };
}
console.log(counts, "child", !!child);
console.table(out);
await c.end();
