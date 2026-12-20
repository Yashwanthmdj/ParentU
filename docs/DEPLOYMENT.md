# Deployment

**The launch site is live** at https://parentos-family.vercel.app (since 20 December 2026): public pages and waitlist only. Vercel project `parentos`, with the Supabase database `parentos-waitlist` in Mumbai, both on free plans. Vercel's free plan is for non-commercial use.

The full product has not been deployed. Its steps below are written from the configuration and **have not been run against hosted services**. Try them on a staging project first.

## Launch site only (public pages and waitlist)

Sign-in stays closed, and no family data is involved.

1. Make a new, empty Supabase project (the live one came from `vercel integration add supabase`, connected to Development only, so its secret keys are not given to the website). Run `supabase/launch/waitlist.sql` in its SQL editor. Sign-ups appear in the Table Editor under `waitlist_signups`.
2. Make a Vercel project with root folder `apps/web`. Set `NEXT_PUBLIC_LAUNCH=waitlist`, `NEXT_PUBLIC_APP_ENV=production`, `NEXT_PUBLIC_SITE_URL`, and the project's address and publishable key.
3. Check it: `SITE=https://… node tests/e2e/launch.check.ts`.

## Order

1. **Supabase.** Create a project (Postgres 17) in the chosen region. `supabase link`, then `supabase db push`, `supabase config push`, `supabase functions deploy`. Turn on daily backups and, before real users, point-in-time recovery.
2. **Secrets.** `supabase secrets set` for the server part of `.env.example`. `APP_ENV=production`, with a long random `JOBS_SECRET`.
3. **Scheduler.** Call the `jobs` function every minute with the header `x-jobs-secret` (Supabase Cron with Vault). Without this there are no pushes, reminders or clean-up.
4. **First staff account.** Sign up, then insert its id in `platform_admins` with SQL. The console asks for a second factor.
5. **Websites.** Two Vercel projects, with root folders `apps/web` and `apps/admin`. Put the admin site behind Vercel's access protection as well. The build refuses development settings in production.
6. **Payments.** Create the prices, set the webhook addresses to `/functions/v1/billing-webhook`, and test in each provider's test mode on staging.
7. **Phones.** `eas init`, set the variables, then `eas build --profile preview`. Test on real devices. Then `--profile production`. Build numbers go up by themselves; the version is in `app.config.ts`.

## Before release

- [ ] `pnpm verify` passes, and the CI run is green
- [ ] The security tests pass against staging, not only locally
- [ ] Native tests pass on an iPhone and two Androids, including one with strict battery saving
- [ ] Practice alert delivered to real phones; push receipts checked
- [ ] Lawyer has approved the texts; draft labels removed on purpose
- [ ] Child location still off
- [ ] Backup restored into an empty project and checked
- [ ] Support address answered by a person

## Going back

- **Website:** promote the previous deployment in Vercel.
- **Functions:** deploy the previous commit.
- **Phone app:** stores cannot undo a release. Halt the staged rollout and ship a fix. Start at 5%.
- **Database:** do not reverse migrations. Write a new one. Add first, switch the apps, remove in a later release, because old app versions stay in use.
- **Data loss:** restore to a _new_ project, compare, then switch. Files are not part of database backups, so copy the `vault` and `media` buckets separately.

## Store listing drafts

**Name** ParentOS. **Subtitle** Your child's world, together.
**Short description** School notices, pickups, records and the people you trust, in one private place.
**Category** Parenting / Lifestyle. Intended for adults; a child mode is for a supervised device.

**Data safety (draft, check before submitting):** collects name, email, child names and dates of birth, messages, photos, documents, health entries, purchases and, if turned on, precise location including in the background. Used only to run the app. Not sold, not used for advertising. Encrypted in transit. Can be deleted in the app and on the web.

**Google** needs the child-monitoring declaration (`isMonitoringTool`, set by the config plugin), a constant notification while sharing, and the background location form. [Policy](https://support.google.com/googleplay/android-developer/answer/12955211). **Apple** will ask why background location is needed, and needs a test family to sign in with.
