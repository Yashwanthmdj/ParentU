"use client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { db, say } from "./data";
import { Console } from "./console";
import { box, Btn } from "./kit";
const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 15_000 } } });
type Step = { s: "wait" } | { s: "sign" } | { s: "denied" } | { s: "in" } | { s: "enrol"; id: string; qr: string; secret: string } | { s: "code"; id: string };
const Box = ({ title, children }: { title: string; children: ReactNode }) => (
  <main className="mx-auto grid max-w-sm gap-5 px-5 pt-24">
    <img src="/icon.svg" alt="" width={44} height={44} />
    <h1 className="text-2xl font-bold">{title}</h1>
    {children}
  </main>
);
/** Staff need a password and an authenticator code. The database checks both again on every call. */
export default function Page() {
  const [step, setStep] = useState<Step>({ s: "wait" }),
    [err, setErr] = useState(""),
    [busy, setBusy] = useState(false);
  const look = useCallback(async () => {
    const { data } = await db.auth.getSession();
    if (!data.session) {
      qc.clear();
      return setStep({ s: "sign" });
    }
    const { data: staff } = await db.from("platform_admins").select("role");
    if (!staff?.length) return setStep({ s: "denied" });
    const { data: lvl } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
    if (lvl?.currentLevel === "aal2") return setStep({ s: "in" });
    const { data: f } = await db.auth.mfa.listFactors(),
      ready = f?.totp[0];
    if (ready) return setStep({ s: "code", id: ready.id });
    for (const x of f?.all ?? []) if (x.status === "unverified") await db.auth.mfa.unenroll({ factorId: x.id }); // left over from an unfinished setup
    const e = await db.auth.mfa.enroll({ factorType: "totp", issuer: "ParentOS admin" });
    if (e.error) return setErr(say(e.error));
    setStep({ s: "enrol", id: e.data.id, qr: e.data.totp.qr_code, secret: e.data.totp.secret });
  }, []);
  useEffect(() => {
    void Promise.resolve().then(look);
    const { data } = db.auth.onAuthStateChange((e) => {
      if (e === "SIGNED_OUT") {
        qc.clear();
        setStep({ s: "sign" });
      }
    });
    return () => data.subscription.unsubscribe();
  }, [look]);
  const form = (fn: (v: Record<string, string>) => Promise<{ error: unknown }>) => async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setErr("");
    setBusy(true);
    try {
      const { error } = await fn(v);
      if (error) setErr(say(error));
      else await look();
    } finally {
      setBusy(false);
    }
  };
  const bad = err ? (
      <p role="alert" className="rounded-xl bg-danger-soft p-3 text-danger">
        {err}
      </p>
    ) : null,
    out = (
      <Btn kind="plain" onClick={() => db.auth.signOut({ scope: "local" })}>
        Sign out
      </Btn>
    );
  if (step.s === "wait")
    return (
      <Box title="ParentOS admin">
        <div className="skeleton h-40" />
        {bad}
      </Box>
    );
  if (step.s === "denied")
    return (
      <Box title="No access">
        <p>This account isn&apos;t a staff account.</p>
        {out}
      </Box>
    );
  if (step.s === "in")
    return (
      <QueryClientProvider client={qc}>
        <Console />
      </QueryClientProvider>
    );
  if (step.s === "sign")
    return (
      <Box title="ParentOS admin">
        <form method="post" className="grid gap-4" onSubmit={form((v) => db.auth.signInWithPassword({ email: v.email!, password: v.password! }))}>
          <label className="font-semibold">
            Email
            <input name="email" type="email" required autoComplete="username" className={box} />
          </label>
          <label className="font-semibold">
            Password
            <input name="password" type="password" required autoComplete="current-password" className={box} />
          </label>
          {bad}
          <Btn type="submit" disabled={busy}>
            Sign in
          </Btn>
        </form>
      </Box>
    );
  return (
    <Box title={step.s === "enrol" ? "Set up your authenticator" : "Enter your code"}>
      {step.s === "enrol" ? (
        <>
          <p>Scan this with an authenticator app, then type the 6-digit code it shows.</p>
          <img src={step.qr} alt="QR code for your authenticator app" width={200} height={200} className="rounded-xl bg-white p-2" />
          <details>
            <summary className="cursor-pointer text-muted">Can&apos;t scan it?</summary>
            <code data-testid="secret" className="mt-2 block break-all">
              {step.secret}
            </code>
          </details>
        </>
      ) : null}
      <form
        method="post"
        className="grid gap-4"
        onSubmit={form(async (v) => {
          return db.auth.mfa.challengeAndVerify({ factorId: step.id, code: v.code!.replace(/\s/g, "") });
        })}
      >
        <label className="font-semibold">
          6-digit code
          <input name="code" required inputMode="numeric" autoComplete="one-time-code" className={box} />
        </label>
        {bad}
        <Btn type="submit" disabled={busy}>
          Confirm
        </Btn>
      </form>
      {out}
    </Box>
  );
}
