// Runs ParentOS's local backend without Docker: real Postgres, real PostgREST, real Supabase Auth,
// plus LOCAL ADAPTERS (gateway.mjs) for storage, realtime and mail.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, openSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";
import { local, pgConfig, ports, root, secrets, url } from "./config.mjs";
import { install } from "./install.mjs";

const data = join(local, "pg");
const pidFile = join(local, "pids.json");
const logs = join(local, "logs");
const pgBin = [
  process.env.PG_BIN,
  "/Applications/Postgres.app/Contents/Versions/latest/bin",
  "/usr/lib/postgresql/18/bin",
  "/usr/lib/postgresql/17/bin",
  "/opt/homebrew/opt/postgresql@18/bin",
  "/opt/homebrew/opt/postgresql@17/bin",
].find((p) => p && existsSync(join(p, "initdb")));
const need = () => {
  if (!pgBin) throw new Error("PostgreSQL 17+ not found. Install it or set PG_BIN.");
  return pgBin;
};
const pids = () => (existsSync(pidFile) ? JSON.parse(readFileSync(pidFile, "utf8")) : {});
const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
const sql = async (fn, user) => {
  const c = new pg.Client(pgConfig(user));
  await c.connect();
  try {
    return await fn(c);
  } finally {
    await c.end();
  }
};
const wait = async (name, check, tries = 80) => {
  for (let i = 0; i < tries; i++) {
    try {
      if (await check()) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`${name} did not start. See ${logs}`);
};
const ok = (u) => fetch(u).then((r) => r.status < 500);

function start(name, cmd, args, env = {}) {
  const running = pids()[name];
  if (running && alive(running)) return;
  const out = openSync(join(logs, `${name}.log`), "a");
  const child = spawn(cmd, args, {
    detached: true,
    stdio: ["ignore", out, out],
    env: {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      TMPDIR: process.env.TMPDIR ?? "/tmp",
      ...(process.env.PARENTOS_STACK_DIR && { PARENTOS_STACK_DIR: process.env.PARENTOS_STACK_DIR }),
      ...(process.env.PARENTOS_PORT_BASE && { PARENTOS_PORT_BASE: process.env.PARENTOS_PORT_BASE }),
      ...env,
    },
    cwd: root,
  });
  child.unref();
  writeFileSync(pidFile, JSON.stringify({ ...pids(), [name]: child.pid }));
}
const pgUp = () => {
  try {
    execFileSync(join(need(), "pg_ctl"), ["-D", data, "status"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
};

async function startDb() {
  if (!existsSync(join(data, "PG_VERSION"))) {
    execFileSync(join(need(), "initdb"), ["-D", data, "-U", "postgres", "-A", "trust", "-E", "UTF8", "--locale=C", "--no-sync"], { stdio: "ignore" });
  }
  if (!pgUp())
    execFileSync(
      join(need(), "pg_ctl"),
      [
        "-D",
        data,
        "-w",
        "-l",
        join(logs, "postgres.log"),
        "-o",
        `-p ${ports.pg} -c listen_addresses=127.0.0.1 -c unix_socket_directories='' -c max_connections=60 -c shared_buffers=64MB -c fsync=off`,
        "start",
      ],
      { stdio: "ignore" },
    );
  await sql(async (c) => {
    if (!(await c.query("select 1 from pg_namespace where nspname='local_dev'")).rowCount) await c.query(readFileSync(join(root, "scripts/stack/bootstrap.sql"), "utf8"));
  });
}
async function migrate() {
  await sql(async (c) => {
    const dir = join(root, "supabase/migrations");
    for (const f of readdirSync(dir)
      .filter((x) => x.endsWith(".sql"))
      .sort()) {
      if ((await c.query("select 1 from local_dev.migrations where name=$1", [f])).rowCount) continue;
      await c.query("begin");
      try {
        await c.query(readFileSync(join(dir, f), "utf8"));
        await c.query("insert into local_dev.migrations(name) values ($1)", [f]);
        await c.query("commit");
        console.log(`migrated ${f}`);
      } catch (e) {
        await c.query("rollback");
        const src = readFileSync(join(dir, f), "utf8");
        const line = e.position ? src.slice(0, Number(e.position)).split("\n").length : "?";
        throw new Error(`${f}:${line}: ${e.message}${e.where ? ` (${e.where.slice(0, 300)})` : ""}`, { cause: e });
      }
    }
    // Local change feed standing in for Supabase Realtime's replication slot.
    await c.query(`create or replace function local_dev.feed() returns trigger language plpgsql security definer as $$ declare r jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end); k jsonb; begin
      select jsonb_object_agg(a.attname, r->a.attname) into k from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey) where i.indrelid = tg_relid and i.indisprimary;
      perform pg_notify('parentos_changes', jsonb_build_object('table', tg_table_name, 'type', tg_op, 'key', k)::text); return null; end $$;`);
    const t = await c.query("select tablename from pg_publication_tables where pubname='supabase_realtime'");
    for (const { tablename } of t.rows)
      await c.query(`create or replace trigger zz_local_feed after insert or update or delete on public.${tablename} for each row execute function local_dev.feed()`);
    await c.query("notify pgrst, 'reload schema'");
  });
}
function writeEnv(s) {
  const pub = (p) =>
    `# Written by pnpm db:start for LOCAL development. Never use these values elsewhere.\n${p}SUPABASE_URL=${url}\n${p}SUPABASE_ANON_KEY=${s.anon}\n${p}APP_ENV=development\n`;
  writeFileSync(join(root, "apps/web/.env.local"), pub("NEXT_PUBLIC_"));
  writeFileSync(join(root, "apps/admin/.env.local"), pub("NEXT_PUBLIC_"));
  writeFileSync(join(root, "apps/mobile/.env.local"), pub("EXPO_PUBLIC_"));
}
async function up({ seed = false } = {}) {
  mkdirSync(logs, { recursive: true });
  const s = secrets();
  await install();
  await startDb();
  const authDir = join(local, "bin/auth");
  const authEnv = {
    GOTRUE_DB_MIGRATIONS_PATH: join(authDir, "migrations"),
    API_EXTERNAL_URL: `${url}/auth/v1`,
    GOTRUE_API_HOST: "127.0.0.1",
    GOTRUE_API_PORT: String(ports.auth),
    PORT: String(ports.auth),
    GOTRUE_DB_DRIVER: "postgres",
    GOTRUE_DB_DATABASE_URL: `postgres://supabase_auth_admin:local@127.0.0.1:${ports.pg}/postgres?sslmode=disable`,
    GOTRUE_SITE_URL: "http://localhost:3000",
    GOTRUE_URI_ALLOW_LIST: "http://localhost:3000/**,http://localhost:8081/**,parentos://**",
    GOTRUE_DISABLE_SIGNUP: "false",
    GOTRUE_JWT_SECRET: s.jwt,
    GOTRUE_JWT_EXP: "3600",
    GOTRUE_JWT_AUD: "authenticated",
    GOTRUE_JWT_DEFAULT_GROUP_NAME: "authenticated",
    GOTRUE_JWT_ADMIN_ROLES: "service_role",
    GOTRUE_EXTERNAL_EMAIL_ENABLED: "true",
    GOTRUE_MAILER_AUTOCONFIRM: "true",
    GOTRUE_EXTERNAL_ANONYMOUS_USERS_ENABLED: "true",
    GOTRUE_PASSWORD_MIN_LENGTH: "10",
    GOTRUE_SMTP_HOST: "127.0.0.1",
    GOTRUE_SMTP_PORT: String(ports.smtp),
    GOTRUE_SMTP_ADMIN_EMAIL: "no-reply@parentos.invalid",
    GOTRUE_SMTP_MAX_FREQUENCY: "1s",
    GOTRUE_MFA_TOTP_ENROLL_ENABLED: "true",
    GOTRUE_MFA_TOTP_VERIFY_ENABLED: "true",
    GOTRUE_RATE_LIMIT_ANONYMOUS_USERS: "1000",
    GOTRUE_LOG_LEVEL: "warn",
  };
  execFileSync(join(authDir, "auth"), ["migrate"], { env: { PATH: process.env.PATH, ...authEnv }, stdio: "pipe", cwd: authDir });
  start("auth", join(authDir, "auth"), ["serve"], authEnv);
  await wait("auth", () => ok(`http://127.0.0.1:${ports.auth}/health`));
  await migrate();
  // The macOS build links to Homebrew libpq. The copy next to the Postgres binaries works too.
  start("rest", join(local, "bin/postgrest/postgrest"), [], {
    DYLD_FALLBACK_LIBRARY_PATH: join(need(), "..", "lib"),
    PGRST_DB_URI: `postgres://authenticator:local@127.0.0.1:${ports.pg}/postgres`,
    PGRST_DB_SCHEMAS: "public",
    PGRST_DB_ANON_ROLE: "anon",
    PGRST_JWT_SECRET: s.jwt,
    PGRST_SERVER_HOST: "127.0.0.1",
    PGRST_SERVER_PORT: String(ports.rest),
    PGRST_DB_MAX_ROWS: "1000",
    PGRST_DB_POOL: "10",
    PGRST_LOG_LEVEL: "error",
  });
  start("gateway", process.execPath, [join(root, "scripts/stack/gateway.mjs")]);
  if (existsSync(join(root, "supabase/functions/deno.json"))) {
    start(
      "functions",
      "deno",
      [
        "run",
        "--no-check",
        "--allow-net",
        "--allow-env",
        "--allow-read",
        "--allow-sys",
        "--config",
        join(root, "supabase/functions/deno.json"),
        join(root, "scripts/stack/functions.ts"),
      ],
      {
        SUPABASE_URL: url,
        SUPABASE_ANON_KEY: s.anon,
        SUPABASE_SERVICE_ROLE_KEY: s.service,
        APP_ENV: "development",
        FUNCTIONS_PORT: String(ports.functions),
        SANDBOX_WEBHOOK_SECRET: s.billingWebhook,
        JOBS_SECRET: s.jobs,
        ...(process.env.ANTHROPIC_API_KEY_PARENTOS && { ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY_PARENTOS }),
      },
    );
    await wait("functions", () => ok(`http://127.0.0.1:${ports.functions}/health`), 240);
  }
  await wait("rest", () => ok(`http://127.0.0.1:${ports.rest}/`));
  await wait("gateway", () => ok(`${url}/health`));
  if (!process.env.PARENTOS_STACK_DIR) writeEnv(s);
  if (seed) await runSeed();
  console.log(`ParentOS local stack ready at ${url}`);
}
async function runSeed() {
  execFileSync(process.execPath, [join(root, "supabase/seed/seed.mjs")], { stdio: "inherit", env: process.env });
}
async function down() {
  for (const [n, pid] of Object.entries(pids()))
    if (alive(pid)) {
      process.kill(pid, "SIGTERM");
      console.log(`stopped ${n}`);
    }
  rmSync(pidFile, { force: true });
  if (existsSync(data) && pgUp()) {
    execFileSync(join(need(), "pg_ctl"), ["-D", data, "-m", "fast", "-w", "stop"], { stdio: "ignore" });
    console.log("stopped postgres");
  }
}
const cmd = process.argv[2];
try {
  if (cmd === "start") await up();
  else if (cmd === "stop") await down();
  else if (cmd === "migrate") await migrate();
  else if (cmd === "seed") await runSeed();
  else if (cmd === "reset") {
    await down();
    rmSync(data, { recursive: true, force: true });
    rmSync(join(local, "storage"), { recursive: true, force: true });
    await up({ seed: !process.argv.includes("--no-seed") });
  } else if (cmd === "status") {
    for (const [n, pid] of Object.entries(pids())) console.log(`${n}: ${alive(pid) ? "up" : "down"}`);
    console.log(`postgres: ${existsSync(data) && pgUp() ? "up" : "down"}`);
  } else {
    console.error("usage: stack.mjs start|stop|migrate|seed|reset|status");
    process.exit(2);
  }
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
