import { AxeBuilder } from "@axe-core/playwright";
import { expect, test as base, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { must, type User } from "../helpers.ts";
export * from "../helpers.ts";
export { expect };
/** Any uncaught page error fails the test that caused it. */
export const test = base.extend<{ calm: void }>({
  calm: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await use();
      await Promise.all(extra.splice(0).map((c) => c.close()));
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});
const extra: BrowserContext[] = [];
export const ready = (u: User) => must(u.db.from("profiles").update({ onboarded_at: new Date().toISOString() }).eq("user_id", u.id).select().single());
export async function enter(page: Page, u: User, surface: "app" | "web" = "app") {
  await ready(u);
  await page.goto(surface === "app" ? "/sign" : "/login");
  await page.getByLabel("Email", { exact: true }).fill(u.email);
  await page.getByLabel("Password", { exact: true }).fill(u.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL(surface === "app" ? "**/home" : "**/app");
}
/** Another person's device. It closes with the test, so it can't show up in a later test's recording. */
export async function device(browser: Browser, options = {}) {
  const c = await browser.newContext({ ...base.info().project.use, ...options });
  extra.push(c);
  return c.newPage();
}
export async function second(browser: Browser, u: User, surface: "app" | "web" = "app", options = {}) {
  const p = await device(browser, options);
  await enter(p, u, surface);
  return p;
}
export const button = (p: Page, name: string | RegExp) => p.getByRole("button", { name, exact: typeof name === "string" });
/** Screens stay mounted in the stack, so look only at what is showing. */
export const see = (p: Page, text: string | RegExp) =>
  expect(
    p
      .getByText(text, typeof text === "string" ? { exact: true } : {})
      .filter({ visible: true })
      .first(),
  ).toBeVisible();
/** Messages the app shows, leaving out Next.js's own empty page announcer. */
export const alert = (p: Page) => p.locator("[role=alert]:not(#__next-route-announcer__)").last();
export async function a11y(page: Page, skip: string[] = []) {
  await page.waitForTimeout(400);
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).disableRules(skip).analyze();
  expect(
    r.violations.map(
      (v) =>
        `${v.id}: ${v.nodes
          .slice(0, 4)
          .map((n) => `${n.target.join(" ")} ${n.failureSummary?.split("\n")[1]?.trim() ?? ""}`)
          .join(" | ")}`,
    ),
  ).toEqual([]);
}
export async function fits(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
}
