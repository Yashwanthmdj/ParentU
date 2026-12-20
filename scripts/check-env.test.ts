import { describe, expect, it } from "vitest";
import { problems } from "./check-env.mjs";
const jwt = (role: string) => `x.${Buffer.from(JSON.stringify({ role })).toString("base64url")}.y`;
const good = {
  NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: jwt("anon"),
  NEXT_PUBLIC_APP_ENV: "production",
  NEXT_PUBLIC_SITE_URL: "https://example.com",
};
const p = (over: Record<string, string>) => problems({ ...good, ...over }, ["NEXT_PUBLIC"]).join("\n");
describe("release environment", () => {
  it("accepts a complete production setup", () => expect(p({})).toBe(""));
  it("refuses a production release in development mode", () => expect(p({ VERCEL_ENV: "production", NEXT_PUBLIC_APP_ENV: "development" })).toMatch(/not development/));
  it("refuses a local server in production", () => expect(p({ NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:55321" })).toMatch(/development server/));
  it("refuses a server key in an app", () => {
    expect(p({ NEXT_PUBLIC_SUPABASE_ANON_KEY: jwt("service_role") })).toMatch(/SERVER key/);
    expect(p({ NEXT_PUBLIC_ANTHROPIC_API_KEY: "x" })).toMatch(/publish a secret/);
  });
});
