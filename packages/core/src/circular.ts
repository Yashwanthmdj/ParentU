import { addDays, daysBetween, isDate, weekday } from "./dates.ts";
import type { Currency } from "./money.ts";

export interface CircularItem {
  label: string;
  quantity: number;
}
export interface CircularDraft {
  title: string;
  event_on: string | null;
  uniform: string;
  items: CircularItem[];
  amount_minor: number | null;
  currency: Currency;
  due_on: string | null;
  action: string;
  cancelled: boolean;
  correction: boolean;
  /** Reasons the parent must look before confirming. */
  doubts: ("no_date" | "ambiguous_date" | "past_date" | "several_dates" | "several_amounts" | "relative_date")[];
}
const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const days = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const words: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, pair: 1 };
const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

interface Found {
  date: string;
  index: number;
  ambiguous: boolean;
  relative: boolean;
}
export function findDates(text: string, today: string, country = "IN"): Found[] {
  const t = text.toLowerCase(),
    out: Found[] = [],
    year = Number(today.slice(0, 4));
  const add = (date: string, index: number, ambiguous = false, relative = false) => {
    if (isDate(date) && !out.some((o) => o.index === index)) out.push({ date, index, ambiguous, relative });
  };
  const roll = (m: number, d: number, y?: string) => {
    if (y) return iso(y.length === 2 ? 2000 + Number(y) : Number(y), m, d);
    const x = iso(year, m, d);
    return isDate(x) && daysBetween(x, today) > 60 ? iso(year + 1, m, d) : x;
  };
  for (const m of t.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) add(m[0], m.index);
  for (const m of t.matchAll(/(?<![\d/.-])(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{4}|\d{2}))?(?![\d/]|\s*(?:am|pm|marks))/g)) {
    const a = Number(m[1]),
      b = Number(m[2]);
    if (m[0].includes(".") && !m[3]) continue;
    const dayFirst = a > 12 || (b <= 12 && country !== "US");
    add(dayFirst ? roll(b, a, m[3]) : roll(a, b, m[3]), m.index, a <= 12 && b <= 12 && a !== b);
  }
  for (const m of t.matchAll(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?(?:,?\s+(\d{4}))?/g))
    add(roll(months.indexOf(m[2]!) + 1, Number(m[1]), m[3]), m.index);
  for (const m of t.matchAll(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b(?:,?\s+(\d{4}))?/g))
    add(roll(months.indexOf(m[1]!) + 1, Number(m[2]), m[3]), m.index);
  for (const m of t.matchAll(/day after tomorrow/g)) add(addDays(today, 2), m.index, false, true);
  for (const m of t.matchAll(/(?<!day after )\btomorrow\b|कल|రేపు/g)) add(addDays(today, 1), m.index, m[0] === "कल", true);
  for (const m of t.matchAll(/\btoday\b|आज|ఈరోజు/g)) add(today, m.index, false, true);
  for (const m of t.matchAll(/\b(?:(next|this|coming)\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/g)) {
    // "Friday, 14 March" is one date, not two.
    if (out.some((o) => o.index > m.index && o.index - m.index < m[0].length + 6)) continue;
    const ahead = (days.indexOf(m[2]!) - weekday(today) + 7) % 7 || 7;
    add(addDays(today, ahead), m.index, m[1] === "next", true);
  }
  return out.sort((a, b) => a.index - b.index);
}
const clean = (s: string) => s.replace(/\s+/g, " ").replace(/^[\s,.:;-]+|[\s,.:;-]+$/g, "");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Reads a school notice without any AI. The text is only ever matched against patterns,
 * so instructions hidden inside a notice have nothing to act on.
 */
