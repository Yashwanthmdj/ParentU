import { webOpen } from "@/lib/launch";
import Link from "next/link";
import { button } from "@/components/site";
import { PriceTable } from "./table";
export const metadata = {
  title: "Pricing",
  description: "Free for one child. Premium Family is ₹49 a month in India or $2.99 in the United States. Safety features are always free.",
  alternates: { canonical: "/pricing" },
};
export default function Pricing() {
  return (
    <div className="mx-auto max-w-6xl px-5 pt-14 md:pt-20">
      <h1 className="font-display text-4xl font-bold tracking-tight md:text-5xl">One price for the whole family</h1>
      <p className="mt-5 max-w-2xl text-lg text-muted">Everyone you invite is included. Emergency alerts, check-ins, messages and location sharing are free on both plans.</p>
      <PriceTable />
      <section className="mt-16 max-w-2xl">
        <h2 className="font-display text-2xl font-semibold">If you stop paying</h2>
        <p className="mt-3 text-muted">Your records stay, and you can still read, export and delete them. Nothing is deleted because a subscription ends.</p>
        <h2 className="mt-8 font-display text-2xl font-semibold">Can I buy it today?</h2>
        <p className="mt-3 text-muted">Not yet. Payments open when the apps launch.{webOpen ? " Until then the free plan works on the web." : ""}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          {webOpen ? (
            <Link href="/login?mode=up" className={button.solid}>
              Start free on the web
            </Link>
          ) : null}
          <Link href="/waitlist" className={webOpen ? button.soft : button.solid}>
            Join the waitlist
          </Link>
        </div>
      </section>
    </div>
  );
}
