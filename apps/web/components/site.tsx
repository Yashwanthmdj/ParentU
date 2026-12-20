import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { Menu } from "lucide-react";
import { webOpen } from "@/lib/launch";
export const Mark = ({ size = 34 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
    <rect width="64" height="64" rx="18" fill="#315C53" />
    <path d="M13 43V33a19 19 0 0 1 38 0v10" fill="none" stroke="#fff" strokeWidth="6.5" strokeLinecap="round" />
    <path d="M23.5 43v-9a8.5 8.5 0 0 1 17 0v9" fill="none" stroke="#D8EDE4" strokeWidth="5.5" strokeLinecap="round" />
    <circle cx="32" cy="44.5" r="4" fill="#F5C78E" />
  </svg>
);
const nav = [
  ["/features", "Features"],
  ["/safety", "Safety"],
  ["/education", "Education"],
  ["/vault", "Vault"],
  ["/pricing", "Pricing"],
] as const;
export const button = {
  solid: "inline-flex min-h-12 items-center justify-center rounded-xl bg-brand px-6 font-semibold text-on-brand transition-colors hover:bg-brand-pressed",
  soft: "inline-flex min-h-12 items-center justify-center rounded-xl bg-accent px-6 font-semibold text-on-accent transition-opacity hover:opacity-85",
};
export function Shell({ children }: { children: ReactNode }) {
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-card focus:p-3">
        Skip to content
      </a>
      <header className="sticky top-0 z-40 border-b border-line bg-bg/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-5 sm:gap-8">
          <Link href="/" className="flex items-center gap-2.5 font-display text-xl font-bold">
            <Mark />
            ParentOS
          </Link>
          <nav aria-label="Main" className="hidden flex-1 gap-1 md:flex">
            {nav.map(([h, t]) => (
              <Link key={h} href={h} className="rounded-lg px-3 py-2 text-muted hover:bg-sunken hover:text-ink">
                {t}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            {webOpen ? (
              <Link href="/login" className="whitespace-nowrap rounded-lg px-2 py-2 font-semibold text-brand sm:px-3 hover:bg-sunken">
                Sign in
              </Link>
            ) : null}
            <Link href="/waitlist" className={`${button.solid} min-h-11 px-4 max-sm:hidden`}>
              Join the waitlist
            </Link>
            <details className="relative md:hidden">
              <summary aria-label="Menu" className="grid size-11 cursor-pointer list-none place-items-center rounded-lg hover:bg-sunken">
                <Menu size={22} />
              </summary>
              <nav aria-label="Menu" className="absolute right-0 mt-2 grid w-56 rounded-2xl border border-line bg-card p-2">
                {[...nav, ["/waitlist", "Join the waitlist"] as const].map(([h, t]) => (
                  <Link key={h} href={h} className="rounded-lg px-4 py-3 hover:bg-sunken">
                    {t}
                  </Link>
                ))}
              </nav>
            </details>
          </div>
        </div>
      </header>
      <main id="main">{children}</main>
      <footer className="mt-24 border-t border-line">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 sm:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <div className="flex items-center gap-2.5 font-display text-lg font-bold">
              <Mark size={28} />
              ParentOS
            </div>
            <p className="mt-3 max-w-xs text-muted">In development, starting with families in India and the United States.</p>
          </div>
          {(
            [
              [
                "Product",
                [
                  ["/features", "Features"],
                  ["/safety", "Family safety"],
                  ["/education", "Education"],
                  ["/vault", "Document vault"],
                  ["/ai", "AI features"],
                  ["/pricing", "Pricing"],
                  ["/download", "Get the app"],
                ],
              ],
              [
                "Help",
                [
                  ["/help", "Help"],
                  ["/faq", "Questions"],
                  ["/contact", "Contact"],
                  ["/about", "About"],
                  ["/account-deletion", "Delete your account"],
                  ["/data-deletion", "Delete some data"],
                ],
              ],
              [
                "Legal",
                [
                  ["/privacy", "Privacy policy"],
                  ["/child-privacy", "Children's privacy"],
                  ["/terms", "Terms of service"],
                ],
              ],
            ] as [string, [string, string][]][]
          ).map(([t, ls]) => (
            <nav key={t} aria-label={t}>
              <h2 className="font-semibold">{t}</h2>
              <ul className="mt-3 grid gap-1">
                {ls.map(([h, x]) => (
                  <li key={h}>
                    <Link href={h} className="inline-block py-1 text-muted hover:text-ink hover:underline">
                      {x}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
      </footer>
    </>
  );
}
/** Real screens from the app, showing a fictional family. */
export const Phone = ({ shot, alt, priority, className = "" }: { shot: string; alt: string; priority?: boolean; className?: string }) => (
  <div className={`overflow-hidden rounded-[2.4rem] border-[7px] border-[#15231F] bg-bg dark:border-[#33423C] ${className}`}>
    <picture>
      <source srcSet={`/shots/${shot}-dark.webp`} media="(prefers-color-scheme: dark)" />
      <Image src={`/shots/${shot}.webp`} alt={alt} width={780} height={1688} priority={priority} unoptimized className="block h-auto w-full" />
    </picture>
  </div>
);
