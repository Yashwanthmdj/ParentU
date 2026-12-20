import { createHmac } from "node:crypto";
import { a11y, button, expect, family, must, sql, test, user } from "../kit.ts";
/** The same 6-digit code an authenticator app would show (RFC 6238). */
function totp(secret: string, at = Date.now()) {
  const a = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567",
    bits = [...secret.replace(/=+$/, "")].map((c) => a.indexOf(c).toString(2).padStart(5, "0")).join(""),
    key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2))),
    t = Buffer.alloc(8);
  t.writeBigUInt64BE(BigInt(Math.floor(at / 30000)));
  const h = createHmac("sha1", key).update(t).digest(),
    o = h[19]! & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, "0");
}
const sign = async (p: import("@playwright/test").Page, u: { email: string; password: string }) => {
  await p.goto("/");
  await p.getByLabel("Email").fill(u.email);
  await p.getByLabel("Password").fill(u.password);
  await button(p, "Sign in").click();
};
test("a parent can't get into the admin app", async ({ page }) => {
  const f = await family();
  await sign(page, f.owner);
  await expect(page.getByText("This account isn't a staff account.")).toBeVisible();
});
test("staff need a second factor, see totals only, and every look-up is logged (45)", async ({ page }) => {
  const a = await user("Staff"),
    f = await family("Zebra", ["Quokka"]);
  await sql("insert into public.platform_admins values ($1, 'super')", [a.id]);
  await must(
    f.owner.db
      .from("support_tickets")
      .insert({ subject: `Help ${a.id}`, body: "Please help" })
      .select(),
  );
  await sign(page, a);
  await page.getByText("Can't scan it?").click();
  const secret = (await page.getByTestId("secret").textContent())!;
  await page.getByLabel("6-digit code").fill("000000");
  await button(page, "Confirm").click();
  await expect(page.getByRole("alert").first()).toBeVisible();
  await page.getByLabel("6-digit code").fill(totp(secret));
  await button(page, "Confirm").click();
  await expect(page.getByText("Totals only.")).toBeVisible();
  await a11y(page);
  await expect(page.locator("body")).not.toContainText("Quokka");
  await button(page, "Accounts").click();
  await page.getByLabel("Email").fill(f.owner.email);
  await page.getByLabel("Reason").fill("Ticket 42: cannot sign in");
  await button(page, "Look up").click();
  await expect(page.getByText("Active account")).toBeVisible();
  await expect(page.locator("main")).not.toContainText("Zebra");
  page.once("dialog", (d) => void d.accept());
  await button(page, "Suspend account").click();
  await expect(page.getByText("Suspended account")).toBeVisible();
  await button(page, "Restore account").click();
  await expect(page.getByText("Active account")).toBeVisible();
  await button(page, "Support").click();
  const t = page.locator("li").filter({ hasText: `Help ${a.id}` });
  await t.getByRole("button", { name: "Open" }).click();
  await t.getByLabel("Reply, shown in the app").fill("Try again now.");
  await t.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Reply sent in the app.")).toBeVisible();
  expect((await must(f.owner.db.from("support_tickets").select("reply").single())).reply).toBe("Try again now.");
  await button(page, "Audit log").click();
  await expect(page.getByText("account.lookup").first()).toBeVisible();
  await expect(page.getByText("account.suspend").first()).toBeVisible();
  for (const x of ["Flags", "Plans", "Announcements"]) {
    await button(page, x).click();
    await expect(page.getByRole("heading", { level: 1, name: x })).toBeVisible();
    await a11y(page);
  }
});
