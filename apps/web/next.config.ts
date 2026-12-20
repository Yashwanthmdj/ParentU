import type { NextConfig } from "next";
import { join } from "node:path";
const api = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  dev = process.env.NODE_ENV !== "production";
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${api}`,
  `media-src 'self' blob: ${api}`,
  "font-src 'self'",
  `connect-src 'self' ${api} ${api.replace(/^http/, "ws")}${dev ? " ws:" : ""}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");
export default {
  transpilePackages: ["@parentos/api-client", "@parentos/core", "@parentos/design-tokens", "@parentos/i18n"],
  turbopack: { root: join(import.meta.dirname, "../..") },
  poweredByHeader: false,
  agentRules: false,
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy", value: csp },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
        { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
      ],
    },
    { source: "/join", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
  ],
} satisfies NextConfig;
