import Link from "next/link";
import { button, Shell } from "@/components/site";
export default function NotFound() {
  return (
    <Shell>
      <div className="mx-auto max-w-6xl px-5 pt-24">
        <h1 className="font-display text-4xl font-bold">This page isn’t here</h1>
        <p className="mt-4 text-lg text-muted">The link may be old or mistyped.</p>
        <Link href="/" className={`${button.solid} mt-8`}>
          Go to the home page
        </Link>
      </div>
    </Shell>
  );
}
