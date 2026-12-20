import { en, type Key } from "./en.ts";
import { hi } from "./hi.ts";
import { te } from "./te.ts";
export type { Key };
export type Locale = "en" | "hi" | "te";
export const locales: { id: Locale; label: string }[] = [
  { id: "en", label: "English" },
  { id: "hi", label: "हिन्दी" },
  { id: "te", label: "తెలుగు" },
];
/** Ready for Tamil, Kannada, Malayalam, Marathi and Spanish: add a file here and an entry in `locales`. */
export const catalogs: Record<Locale, Partial<Record<Key, string>>> = { en, hi, te };
export type Params = Record<string, string | number | null | undefined>;
export type T = (key: Key | (string & {}), params?: Params) => string;
export function translator(locale: Locale): T {
  const c = catalogs[locale] ?? en;
  return (key, params) => ((c[key as Key] ?? en[key as Key] ?? key) as string).replace(/\{(\w+)\}/g, (_, p: string) => String(params?.[p] ?? ""));
}
export const isLocale = (v: unknown): v is Locale => v === "en" || v === "hi" || v === "te";
export const coverage = (l: Locale) => Object.keys(catalogs[l]).length / Object.keys(en).length;
export { en };
