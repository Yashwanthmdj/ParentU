import { createClient, type SupabaseClient } from "@supabase/supabase-js";
export const env = (k: string) => (globalThis as { Deno?: { env: { get(k: string): string | undefined } } }).Deno?.env.get(k) ?? "";
export const isDev = () => env("APP_ENV") === "development";
const need = (k: string) => {
  const v = env(k);
  if (!v) throw new HttpError(500, "misconfigured");
  return v;
};
export class HttpError extends Error {
  status: number;
  constructor(status: number, code: string) {
    super(code);
    this.status = status;
  }
}
const headers = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info",
  "access-control-allow-methods": "POST, OPTIONS",
  "content-type": "application/json",
  "cache-control": "no-store",
};
export const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
export const serviceClient = (): SupabaseClient => createClient(need("SUPABASE_URL"), need("SUPABASE_SERVICE_ROLE_KEY"), opts);
/** Acts as the caller: every query goes through row level security. */
export function userClient(req: Request): SupabaseClient {
  const authorization = req.headers.get("authorization");
  if (!authorization) throw new HttpError(401, "session");
  return createClient(need("SUPABASE_URL"), need("SUPABASE_ANON_KEY"), { ...opts, global: { headers: { authorization } } });
}
export async function currentUser(req: Request) {
  const db = userClient(req),
    { data } = await db.auth.getUser((req.headers.get("authorization") ?? "").replace(/^Bearer /i, ""));
  if (!data.user) throw new HttpError(401, "session");
  return { db, user: data.user };
}
export async function check<T>(p: PromiseLike<{ data: T; error: { message: string; code?: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new HttpError(error.code === "42501" ? 403 : 400, error.message);
  return data;
}
export const serve =
  (fn: (req: Request) => Promise<unknown>) =>
  async (req: Request): Promise<Response> => {
    if (req.method === "OPTIONS") return new Response(null, { headers });
    if (req.method !== "POST") return json(405, { error: "method" });
    try {
      const r = await fn(req);
      return r instanceof Response ? r : json(200, r);
    } catch (e) {
      if (e instanceof HttpError) return json(e.status, { error: e.message });
      console.error("unhandled", (e as Error)?.name); // names only: messages can carry record contents
      return json(500, { error: "generic" });
    }
  };
export async function body<T>(req: Request, max = 100_000): Promise<T> {
  const t = await req.text();
  if (t.length > max) throw new HttpError(413, "too_large");
  try {
    return JSON.parse(t) as T;
  } catch {
    throw new HttpError(400, "invalid_json");
  }
}
export const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
const bytes = (s: string) => new TextEncoder().encode(s);
export const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
export const sha256 = async (d: Uint8Array | string) => hex(await crypto.subtle.digest("SHA-256", (typeof d === "string" ? bytes(d) : d) as BufferSource));
export async function hmac(secret: string, text: string) {
  const k = await crypto.subtle.importKey("raw", bytes(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, bytes(text)));
}
export function same(a: string, b: string) {
  if (!a || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
/** Removes every file under a family's prefix using the metadata table, in batches. */
export async function eraseFiles(db: SupabaseClient, bucket: string, paths: string[]) {
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await db.storage.from(bucket).remove(paths.slice(i, i + 100));
    if (error) throw new HttpError(500, "storage");
  }
}
