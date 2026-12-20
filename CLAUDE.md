# ParentOS: notes for whoever works on this next

Read `docs/PROGRESS.md` first: it says what is done, what is blocked and what comes next.

## Commands

`pnpm db:start` (backend, no Docker) · `pnpm db:seed` · `pnpm dev:mobile | dev:web | dev:admin` · `pnpm build` · `pnpm verify` (everything; about 3 minutes) · `pnpm db:reset` wipes local data.

## Rules that are easy to break

- **Every family table needs row-level security, a scope check (`app.secure_child_table`) and a restrictive `family_first` policy.** `tests/security/isolation.test.ts` fails without them.
- Roles grant nothing. Access comes only from rows in `permission_grants`, checked by `app.can()`.
- Membership, grants, pickups and alerts change only through database functions, never direct writes.
- Never show a stale position as live (`freshness()` in core). Never log coordinates, health details, document contents or message text.
- Emergency features never depend on a plan. Tests raise practice alerts only.
- Plans come only from verified payment events. Expiry never deletes anything.
- Server secrets live in `supabase/functions` only. Lint and `scripts/check-env.mjs` enforce this.
- Every visible string goes through `packages/i18n`. `pnpm check:keys` finds missing ones.
- Anything that replaces a hosted service locally is called a LOCAL ADAPTER. Never describe it as the real service.
- Fictional children only.

## Conventions

TypeScript strict, no `any`. Imports inside packages end in `.ts`. Money is integer minor units. Times are stored in UTC with the family's time zone; recurring events keep wall-clock time. New migration files only; never edit one that has shipped.
