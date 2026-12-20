// Turns a question into a structured query plan. Facts then come from database rows the user may read, never from a model.
export type Intent =
  "next_exam" | "report_card" | "spend_month" | "carry_tomorrow" | "expiring_documents" | "pending_assignments" | "pickup_today" | "schedule" | "compare_subject" | "search";
export interface Question {
  intent: Intent;
  childId: string | null;
  subject: string | null;
  category: string | null;
  text: string;
}
const rules: [Intent, RegExp][] = [
  ["compare_subject", /\bcompare\b.*\bexam|\blast (?:two|three|\d) .*exam|तुलना|పోల్చ/i],
  ["next_exam", /\b(next|upcoming|when)\b.*\b(exam|examination|test)\b|परीक्षा|పరీక్ష/i],
  ["report_card", /report card|latest (?:marks|results?)|रिपोर्ट कार्ड|రిపోర్ట్ కార్డ్/i],
  ["spend_month", /\b(spend|spent|spending|expenses?|cost)\b|खर्च|ఖర్చు/i],
  ["carry_tomorrow", /\b(carry|bring|pack|bag)\b|बैग|బ్యాగ్/i],
  ["expiring_documents", /\b(expir\w+|renew\w*)\b|समाप्त|గడువు/i],
  ["pending_assignments", /\b(assignments?|homework|projects?)\b|होमवर्क|गृहकार्य|హోంవర్క్/i],
  ["pickup_today", /\b(pick(?:ing)?[ -]?up|collect(?:ing)?)\b|लेने|పికప్/i],
  ["schedule", /\b(schedule|calendar|today|tomorrow|this week|upcoming)\b|कार्यक्रम|షెడ్యూల్/i],
];
const cats: [string, RegExp][] = [
  ["education", /\beducation|school\b|शिक्षा|చదువు/i],
  ["healthcare", /\bhealth|medical|doctor\b/i],
  ["food", /\bfood\b/i],
  ["sports", /\bsports?\b/i],
  ["tuition", /\btuition\b/i],
];
export const educationCategories = ["school_fees", "tuition", "books", "stationery"];
export function understand(text: string, children: { id: string; name: string }[], subjects: string[], selected: string | null): Question {
  const t = text.toLowerCase();
  const named = children.find((c) => t.includes(c.name.toLowerCase()) || t.includes(c.name.split(" ")[0]!.toLowerCase()));
  return {
    text,
    intent: rules.find(([, r]) => r.test(text))?.[0] ?? "search",
    childId: named?.id ?? selected ?? (children.length === 1 ? children[0]!.id : null),
    subject: subjects.find((s) => t.includes(s.toLowerCase())) ?? (/\bmaths?\b/.test(t) ? (subjects.find((s) => /^math/i.test(s)) ?? "Mathematics") : null),
    category: cats.find(([, r]) => r.test(text))?.[0] ?? null,
  };
}
