import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GetApp } from "@/components/get-app";
import { webOpen } from "@/lib/launch";
import { button, Phone } from "@/components/site";
import { legalNote, pages } from "@/lib/site";
export const dynamicParams = false;
export const generateStaticParams = () => Object.keys(pages).map((slug) => ({ slug }));
type P = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { slug } = await params,
    p = pages[slug];
  return p
    ? {
        title: p.title,
        description: p.description,
        alternates: { canonical: `/${slug}` },
        openGraph: { title: p.title, description: p.description, url: `/${slug}` },
        ...(p.legal && { robots: { index: false } }),
      }
    : {};
}
export default async function Info({ params }: P) {
  const { slug } = await params,
    p = pages[slug];
  if (!p) notFound();
  return (
    <div className={`mx-auto max-w-6xl px-5 ${p.shot ? "lg:grid lg:grid-cols-[1fr_320px] lg:gap-20" : ""}`}>
      <div>
        <header className="max-w-2xl pb-6 pt-14 md:pt-20">
          <h1 className="font-display text-4xl font-bold leading-tight tracking-tight md:text-5xl">{p.title}</h1>
          <p className="mt-5 text-lg text-muted md:text-xl">{p.lead}</p>
          {p.legal ? (
            <p role="note" className="mt-6 rounded-xl bg-warm-soft p-4 text-on-warm">
              {legalNote}
            </p>
          ) : null}
        </header>
        <div className="max-w-2xl">
          {p.parts.map((x) => (
            <section key={x.h} className="border-t border-line py-8">
              <h2 className="font-display text-2xl font-semibold">{x.h}</h2>
              {x.p.map((y) => (
                <p key={y} className="mt-3 text-muted">
                  {y}
                </p>
              ))}
              {x.list ? (
                <ul className="mt-4 grid gap-2.5">
                  {x.list.map((y) => (
                    <li key={y} className="flex gap-3">
                      <span aria-hidden="true" className="mt-2.5 size-2 shrink-0 rounded-full bg-warm" />
                      <span>{y}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>
          ))}
        </div>
        {slug === "download" ? (
          <div className="mt-6">
            <GetApp />
          </div>
        ) : null}
        {p.legal ? null : (
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/waitlist" className={button.solid}>
              Join the waitlist
            </Link>
            {slug === "help" || webOpen ? (
              <Link href={slug === "help" ? "/contact" : "/login?mode=up"} className={button.soft}>
                {slug === "help" ? "Contact us" : "Use it on the web"}
              </Link>
            ) : null}
          </div>
        )}
      </div>
      {p.shot ? (
        <div className="hidden lg:block">
          <div className="sticky top-28 pt-16">
            <Phone priority shot={p.shot} alt={p.alt!} />
          </div>
        </div>
      ) : null}
    </div>
  );
}
