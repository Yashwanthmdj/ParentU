"use client";
import { createClient } from "@supabase/supabase-js";
// Session storage: closing the tab ends the staff session on this computer.
export const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
  auth: { storage: typeof window === "undefined" ? undefined : window.sessionStorage, storageKey: "parentos-admin" },
});
export async function rpc<R>(fn: string, args: object = {}): Promise<R> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as R;
}
export const act = (action: string, subject: string, value: object = {}) => rpc<void>("admin_action", { p_action: action, p_subject: subject, p_value: value });
export interface Overview {
  accounts: number;
  families: number;
  active_families_7d: number;
  active_families_30d: number;
  retained_30d: { cohort: number; active: number };
  subscriptions: Record<string, number>;
  revenue: { currency: string; sandbox: boolean; amount_minor: number; events: number }[];
  storage_bytes: number;
  ai: { requests: number; input_tokens: number; output_tokens: number; cost_micros: number };
  adoption: Record<string, number>;
  push: Record<string, number>;
  errors_24h: { source: string; code: string; n: number }[];
  database_bytes: number;
  waitlist: number;
  open_tickets: number;
}
export interface Ticket {
  id: string;
  contact_email: string | null;
  subject: string;
  body: string;
  status: string;
  reply: string | null;
  created_at: string;
}
export interface Flag {
  key: string;
  description: string;
  enabled: boolean;
  regions: string[];
}
export interface Plan {
  id: string;
  prices: Record<string, { month: number; year: number }>;
  limits: Record<string, number>;
}
export interface Audit {
  id: number;
  admin_id: string;
  action: string;
  subject: string | null;
  detail: unknown;
  created_at: string;
}
export interface Notice {
  id: string;
  title: string;
  body: string;
  starts_at: string;
  ends_at: string | null;
}
export interface Account {
  user_id: string;
  created_at: string;
  email_confirmed: boolean;
  suspended: boolean;
  family_count: number;
}
const texts: Record<string, string> = {
  not_admin: "This account isn't a staff account, or its role can't do this.",
  not_allowed: "This account isn't a staff account, or its role can't do this.",
  mfa_required: "Confirm your authenticator code first.",
  reason_required: "Give a reason of at least 10 characters.",
  "Invalid login credentials": "That email and password don't match.",
  "Failed to fetch": "Can't reach the server. Check your connection.",
};
export const say = (e: unknown) => {
  const m = (e as Error)?.message ?? "";
  return texts[m] ?? (/totp|mfa/i.test(m) ? "That code didn't work. Wait for the next one and try again." : `Something went wrong (${m.slice(0, 80)}).`);
};
