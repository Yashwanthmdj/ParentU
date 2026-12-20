import { PublicForm } from "../forms";
export const metadata = { title: "Join the waitlist", description: "Be told once, when the ParentOS phone apps are ready.", alternates: { canonical: "/waitlist" } };
export default function Page() {
  return (
    <div className="mx-auto max-w-6xl px-5 pt-14 md:pt-20">
      <h1 className="font-display text-4xl font-bold tracking-tight md:text-5xl">Join the waitlist</h1>
      <p className="mb-10 mt-5 max-w-xl text-lg text-muted">{"We'll email you once, when the phone apps are ready. Your address isn't used for anything else."}</p>
      <PublicForm kind="waitlist" />
    </div>
  );
}
