// Deterministic academic calculations. Nothing here estimates, fills in or invents a mark.
export interface ResultLike {
  subject: string;
  marks: number | null;
  max_marks: number | null;
  grade: string | null;
}
export interface ExamLike {
  id: string;
  name: string;
  held_on: string;
  results: ResultLike[];
}
const round1 = (n: number) => Math.round(n * 10) / 10;
export const percent = (r: ResultLike) => (r.marks === null || !r.max_marks ? null : round1((r.marks / r.max_marks) * 100));

/** Weighted by maximum marks. Subjects that only have a grade are counted separately, never converted. */
export function examSummary(exam: ExamLike) {
  const scored = exam.results.filter((r) => r.marks !== null && r.max_marks);
  const max = scored.reduce((n, r) => n + r.max_marks!, 0);
  return { percent: max ? round1((scored.reduce((n, r) => n + r.marks!, 0) / max) * 100) : null, scored: scored.length, gradeOnly: exam.results.length - scored.length };
}
export interface Change {
  subject: string;
  from: number;
  to: number;
  delta: number;
}
export function compareExams(previous: ExamLike, current: ExamLike): Change[] {
  const before = new Map(previous.results.map((r) => [r.subject.toLowerCase(), percent(r)]));
  return current.results.flatMap((r) => {
    const to = percent(r),
      from = before.get(r.subject.toLowerCase());
    return to === null || from == null ? [] : [{ subject: r.subject, from, to, delta: round1(to - from) }];
  });
}
export function subjectHistory(exams: ExamLike[], subject: string) {
  return [...exams]
    .sort((a, b) => a.held_on.localeCompare(b.held_on))
    .flatMap((e) => {
      const r = e.results.find((x) => x.subject.toLowerCase() === subject.toLowerCase());
      const p = r && percent(r);
      return r && p != null ? [{ exam: e.name, held_on: e.held_on, percent: p, grade: r.grade }] : [];
    });
}
export interface Support {
  subject: string;
  reason: "below_goal" | "dropped";
  percent: number;
  goal: number | null;
}
/** Improvement first. A subject needs support only on evidence: below its own goal, or down 10 points or more. */
export function insights(exams: ExamLike[], goals: Record<string, number | null> = {}) {
  const s = [...exams].sort((a, b) => a.held_on.localeCompare(b.held_on)),
    current = s.at(-1),
    previous = s.at(-2);
  const changes = current && previous ? compareExams(previous, current) : [];
  const target = new Map(Object.entries(goals).map(([k, v]) => [k.toLowerCase(), v]));
  return {
    improved: changes.filter((c) => c.delta >= 5).sort((a, b) => b.delta - a.delta),
    support: (current?.results ?? []).flatMap((r): Support[] => {
      const p = percent(r),
        goal = target.get(r.subject.toLowerCase()) ?? null,
        c = changes.find((x) => x.subject === r.subject);
      if (p === null) return [];
      if (c && c.delta >= 5) return []; // never praise and flag the same subject
      if (goal !== null && p < goal) return [{ subject: r.subject, reason: "below_goal", percent: p, goal }];
      return c && c.delta <= -10 ? [{ subject: r.subject, reason: "dropped", percent: p, goal }] : [];
    }),
  };
}
export function attendanceRate(days: { status: string }[]) {
  const counted = days.filter((d) => d.status !== "holiday");
  const present = counted.filter((d) => d.status !== "absent").length;
  return { percent: counted.length ? round1((present / counted.length) * 100) : null, present, total: counted.length };
}
export interface DraftRow {
  subject: string;
  marks: number | null;
  max_marks: number | null;
  grade: string | null;
  uncertain: boolean;
}
/** Reads report-card text line by line. Doubtful rows are flagged, and everything is shown to the parent before it is saved. */
export function parseReportCard(text: string): DraftRow[] {
  const rows: DraftRow[] = [],
    seen = new Set<string>();
  const header = text.match(/(?:max(?:imum)?\.?\s*marks?|out\s*of)\D{0,6}(\d{2,3})/i),
    common = header ? Number(header[1]) : null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw
      .replace(/[|\t]+/g, " ")
      .replace(/\s{2,}/g, " ")
      .trim();
    const m = /^(?:\d+[.)]\s*)?([\p{L}][\p{L}\p{M} .&/()-]{1,40}?)\s*[:-]?\s+(?:(\d{1,3}(?:\.\d{1,2})?)(?:\s*(?:\/|out of|\s)\s*(\d{2,3}))?)?\s*([A-F][1-2]?[+-]?|O)?$/iu.exec(
      line,
    );
    if (!m || (!m[2] && !m[4])) continue;
    const subject = m[1]!.trim().replace(/[.:-]+$/, "");
    if (/^(total|grand total|percentage|rank|roll|class|section|attendance|result|year|date|marks?|max|name|page|grade)\b/i.test(subject) || seen.has(subject.toLowerCase()))
      continue;
    seen.add(subject.toLowerCase());
    const marks = m[2] ? Number(m[2]) : null,
      max = marks === null ? null : m[3] ? Number(m[3]) : common;
    rows.push({ subject, marks, max_marks: max, grade: m[4]?.toUpperCase() ?? null, uncertain: marks !== null && (max === null || marks > max || !m[3]) });
  }
  return rows;
}
