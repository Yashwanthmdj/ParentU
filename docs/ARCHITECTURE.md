# Architecture

```
iPhone / Android / browser app (Expo)    Website + dashboard (Next.js)    Staff console (Next.js)
              │ packages: api-client, core, i18n, design-tokens │
              └──────────────── HTTPS + WebSocket ─────────────┘
                                 Supabase
   Auth · PostgREST · Realtime · private Storage · Edge Functions (Deno) · Postgres with row-level security
                                     │ server only
                 Claude · Expo push · Stripe / Razorpay / RevenueCat · malware scanner (optional)
```

**The database decides.** Every read and write from an app passes row-level security as the signed-in person. Screens hide what is not allowed, but that is courtesy, not protection. Operations with rules between rows (joining, pickups, alerts, plans, deletion) are Postgres functions that run in one transaction.

**Live updates are hints.** A change event only tells the app to ask again, so nothing is shown that the database would refuse. The app asks again whenever the live connection starts, because events before that are missed, and re-checks membership every minute, because the database does not announce a row to someone who has just lost access to it.

**Offline.** The app keeps a small copy of the home screen, contacts and child screen (encrypted with SQLCipher on phones). Messages, check-ins and alerts queue with an id made on the device, so sending twice stores once. Other edits need a connection and say so.

**Conflicts.** Editable records carry `updated_at`; a save based on an old copy is refused with a clear message and what was typed is kept. Pickups use a version number and an exclusion constraint.

**AI.** `supabase/functions/ai` has a provider interface. Claude Haiku 5.5 is the production provider, with fixed output schemas, and a fake provider serves development. Parsing notices and report cards works on the device with no AI. Document text is treated as data; output that does not fit the schema is discarded.

**Maps.** Native uses Apple or Google maps. The browser shows positions on a plain canvas, since no street-map provider is configured.

**Local backend.** Real Postgres, PostgREST and Supabase Auth, plus LOCAL ADAPTERS for the gateway, Storage, Realtime, email and push. The adapters imitate the hosted services closely enough for development; they are not proof that the hosted ones behave the same.

**Jobs.** One function, called every minute with a shared secret: push delivery with retries, reminders, expiry of pickups and shares, and purging.
