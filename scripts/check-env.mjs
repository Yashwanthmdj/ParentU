// Stops a production release built with development settings. Usage: node scripts/check-env.mjs [NEXT_PUBLIC] [EXPO_PUBLIC]
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export function problems(env, prefixes) {
  const out = [];
  for (const p of prefixes) {
    const url = env[`${p}_SUPABASE_URL`] ?? "",
      key = env[`${p}_SUPABASE_ANON_KEY`] ?? "",
      mode = env[`${p}_APP_ENV`];
    if (!url) out.push(`${p}_SUPABASE_URL is missing`);
    else if (!URL.canParse(url)) out.push(`${p}_SUPABASE_URL is not a URL`);
    if (!key) out.push(`${p}_SUPABASE_ANON_KEY is missing`);
    if (!["development", "preview", "production"].includes(mode)) out.push(`${p}_APP_ENV must be development, preview or production`);
    try {
      const role = JSON.parse(Buffer.from(key.split(".")[1] ?? "", "base64url").toString() || "{}").role;
      if (role === "service_role" || key.startsWith("sb_secret_")) out.push(`${p}_SUPABASE_ANON_KEY is a SERVER key. It must never be in an app. Rotate it.`);
    } catch {
      /* new-style publishable keys are not JWTs */
    }
    const release = env.VERCEL_ENV === "production" || env.EAS_BUILD_PROFILE === "production";
    if (release && mode !== "production") out.push(`a production release needs ${p}_APP_ENV=production, not ${mode}`);
    if (mode === "production" || release) {
      if (URL.canParse(url) && (!url.startsWith("https://") || /localhost|127\.0\.0\.1|\.local/.test(url))) out.push(`${p}_SUPABASE_URL points at a development server`);
      if (!env[`${p}_SITE_URL`]?.startsWith("https://")) out.push(`${p}_SITE_URL must be the public https address`);
    }
  }
  for (const k of Object.keys(env)) if (/^(NEXT|EXPO)_PUBLIC_.*(SERVICE_ROLE|SECRET|ANTHROPIC|PRIVATE)/.test(k)) out.push(`${k} would publish a secret inside an app`);
  return out;
}
const read = (f) =>
  existsSync(f)
    ? Object.fromEntries(
        readFileSync(f, "utf8")
          .split("\n")
          .flatMap((l) => (/^[A-Z_]+=/.test(l) ? [[l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]] : [])),
      )
    : {};
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = resolve(import.meta.dirname, ".."),
    ask = process.argv.slice(2),
    prefixes = ask.length ? ask : ["NEXT_PUBLIC", "EXPO_PUBLIC"];
  const env = { ...read(`${root}/apps/web/.env.local`), ...read(`${root}/apps/mobile/.env.local`), ...process.env };
  const bad = problems(env, prefixes);
  for (const b of bad) console.error(`✘ ${b}`);
  if (bad.length) process.exit(1);
  console.log("environment OK");
}
