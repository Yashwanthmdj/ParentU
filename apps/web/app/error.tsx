"use client";
import { button } from "@/components/site";
export default function Failed({ reset }: { reset: () => void }) {
  return (
    <div className="mx-auto max-w-xl px-5 pt-24">
      <h1 className="font-display text-3xl font-bold">Something went wrong</h1>
      <p className="mt-4 text-muted">Your records are safe. Try loading the page again.</p>
      <button onClick={reset} className={`${button.solid} mt-8`}>
        Try again
      </button>
    </div>
  );
}
