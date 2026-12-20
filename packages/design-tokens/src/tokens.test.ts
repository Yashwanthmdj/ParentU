import { expect, it } from "vitest";
import { avatars, contrast, palette } from "./index.ts";
it("meets WCAG AA in both themes", () => {
  for (const [name, t] of Object.entries(palette)) {
    for (const [f, b] of [
      ["text", "bg"],
      ["text", "card"],
      ["muted", "bg"],
      ["muted", "card"],
      ["muted", "sunken"],
      ["brand", "bg"],
      ["brand", "card"],
      ["onBrand", "brand"],
      ["onBrand", "brandPressed"],
      ["onAccent", "accent"],
      ["onWarm", "warmSoft"],
      ["success", "successSoft"],
      ["warning", "warningSoft"],
      ["danger", "dangerSoft"],
      ["success", "card"],
      ["warning", "card"],
      ["danger", "card"],
    ] as const)
      expect(contrast(t[f], t[b]), `${name} ${f} on ${b}`).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t.control, t.card), `${name} control border`).toBeGreaterThanOrEqual(3);
  }
  for (const [n, [b, f]] of Object.entries(avatars)) expect(contrast(f, b), n).toBeGreaterThanOrEqual(4.5);
});
