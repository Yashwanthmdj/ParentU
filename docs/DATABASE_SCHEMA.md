# Database

Postgres 17 or later. Seven migrations in `supabase/migrations`, 72 tables. Types: `packages/api-client/src/database.ts` (`pnpm gen:types`).

| Migration                    | Holds                                                                                    |
| ---------------------------- | ---------------------------------------------------------------------------------------- |
| 100 foundation               | Families, members, children, grants, invitations, consent, audit log, flags, `app.can()` |
| 200 billing and family       | Plans, subscriptions, payment events, joining, linking devices, removal, entitlements    |
| 300 records                  | School, health, calendar, tasks, documents, expenses, memories                           |
| 400 communication and safety | Notifications, messages, pickups, locations, places, alerts                              |
| 500 platform                 | AI limits, staff functions, jobs, storage rules, export and deletion                     |
| 600 contact tickets          | Shows staff the reply address on website messages only                                   |
| 700 family first             | Fast, narrowing policies on every family table; indexes on every foreign key             |

## Access

`app.can(family, child, scope, need_edit)` answers every question. Scopes: profile, education, health, documents, calendar, expenses, location, messages, pickup, memories, manage. Levels: none, view, edit. Grants can expire. A grant is ignored if the member is removed or expired.

Each family table has two kinds of policy, combined with AND:

1. `family_first` (restrictive): the row belongs to one of my families. Runs once per query and uses an index.
2. The scope check, per row.

Staff have no policy that lets them read family tables. Their functions return totals and require a role and a second factor.

## Rules kept by the database

- Composite foreign keys `(child_id, family_id)` stop a child being attached to another family.
- An exclusion constraint stops overlapping pickups for one child.
- Unique keys make notices, payment events, repeats, arrivals and notifications happen once.
- Money is `bigint` minor units with a currency.
- Every child always has someone with `manage`.

## Kept for

Positions 48 hours (latest only; history is off) · deleted documents 30 days · notifications 90 days · error codes 30 days · abandoned uploads 1 day.
