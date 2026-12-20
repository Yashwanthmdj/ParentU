import { translator } from "../../../packages/i18n/src/index.ts";
import { check, env, eraseFiles, HttpError, isDev, same, serve, serviceClient } from "../_shared/lib.ts";
interface Job {
  delivery_id: string;
  category: string;
  template: string;
  params: Record<string, string>;
  link: string | null;
  locale: "en" | "hi" | "te";
  tokens: string[];
}
interface Ticket {
  status: "ok" | "error";
  details?: { error?: string };
  message?: string;
}
/** Lock screens show a generic line unless the category is safe to preview. */
export function pushText(j: Pick<Job, "category" | "template" | "params" | "locale">) {
  const t = translator(j.locale),
    hidden = ["health", "documents", "location", "expenses"].includes(j.category);
  return { title: "ParentOS", body: hidden ? t("nav.notifications") : t(`n.${j.template}`, j.params) };
}
async function send(j: Job): Promise<Ticket[]> {
  // LOCAL ADAPTER: tokens named local-ok / local-fail never leave the machine.
  if (isDev()) return j.tokens.map((x) => (x.startsWith("local-ok") ? { status: "ok" } : { status: "error", message: "simulated failure" }));
  const text = pushText(j),
    r = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      signal: AbortSignal.timeout(15_000),
      headers: { "content-type": "application/json", ...(env("EXPO_ACCESS_TOKEN") && { authorization: `Bearer ${env("EXPO_ACCESS_TOKEN")}` }) },
      body: JSON.stringify(
        j.tokens.map((to) => ({
          to,
          ...text,
          data: { link: j.link },
          channelId: j.category === "safety" ? "safety" : "default",
          priority: j.category === "safety" ? "high" : "default",
          sound: "default",
        })),
      ),
    });
  if (!r.ok) throw new Error(`push ${r.status}`);
  return ((await r.json()) as { data: Ticket[] }).data;
}
/** Called every minute by a scheduler holding JOBS_SECRET. */
export const handler = serve(async (req) => {
  if (!same(req.headers.get("x-jobs-secret") ?? "", env("JOBS_SECRET"))) throw new HttpError(401, "unauthorised");
  const db = serviceClient(),
    due = (await check(db.rpc("run_due_jobs"))) as { expired_pickups: number; purge_paths: string[] };
  await eraseFiles(db, "vault", due.purge_paths);
  const jobs = (await check(db.rpc("claim_deliveries", { p_limit: 100 }))) as Job[];
  let sent = 0;
  await Promise.all(
    jobs.map(async (j) => {
      let ok = false,
        err: string,
        dead: string[] = [];
      try {
        const r = j.tokens.length ? await send(j) : [];
        ok = r.some((x) => x.status === "ok");
        dead = j.tokens.filter((_, i) => r[i]?.details?.error === "DeviceNotRegistered");
        err = j.tokens.length ? (r.find((x) => x.status === "error")?.details?.error ?? "push_failed") : "no_device";
      } catch (e) {
        err = (e as Error).message.slice(0, 80);
      }
      if (ok) sent++;
      await check(db.rpc("finish_delivery", { p_id: j.delivery_id, p_ok: ok, p_error: ok ? null : err, p_dead_tokens: dead }));
    }),
  );
  return { expired_pickups: due.expired_pickups, purged: due.purge_paths.length, claimed: jobs.length, sent };
});
