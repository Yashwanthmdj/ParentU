// Real sign-ups against the real Auth server and real row level security. Every test makes its own fictional family.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import pg from "pg";
import type { Database } from "../packages/api-client/src/database.ts";
import { pgConfig, secrets, url } from "../scripts/stack/config.mjs";

export type Client = SupabaseClient<Database>;
export const keys = secrets() as { jwt: string; anon: string; service: string; billingWebhook: string; jobs: string };
export const make = (key = keys.anon): Client => createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
export const service = make(keys.service);
export interface User {
  db: Client;
  id: string;
  email: string;
  password: string;
}
export async function user(name = "Parent"): Promise<User> {
  const db = make(),
    email = `${name.toLowerCase().replace(/\W/g, "")}.${randomUUID().slice(0, 8)}@example.test`,
    password = `Test-${randomUUID()}`;
  const { data, error } = await db.auth.signUp({ email, password, options: { data: { display_name: name } } });
  if (error) throw error;
  return { db, id: data.user!.id, email, password };
}
export async function must<T>(p: PromiseLike<{ data: T; error: unknown }>): Promise<NonNullable<T>> {
  const { data, error } = await p;
  if (error) throw Object.assign(new Error((error as Error).message), { cause: error });
  return data as NonNullable<T>;
}
export async function fails(p: PromiseLike<{ error: { message: string; code?: string } | null }>): Promise<string> {
  const { error } = await p;
  if (!error) throw new Error("Expected the operation to be refused, but it succeeded");
  return error.message;
}
/** Direct SQL as the database owner, for arranging time-dependent states. */
export async function sql<R extends pg.QueryResultRow>(text: string, values: unknown[] = []): Promise<R[]> {
  const c = new pg.Client(pgConfig());
  await c.connect();
  try {
    return (await c.query<R>(text, values)).rows;
  } finally {
    await c.end();
  }
}
export const premium = (family: string) =>
  service.rpc("process_billing_event", {
    p_provider: "sandbox",
    p_event_id: randomUUID(),
    p_type: "activated",
    p_family: family,
    p_period: "month",
    p_period_end: new Date(Date.now() + 30 * 864e5).toISOString(),
    p_occurred_at: new Date().toISOString(),
    p_amount_minor: 4900,
    p_currency: "INR",
    p_ref: null,
    p_sandbox: true,
  });
export async function family(name = "Asha", children = ["Mira"]) {
  const owner = await user(name),
    id = await must(owner.db.rpc("create_family", { p_name: `${name} family`, p_country: "IN", p_currency: "INR", p_timezone: "Asia/Kolkata", p_display_name: name }));
  if (children.length > 1) await must(premium(id));
  const kids: string[] = [];
  for (const c of children) kids.push(await must(owner.db.rpc("create_child", { p_family: id, p_name: c })));
  const me = (await must(owner.db.from("family_members").select("id").eq("family_id", id).eq("user_id", owner.id).single())).id;
  return { owner, id, kids, child: kids[0]!, me };
}
type G = { child_id: string; scope: string; level: string };
export async function join(
  f: { owner: User; id: string },
  role: "parent" | "guardian" | "grandparent" | "caregiver" | "pickup",
  grants: G[],
  opts: { name?: string; until?: string } = {},
) {
  const inv = (await must(
    f.owner.db.rpc("create_invitation", { p_family: f.id, p_role: role, p_relationship: null, p_email: null, p_grants: grants, p_member_expires_at: opts.until ?? null }),
  )) as { token: string; id: string };
  const u = await user(opts.name ?? "Ravi");
  await must(u.db.rpc("accept_invitation", { p_token: inv.token, p_display_name: opts.name ?? "Ravi" }));
  const member = (await must(u.db.from("family_members").select("id").eq("family_id", f.id).eq("user_id", u.id).single())).id;
  return { ...u, member };
}
export const grant = (child: string, scope: string, level = "view"): G => ({ child_id: child, scope, level });
export async function linkChild(f: { owner: User; id: string; child: string }) {
  const code = await must(f.owner.db.rpc("create_child_link_code", { p_child: f.child })),
    db = make();
  const { data, error } = await db.auth.signInAnonymously();
  if (error) throw error;
  const child = await must(db.rpc("redeem_child_link_code", { p_code: code }));
  if (child !== f.child) throw new Error("not linked");
  const member = (await must(db.from("family_members").select("id").eq("child_id", f.child).eq("user_id", data.user!.id).single())).id;
  return { db, id: data.user!.id, member, code };
}
export const day = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
