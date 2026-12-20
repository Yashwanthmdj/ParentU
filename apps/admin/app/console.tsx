"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { act, db, rpc, say, type Account, type Audit, type Flag, type Notice, type Overview, type Plan, type Ticket } from "./data";
import { Bars, box, Btn, Load, Panel, Table } from "./kit";
const tabs = ["Overview", "Support", "Accounts", "Flags", "Plans", "Announcements", "Audit log"] as const;
const when = (s: string) => new Date(s).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }),
  mb = (n: number) => (n > 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${(n / 1e6).toFixed(1)} MB`),
  money = (n: number, c: string) => new Intl.NumberFormat("en", { style: "currency", currency: c }).format(n / 100),
  nice = (s: string) => (s[0]?.toUpperCase() ?? "") + s.slice(1).replace(/_/g, " ");
const useList = <V,>(kind: string) => useQuery({ queryKey: [kind], queryFn: () => rpc<V[]>("admin_list", { p_kind: kind }) });
export function Console() {
  const [tab, setTab] = useState<(typeof tabs)[number]>("Overview"),
    [note, setNote] = useState<{ text: string; bad: boolean } | null>(null),
    qc = useQueryClient();
  const run = async (fn: () => Promise<unknown>, done = "Saved") => {
      try {
        await fn();
        setNote({ text: done, bad: false });
        await qc.invalidateQueries();
        return true;
      } catch (e) {
        setNote({ text: say(e), bad: true });
        return false;
      }
    },
    p = { run };
  return (
    <div className="lg:grid lg:min-h-dvh lg:grid-cols-[13rem_1fr]">
      <nav aria-label="Admin" className="flex gap-1 overflow-x-auto border-b border-line bg-card p-3 lg:flex-col lg:border-b-0 lg:border-r">
        <p className="hidden px-3 py-4 text-lg font-bold lg:block">ParentOS admin</p>
        {tabs.map((x) => (
          <button
            key={x}
            aria-current={x === tab ? "page" : undefined}
            onClick={() => {
              setTab(x);
              setNote(null);
            }}
            className={`min-h-11 shrink-0 rounded-xl px-3 text-left ${x === tab ? "bg-accent font-semibold text-on-accent" : "text-muted hover:bg-sunken"}`}
          >
            {x}
          </button>
        ))}
        <button onClick={() => void db.auth.signOut({ scope: "local" })} className="min-h-11 shrink-0 rounded-xl px-3 text-left text-brand lg:mt-auto">
          Sign out
        </button>
      </nav>
      <main className="min-w-0 p-6 lg:p-9">
        <div className="mx-auto max-w-5xl">
          <h1 className="mb-6 text-3xl font-bold tracking-tight">{tab}</h1>
          {note ? (
            <p role="alert" className={`mb-5 rounded-xl p-4 ${note.bad ? "bg-danger-soft text-danger" : "bg-success-soft text-success"}`}>
              {note.text}
            </p>
          ) : null}
          {tab === "Overview" ? (
            <Summary />
          ) : tab === "Support" ? (
            <Support {...p} />
          ) : tab === "Accounts" ? (
            <Accounts {...p} />
          ) : tab === "Flags" ? (
            <Flags {...p} />
          ) : tab === "Plans" ? (
            <Plans {...p} />
          ) : tab === "Announcements" ? (
            <Notices {...p} />
          ) : (
            <Log />
          )}
        </div>
      </main>
    </div>
  );
}
type Run = { run: (fn: () => Promise<unknown>, done?: string) => Promise<boolean> };
function Summary() {
  const q = useQuery({ queryKey: ["overview"], queryFn: () => rpc<Overview>("admin_overview") });
  return (
    <Load q={q}>
      {(o) => (
        <div className="grid gap-6">
          <p className="text-muted">Totals only. No family&apos;s records can be opened from here.</p>
          <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {(
              [
                ["Accounts", o.accounts],
                ["Families", o.families],
                ["Active in 7 days", o.active_families_7d],
                ["Active in 30 days", o.active_families_30d],
                ["Kept after 30 days", o.retained_30d.cohort ? `${Math.round((o.retained_30d.active / o.retained_30d.cohort) * 100)}%` : "No data yet"],
                ["Waitlist", o.waitlist],
                ["Open tickets", o.open_tickets],
                ["Files stored", mb(o.storage_bytes)],
              ] as [string, string | number][]
            ).map(([k, v]) => (
              <div key={k} className="rounded-2xl border border-line bg-card p-4">
                <dt className="text-sm text-muted">{k}</dt>
                <dd className="mt-1 text-2xl font-bold">{v.toLocaleString("en")}</dd>
              </div>
            ))}
          </dl>
          <div className="grid gap-6 md:grid-cols-2">
            <Panel title="Families using each feature">
              <Bars
                rows={Object.entries(o.adoption)
                  .map(([k, n]) => [nice(k), n] as [string, number])
                  .sort((a, b) => b[1] - a[1])}
              />
            </Panel>
            <div className="grid content-start gap-6">
              <Panel title="Subscriptions">
                {Object.keys(o.subscriptions).length ? <Bars rows={Object.entries(o.subscriptions).map(([k, n]) => [nice(k), n])} /> : <p className="text-muted">None yet.</p>}
              </Panel>
              <Panel title="Revenue">
                {o.revenue.length ? (
                  <ul>
                    {o.revenue.map((r) => (
                      <li key={r.currency + r.sandbox}>
                        {money(r.amount_minor, r.currency)} from {r.events} payments{r.sandbox ? " (test payments)" : ""}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-muted">No payments recorded.</p>
                )}
              </Panel>
              <Panel title="AI this month">
                <p>
                  {o.ai.requests} requests, {((o.ai.input_tokens + o.ai.output_tokens) / 1000).toFixed(1)}k tokens, about ${(o.ai.cost_micros / 1e6).toFixed(4)}
                </p>
              </Panel>
            </div>
            <Panel title="Push delivery">
              {Object.keys(o.push).length ? <Bars rows={Object.entries(o.push).map(([k, n]) => [nice(k), n])} /> : <p className="text-muted">Nothing sent yet.</p>}
            </Panel>
            <Panel title="Errors in 24 hours">
              {o.errors_24h.length ? (
                <ul>
                  {o.errors_24h.map((e) => (
                    <li key={e.source + e.code} className="flex justify-between gap-4">
                      <span className="break-all">
                        {e.source}: {e.code}
                      </span>
                      <b>{e.n}</b>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted">None recorded.</p>
              )}
              <p className="mt-3 text-sm text-muted">Database size: {mb(o.database_bytes)}</p>
            </Panel>
          </div>
        </div>
      )}
    </Load>
  );
}
function Support({ run }: Run) {
  const q = useList<Ticket>("tickets"),
    [id, setId] = useState<string | null>(null);
  return (
    <Load q={q}>
      {(rows) =>
        rows.length ? (
          <ul className="grid gap-3">
            {rows.map((t) => (
              <li key={t.id} className="rounded-2xl border border-line bg-card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-semibold">{t.subject}</h2>
                    <p className="text-sm text-muted">
                      {nice(t.status)}, {when(t.created_at)}
                      {t.contact_email ? `, from the website: ${t.contact_email}` : ""}
                    </p>
                  </div>
                  <Btn kind="soft" onClick={() => setId(id === t.id ? null : t.id)}>
                    {id === t.id ? "Close" : "Open"}
                  </Btn>
                </div>
                {id === t.id ? (
                  <div className="mt-4 grid gap-4">
                    <p className="whitespace-pre-wrap">{t.body}</p>
                    <form
                      className="grid gap-3"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const v = new FormData(e.currentTarget);
                        void run(
                          () => act("ticket.reply", t.id, { reply: v.get("reply"), status: v.get("status") }),
                          t.contact_email ? "Note saved. Reply by email: this person has no account." : "Reply sent in the app.",
                        ).then((ok) => ok && setId(null));
                      }}
                    >
                      <label className="font-semibold">
                        {t.contact_email ? "Internal note (this person has no account, so answer by email)" : "Reply, shown in the app"}
                        <textarea name="reply" required rows={4} defaultValue={t.reply ?? ""} className={box} />
                      </label>
                      <label className="font-semibold">
                        Status
                        <select name="status" defaultValue="closed" className={box}>
                          <option value="open">Open</option>
                          <option value="waiting">Waiting</option>
                          <option value="closed">Closed</option>
                        </select>
                      </label>
                      <Btn type="submit">Save</Btn>
                    </form>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted">No tickets.</p>
        )
      }
    </Load>
  );
}
function Accounts({ run }: Run) {
  const [a, setA] = useState<Account | null | undefined>(),
    [why, setWhy] = useState(""),
    [email, setEmail] = useState(""),
    find = () => rpc<Account | null>("admin_find_account", { p_email: email, p_reason: why }).then(setA);
  return (
    <div className="grid max-w-xl gap-6">
      <p className="text-muted">Look up one account by its exact email address. Your reason is written to the audit log. Family records are never shown.</p>
      <form
        className="grid gap-4"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          setA(undefined);
          void run(find, "Lookup recorded");
        }}
      >
        <label className="font-semibold">
          Email
          <input
            type="email"
            required
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setA(undefined);
            }}
            className={box}
          />
        </label>
        <label className="font-semibold">
          Reason
          <input required minLength={10} value={why} onChange={(e) => setWhy(e.target.value)} className={box} />
        </label>
        <Btn type="submit">Look up</Btn>
      </form>
      {a === null ? (
        <p>No account uses that address.</p>
      ) : a ? (
        <Panel title={a.suspended ? "Suspended account" : "Active account"}>
          <p>
            Created {when(a.created_at)}. Email {a.email_confirmed ? "confirmed" : "not confirmed"}. Belongs to {a.family_count} {a.family_count === 1 ? "family" : "families"}.
          </p>
          <div className="mt-4">
            {a.suspended ? (
              <Btn
                kind="soft"
                onClick={() =>
                  run(async () => {
                    await act("account.restore", a.user_id);
                    await find();
                  }, "Account restored")
                }
              >
                Restore account
              </Btn>
            ) : (
              <Btn
                kind="danger"
                onClick={() =>
                  window.confirm("Suspend this account? It will be signed out everywhere. Its records are kept.")
                    ? run(async () => {
                        await act("account.suspend", a.user_id, { reason: why });
                        await find();
                      }, "Account suspended")
                    : undefined
                }
              >
                Suspend account
              </Btn>
            )}
          </div>
        </Panel>
      ) : null}
    </div>
  );
}
function Flags({ run }: Run) {
  const q = useList<Flag>("flags");
  return (
    <>
      <p className="mb-5 rounded-xl bg-warm-soft p-4 text-on-warm">
        Features marked “until legal review” must stay off in a region until a lawyer has cleared them there. An empty region list means every region.
      </p>
      <Load q={q}>
        {(rows) => (
          <ul className="grid gap-3">
            {rows.map((f) => (
              <li key={f.key} className="rounded-2xl border border-line bg-card p-5">
                <form
                  className="flex flex-wrap items-end gap-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const v = new FormData(e.currentTarget),
                      enabled = !!v.get("on"),
                      regions = String(v.get("regions"))
                        .toUpperCase()
                        .split(/[\s,]+/)
                        .filter(Boolean);
                    if (regions.some((r) => !/^[A-Z]{2}$/.test(r))) return void run(() => Promise.reject(new Error("regions must be two-letter codes")));
                    if (enabled && !f.enabled && !window.confirm(`Turn on ${f.key} for ${regions.join(", ") || "every region"}?`)) return;
                    void run(() => act("flag.set", f.key, { enabled, regions }));
                  }}
                >
                  <div className="min-w-60 flex-1">
                    <h2 className="font-semibold">{nice(f.key)}</h2>
                    <p className="text-sm text-muted">{f.description}</p>
                  </div>
                  <label className="flex min-h-11 items-center gap-2 font-semibold">
                    <input type="checkbox" name="on" defaultChecked={f.enabled} className="size-5 accent-brand" />
                    On
                  </label>
                  <label className="font-semibold">
                    Regions
                    <input name="regions" placeholder="IN, US" defaultValue={f.regions.join(", ")} className={`${box} w-32!`} />
                  </label>
                  <Btn type="submit" kind="soft">
                    Save
                  </Btn>
                </form>
              </li>
            ))}
          </ul>
        )}
      </Load>
    </>
  );
}
function Plans({ run }: Run) {
  const q = useList<Plan>("plans");
  return (
    <>
      <p className="mb-5 text-muted">These prices are shown in the apps. The stores and the payment provider charge their own configured price, so change both together.</p>
      <Load q={q}>
        {(rows) => (
          <div className="grid gap-4">
            {rows.map((p) => (
              <Panel key={p.id} title={nice(p.id)}>
                <p className="mb-4 text-sm text-muted">
                  {Object.entries(p.limits)
                    .map(([k, v]) => `${nice(k)}: ${v}`)
                    .join(" · ")}
                </p>
                {Object.keys(p.prices).length ? (
                  <form
                    className="grid gap-4"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const v = new FormData(e.currentTarget),
                        next = Object.fromEntries(
                          Object.keys(p.prices).map((c) => [c, { month: Math.round(Number(v.get(`${c}-month`)) * 100), year: Math.round(Number(v.get(`${c}-year`)) * 100) }]),
                        );
                      if (Object.values(next).some((x) => !(x.month > 0) || !(x.year > 0))) return void run(() => Promise.reject(new Error("prices must be above zero")));
                      void run(() => act("plan.prices", p.id, next));
                    }}
                  >
                    {Object.entries(p.prices).map(([c, x]) => (
                      <div key={c} className="grid grid-cols-2 gap-4">
                        <label className="font-semibold">
                          {c} a month
                          <input name={`${c}-month`} inputMode="decimal" defaultValue={x.month / 100} className={box} />
                        </label>
                        <label className="font-semibold">
                          {c} a year
                          <input name={`${c}-year`} inputMode="decimal" defaultValue={x.year / 100} className={box} />
                        </label>
                      </div>
                    ))}
                    <Btn type="submit" className="justify-self-start">
                      Save prices
                    </Btn>
                  </form>
                ) : (
                  <p>No price.</p>
                )}
              </Panel>
            ))}
          </div>
        )}
      </Load>
    </>
  );
}
function Notices({ run }: Run) {
  const q = useList<Notice>("announcements");
  return (
    <div className="grid gap-6">
      <form
        className="grid max-w-xl gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget,
            v = new FormData(form);
          if (!window.confirm("Show this to every family now?")) return;
          void run(
            () => act("announce", "", { title: v.get("title"), body: v.get("body"), ends_at: v.get("ends") ? new Date(`${v.get("ends")}T23:59`).toISOString() : null }),
            "Announcement published",
          ).then((ok) => ok && form.reset());
        }}
      >
        <label className="font-semibold">
          Title
          <input name="title" required maxLength={120} className={box} />
        </label>
        <label className="font-semibold">
          Message
          <textarea name="body" required maxLength={1000} rows={3} className={box} />
        </label>
        <label className="font-semibold">
          Show until
          <input name="ends" type="date" required className={box} />
        </label>
        <Btn type="submit" className="justify-self-start">
          Publish to all families
        </Btn>
      </form>
      <Load q={q}>
        {(rows) => (
          <Table
            empty="No announcements yet."
            head={["Title", "Message", "From", "Until"]}
            rows={rows.map((n) => [<b key="t">{n.title}</b>, n.body, when(n.starts_at), n.ends_at ? when(n.ends_at) : "No end"])}
          />
        )}
      </Load>
    </div>
  );
}
function Log() {
  const q = useList<Audit>("audit");
  return (
    <Load q={q}>
      {(rows) => (
        <Table
          empty="Nothing recorded yet."
          head={["When", "Who", "Action", "Subject", "Detail"]}
          rows={rows.map((a) => [
            when(a.created_at),
            a.admin_id.slice(0, 8),
            a.action,
            <span key="s" className="break-all">
              {a.subject}
            </span>,
            <code key="d" className="break-all text-sm">
              {JSON.stringify(a.detail)}
            </code>,
          ])}
        />
      )}
    </Load>
  );
}
