import Link from "next/link";
import { button, Phone } from "@/components/site";
import { webOpen } from "@/lib/launch";
const stops = [
  {
    time: "8:05",
    dot: "bg-[#FADDB9] border-[#5A3608]",
    h: "“I boarded the bus.”",
    p: "A child's check-in reaches everyone who should know. No calls, no guessing, and the app never calls an old location live.",
    shot: "kid",
    alt: "Child mode with four large check-in buttons and today's pickup",
  },
  {
    time: "11:20",
    dot: "bg-[#CFE5DB] border-[#1F453C]",
    h: "The school notice sorts itself out.",
    p: "Paste the message. The date goes to the calendar, chart papers to tomorrow's bag, and ₹250 to the fee list, after you've checked them.",
    shot: "notice",
    alt: "Details found in a school notice, ready to check: title, date, uniform and items",
  },
  {
    time: "3:30",
    dot: "bg-[#CFE2F3] border-[#173F61]",
    h: "Someone is at the gate.",
    p: "Ananya’s meeting runs late, so she asks Vikram. She sees him accept, arrive, and confirm that Aarav is with him.",
    shot: "pickup",
    alt: "A pickup at the school gate with accept, decline and ask someone else",
  },
  {
    time: "9:00",
    dot: "bg-[#E7D7EC] border-[#4F2A5C]",
    h: "Tomorrow is already packed.",
    p: "Homework ticked, fees paid, marks filed. Maths went from 74% to 84% this term, and you both know it.",
    shot: "education",
    alt: "Exam results with improvement and a progress chart",
  },
];
export default function Home() {
  return (
    <>
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-14 md:grid-cols-[1.15fr_1fr] md:pt-20">
        <div>
          <h1 className="font-display text-[2.75rem] font-bold leading-[1.05] tracking-tight sm:text-6xl lg:text-7xl">Every part of your child’s world, together.</h1>
          <p className="mt-6 max-w-xl text-lg text-muted md:text-xl">School notices, pickups, records and the people you trust, kept in one private place.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/waitlist" className={button.solid}>
              Join the waitlist
            </Link>
            <Link href={webOpen ? "/login?mode=up" : "/features"} className={button.soft}>
              {webOpen ? "Use it on the web" : "See what it does"}
            </Link>
          </div>
        </div>
        <div className="flex justify-center md:justify-end">
          <Phone priority shot="home" alt="The ParentOS home screen: two children, today's plan, and what needs attention" className="w-[270px] lg:w-[310px]" />
        </div>
      </section>
      <section aria-labelledby="day" className="border-y border-line bg-card">
        <div className="mx-auto max-w-6xl px-5 py-20">
          <h2 id="day" className="font-display text-3xl font-bold tracking-tight md:text-5xl">
            One ordinary Tuesday
          </h2>
          <ol className="mt-12">
            {stops.map((s, i) => (
              <li key={s.time} className="grid grid-cols-[3.6rem_1.5rem_1fr] gap-x-3 md:grid-cols-[6rem_2rem_1fr_280px] md:gap-x-8">
                <p className="tnum pt-0.5 text-right font-display text-lg font-semibold text-muted md:text-2xl">{s.time}</p>
                <div className="relative flex justify-center">
                  <span className={`relative z-10 mt-2 size-5 rounded-full border-[5px] ${s.dot}`} />
                  {i < stops.length - 1 ? <span className="absolute bottom-0 top-4 w-0.5 bg-line" /> : null}
                </div>
                <div className="pb-14 md:pb-24">
                  <h3 className="font-display text-2xl font-semibold md:text-3xl">{s.h}</h3>
                  <p className="mt-3 max-w-md text-muted md:text-lg">{s.p}</p>
                </div>
                <div className="col-span-3 mx-auto w-[240px] pb-16 md:col-span-1 md:w-full md:pb-24">
                  <div className="h-[430px] overflow-hidden rounded-t-[2.4rem] [mask-image:linear-gradient(#000_82%,transparent)]">
                    <Phone shot={s.shot} alt={s.alt} />
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <section className="mx-auto grid max-w-6xl gap-12 px-5 py-20 md:grid-cols-[1fr_1.4fr]">
        <h2 className="font-display text-3xl font-bold tracking-tight md:text-4xl">Grandma sees the calendar. The driver sees the pickup. Nobody sees everything by default.</h2>
        <div className="grid gap-8 text-muted md:text-lg">
          <p>
            Access is given child by child, for eleven kinds of information, to view or to edit. Being called “parent” or “grandparent” in the app gives nobody anything until you
            choose it.
          </p>
          <p>
            Every document that’s opened is recorded. Anyone sharing a location can see that they are, and with whom. Children’s information is never sold and never used for
            advertising.
          </p>
          <p>
            <Link href="/safety" className="font-semibold text-brand underline underline-offset-4">
              How family safety works, and its limits
            </Link>
          </p>
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-5">
        <div className="rounded-[2rem] bg-brand px-7 py-14 text-on-brand md:px-16 md:py-20">
          <h2 className="max-w-2xl font-display text-3xl font-bold tracking-tight md:text-5xl">Free for one child. ₹49 or $2.99 a month for the whole family.</h2>
          <p className="mt-5 max-w-xl text-lg opacity-90">Emergency alerts, check-ins, messages and location sharing are free for every family.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/pricing" className="inline-flex min-h-12 items-center rounded-xl bg-on-brand px-6 font-semibold text-brand hover:opacity-90">
              See pricing
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
