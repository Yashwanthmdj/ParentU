import { addDays, addMonths, weekday, zonedToUtc } from "./dates.ts";

export interface Recurrence {
  freq: "daily" | "weekly" | "monthly" | "yearly";
  interval?: number;
  weekdays?: number[];
  until?: string;
  count?: number;
}
export interface EventLike {
  id: string;
  starts_local: string;
  duration_min: number;
  all_day: boolean;
  timezone: string;
  recurrence: Recurrence | null;
  cancelled_at?: string | null;
}
export interface Occurrence<E> {
  event: E;
  date: string;
  start: Date;
  end: Date;
  key: string;
}

/** Occurrence dates are computed on the calendar, then placed in the event's own zone, so clock time survives DST. */
function* dates(start: string, r: Recurrence | null): Generator<string> {
  if (!r) {
    yield start;
    return;
  }
  const step = Math.max(1, r.interval ?? 1);
  if (r.freq === "weekly" && r.weekdays?.length) {
    const days = [...r.weekdays].sort((a, b) => a - b),
      week0 = addDays(start, -weekday(start));
    for (let w = 0; ; w += step)
      for (const d of days) {
        const day = addDays(week0, w * 7 + d);
        if (day >= start) yield day;
      }
  }
  for (let i = 0; ; i += step) {
    if (r.freq === "daily") yield addDays(start, i);
    else if (r.freq === "weekly") yield addDays(start, i * 7);
    else {
      const d = addMonths(start, r.freq === "yearly" ? i * 12 : i);
      if (d.slice(8) === start.slice(8)) yield d; // the 31st and 29 Feb skip months and years that lack them
    }
  }
}
export function expand<E extends EventLike>(events: E[], from: string, to: string, skip: Set<string> = new Set()): Occurrence<E>[] {
  const out: Occurrence<E>[] = [];
  for (const event of events) {
    if (event.cancelled_at) continue;
    const first = event.starts_local.slice(0, 10),
      clock = event.starts_local.slice(11, 16) || "00:00",
      r = event.recurrence;
    // How many further calendar days the event runs into: 0 for anything that ends on the day it starts.
    const startMin = Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3));
    const span = event.all_day ? Math.max(0, Math.ceil(event.duration_min / 1440) - 1) : Math.max(0, Math.floor((startMin + event.duration_min - 1) / 1440));
    const earliest = addDays(from, -span); // worked out once, not for every past day of an old event
    let n = 0,
      guard = 0;
    for (const date of dates(first, r)) {
      if (date > to || (r?.until && date > r.until) || (r?.count && n >= r.count) || guard++ > 20_000) break;
      n++;
      if (date < earliest || skip.has(`${event.id}:${date}`)) continue;
      const start = zonedToUtc(`${date}T${event.all_day ? "00:00" : clock}`, event.timezone);
      const end = event.all_day ? zonedToUtc(`${addDays(date, span + 1)}T00:00`, event.timezone) : new Date(start.getTime() + event.duration_min * 60_000);
      out.push({ event, date, start, end, key: `${event.id}:${date}` });
    }
  }
  return out.sort((a, b) => Number(b.event.all_day && a.date === b.date) - Number(a.event.all_day && a.date === b.date) || a.start.getTime() - b.start.getTime());
}

const esc = (s: string) =>
  s
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/([,;])/g, "\\$1");
const utc = (d: Date) =>
  d
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
const names = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
export function toIcs(events: (EventLike & { title: string; location?: string | null; notes?: string | null })[], now = new Date()): string {
  const fold = (l: string) => l.replace(/(.{72})(?=.)/gu, "$1\r\n ");
  const body = events
    .filter((e) => !e.cancelled_at)
    .flatMap((e) => {
      const d = e.starts_local.slice(0, 10).replace(/-/g, ""),
        t = (e.starts_local.slice(11, 16) || "00:00").replace(":", "") + "00",
        r = e.recurrence;
      const rule =
        r &&
        [
          `FREQ=${r.freq.toUpperCase()}`,
          r.interval && r.interval > 1 && `INTERVAL=${r.interval}`,
          r.weekdays?.length && `BYDAY=${r.weekdays.map((x) => names[x]).join(",")}`,
          r.until && `UNTIL=${r.until.replace(/-/g, "")}${e.all_day ? "" : "T235959Z"}`,
          r.count && `COUNT=${r.count}`,
        ]
          .filter(Boolean)
          .join(";");
      return [
        "BEGIN:VEVENT",
        `UID:${e.id}@parentos`,
        `DTSTAMP:${utc(now)}`,
        e.all_day ? `DTSTART;VALUE=DATE:${d}` : `DTSTART;TZID=${e.timezone}:${d}T${t}`,
        e.all_day ? null : `DURATION:PT${e.duration_min}M`,
        rule && `RRULE:${rule}`,
        `SUMMARY:${esc(e.title)}`,
        e.location && `LOCATION:${esc(e.location)}`,
        e.notes && `DESCRIPTION:${esc(e.notes)}`,
        "END:VEVENT",
      ].filter((x): x is string => Boolean(x));
    });
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ParentOS//EN", "CALSCALE:GREGORIAN", ...body, "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";
}
