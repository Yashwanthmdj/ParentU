import { expect, it } from "vitest";
import { catalogs, coverage, en, translator } from "./index.ts";
const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
it("keeps every placeholder in every translation", () => {
  for (const l of ["hi", "te"] as const) for (const [k, v] of Object.entries(catalogs[l])) expect(holes(v!), `${l} ${k}`).toEqual(holes(en[k as keyof typeof en]));
});
it("covers the essential areas and falls back to English (33)", () => {
  for (const l of ["hi", "te"] as const)
    for (const k of Object.keys(en).filter((k) => /^(nav|kid|quick|pstat|greet)\./.test(k))) expect(catalogs[l][k as "nav.home"], `${l} ${k}`).toBeTruthy();
  expect(coverage("hi")).toBeGreaterThan(0.4);
  expect(coverage("te")).toBeGreaterThan(0.4);
  expect(translator("te")("plan.kept")).toBe(en["plan.kept"]);
  expect(translator("hi")("greet.morning", { name: "Asha" })).toBe("सुप्रभात, Asha");
});
