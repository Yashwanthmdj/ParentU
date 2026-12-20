import { z } from "zod";
import { isDate } from "./dates.ts";
import { parseMoney } from "./money.ts";
// Messages are translation keys.
const text = (max: number) => z.string().trim().min(1, "form.required").max(max, "form.too_long");
export const date = z.string().refine(isDate, "form.date");
export const optionalDate = z.union([z.literal(""), date]);
export const money = z.string().refine((v) => parseMoney(v) !== null, "form.money");
export const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "form.time");
export const signInSchema = z.object({ email: z.email("form.email"), password: z.string().min(1, "form.required") });
export const signUpSchema = z.object({ name: text(80), email: z.email("form.email"), password: z.string().min(10, "form.password").max(72, "form.too_long") });
export const familySchema = z.object({ name: text(80), country: z.enum(["IN", "US"]) });
export const childSchema = z.object({ name: text(80), date_of_birth: optionalDate });
export const expenseSchema = z.object({ title: text(160), amount: money, due_on: date, category: text(40) });
export const eventSchema = z.object({ title: text(160), date, time: z.union([z.literal(""), clock]) });
export const contactSchema = z.object({ email: z.email("form.email"), subject: text(160), body: text(4000) });
export const waitlistSchema = z.object({ email: z.email("form.email"), country: z.enum(["IN", "US", "OTHER"]) });
/** What an external model must return for a notice. Anything else is rejected, and a person still confirms it. */
export const circularOutput = z.object({
  title: z.string().max(160),
  event_on: z.union([date, z.null()]),
  uniform: z.string().max(120),
  items: z.array(z.object({ label: z.string().min(1).max(120), quantity: z.int().min(1).max(99) })).max(40),
  amount_minor: z.int().min(1).max(1e9).nullable(),
  currency: z.enum(["INR", "USD"]),
  due_on: z.union([date, z.null()]),
  action: z.string().max(160),
  cancelled: z.boolean(),
  correction: z.boolean(),
});
export const reportOutput = z.object({
  rows: z
    .array(z.object({ subject: z.string().min(1).max(60), marks: z.number().min(0).nullable(), max_marks: z.number().positive().nullable(), grade: z.string().max(10).nullable() }))
    .max(40),
});
/** First problem per field, as translation keys. */
export function fieldErrors(r: { success: boolean; error?: z.ZodError }): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of r.error?.issues ?? []) out[i.path.join(".")] ??= i.message;
  return out;
}