export function parseCircular(source: string, today: string, opts: { country?: string; currency?: Currency } = {}): CircularDraft {
  const text = source.normalize("NFKC").slice(0, 20_000),
    country = opts.country ?? "IN",
    doubts = new Set<CircularDraft["doubts"][number]>();
  const found = findDates(text, today, country);
  const isDeadline = (i: number) => /\b(by|before|last date|deadline|due|on or before|latest by)\b[^.\n]{0,24}$/i.test(text.slice(Math.max(0, i - 40), i));
  const deadline = found.find((f) => isDeadline(f.index)),
    events = found.filter((f) => f !== deadline),
    event = events[0] ?? deadline;
  if (!event) doubts.add("no_date");
  if (event?.ambiguous || deadline?.ambiguous) doubts.add("ambiguous_date");
  if (event?.relative) doubts.add("relative_date");
  if (event && event.date < today) doubts.add("past_date");
  if (new Set(events.map((e) => e.date)).size > 1) doubts.add("several_dates");

  const amounts = [...text.matchAll(/(₹|\brs\.?|\binr|\brupees|\$|\busd)\s*([\d,]+(?:\.\d{1,2})?)|\b([\d,]+(?:\.\d{1,2})?)\s*(rupees|rs\b|dollars|\/-)/gi)]
    .map((m) => ({ minor: Math.round(Number((m[2] ?? m[3])!.replace(/,/g, "")) * 100), usd: /\$|usd|dollar/i.test(m[1] ?? m[4] ?? "") }))
    .filter((a) => a.minor > 0);
  if (new Set(amounts.map((a) => a.minor)).size > 1) doubts.add("several_amounts");

  const uni =
    /\b(?:in|wear(?:ing)?|dress code:?)\s+((?:[a-z]+\s+){0,3}?(?:uniform|dress|costume|t-?shirt|house colou?rs?|traditional wear|casuals|civil dress|colou?r dress|sports? wear))\b/i.exec(
      text,
    );
  const items: CircularItem[] = [];
  for (const m of text.matchAll(/\b(?:bring|carry|send|pack)\b(?:\s+(?:along|with them|the following|their))*\s*:?\s+([^.\n!]+(?:\n\s*(?:[-•*]|\d+[.)])[^\n]+)*)/gi)) {
    const list = m[1]!.replace(/\b(?:and\s+)?(?:submit|pay|deposit|on or before|by|to school|tomorrow|for the|for their|for a|on\s+\w+day)\b[\s\S]*$/i, "");
    for (const bit of list.split(/,|\band\b|&|\n/i)) {
      const c = clean(bit.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, ""));
      if (!c || /(?:₹|\brs\b|rupees|\$|@|https?:|www\.|\bpasswords?\b|\botp\b|\bpin\b)/i.test(c)) continue; // money, links and secrets are never things to pack
      const q = /^(\d{1,2}|a|an|one|two|three|four|five|six|seven|eight|nine|ten)\s+(.+)$/i.exec(c);
      const label = cap(clean((q?.[2] ?? c).replace(/^(?:the|their|your|some|of)\s+/i, "")));
      if (label.length < 2 || label.length > 80) continue;
      if (!items.some((i) => i.label.toLowerCase() === label.toLowerCase())) items.push({ label, quantity: q ? Math.max(1, words[q[1]!.toLowerCase()] ?? Number(q[1])) : 1 });
    }
  }
  const cancelled = /\b(cancel(?:led|ed)?|called off|stands? cancelled|will not be held|postponed until further notice)\b/i.test(text);
  const correction = cancelled || /\b(correction|corrected|revised|rescheduled|postponed|instead of|change in|please note the change|updated)\b/i.test(text);
  const occasion =
    /\b(?:for|regarding|sub(?:ject)?\s*:)\s+(?:the\s+|our\s+|annual\s+)?((?:[A-Za-z'-]+\s+){0,3}(?:exhibition|day|meeting|trip|picnic|competition|exam(?:ination)?s?|celebrations?|workshop|fair|function|camp|match|fees?|concert))\b/i.exec(
      text,
    );
  const kinds = "exhibition|day|meeting|trip|picnic|competition|exam(?:ination)?s?|celebrations?|workshop|fair|function|camp|match|fees?|concert";
  // "The Annual Science Fair is on Friday": the event is the sentence's subject.
  const subject = new RegExp(`\\b(?:the|our|an?)\\s+((?:[A-Za-z'-]+\\s+){0,4}?(?:${kinds}))\\s+(?:is|will|has|stands|scheduled|on)\\b`, "i").exec(text);
  const sign = /\b(sign(?:ed)?\s+(?:the\s+)?(?:consent|permission|form|slip|diary)[^.\n]*|submit\s+(?!rs|₹|inr|\$)[^.\n]{3,80}|return\s+the\s+[^.\n]{3,60})/i.exec(text);
  return {
    title: cap(clean((occasion ?? subject)?.[1] ?? "")),
    event_on: event?.date ?? null,
    uniform: uni ? cap(clean(uni[1]!.replace(/^(?:the|their|a|an)\s+/i, ""))) : "",
    items,
    amount_minor: amounts[0]?.minor ?? null,
    currency: amounts[0] ? (amounts[0].usd ? "USD" : "INR") : (opts.currency ?? "INR"),
    due_on: deadline?.date ?? (amounts.length ? (event?.date ?? null) : null),
    action: sign && !amounts.some((a) => sign[0].includes(String(a.minor / 100))) ? cap(clean(sign[0])) : "",
    cancelled,
    correction,
    doubts: [...doubts],
  };
}
/** Same notice, different forwarding: ignores case, spacing, punctuation and "Forwarded" lines. Relative dates make the day matter. */
export function circularKey(source: string, today: string): string {
  const t = source
    .normalize("NFKC")
    .toLowerCase()
    .replace(/^.*forwarded.*$/gm, "")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
  return /\b(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|कल|आज|రేపు|ఈరోజు/.test(t) ? `${today}|${t}` : t;
}
