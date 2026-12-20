import { body, check, HttpError, isUuid, serve, serviceClient, userClient } from "../_shared/lib.ts";
/** Authorises and logs as the caller, then signs a 60-second link. */
export const handler = serve(async (req) => {
  const b = await body<{ document_id: string; action?: string; version_id?: string }>(req);
  if (!isUuid(b.document_id) || (b.version_id && !isUuid(b.version_id))) throw new HttpError(400, "invalid_id");
  const ok = (await check(
    userClient(req).rpc("authorize_document_access", { p_document: b.document_id, p_action: b.action === "download" ? "download" : "preview", p_version: b.version_id ?? null }),
  )) as { path: string; mime: string };
  const { data, error } = await serviceClient().storage.from("vault").createSignedUrl(ok.path, 60);
  if (error) throw new HttpError(404, "not_found");
  return { url: data.signedUrl, mime: ok.mime, expires_in: 60 };
});
