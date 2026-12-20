"use client";
import { contactSchema, fieldErrors, waitlistSchema } from "@parentos/core";
import { en } from "@parentos/i18n";
import { useState, type FormEvent } from "react";
import { GetApp } from "@/components/get-app";
import { button } from "@/components/site";
const box = "mt-1.5 block min-h-12 w-full rounded-xl border border-control bg-card px-4 py-3 text-base aria-invalid:border-danger";
export function PublicForm({ kind }: { kind: "waitlist" | "contact" }) {
  const [err, setErr] = useState<Record<string, string>>({}),
    [state, setState] = useState<"idle" | "busy" | "done" | "failed" | "slow">("idle");
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.currentTarget)),
      r = (kind === "waitlist" ? waitlistSchema : contactSchema).safeParse(v);
    setErr(fieldErrors(r));
    if (!r.success) return;
    setState("busy");
    const x = await fetch("/api/form", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...v, kind }) }).catch(() => null);
    setState(x?.ok ? "done" : x?.status === 429 ? "slow" : "failed");
  };
  if (state === "done")
    return (
      <div className="grid max-w-lg gap-5">
        <p role="status" className="rounded-2xl bg-accent p-6 text-lg text-on-accent">
          {kind === "waitlist" ? "You're on the list. We'll email you once, when the apps are ready." : "Thank you. Your message has reached us, and we'll reply by email."}
        </p>
        {kind === "waitlist" ? <GetApp joined /> : null}
      </div>
    );
  const f = (n: string, label: string, el: "input" | "textarea", type = "text") => {
    const p = { id: n, name: n, "aria-invalid": !!err[n], "aria-describedby": err[n] ? `${n}-e` : undefined, className: box };
    return (
      <div>
        <label htmlFor={n} className="font-semibold">
          {label}
        </label>
        {el === "input" ? <input type={type} autoComplete={type === "email" ? "email" : undefined} {...p} /> : <textarea rows={6} {...p} />}
        {err[n] ? (
          <p id={`${n}-e`} className="mt-1 text-danger">
            {en[err[n] as keyof typeof en]}
          </p>
        ) : null}
      </div>
    );
  };
  return (
    <form noValidate onSubmit={submit} className="grid max-w-lg gap-5">
      {f("email", "Email", "input", "email")}
      {kind === "waitlist" ? (
        <div>
          <label htmlFor="country" className="font-semibold">
            Country
          </label>
          <select id="country" name="country" className={box}>
            <option value="IN">India</option>
            <option value="US">United States</option>
            <option value="OTHER">Somewhere else</option>
          </select>
        </div>
      ) : (
        <>
          {f("subject", "Subject", "input")}
          {f("body", "Message", "textarea")}
        </>
      )}
      <div aria-hidden="true" className="absolute -left-[9999px]">
        <label>
          Leave this empty
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      {state === "failed" || state === "slow" ? (
        <p role="alert" className="rounded-xl bg-danger-soft p-4 text-danger">
          {state === "slow" ? "Too many tries. Please wait a while and try again." : "That didn't go through, and nothing was saved. Please try again in a little while."}
        </p>
      ) : null}
      <button disabled={state === "busy"} className={`${button.solid} justify-self-start disabled:opacity-60`}>
        {state === "busy" ? "Sending" : kind === "waitlist" ? "Join the waitlist" : "Send message"}
      </button>
    </form>
  );
}
