"use client";
import { errorKey, fieldErrors, signInSchema, signUpSchema } from "@parentos/core";
import { translator } from "@parentos/i18n";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { client, db } from "@/lib/db";
import { button, Mark } from "./site";
const t = translator("en"),
  box = "mt-1.5 block min-h-12 w-full rounded-xl border border-control bg-card px-4 font-normal aria-invalid:border-danger";
const Frame = ({ title, children }: { title: string; children: ReactNode }) => (
  <main className="mx-auto max-w-md px-5 pb-20 pt-14">
    <Link href="/" className="flex items-center gap-2.5 font-display text-xl font-bold">
      <Mark />
      ParentOS
    </Link>
    <h1 className="mb-8 mt-12 font-display text-4xl font-bold tracking-tight">{title}</h1>
    {children}
  </main>
);
const Field = ({ id, label, type = "text", err, value, auto }: { id: string; label: string; type?: string; err?: string; value?: string; auto?: string }) => (
  <div>
    <label htmlFor={id} className="font-semibold">
      {label}
    </label>
    <input id={id} name={id} type={type} defaultValue={value} autoComplete={auto} aria-invalid={!!err} aria-describedby={err ? `${id}-e` : undefined} className={box} />
    {err ? (
      <p id={`${id}-e`} role="alert" className="mt-1 text-danger">
        {t(err)}
      </p>
    ) : null}
  </div>
);
const Go = ({ busy, children }: { busy: boolean; children: ReactNode }) => (
  <button disabled={busy} className={`${button.solid} disabled:opacity-60`}>
    {children}
  </button>
);
const values = (e: { preventDefault(): void; currentTarget: HTMLFormElement }) => {
  e.preventDefault();
  return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
};
export function Login({ start }: { start: "in" | "up" | "forgot" }) {
  const r = useRouter(),
    [mode, setMode] = useState(start),
    [err, setErr] = useState<Record<string, string>>({}),
    [note, setNote] = useState(""),
    [busy, setBusy] = useState(false),
    next = () => r.replace(sessionStorage.getItem("invite") ? "/join" : "/app");
  useEffect(() => {
    void db.auth.getSession().then(({ data }) => {
      if (data.session) next();
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- only on arrival
  const go = async (v: Record<string, string>) => {
    setNote("");
    setErr({});
    setBusy(true);
    try {
      if (mode === "forgot") {
        if (!signInSchema.shape.email.safeParse(v.email).success) return setErr({ email: "form.email" });
        await db.auth.resetPasswordForEmail(v.email!, { redirectTo: `${location.origin}/new-password` });
        return setNote("auth.reset_sent");
      } // the same answer whether or not the account exists
      const p = (mode === "up" ? signUpSchema : signInSchema).safeParse(v);
      if (!p.success) return setErr(fieldErrors(p));
      const { data, error } =
        mode === "up"
          ? await db.auth.signUp({ email: v.email!.trim(), password: v.password!, options: { data: { display_name: v.name!.trim() } } })
          : await db.auth.signInWithPassword({ email: v.email!.trim(), password: v.password! });
      if (error) setErr({ password: errorKey(error) });
      else if (!data.session) setNote("auth.check_email");
      else next();
    } finally {
      setBusy(false);
    }
  };
  return (
    <Frame title={t(mode === "up" ? "auth.sign_up" : mode === "in" ? "auth.sign_in" : "auth.forgot")}>
      <form noValidate method="post" onSubmit={(e) => void go(values(e))} className="grid gap-5">
        {mode === "up" ? <Field id="name" auto="name" label={t("field.your_name")} err={err.name} /> : null}
        <Field id="email" type="email" auto="email" label={t("field.email")} err={err.email} />
        {mode === "forgot" ? null : (
          <Field id="password" type="password" auto={mode === "up" ? "new-password" : "current-password"} label={t("field.password")} err={err.password} />
        )}
        {note ? (
          <p role="status" className="rounded-xl bg-accent p-4 text-on-accent">
            {t(note)}
          </p>
        ) : null}
        <Go busy={busy}>{t(mode === "up" ? "auth.sign_up" : mode === "in" ? "auth.sign_in" : "act.send")}</Go>
      </form>
      {mode === "up" ? (
        <p className="mt-4 text-sm text-muted">
          ParentOS is for adults. By creating an account you agree to the{" "}
          <Link href="/terms" className="underline">
            draft terms
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="underline">
            draft privacy policy
          </Link>
          .
        </p>
      ) : null}
      <div className="mt-6 grid justify-items-start gap-1">
        {(mode === "in" ? (["up", "forgot"] as const) : (["in"] as const)).map((m) => (
          <button
            key={m}
            onClick={() => {
              setMode(m);
              setErr({});
              setNote("");
            }}
            className="min-h-11 font-semibold text-brand hover:underline"
          >
            {t(m === "up" ? "auth.sign_up" : m === "in" ? "auth.have_account" : "auth.forgot")}
          </button>
        ))}
      </div>
    </Frame>
  );
}
export function NewPassword() {
  const r = useRouter(),
    [err, setErr] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <Frame title={t("auth.new_password")}>
      <form
        noValidate
        method="post"
        onSubmit={async (e) => {
          const p = signUpSchema.shape.password.safeParse(values(e).password);
          if (!p.success) return setErr(p.error.issues[0]!.message);
          setBusy(true);
          const { error } = await db.auth.updateUser({ password: p.data });
          setBusy(false);
          if (error) setErr(errorKey(error));
          else r.replace("/app");
        }}
        className="grid gap-5"
      >
        <Field id="password" type="password" auto="new-password" label={t("auth.new_password")} err={err} />
        <Go busy={busy}>{t("act.save")}</Go>
      </form>
    </Frame>
  );
}
/** The invitation stays in this tab only, and leaves the address bar at once so it isn't kept in history. */
export function Join() {
  const r = useRouter(),
    [s, setS] = useState<{ token: string; signedIn: boolean; name: string; invite: { family_name: string; role: string; status: string } | null }>(),
    [err, setErr] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    void (async () => {
      const u = new URLSearchParams(location.search).get("token");
      if (u) {
        sessionStorage.setItem("invite", u);
        history.replaceState(null, "", "/join");
      }
      const token = sessionStorage.getItem("invite") ?? "",
        { data } = await db.auth.getSession();
      setS({
        token,
        signedIn: !!data.session,
        name: data.session ? ((await client.profile().catch(() => null))?.display_name ?? "") : "",
        invite: token ? await client.previewInvite(token) : null,
      });
    })();
  }, []);
  if (!s)
    return (
      <Frame title={t("fam.join")}>
        <div className="skeleton h-40" />
      </Frame>
    );
  const i = s.invite;
  if (!i || i.status !== "valid")
    return (
      <Frame title={t("fam.join")}>
        <p role="alert" className="rounded-xl bg-danger-soft p-4 text-danger">
          {t(`error.invitation_${i?.status ?? "invalid"}`)}
        </p>
      </Frame>
    );
  return (
    <Frame title={t("fam.join_title", { name: i.family_name })}>
      <p className="-mt-4 mb-6 text-lg text-muted">{t("fam.join_as", { role: t(`role.${i.role}`) })}</p>
      {s.signedIn ? (
        <form
          noValidate
          method="post"
          className="grid gap-5"
          onSubmit={async (e) => {
            const n = values(e).name?.trim();
            if (!n) return setErr("form.required");
            setBusy(true);
            try {
              await client.acceptInvite(s.token, n);
              await client.saveProfile({ onboarded_at: new Date().toISOString() });
              sessionStorage.removeItem("invite");
              r.replace("/app");
            } catch (x) {
              setErr(errorKey(x));
              setBusy(false);
            }
          }}
        >
          <Field id="name" label={t("field.your_name")} value={s.name} err={err} />
          <Go busy={busy}>{t("fam.join")}</Go>
        </form>
      ) : (
        <div className="grid gap-3">
          <Link href="/login?mode=up" className={button.solid}>
            {t("auth.sign_up")}
          </Link>
          <Link href="/login" className={button.soft}>
            {t("auth.have_account")}
          </Link>
        </div>
      )}
    </Frame>
  );
}
