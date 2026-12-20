# ParentOS: final report

20 December 2026, version 0.1.0.

**ParentOS works on this computer, end to end, with saved data. It is not ready to launch.** The phone app has only run in a browser, nothing has touched a hosted server, and no lawyer has looked at it. At the planned prices it would also probably lose money (see Costs).

## Where everything stands

**Fully implemented and verified, locally**
Accounts, families, invitations, per-child permissions with expiry, child devices, home, calendar, tasks, school notices, homework, results and trends, document store, health records, messages with offline sending, pickups, expenses and budgets, memories, plan limits, export, deletion, the website, the parent dashboard and the staff console.

**Implemented, needs outside verification**
Background location, push, face unlock, encrypted phone storage, camera and voice notes (need phones). Storage, live updates and functions on real Supabase (tested against local stand-ins). Claude reading of notices, Stripe, Razorpay and RevenueCat, email (tested with fakes or local test signatures). CI, store and deployment settings (written, never run). Hindi and Telugu (drafts, 58% translated).

**Blocked by missing accounts or hardware**
iPhone and Android builds, Apple, Google and phone sign-in, real payments, street maps, malware scanning.

**Remaining before launch**
Legal review in India and the US, a way to verify a parent, a staging run, real-phone tests, an outside security review, a support and incident plan, and a pricing decision.

## 1. Product

A private place for a family to run a child's life: school, pickups, records, money and messages, with each adult seeing only what they were given. [Requirements](PRODUCT_REQUIREMENTS.md)

## 2. Features

See the table in [requirements](PRODUCT_REQUIREMENTS.md#what-it-does). Asked for and **not built**: reading a photo of a notice on the phone (pasting text works), receiving shared files from other apps, live links to Google or Apple Calendar (file export works), photo thumbnails, a map in the web dashboard, Tamil, Kannada, Malayalam, Marathi and Spanish text, and Sentry ([why](DECISIONS.md)).

## 3 to 5. Architecture, layout, database

[Architecture](ARCHITECTURE.md) · [repository layout](../README.md#layout) · [database](DATABASE_SCHEMA.md): 72 tables, 7 migrations, every table protected by row-level security.

## 6. Screenshots

From the running app, with fictional people.

| Home                           | School                                        | Notice                                           | Documents                                | Pickup                             | Child mode                          |
| ------------------------------ | --------------------------------------------- | ------------------------------------------------ | ---------------------------------------- | ---------------------------------- | ----------------------------------- |
| ![Home](screenshots/home.webp) | ![School results](screenshots/education.webp) | ![Notice being checked](screenshots/notice.webp) | ![Documents](screenshots/documents.webp) | ![Pickup](screenshots/pickup.webp) | ![Child mode](screenshots/kid.webp) |

Dark: ![Home, dark](screenshots/home-dark.webp) Telugu: ![Home in Telugu](screenshots/r-te-home.webp) Hindi: ![Emergency in Hindi](screenshots/r-hi-emergency.webp)

Staff console: ![Staff console](screenshots/r-admin.webp)

## 7 and 8. Running it and demo sign-ins

[README](../README.md). The demo family exists only in the local database. There is no demo mode in a production build.

## 9. Tests

39 unit, 52 integration and security, 40 browser: all pass. All 45 required scenarios pass at the level stated in the [test report](TEST_REPORT.md), several of them against simulated providers.

## 10 and 11. Bugs

[Fixed and open](BUG_TRACKER.md). The most important fix: any signed-in person could ask for a whole table and tie up the database for over a minute. It now takes under a millisecond. Open: two medium and three low faults, and one browser failure that was never reproduced.

## 12. Security and privacy

[Security](SECURITY.md) · [privacy](PRIVACY.md). Reviewed only by its author. No compliance or certification is claimed. Messages are not end-to-end encrypted.

## 13. Performance

| Measured                                                         | Result                        |
| ---------------------------------------------------------------- | ----------------------------- |
| Common reads with 20,000 families and 909,000 expenses, one user | p95 under 3 ms                |
| Phone app JavaScript                                             | 909 KB compressed             |
| Website home / pricing / staff sign-in JavaScript                | 191 / 230 / 251 KB compressed |

Not measured: many people at once, start-up time, battery, or a slow phone.

## 14 and 15. Outside services and credentials

| Service          | Credentials                                   | State                                                                                         |
| ---------------- | --------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Supabase         | URL, public key; server key kept in functions | Local Postgres, API and sign-in are the real software; Storage and live updates are stand-ins |
| Anthropic        | `ANTHROPIC_API_KEY`                           | Written, not called                                                                           |
| Stripe, Razorpay | Secret key, webhook secret, price ids         | Written, not called                                                                           |
| RevenueCat       | Two app keys, webhook secret                  | Written, not called                                                                           |
| Expo             | Project id, push token                        | Written, not called                                                                           |
| Google Maps      | Android key                                   | Setting only                                                                                  |
| Malware scanner  | URL, token                                    | Setting only                                                                                  |

Full list: [.env.example](../.env.example).

## 16. Costs

[Cost model](COST_MODEL.md). **If 4% of families pay, it loses money at every size.** About 7% must pay to break even from 10,000 families up. Usage and conversion are guesses until a pilot; map costs are not included.

## 17 to 19. Builds and deployment

Android: `eas build --platform android --profile preview` makes an installable file. iPhone: the same with `--platform ios`, and needs a paid Apple developer account. First run `eas init` and set the variables. None of these has been run. Websites, database and rollback: [deployment](DEPLOYMENT.md).

## 20 and 21. Launch checklist and legal blockers

[Checklist](DEPLOYMENT.md#before-release) · [questions for the lawyer](PRIVACY.md#for-the-lawyer) · [all blockers](BLOCKERS.md). Location from a child's device stays off everywhere until a lawyer clears a region.

## 22. Tests that need real phones

Location with the app closed, after a restart and in battery saving; permission allowed once, refused and changed later; a lost signal; arrival at a place; practice alert on locked and silenced phones; face unlock; camera, voice notes; offline messages; TalkBack and VoiceOver; large text; a cheap Android.

## 23. Still to verify outside

Everything under "needs outside verification" above, plus translations and store review of background location and child-monitoring rules.

## 24. Next

[Roadmap](DEVELOPMENT_ROADMAP.md): staging, phones, law, a small pilot, then pricing.
