"use client";
import { formatMoney } from "@parentos/core";
import { Check, Minus } from "lucide-react";
import { useState } from "react";
import { prices } from "@/lib/site";
const rows: [string, string | boolean, string | boolean][] = [
  ["Child profiles", "1", "10"],
  ["Document storage", "100 MB", "10 GB"],
  ["AI requests a month", "10", "300"],
  ["Emergency alerts, check-ins, messages, location", true, true],
  ["Calendar, homework, health, expenses, memories", true, true],
  ["Repeating weekly pickups", false, true],
  ["Printable expense reports", false, true],
];
const Cell = ({ v }: { v: string | boolean }) =>
  typeof v === "string" ? (
    <>{v}</>
  ) : v ? (
    <Check aria-label="Included" size={20} className="inline text-brand" />
  ) : (
    <Minus aria-label="Not included" size={20} className="inline text-muted" />
  );
export function PriceTable() {
  const [c, setC] = useState<"IN" | "US">("IN"),
    p = prices[c];
  return (
    <div className="mt-10">
      <div role="radiogroup" aria-label="Country" className="inline-flex rounded-xl bg-sunken p-1">
        {(["IN", "US"] as const).map((x) => (
          <button
            key={x}
            role="radio"
            aria-checked={c === x}
            onClick={() => setC(x)}
            className={`min-h-11 rounded-lg px-5 font-semibold ${c === x ? "bg-card text-brand" : "text-muted"}`}
          >
            {x === "IN" ? "India" : "United States"}
          </button>
        ))}
      </div>
      <div className="mt-6 relative overflow-x-auto rounded-2xl border border-line bg-card">
        <table className="w-full text-left max-sm:text-sm">
          <thead>
            <tr className="align-top">
              <th scope="col" className="p-3 sm:p-5">
                <span className="sr-only">Feature</span>
              </th>
              <th scope="col" className="p-3 sm:p-5">
                <span className="font-display text-lg sm:text-xl">Free</span>
                <span className="mt-1 block font-normal text-muted">{formatMoney(0, p.currency)}</span>
              </th>
              <th scope="col" className="bg-accent p-3 sm:p-5 text-on-accent">
                <span className="font-display text-lg sm:text-xl">Premium Family</span>
                <span className="tnum mt-1 block font-normal">
                  {formatMoney(p.month, p.currency)} a month or {formatMoney(p.year, p.currency)} a year
                </span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([n, a, b]) => (
              <tr key={n} className="border-t border-line">
                <th scope="row" className="p-3 sm:p-5 font-medium">
                  {n}
                </th>
                <td className="p-3 sm:p-5">
                  <Cell v={a} />
                </td>
                <td className="bg-accent/40 p-3 sm:p-5">
                  <Cell v={b} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
