export const roles = ["owner", "parent", "guardian", "child", "grandparent", "caregiver", "pickup"] as const;
export type Role = (typeof roles)[number];
export const scopes = ["profile", "education", "health", "documents", "location", "expenses", "pickup", "memories", "calendar", "messages", "manage"] as const;
export type Scope = (typeof scopes)[number];
export type Level = "view" | "edit";
export interface GrantInput {
  scope: Scope;
  level: Level;
}
/** Starting suggestions for the invite form. Nothing is granted until the inviter reviews and sends them. */
export const suggestedGrants: Record<Exclude<Role, "owner" | "child">, GrantInput[]> = {
  parent: scopes.filter((s) => s !== "manage").map((scope) => ({ scope, level: "edit" })),
  guardian: [
    { scope: "profile", level: "view" },
    { scope: "education", level: "edit" },
    { scope: "calendar", level: "edit" },
    { scope: "pickup", level: "edit" },
    { scope: "messages", level: "view" },
  ],
  grandparent: [
    { scope: "profile", level: "view" },
    { scope: "calendar", level: "view" },
    { scope: "memories", level: "view" },
    { scope: "messages", level: "view" },
  ],
  caregiver: [
    { scope: "profile", level: "view" },
    { scope: "calendar", level: "view" },
    { scope: "pickup", level: "view" },
  ],
  pickup: [{ scope: "pickup", level: "view" }],
};

export type PickupStatus = "pending" | "accepted" | "declined" | "reassigned" | "on_the_way" | "arrived" | "confirmed" | "completed" | "cancelled" | "expired";
export type PickupAction = "accept" | "decline" | "start" | "arrive" | "confirm" | "complete" | "cancel" | "reassign" | "late";
/** Mirrors the database state machine so the app only offers buttons that can succeed. The database still decides. */
export function pickupActions(status: PickupStatus, who: { assignee: boolean; editor: boolean }): PickupAction[] {
  const a: PickupAction[] = [],
    on = (...s: PickupStatus[]) => s.includes(status);
  if (who.assignee) {
    if (on("pending", "reassigned")) a.push("accept");
    if (on("accepted")) a.push("start");
    if (on("accepted", "on_the_way")) a.push("arrive");
    if (on("arrived")) a.push("confirm");
    if (on("accepted", "on_the_way")) a.push("late");
    if (on("pending", "reassigned", "accepted")) a.push("decline");
  }
  if ((who.assignee || who.editor) && on("confirmed")) a.push("complete");
  if (who.editor && on("pending", "reassigned", "accepted", "declined", "on_the_way")) a.push("reassign");
  if (who.editor && on("pending", "reassigned", "accepted", "declined", "on_the_way", "arrived")) a.push("cancel");
  return a;
}

export type Freshness = "live" | "recent" | "stale";
/** "Live" is only ever said of a fix under two minutes old. A future timestamp means a wrong clock, so the server's receipt time wins. */
export function freshness(recordedAt: string, receivedAt: string, now = Date.now()): { state: Freshness; minutes: number } {
  const at = Math.min(Date.parse(recordedAt), Date.parse(receivedAt)),
    minutes = Math.max(0, Math.floor((now - at) / 60_000));
  return { state: minutes < 2 ? "live" : minutes < 15 ? "recent" : "stale", minutes };
}

/** Identifies a file by its leading bytes. The name and declared type are never trusted. */
export function sniffMime(b: Uint8Array): string | null {
  const at = (i: number, ...x: number[]) => x.every((v, k) => b[i + k] === v);
  if (at(0, 0x25, 0x50, 0x44, 0x46, 0x2d)) return "application/pdf";
  if (at(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  return at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50) ? "image/webp" : null;
}

const known = [
  "plan_limit_children",
  "storage_quota",
  "invitation_expired",
  "invitation_revoked",
  "invitation_used",
  "invitation_invalid",
  "invitation_other_email",
  "already_member",
  "pickup_conflict",
  "stale_version",
  "invalid_transition",
  "pickup_expired",
  "assignee_not_authorised",
  "premium_required",
  "region_not_enabled",
  "consent_required",
  "viewer_not_authorised",
  "last_manager",
  "owner_must_transfer",
  "rate_limited",
  "ai_unavailable",
  "ai_limit",
  "child_contact_not_authorised",
  "role_cannot_manage",
  "expiry_required",
  "in_past",
  "mfa_required",
  "not_allowed",
] as const;
/** Maps any failure to a translation key. Unknown errors stay generic so internals never reach the screen. */
export function errorKey(e: unknown): string {
  const x = e as { message?: string; code?: string; status?: number } | null,
    msg = x?.message ?? "";
  const hit = known.find((k) => msg.includes(k));
  if (hit) return `error.${hit}`;
  if (/fetch|network|Failed to connect|timed? ?out/i.test(msg)) return "error.network";
  if (/invalid login credentials/i.test(msg)) return "error.bad_login";
  if (/already registered/i.test(msg)) return "error.email_taken";
  if (/jwt|session|refresh token/i.test(msg) || x?.status === 401) return "error.session";
  if (x?.code === "42501" || x?.status === 403) return "error.not_allowed";
  return "error.generic";
}
