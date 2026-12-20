import { createHmac } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { parse } from "./billing-webhook/verify.ts";
import { pushText } from "./jobs/handler.ts";
const fam = "11111111-1111-4111-8111-111111111111",
  set = (v: Record<string, string>) => vi.stubGlobal("Deno", { env: { get: (k: string) => v[k] } });
const req = (h: Record<string, string>) => new Request("http://x", { method: "POST", headers: h }),
  mac = (s: string, t: string) => createHmac("sha256", s).update(t).digest("hex");
afterEach(() => vi.unstubAllGlobals());
it("verifies Stripe signatures, age and mapping", async () => {
  set({ STRIPE_WEBHOOK_SECRET: "whsec" });
  const now = Math.floor(Date.now() / 1000),
    raw = JSON.stringify({
      id: "evt_1",
      type: "invoice.paid",
      created: now,
      livemode: false,
      data: {
        object: {
          billing_reason: "subscription_create",
          amount_paid: 299,
          currency: "usd",
          parent: { subscription_details: { metadata: { family_id: fam, period: "month" } } },
          lines: { data: [{ period: { end: now + 99 } }] },
        },
      },
    });
  expect(await parse("stripe", req({ "stripe-signature": `t=${now},v1=${mac("whsec", `${now}.${raw}`)}` }), raw)).toMatchObject({
    type: "activated",
    family: fam,
    amount: 299,
    currency: "USD",
    sandbox: true,
  });
  await expect(parse("stripe", req({ "stripe-signature": `t=${now},v1=${mac("wrong", `${now}.${raw}`)}` }), raw)).rejects.toThrow("bad_signature");
  const old = now - 900;
  await expect(parse("stripe", req({ "stripe-signature": `t=${old},v1=${mac("whsec", `${old}.${raw}`)}` }), raw)).rejects.toThrow("bad_signature");
});
it("verifies Razorpay and RevenueCat, and fails closed without a secret", async () => {
  set({ RAZORPAY_WEBHOOK_SECRET: "rz", RAZORPAY_KEY_ID: "rzp_test_1", REVENUECAT_WEBHOOK_AUTH: "Bearer rc" });
  const raw = JSON.stringify({
    event: "subscription.charged",
    created_at: 1,
    payload: { subscription: { entity: { id: "s", current_end: 2, notes: { family_id: fam } } }, payment: { entity: { amount: 4900, currency: "INR" } } },
  });
  expect(await parse("razorpay", req({ "x-razorpay-signature": mac("rz", raw), "x-razorpay-event-id": "e" }), raw)).toMatchObject({
    id: "e",
    type: "renewed",
    amount: 4900,
    sandbox: true,
  });
  const rc = JSON.stringify({ event: { id: "r", type: "EXPIRATION", app_user_id: fam, expiration_at_ms: 1000, event_timestamp_ms: 2000, environment: "SANDBOX" } });
  expect(await parse("revenuecat", req({ authorization: "Bearer rc" }), rc)).toMatchObject({ type: "expired", sandbox: true });
  await expect(parse("revenuecat", req({ authorization: "nope" }), rc)).rejects.toThrow();
  set({});
  for (const p of ["stripe", "razorpay", "revenuecat", "sandbox"]) await expect(parse(p, req({}), "{}")).rejects.toThrow("bad_signature");
});
it("keeps private details off the lock screen", () => {
  expect(pushText({ category: "expenses", template: "expense.due_soon", params: { title: "Therapy", days: "3" }, locale: "en" }).body).toBe("Notifications");
  expect(pushText({ category: "location", template: "location.arrived", params: { member: "Mira", place: "Home" }, locale: "en" }).body).not.toContain("Home");
  expect(pushText({ category: "safety", template: "sos.alert", params: { member: "Mira" }, locale: "hi" }).body).toContain("Mira");
});
