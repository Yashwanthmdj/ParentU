"use client";
import { Calendar, CarFront, FileText, House, Megaphone, MessageCircle, Settings, Star, Users, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Face } from "@/components/kit";
import { Mark } from "@/components/site";
import { AppProvider, useApp, useQ } from "@/lib/app";
import { client } from "@/lib/db";
const nav: [string, string, LucideIcon][] = [
  ["/app", "nav.home", House],
  ["/app/calendar", "nav.calendar", Calendar],
  ["/app/notices", "nav.circular", Megaphone],
  ["/app/documents", "nav.documents", FileText],
  ["/app/expenses", "nav.expenses", Wallet],
  ["/app/messages", "nav.messages", MessageCircle],
  ["/app/pickups", "nav.pickup", CarFront],
  ["/app/family", "nav.family", Users],
  ["/app/plan", "nav.plan", Star],
  ["/app/settings", "nav.settings", Settings],
];
function Frame({ children }: { children: ReactNode }) {
  const path = usePathname(),
    { t, f, all, pick, kids } = useApp(),
    chats = useQ(["conversations", f.family.id], () => client.conversations(f.family.id)),
    unread = chats.data?.reduce((n, x) => n + Number(x.unread), 0) ?? 0,
    on = (h: string) => (h === "/app" ? path === h : path.startsWith(h)),
    item = (h: string) =>
      `flex min-h-11 shrink-0 items-center gap-3 rounded-xl px-3 ${on(h) ? "bg-accent font-semibold text-on-accent" : "text-muted hover:bg-sunken hover:text-ink"}`;
  return (
    <div className="lg:grid lg:min-h-dvh lg:grid-cols-[15.5rem_1fr]">
      <aside className="border-b border-line bg-card lg:sticky lg:top-0 lg:h-dvh lg:overflow-y-auto lg:border-b-0 lg:border-r">
        <div className="flex items-center gap-3 px-5 py-4 lg:py-6">
          <Link href="/app" className="flex items-center gap-2.5 font-display text-xl font-bold">
            <Mark size={30} />
            ParentOS
          </Link>
        </div>
        {all.length > 1 ? (
          <select
            aria-label={t("nav.family")}
            value={f.family.id}
            onChange={(e) => pick(e.target.value)}
            className="mx-4 mb-3 min-h-11 w-[calc(100%-2rem)] rounded-xl border border-control bg-card px-3"
          >
            {all.map((x) => (
              <option key={x.family.id} value={x.family.id}>
                {x.family.name}
              </option>
            ))}
          </select>
        ) : (
          <p className="hidden px-6 pb-3 text-sm text-muted lg:block">{f.family.name}</p>
        )}
        <nav aria-label="Main" className="flex gap-1 overflow-x-auto px-3 pb-3 lg:grid">
          {nav.map(([h, k, I]) => (
            <Link key={h} href={h} aria-current={on(h) ? "page" : undefined} className={item(h)}>
              <I size={19} aria-hidden="true" />
              <span className="whitespace-nowrap">{t(k)}</span>
              {h === "/app/messages" && unread ? <span className="ml-auto rounded-full bg-danger px-2 text-sm font-bold text-card">{unread}</span> : null}
            </Link>
          ))}
        </nav>
        <nav aria-label={t("home.children")} className="hidden gap-1 border-t border-line p-3 lg:grid">
          {kids.map((k) => (
            <Link key={k.id} href={`/app/children/${k.id}`} aria-current={on(`/app/children/${k.id}`) ? "page" : undefined} className={item(`/app/children/${k.id}`)}>
              <Face name={k.name} color={k.avatar_color} size={28} />
              {k.name}
            </Link>
          ))}
        </nav>
      </aside>
      <main className="min-w-0 px-5 py-7 md:px-9">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <AppProvider>
      <Frame>{children}</Frame>
    </AppProvider>
  );
}
