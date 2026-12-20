import { randomUUID } from "node:crypto";
import { a11y, button, expect, fits, sql, test } from "../kit.ts";
const pages = [
  "/",
  "/features",
  "/safety",
  "/education",
  "/vault",
  "/ai",
  "/pricing",
  "/about",
  "/contact",
  "/help",
  "/faq",
  "/privacy",
  "/terms",
  "/child-privacy",
  "/data-deletion",
  "/account-deletion",
  "/download",
  "/waitlist",
  "/login",
];
test("every public page has one heading, a title, a description, and no broken links", async ({ page, request }) => {
  const links = new Set<string>();
  for (const p of pages) {
    expect((await page.goto(p))!.status(), p).toBe(200);
    await expect(page.locator("h1"), p).toHaveCount(1);
    expect((await page.title()).length, p).toBeGreaterThan(5);
    if (p !== "/login") expect(await page.locator("meta[name=description]").getAttribute("content"), p).toBeTruthy();
    for (const h of await page.locator("a[href^='/']").evaluateAll((a) => a.map((x) => x.getAttribute("href")!.split("#")[0]!))) links.add(h);
  }
  for (const h of links) expect((await request.get(h)).status(), h).toBe(200);
  expect((await request.get("/no-such-page")).status()).toBe(404);
});
test("public pages pass accessibility checks and fit small and wide screens", async ({ page }) => {
  test.setTimeout(90_000);
  for (const p of ["/", "/pricing", "/safety", "/privacy", "/waitlist", "/login"])
    for (const [w, scheme] of [
      [320, "light"],
      [1920, "dark"],
    ] as const) {
      await page.setViewportSize({ width: w, height: 800 });
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto(p);
      await fits(page);
      await a11y(page);
      // Other devices draw text wider than this one, so leave room for that.
      await page.addStyleTag({ content: "body, body * { font-family: Verdana, 'DejaVu Sans', sans-serif !important }" });
      await fits(page);
    }
});
test("legal pages are labelled as drafts and kept out of search", async ({ page, request }) => {
  for (const p of ["/privacy", "/terms", "/child-privacy", "/account-deletion", "/data-deletion"]) {
    await page.goto(p);
    await expect(page.getByRole("note")).toContainText("Draft for legal review");
    await expect(page.locator("meta[name=robots]")).toHaveAttribute("content", /noindex/);
  }
  expect(await (await request.get("/sitemap.xml")).text()).not.toContain("/terms");
});
test("the waitlist checks the address, saves it once, and ignores bots", async ({ page, request }) => {
  const email = `wait.${randomUUID().slice(0, 8)}@example.test`;
  await page.goto("/waitlist");
  await page.getByLabel("Email").fill("not an email");
  await button(page, "Join the waitlist").click();
  await expect(page.locator("#email-e")).toBeVisible();
  await page.getByLabel("Email").fill(email);
  await button(page, "Join the waitlist").click();
  await expect(page.getByRole("status")).toContainText("You're on the list");
  // Joining offers the app, and says honestly that it isn't out yet.
  const soon = page.getByRole("dialog", { name: "The app is coming very soon" });
  await expect(soon).toContainText("Android: very soon on Google Play");
  await expect(soon).toContainText("iPhone: very soon on the App Store");
  await a11y(page);
  await button(page, "Got it").click();
  await expect(soon).toBeHidden();
  await button(page, "Download for Android").click();
  await expect(soon).toBeVisible();
  await request.post("/api/form", { data: { kind: "waitlist", email: `bot.${email}`, country: "IN", website: "spam" } });
  expect((await sql<{ n: string }>("select count(*) n from public.waitlist_signups where email in ($1, $2)", [email, `bot.${email}`]))[0]!.n).toBe("1");
});
