import { body, check, currentUser, env, HttpError, isUuid, serve } from "../_shared/lib.ts";
/** Web checkout. Prices live with the provider; the client only names a period, never an amount. */
export const handler = serve(async (req) => {
  const { db, user } = await currentUser(req),
    b = await body<{ family_id: string; period: "month" | "year" }>(req);
  if (!isUuid(b.family_id) || !["month", "year"].includes(b.period)) throw new HttpError(400, "invalid_input");
  const fam = await check(db.from("families").select("id,country").eq("id", b.family_id).maybeSingle());
  const me = await check(db.from("family_members").select("role").eq("family_id", b.family_id).eq("user_id", user.id).maybeSingle());
  if (!fam || !["owner", "parent", "guardian"].includes(me?.role)) throw new HttpError(403, "not_allowed");
  const P = b.period.toUpperCase(),
    site = env("SITE_URL");
  if (fam.country === "IN" && env("RAZORPAY_KEY_ID")) {
    const r = await fetch("https://api.razorpay.com/v1/subscriptions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Basic ${btoa(`${env("RAZORPAY_KEY_ID")}:${env("RAZORPAY_KEY_SECRET")}`)}` },
      body: JSON.stringify({ plan_id: env(`RAZORPAY_PLAN_${P}`), total_count: b.period === "month" ? 120 : 10, notes: { family_id: fam.id, period: b.period } }),
    });
    if (!r.ok) throw new HttpError(502, "payment_provider");
    return { url: ((await r.json()) as { short_url: string }).short_url };
  }
  if (fam.country !== "IN" && env("STRIPE_SECRET_KEY")) {
    const f = new URLSearchParams({
      mode: "subscription",
      "line_items[0][price]": env(`STRIPE_PRICE_${P}`),
      "line_items[0][quantity]": "1",
      success_url: `${site}/app/plan?done=1`,
      cancel_url: `${site}/app/plan`,
      "subscription_data[metadata][family_id]": fam.id,
      "subscription_data[metadata][period]": b.period,
    });
    const r = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: { authorization: `Bearer ${env("STRIPE_SECRET_KEY")}`, "content-type": "application/x-www-form-urlencoded" },
      body: f,
    });
    if (!r.ok) throw new HttpError(502, "payment_provider");
    return { url: ((await r.json()) as { url: string }).url };
  }
  throw new HttpError(503, "payments_unavailable");
});
