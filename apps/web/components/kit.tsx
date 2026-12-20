"use client";
import { avatar } from "@parentos/design-tokens";
import { X } from "lucide-react";
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { errorKey } from "@parentos/core";
import { useApp } from "@/lib/app";
const looks = {
  primary: "bg-brand text-on-brand hover:bg-brand-pressed",
  soft: "bg-accent text-on-accent hover:opacity-85",
  plain: "text-brand hover:bg-sunken",
  danger: "bg-danger-soft text-danger hover:opacity-85",
};
export function Btn({
  kind = "primary",
  onClick,
  className = "",
  ...p
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick"> & { kind?: keyof typeof looks; onClick?: () => unknown }) {
  const [busy, set] = useState(false);
  return (
    <button
      type="button"
      {...p}
      disabled={p.disabled || busy}
      aria-busy={busy}
      onClick={
        onClick &&
        (async () => {
          const r = onClick();
          if (r instanceof Promise) {
            set(true);
            try {
              await r;
            } finally {
              set(false);
            }
          }
        })
      }
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 font-semibold transition-colors disabled:opacity-50 ${looks[kind]} ${className}`}
    />
  );
}
export const Skeleton = () => (
  <div role="progressbar" aria-label="Loading" className="grid gap-4">
    {[0, 1, 2].map((i) => (
      <div key={i} className="skeleton h-24" />
    ))}
  </div>
);
export const Failed = ({ text, again, retry }: { text: string; again: string; retry: () => void }) => (
  <div role="alert" className="grid justify-items-start gap-3 rounded-2xl bg-danger-soft p-5 text-danger">
    <p>{text}</p>
    <Btn kind="soft" onClick={() => retry()}>
      {again}
    </Btn>
  </div>
);
export function Load<V>({ q, children }: { q: UseQueryResult<V>; children: (v: V) => ReactNode }) {
  const { t } = useApp();
  return q.data !== undefined ? <>{children(q.data)}</> : q.error ? <Failed text={t(errorKey(q.error))} again={t("act.retry")} retry={() => void q.refetch()} /> : <Skeleton />;
}
export const Face = ({ name, color, size = 36 }: { name: string; color?: string | null; size?: number }) => {
  const [bg, fg] = avatar(color ?? "sky");
  return (
    <span
      aria-hidden="true"
      style={{ background: bg, color: fg, width: size, height: size, borderRadius: size / 2.6, fontSize: size * 0.4 }}
      className="inline-grid shrink-0 place-items-center font-bold"
    >
      {[...name][0]?.toUpperCase()}
    </span>
  );
};
export const Head = ({ title, children }: { title: string; children?: ReactNode }) => (
  <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
    <h1 className="font-display text-3xl font-bold tracking-tight">{title}</h1>
    <div className="flex flex-wrap gap-2">{children}</div>
  </header>
);
export const Panel = ({ title, action, children, className = "" }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={`rounded-2xl border border-line bg-card ${className}`}>
    {title ? (
      <div className="flex min-h-14 flex-wrap items-center justify-between gap-x-3 px-5 pt-2">
        <h2 className="text-lg font-semibold">{title}</h2>
        {action}
      </div>
    ) : null}
    {children}
  </section>
);
export function Rows<V>({ data, empty, render }: { data: V[]; empty?: string; render: (v: V) => ReactNode }) {
  const { t } = useApp();
  return data.length ? (
    <ul className="divide-y divide-line px-5">
      {data.map((v, i) => (
        <li key={i} className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
          {render(v)}
        </li>
      ))}
    </ul>
  ) : (
    <p className="px-5 pb-5 pt-2 text-muted">{empty ?? t("state.empty")}</p>
  );
}
export const Two = ({ a, b, bad }: { a: ReactNode; b?: ReactNode; bad?: boolean }) => (
  <div className="min-w-36 flex-1">
    <p className="font-semibold">{a}</p>
    {b ? <p className={`text-sm ${bad ? "text-danger" : "text-muted"}`}>{b}</p> : null}
  </div>
);
export const Badge = ({ children, tone = "accent" }: { children: ReactNode; tone?: "accent" | "warm" | "danger" | "plain" }) => (
  <span
    className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-sm font-semibold ${{ accent: "bg-accent text-on-accent", warm: "bg-warning-soft text-warning", danger: "bg-danger-soft text-danger", plain: "bg-sunken text-muted" }[tone]}`}
  >
    {children}
  </span>
);
export const Seg = <V extends string>({ label, value, set, options }: { label: string; value: V; set: (v: V) => void; options: { id: V; label: string }[] }) => (
  <div role="radiogroup" aria-label={label} className="inline-flex max-w-full overflow-x-auto rounded-xl bg-sunken p-1">
    {options.map((o) => (
      <button
        key={o.id}
        type="button"
        role="radio"
        aria-checked={o.id === value}
        onClick={() => set(o.id)}
        className={`min-h-10 whitespace-nowrap rounded-lg px-4 ${o.id === value ? "bg-card font-semibold text-brand" : "text-muted hover:text-ink"}`}
      >
        {o.label}
      </button>
    ))}
  </div>
);
export function Modal({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null),
    { t, note } = useApp();
  useEffect(() => {
    const d = ref.current;
    if (open && !d?.open) d?.showModal();
    if (!open && d?.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="m-auto max-h-[90dvh] w-[min(34rem,calc(100vw-2rem))] rounded-2xl bg-bg p-0 text-ink"
    >
      <div className="grid gap-4 p-6">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold">{title}</h2>
          <button type="button" aria-label={t("act.close")} onClick={onClose} className="grid size-11 place-items-center rounded-lg hover:bg-sunken">
            <X size={20} />
          </button>
        </div>
        {open && note?.bad ? (
          <p role="alert" className="rounded-xl bg-danger-soft p-4 font-semibold text-danger">
            {note.text}
          </p>
        ) : null}
        {open ? children : null}
      </div>
    </dialog>
  );
}
export interface F {
  id: string;
  label: string;
  type?: "text" | "date" | "time" | "email" | "tel" | "long" | "select" | "file" | "check" | "password";
  options?: { id: string; label: string }[];
  optional?: boolean;
  initial?: string;
  hint?: string;
}
export const input = "block min-h-12 w-full rounded-xl border border-control bg-card px-3.5 py-2.5 text-base aria-invalid:border-danger";
export type Values = Record<string, string> & { file?: never };
/** One form pattern: labels above, errors by the field, and it closes only once the save worked. */
export function FormModal({
  open,
  title,
  fields,
  onClose,
  onSave,
  check,
  save,
}: {
  open: boolean;
  title: string;
  fields: F[];
  onClose: () => void;
  onSave: (v: Record<string, string>, file: File | null) => Promise<boolean>;
  check?: (v: Record<string, string>) => Record<string, string | undefined>;
  save?: string;
}) {
  const { t } = useApp(),
    [err, setErr] = useState<Record<string, string | undefined>>({}),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setErr({});
  }, [open]);
  return (
    <Modal open={open} title={title} onClose={onClose}>
      <form
        noValidate
        className="grid gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const d = new FormData(e.currentTarget),
            v: Record<string, string> = {};
          let file: File | null = null;
          for (const f of fields) {
            const x = d.get(f.id);
            if (x instanceof File) {
              file = x.size ? x : null;
              v[f.id] = x.size ? x.name : "";
            } else v[f.id] = String(x ?? "").trim();
          }
          const bad: Record<string, string | undefined> = { ...check?.(v) };
          for (const f of fields) if (!f.optional && f.type !== "check" && !v[f.id]) bad[f.id] = "form.required";
          setErr(bad);
          if (Object.values(bad).some(Boolean)) return;
          setBusy(true);
          if (await onSave(v, file)) onClose();
          setBusy(false);
        }}
      >
        {fields.map((f) => {
          const p = { id: `f-${f.id}`, name: f.id, "aria-invalid": !!err[f.id], "aria-describedby": err[f.id] ? `e-${f.id}` : undefined, defaultValue: f.initial ?? "" };
          return f.type === "check" ? (
            <label key={f.id} className="flex min-h-11 items-center gap-3 font-semibold">
              <input type="checkbox" name={f.id} value="1" defaultChecked={!!f.initial} className="size-5 accent-brand" />
              {f.label}
            </label>
          ) : (
            <div key={f.id}>
              <label htmlFor={p.id} className="mb-1.5 block font-semibold">
                {f.label}
                {f.optional ? <span className="ml-2 font-normal text-muted">{t("form.optional")}</span> : null}
              </label>
              {f.type === "select" ? (
                <select {...p} className={input}>
                  {f.options!.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
                </select>
              ) : f.type === "long" ? (
                <textarea rows={4} {...p} className={input} />
              ) : f.type === "file" ? (
                <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" {...p} defaultValue={undefined} className={input} />
              ) : (
                <input type={f.type ?? "text"} {...p} className={input} />
              )}
              {f.hint ? <p className="mt-1 text-sm text-muted">{f.hint}</p> : null}
              {err[f.id] ? (
                <p id={`e-${f.id}`} className="mt-1 text-sm text-danger">
                  {t(err[f.id]!)}
                </p>
              ) : null}
            </div>
          );
        })}
        <button disabled={busy} className="min-h-12 rounded-xl bg-brand px-5 font-semibold text-on-brand hover:bg-brand-pressed disabled:opacity-50">
          {save ?? t("act.save")}
        </button>
      </form>
    </Modal>
  );
}
export const Bars = ({ rows }: { rows: { label: string; value: number; text: string }[] }) => {
  const top = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="grid gap-3 p-5">
      {rows.map((r) => (
        <li key={r.label}>
          <div className="flex justify-between gap-4 text-sm">
            <span>{r.label}</span>
            <span className="tnum font-semibold">{r.text}</span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-sunken">
            <div className="h-2 rounded-[4px] bg-brand" style={{ width: `${Math.max(1, (r.value / top) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
};
