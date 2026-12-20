import { check, env, HttpError, isDev, isUuid, serve, serviceClient } from "../_shared/lib.ts";
import { parse } from "./verify.ts";
export const handler = serve(async (req) => {
  const raw = await req.text();
  if (raw.length > 500_000) throw new HttpError(413, "too_large");
  const e = await parse(new URL(req.url).searchParams.get("provider") ?? "", req, raw);
  if (!e) return { outcome: "ignored" };
  if (!isUuid(e.family)) throw new HttpError(400, "invalid_family");
  // A sandbox purchase must never unlock a production family.
  if (e.sandbox && !isDev() && env("ALLOW_SANDBOX_BILLING") !== "true") return { outcome: "sandbox_ignored" };
  return {
    outcome: await check(
      serviceClient().rpc("process_billing_event", {
        p_provider: e.provider,
        p_event_id: e.id,
        p_type: e.type,
        p_family: e.family,
        p_period: e.period,
        p_period_end: e.end,
        p_occurred_at: e.at,
        p_amount_minor: e.amount,
        p_currency: e.currency,
        p_ref: e.ref,
        p_sandbox: e.sandbox,
      }),
    ),
  };
});
