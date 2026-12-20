import { PublicForm } from "../forms";
export const metadata = { title: "Contact", description: "Reach the ParentOS team.", alternates: { canonical: "/contact" } };
export default function Page() {
  return (
    <div className="mx-auto max-w-6xl px-5 pt-14 md:pt-20">
      <h1 className="font-display text-4xl font-bold tracking-tight md:text-5xl">Contact</h1>
      <p className="mb-10 mt-5 max-w-xl text-lg text-muted">{"Already signed in? Settings, then Get help, is quicker. Please don't send children's personal details here."}</p>
      <PublicForm kind="contact" />
    </div>
  );
}
