import { createClient } from "@supabase/supabase-js";
import { body, check, currentUser, env, eraseFiles, HttpError, serve, serviceClient } from "../_shared/lib.ts";
/** Needs the password again. Erases the database records first, then files, then the login itself. */
export const handler = serve(async (req) => {
  const { user } = await currentUser(req),
    { password } = await body<{ password: string }>(req);
  if (!user.email || !password) throw new HttpError(400, "password_required");
  const probe = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), { auth: { persistSession: false, autoRefreshToken: false } });
  if ((await probe.auth.signInWithPassword({ email: user.email, password })).error) throw new HttpError(403, "Invalid login credentials");
  const db = serviceClient(),
    paths: Record<string, string[]> = { vault: [], media: [] };
  // Paths are collected before the rows that name them are gone.
  const own = await check(db.from("family_members").select("family_id").eq("user_id", user.id).eq("role", "owner").eq("status", "active"));
  for (const { family_id } of own ?? []) {
    for (const r of (await check(db.from("document_versions").select("storage_path").eq("family_id", family_id).limit(10_000))) ?? []) paths.vault!.push(r.storage_path);
    for (const r of (await check(db.from("messages").select("attachment_path").eq("family_id", family_id).not("attachment_path", "is", null).limit(10_000))) ?? [])
      paths.media!.push(r.attachment_path);
    for (const r of (await check(db.from("memories").select("media_path").eq("family_id", family_id).not("media_path", "is", null).limit(10_000))) ?? [])
      paths.media!.push(r.media_path);
  }
  const gone = (await check(db.rpc("prepare_account_deletion", { p_user: user.id }))) as string[];
  for (const [bucket, p] of Object.entries(paths)) await eraseFiles(db, bucket, p);
  const { error } = await db.auth.admin.deleteUser(user.id);
  if (error) throw new HttpError(500, "generic");
  return { deleted: true, families: gone.length };
});
