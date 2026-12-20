// Calendar dates are "YYYY-MM-DD" strings and wall-clock times are "YYYY-MM-DDTHH:mm" plus an IANA zone.
const parts = (at: Date, tz: string) => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
      .formatToParts(at)
      .map((x) => [x.type, x.value]),
  );
  // Some phone engines ignore hourCycle and answer "24" or "05 PM".
  const h = p.dayPeriod ? (+p.hour! % 12) + (/^p/i.test(p.dayPeriod) ? 12 : 0) : +p.hour! % 24;
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${String(h).padStart(2, "0")}:${p.minute}`, asUtc: Date.UTC(+p.year!, +p.month! - 1, +p.day!, h, +p.minute!, +p.second!) };
};
export const todayIn = (tz: string, now = new Date()) => parts(now, tz).date;
export const timeIn = (tz: string, at: Date) => parts(at, tz).time;
export const localIn = (tz: string, at: Date) => {
  const p = parts(at, tz);
  return `${p.date}T${p.time}`;
};

/** Turns a wall-clock time in a zone into an instant. A time skipped by a DST jump moves forward; a repeated time uses the first one. */
export function zonedToUtc(local: string, tz: string): Date {
  const guess = Date.parse(`${local.slice(0, 16)}:00Z`);
  const offset = (t: number) => parts(new Date(t), tz).asUtc - t;
  const before = offset(guess - 86_400_000),
    after = offset(guess + 86_400_000);
  const hits = [guess - before, guess - after].filter((t) => t + offset(t) === guess);
  return new Date(hits.length ? Math.min(...hits) : guess - before);
}
const dayMs = 86_400_000;
export const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * dayMs).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / dayMs);
export const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
export function addMonths(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
}
export const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s);
export const formatDate = (date: string, locale: string, opts: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" }) =>
  new Intl.DateTimeFormat(`${locale}-IN`, { ...opts, timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
export const formatTime = (at: Date, tz: string, locale: string) => new Intl.DateTimeFormat(`${locale}-IN`, { hour: "numeric", minute: "2-digit", timeZone: tz }).format(at);
/** Wall-clock "17:00" shown the way the reader's language writes times. */
export const clockLabel = (hhmm: string, locale: string) => formatTime(new Date(`1970-01-01T${hhmm}:00Z`), "UTC", locale);
export const ageOn = (dob: string, today: string) => Number(today.slice(0, 4)) - Number(dob.slice(0, 4)) - (today.slice(5) < dob.slice(5) ? 1 : 0);
export const dayPart = (hour: number) => (hour < 5 ? "night" : hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening");
