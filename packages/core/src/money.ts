// Money is always an integer number of minor units (paise or cents). Floats never touch a stored value.
export type Currency = "INR" | "USD";

/** Parses user input such as "1,00,000.50" into minor units, or null when it is not a valid amount. */
export function parseMoney(input: string): number | null {
  const clean = input.replace(/[\s,₹$]/g, "");
  const m = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(clean);
  if (!m) return null;
  const minor = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return minor > 0 ? minor : null;
}
export function formatMoney(minor: number, currency: Currency, locale = "en"): string {
  const tag = currency === "INR" ? `${locale}-IN` : locale === "en" ? "en-US" : `${locale}-IN`;
  return new Intl.NumberFormat(tag, { style: "currency", currency, minimumFractionDigits: minor % 100 === 0 ? 0 : 2 }).format(minor / 100);
}
export interface ExpenseLike {
  amount_minor: number;
  currency: Currency;
  category: string;
  child_id: string | null;
  due_on: string;
  paid_on: string | null;
}
/** Totals never mix currencies. */
export function totalsBy<T extends ExpenseLike>(rows: T[], key: (r: T) => string): Map<string, Partial<Record<Currency, number>>> {
  const out = new Map<string, Partial<Record<Currency, number>>>();
  for (const r of rows) {
    const k = key(r),
      t = out.get(k) ?? {};
    t[r.currency] = (t[r.currency] ?? 0) + r.amount_minor;
    out.set(k, t);
  }
  return out;
}
export const sumMinor = (rows: ExpenseLike[], currency: Currency) => rows.reduce((n, r) => (r.currency === currency ? n + r.amount_minor : n), 0);
export const inMonth = (r: { due_on: string }, month: string) => r.due_on.startsWith(month);

const csvCell = (v: string) => {
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v; // stops spreadsheets running a cell as a formula
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
export function toCsv(header: string[], rows: (string | number | null)[][]): string {
  return [header, ...rows].map((r) => r.map((c) => csvCell(c === null ? "" : String(c))).join(",")).join("\r\n");
}
