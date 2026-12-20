import { sniffMime } from "../../../packages/core/src/misc.ts";
import { body, check, currentUser, env, HttpError, isUuid, serve, serviceClient, sha256 } from "../_shared/lib.ts";
/** A version becomes readable only after its real bytes match the declared type, size and hash, and any configured scanner clears it. */
export const handler = serve(async (req) => {
  const { version_id } = await body<{ version_id: string }>(req);
  if (!isUuid(version_id)) throw new HttpError(400, "invalid_id");
  const { db, user } = await currentUser(req),
    admin = serviceClient();
  const v = await check(db.from("document_versions").select("*").eq("id", version_id).maybeSingle());
  if (!v || v.created_by !== user.id) throw new HttpError(403, "not_allowed");
  if (v.status !== "pending") return { status: v.status };
  const { data } = await admin.storage.from("vault").download(v.storage_path);
  if (!data) throw new HttpError(409, "upload_missing");
  const b = new Uint8Array(await data.arrayBuffer());
  let ok = sniffMime(b) === v.mime && b.length === Number(v.size_bytes) && (!v.sha256 || (await sha256(b)) === v.sha256);
  const scanner = env("MALWARE_SCANNER_URL");
  if (ok && scanner) {
    const r = await fetch(scanner, { method: "POST", headers: { authorization: `Bearer ${env("MALWARE_SCANNER_TOKEN")}` }, body: b });
    if (!r.ok) throw new HttpError(503, "scanner");
    ok = ((await r.json()) as { clean?: boolean }).clean === true;
  }
  if (!ok) await admin.storage.from("vault").remove([v.storage_path]);
  await check(
    admin
      .from("document_versions")
      .update({ status: ok ? "ready" : "rejected" })
      .eq("id", version_id),
  );
  if (!ok && v.version === 1) await check(admin.from("documents").delete().eq("id", v.document_id));
  return { status: ok ? "ready" : "rejected" };
});
