// Shared settings for the LOCAL development stack. Ports avoid Supabase CLI defaults so both can coexist.
import { createHmac, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const local = process.env.PARENTOS_STACK_DIR ?? join(root, ".local");
const base = Number(process.env.PARENTOS_PORT_BASE ?? 55320);
export const ports = { gateway: base + 1, pg: base + 2, rest: base + 3, auth: base + 4, functions: base + 5, smtp: base + 6 };
export const url = `http://127.0.0.1:${ports.gateway}`;

const b64 = (v) => Buffer.from(JSON.stringify(v)).toString("base64url");
export const sign = (claims, secret) => {
  const body = `${b64({ alg: "HS256", typ: "JWT" })}.${b64(claims)}`;
  return `${body}.${createHmac("sha256", secret).update(body).digest("base64url")}`;
};

export function secrets() {
  const file = join(local, "secrets.json");
  if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8"));
  mkdirSync(local, { recursive: true });
  const jwt = randomBytes(40).toString("hex");
  const exp = Math.floor(Date.now() / 1000) + 10 * 365 * 86400;
  const s = {
    jwt,
    anon: sign({ role: "anon", iss: "parentos-local", exp }, jwt),
    service: sign({ role: "service_role", iss: "parentos-local", exp }, jwt),
    billingWebhook: randomBytes(24).toString("hex"),
    jobs: randomBytes(24).toString("hex"),
  };
  writeFileSync(file, JSON.stringify(s, null, 2), { mode: 0o600 });
  return s;
}
export const pgConfig = (user = "postgres", password) => ({ host: "127.0.0.1", port: ports.pg, database: "postgres", user, password });
