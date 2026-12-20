// Says what this computer can and cannot run, and how to fix what is missing.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { url } from "./stack/config.mjs";
const run = (c, ...a) => {
  try {
    return execFileSync(c, a, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
      .trim()
      .split("\n")[0];
  } catch {
    return null;
  }
};
const pg = [
  process.env.PG_BIN,
  "/Applications/Postgres.app/Contents/Versions/latest/bin",
  "/usr/lib/postgresql/18/bin",
  "/usr/lib/postgresql/17/bin",
  "/opt/homebrew/opt/postgresql@18/bin",
  "/opt/homebrew/opt/postgresql@17/bin",
].find((p) => p && existsSync(`${p}/initdb`));
const [maj, min] = process.versions.node.split(".").map(Number);
const up = (u) =>
  fetch(u, { signal: AbortSignal.timeout(1500) }).then(
    (r) => r.status < 500,
    () => false,
  );
const xcode = run("xcode-select", "-p");
const need = [
  ["Node 22.13 or newer", maj > 22 || (maj === 22 && min >= 13) ? process.version : null, "Install from nodejs.org"],
  ["Packages installed", existsSync("node_modules/.bin/next") ? "yes" : null, "corepack enable && pnpm install"],
  ["PostgreSQL 17 or newer", pg && run(`${pg}/postgres`, "--version"), "Install Postgres.app or postgresql@17, or set PG_BIN"],
  ["Deno (server functions)", run("deno", "--version"), "brew install deno"],
  [
    "Native stack for this computer",
    ["darwin-arm64", "linux-x64"].includes(`${process.platform}-${process.arch}`) ? `${process.platform}-${process.arch}` : null,
    "Use the Supabase CLI with Docker",
  ],
  ["Local backend running", (await up(`${url}/health`)) ? "yes" : null, "pnpm db:start"],
  ["App settings", existsSync("apps/web/.env.local") && existsSync("apps/mobile/.env.local") ? "yes" : null, "pnpm db:start writes them; or copy .env.example"],
];
const maybe = [
  ["Chrome (browser tests)", existsSync("/Applications/Google Chrome.app") ? "yes" : run("google-chrome", "--version"), "Install Google Chrome"],
  ["Xcode (iPhone builds)", xcode?.includes("Xcode") ? xcode : null, "Install Xcode from the App Store"],
  ["Android SDK (Android builds)", process.env.ANDROID_HOME ?? null, "Install Android Studio and set ANDROID_HOME"],
  ["Maestro (phone tests)", run("maestro", "--version"), "See maestro.dev"],
  ["EAS CLI (store builds)", run("eas", "--version"), "npx eas-cli login"],
];
const show = (list, mark) => {
  for (const [n, v, fix] of list) console.log(v ? `✔ ${n}: ${v}` : `${mark} ${n}: not found. ${fix}`);
};
show(need, "✘");
console.log("\nOptional");
show(maybe, "–");
process.exit(need.some((x) => !x[1]) ? 1 : 0);
