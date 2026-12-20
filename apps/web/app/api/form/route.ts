import { connect } from "@parentos/api-client";
import { contactSchema, waitlistSchema } from "@parentos/core";
import { createHash } from "node:crypto";
/** Public forms. The database applies the limits; the visitor's address is hashed and never stored in the clear. */
export async function POST(req: Request) {
  if (Number(req.headers.get("content-length") ?? 0) > 20_000) return Response.json({ error: "too_large" }, { status: 413 });
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return Response.json({ error: "invalid_input" }, { status: 400 });
  if (b.website) return Response.json({ ok: true }); // a hidden field only bots fill in
  const kind = b.kind === "contact" ? "contact" : "waitlist",
    p = (kind === "contact" ? contactSchema : waitlistSchema).safeParse(b);
  if (!p.success) return Response.json({ error: "invalid_input" }, { status: 400 });
  const ip = (req.headers.get("x-forwarded-for") ?? "local").split(",")[0]!.trim(),
    v = p.data as { email: string; subject?: string; body?: string; country?: string };
  const { error } = await connect(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } }).rpc(
    "submit_public_form",
    { p_kind: kind, p_email: v.email, p_client: createHash("sha256").update(ip).digest("hex"), p_subject: v.subject ?? null, p_body: v.body ?? null, p_country: v.country ?? null },
  );
  return error
    ? Response.json({ error: error.message.includes("rate_limited") ? "rate_limited" : "failed" }, { status: error.message.includes("rate_limited") ? 429 : 502 })
    : Response.json({ ok: true });
}
