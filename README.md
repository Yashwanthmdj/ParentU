# ParentOS

Every part of your child's world, together.

A family app for iPhone, Android and the web, with a website and a staff console. It is **not released**: see [the final report](docs/FINAL_REPORT.md) for what works and what still needs accounts, devices or a lawyer.

## Start

You need Node 22.13+, PostgreSQL 17+ and Deno. No Docker.

```bash
corepack enable && pnpm install
```

```bash
pnpm db:start
```

```bash
pnpm db:seed
```

```bash
pnpm dev
```

| What                         | Where                       |
| ---------------------------- | --------------------------- |
| Family app in a browser      | http://localhost:8081       |
| Website and parent dashboard | http://localhost:3000       |
| Staff console                | http://localhost:3001       |
| Emails sent locally          | http://127.0.0.1:55321/mail |

Sign in as `ananya@example.test`, `vikram@`, `lakshmi@` (a grandparent with limited access), `newparent@` or `admin@example.test`. The password is `parentos-demo`. Everyone is fictional, and these accounts exist only in the local database.

## On a phone

The phone must be on the same Wi-Fi as this computer.

**Expo Go** runs the real native app. Install Expo Go from the App Store or Play Store, then run this and scan the code:

```bash
pnpm phone:go
```

Expo Go has no push, no background location, no Face ID prompt and no store purchases for this app, and it keeps no offline copy because its database can't be encrypted. Those need a development build.

**The phone's browser** runs the web version. Open the `https://…:8443` address this prints and accept the certificate warning:

```bash
pnpm phone
```

## If something is wrong

Run `pnpm run doctor` first. It checks each requirement and says how to fix it.

| You see                         | Do this                                               |
| ------------------------------- | ----------------------------------------------------- |
| "Set EXPO_PUBLIC_SUPABASE_URL…" | `pnpm db:start`, which writes the settings files      |
| A port is already in use        | Set `PARENTOS_PORT_BASE=56320` before `pnpm db:start` |
| PostgreSQL not found            | Set `PG_BIN` to the folder containing `initdb`        |
| A service did not start         | Read `.local/logs/<name>.log`                         |
| Browser tests fail at once      | `pnpm db:start`, then `pnpm build`                    |
| Strange local data              | `pnpm db:reset` (deletes local data only)             |

## Layout

`apps/mobile` family app · `apps/web` website and dashboard · `apps/admin` staff console · `packages/core` rules and parsers · `packages/api-client` typed data access · `packages/i18n` words · `packages/design-tokens` colours and spacing · `supabase` database and server functions · `tests` · `docs`

Documentation: [product](docs/PRODUCT_REQUIREMENTS.md) · [architecture](docs/ARCHITECTURE.md) · [database](docs/DATABASE_SCHEMA.md) · [API](docs/API_DOCUMENTATION.md) · [design](docs/DESIGN_SYSTEM.md) · [security](docs/SECURITY.md) · [privacy](docs/PRIVACY.md) · [tests](docs/TEST_REPORT.md) · [deployment](docs/DEPLOYMENT.md) · [blockers](docs/BLOCKERS.md) · [costs](docs/COST_MODEL.md) · [progress](docs/PROGRESS.md)
