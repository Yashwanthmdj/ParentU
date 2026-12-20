import { env, hmac, HttpError, isDev, isUuid, same } from "../_shared/lib.ts";
export interface BillingEvent {
  provider: string;
  id: string;
  type: string;
  family: string;
  period: "month" | "year" | null;
  end: string;
  at: string;
  amount: number | null;
  currency: string | null;
  ref: string | null;
  sandbox: boolean;
}
const iso = (s: number) => new Date(s * 1000).toISOString();
/** Verifies the provider's signature over the raw body, then maps to ParentOS's event vocabulary. Null means "valid, nothing to do". */
export async function parse(provider: string, req: Request, raw: string): Promise<BillingEvent | null> {
  const bad = () => new HttpError(401, "bad_signature"),
    h = (k: string) => req.headers.get(k) ?? "";
  if (provider === "sandbox") {
    if (!isDev() || !same(h("x-sandbox-signature"), await hmac(env("SANDBOX_WEBHOOK_SECRET"), raw))) throw bad();
    return { ...(JSON.parse(raw) as BillingEvent), provider, sandbox: true };
  }
  if (provider === "stripe") {
    const secret = env("STRIPE_WEBHOOK_SECRET"),
      t = /t=(\d+)/.exec(h("stripe-signature"))?.[1],
      sigs = [...h("stripe-signature").matchAll(/v1=([0-9a-f]+)/g)].map((m) => m[1]!);
    if (!secret || !t || Math.abs(Date.now() / 1000 - Number(t)) > 300) throw bad();
    const want = await hmac(secret, `${t}.${raw}`);
    if (!sigs.some((x) => same(x, want))) throw bad();
    const e = JSON.parse(raw),
      o = e.data.object,
      sub = e.type.startsWith("customer.subscription."),
      inv = e.type.startsWith("invoice.");
    if (!sub && !inv) return null;
    const line = inv ? o.lines?.data?.[0] : null,
      meta = sub ? o.metadata : (o.parent?.subscription_details?.metadata ?? line?.metadata),
      item = sub ? o.items?.data?.[0] : null;
    const type =
      e.type === "customer.subscription.deleted"
        ? "expired"
        : e.type === "invoice.paid"
          ? o.billing_reason === "subscription_create"
            ? "activated"
            : "renewed"
          : e.type === "invoice.payment_failed"
            ? "payment_failed"
            : sub && o.cancel_at_period_end
              ? "cancelled"
              : sub && o.status === "trialing"
                ? "trial_started"
                : null;
    const end = item?.current_period_end ?? line?.period?.end;
    if (!type || !isUuid(meta?.family_id) || !end) return null;
    return {
      provider,
      id: e.id,
      type,
      family: meta.family_id,
      period: meta.period ?? null,
      end: iso(end),
      at: iso(e.created),
      amount: inv ? o.amount_paid : null,
      currency: o.currency?.toUpperCase() ?? null,
      ref: sub ? o.id : (line?.subscription ?? null),
      sandbox: !e.livemode,
    };
  }
  if (provider === "razorpay") {
    const secret = env("RAZORPAY_WEBHOOK_SECRET");
    if (!secret || !same(h("x-razorpay-signature"), await hmac(secret, raw))) throw bad();
    const e = JSON.parse(raw),
      s = e.payload?.subscription?.entity,
      type = (
        {
          "subscription.activated": "activated",
          "subscription.charged": "renewed",
          "subscription.pending": "payment_failed",
          "subscription.halted": "expired",
          "subscription.cancelled": "cancelled",
          "subscription.completed": "expired",
        } as Record<string, string>
      )[e.event];
    if (!type || !isUuid(s?.notes?.family_id)) return null;
    const pay = e.payload.payment?.entity;
    return {
      provider,
      id: h("x-razorpay-event-id") || `${e.event}:${s.id}:${e.created_at}`,
      type,
      family: s.notes.family_id,
      period: s.notes.period ?? null,
      end: iso(s.current_end ?? e.created_at),
      at: iso(e.created_at),
      amount: pay?.amount ?? null,
      currency: pay?.currency ?? null,
      ref: s.id,
      sandbox: env("RAZORPAY_KEY_ID").startsWith("rzp_test_"),
    };
  }
  if (provider === "revenuecat") {
    const secret = env("REVENUECAT_WEBHOOK_AUTH");
    if (!secret || !same(h("authorization"), secret)) throw bad();
    const e = JSON.parse(raw).event,
      type = (
        {
          INITIAL_PURCHASE: e.period_type === "TRIAL" ? "trial_started" : "activated",
          RENEWAL: "renewed",
          UNCANCELLATION: "renewed",
          PRODUCT_CHANGE: "renewed",
          CANCELLATION: e.cancel_reason === "CUSTOMER_SUPPORT" ? "refunded" : "cancelled",
          BILLING_ISSUE: "payment_failed",
          EXPIRATION: "expired",
        } as Record<string, string>
      )[e.type];
    // The app sets the RevenueCat app_user_id to the family id.
    if (!type || !isUuid(e.app_user_id) || !e.expiration_at_ms) return null;
    return {
      provider,
      id: e.id,
      type,
      family: e.app_user_id,
      period: /year|annual/i.test(e.product_id ?? "") ? "year" : "month",
      end: iso(e.expiration_at_ms / 1000),
      at: iso(e.event_timestamp_ms / 1000),
      amount: e.price_in_purchased_currency == null ? null : Math.round(e.price_in_purchased_currency * 100),
      currency: e.currency ?? null,
      ref: e.original_transaction_id ?? null,
      sandbox: e.environment !== "PRODUCTION",
    };
  }
  throw new HttpError(404, "unknown_provider");
}
