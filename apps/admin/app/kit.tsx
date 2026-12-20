"use client";
import type { UseQueryResult } from "@tanstack/react-query";
import { useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { say } from "./data";
export const box = "mt-1.5 block min-h-11 w-full rounded-xl border border-control bg-card px-3 py-2 font-normal";
const looks = {
  primary: "bg-brand text-on-brand hover:bg-brand-pressed",
  soft: "bg-accent text-on-accent",
  plain: "text-brand hover:bg-sunken",
  danger: "bg-danger-soft text-danger",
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
      onClick={
        onClick &&
        (async () => {
          set(true);
          try {
            await onClick();
          } finally {
            set(false);
          }
        })
      }
      className={`inline-flex min-h-11 items-center justify-center rounded-xl px-4 font-semibold disabled:opacity-50 ${looks[kind]} ${className}`}
    />
  );
}
export function Load<V>({ q, children }: { q: UseQueryResult<V>; children: (v: V) => ReactNode }) {
  return q.data !== undefined ? (
    <>{children(q.data)}</>
  ) : q.error ? (
    <div role="alert" className="grid justify-items-start gap-3 rounded-2xl bg-danger-soft p-5 text-danger">
      <p>{say(q.error)}</p>
      <Btn kind="soft" onClick={() => q.refetch()}>
        Try again
      </Btn>
    </div>
  ) : (
    <div role="progressbar" aria-label="Loading" className="grid gap-4">
      <div className="skeleton h-28" />
      <div className="skeleton h-28" />
    </div>
  );
}
export const Panel = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="rounded-2xl border border-line bg-card p-5">
    <h2 className="mb-3 text-lg font-semibold">{title}</h2>
    {children}
  </section>
);
export const Table = ({ head, rows, empty }: { head: string[]; rows: ReactNode[][]; empty: string }) =>
  rows.length ? (
    <div className="relative overflow-x-auto rounded-2xl border border-line bg-card">
      <table className="w-full text-left">
        <thead className="border-b border-line text-sm text-muted">
          <tr>
            {head.map((h) => (
              <th key={h} scope="col" className="px-4 py-3 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j} className="px-4 py-3 align-top">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <p className="rounded-2xl border border-line bg-card p-6 text-muted">{empty}</p>
  );
export const Bars = ({ rows }: { rows: [string, number][] }) => {
  const top = Math.max(1, ...rows.map((r) => r[1]));
  return (
    <ul className="grid gap-3">
      {rows.map(([k, n]) => (
        <li key={k}>
          <div className="flex justify-between text-sm">
            <span>{k}</span>
            <span className="tnum font-semibold">{n.toLocaleString("en")}</span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-sunken">
            <div className="h-2 rounded-[4px] bg-brand" style={{ width: `${(n / top) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
};
