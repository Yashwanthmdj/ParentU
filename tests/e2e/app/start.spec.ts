import { randomUUID } from "node:crypto";
import { a11y, button, day, enter, expect, family, fits, grant, join, must, see, sql, test, user } from "../kit.ts";
test("a new parent creates an account, a family and a child, then sees a calm empty home (1, 2, 3, 43)", async ({ page }) => {
  await page.goto("/");
  await button(page, "Create account").click();
  await page.getByLabel("Your name").fill("Nila");
  const email = `nila.${randomUUID().slice(0, 8)}@example.test`;
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("short");
  await button(page, "Create account").last().click();
  await expect(page.getByRole("alert").first()).toBeVisible();
  await page.getByLabel("Password", { exact: true }).fill(`Long-${randomUUID()}`);
  await button(page, "Create account").last().click();
  await see(page, "Set up your family");
  await button(page, "Continue").click();
  await expect(page.getByRole("alert").first()).toBeVisible();
  await page.getByLabel("Family name").fill("Nila family");
  await button(page, "Continue").click();
  await see(page, "Add your child");
  await page.getByLabel("Name", { exact: true }).fill("Kavi");
  await button(page, "Continue").click();
  await see(page, "What would help first?");
  await button(page, "Done").click();
  await page.waitForURL("**/home");
  await see(page, "Kavi");
  await see(page, "Nothing planned today");
  await see(page, "You're all caught up");
  await fits(page);
  await page.reload();
  await see(page, "Kavi"); // still there after a restart
  const rows = await sql<{ n: string }>("select count(*) n from public.children c join public.families f on f.id = c.family_id where f.name = 'Nila family' and c.name = 'Kavi'");
  expect(Number(rows[0]!.n)).toBeGreaterThan(0);
  for (const [to, text] of [
    ["/documents", /Keep certificates/],
    ["/expenses", /Add a fee or purchase/],
    ["/pickup", /No pickups planned/],
    ["/calendar", /No events|Today|Day/],
    ["/memories", /./],
    ["/notifications", /./],
    ["/messages", /./],
  ] as const) {
    await page.goto(to);
    await see(page, text);
    await fits(page);
  }
});
test("a second parent joins from an invitation link, with only what was chosen (4)", async ({ page, browser }) => {
  const f = await family("Asha", ["Mira"]);
  await enter(page, f.owner);
  await page.goto("/member/invite");
  await page.getByRole("radio", { name: "Parent", exact: true }).click();
  await page.getByRole("radio", { name: "Health records: No access" }).click();
  await button(page, "Continue").click();
  const link = new URL((await page.getByText(/token=/).textContent())!),
    ravi = await user("Ravi"),
    c = await browser.newContext({ baseURL: "http://localhost:4081", viewport: { width: 390, height: 844 } }),
    p = await c.newPage();
  await p.goto("/sign");
  await p.getByLabel("Email", { exact: true }).fill(ravi.email);
  await p.getByLabel("Password", { exact: true }).fill(ravi.password);
  await button(p, "Sign in").click();
  await see(p, "Set up your family");
  await p.goto(`/join${link.search}`);
  await see(p, "Join Asha family");
  await button(p, "Join family").last().click();
  await p.waitForURL("**/home");
  await see(p, "Mira");
  await p.goto(`/child/${f.child}`);
  await p.getByRole("tab", { name: "Health" }).click();
  await see(p, /haven't been given access|no access|don't have/i);
  await p.getByRole("tab", { name: "Education" }).click();
  await see(p, "Homework");
  await p.goto(`/join${link.search}`);
  await see(p, /already been used|isn't valid|used/i);
});
test("an expired invitation says so (5)", async ({ page }) => {
  const f = await family(),
    inv = (await must(f.owner.db.rpc("create_invitation", { p_family: f.id, p_role: "parent", p_relationship: null, p_email: null, p_grants: [], p_member_expires_at: null }))) as {
      id: string;
      token: string;
    };
  await sql("update public.family_invitations set expires_at = now() - interval '1 minute' where id = $1", [inv.id]);
  await page.goto(`/join?token=${inv.token}`);
  await see(page, /expired/i);
  await expect(button(page, "Join family")).toHaveCount(0);
});
test("someone removed loses the family on their open device (7)", async ({ page }) => {
  const f = await family(),
    r = await join(f, "grandparent", [grant(f.child, "profile"), grant(f.child, "calendar")]);
  await enter(page, r);
  await see(page, "Mira");
  await must(f.owner.db.rpc("remove_member", { p_member: r.member }));
  await page.reload();
  await see(page, "Set up your family");
  await expect(page.getByText("Mira")).toHaveCount(0);
});
test("a session ended elsewhere returns to sign in without losing anything (42)", async ({ page }) => {
  const f = await family();
  await enter(page, f.owner);
  await must(
    f.owner.db
      .from("expenses")
      .insert({ family_id: f.id, title: "Shoes", category: "clothing", amount_minor: 900, currency: "INR", due_on: day(0) })
      .select(),
  );
  await page.evaluate(() => {
    for (const k of Object.keys(localStorage))
      if (k.includes("auth-token")) {
        const s = JSON.parse(localStorage[k]!);
        s.expires_at = 1;
        s.refresh_token = "gone";
        s.access_token = s.access_token.slice(0, -4) + "AAAA";
        localStorage[k] = JSON.stringify(s);
      }
  });
  await page.reload();
  await expect(button(page, "I already have an account").or(button(page, "Sign in")).first()).toBeVisible();
  await enter(page, f.owner);
  await page.goto("/expenses");
  await see(page, "Shoes");
});
test("language and appearance change at once and are remembered (33, 34)", async ({ page }) => {
  const f = await family();
  await enter(page, f.owner);
  await page.goto("/settings");
  await page.getByRole("radio", { name: "हिन्दी" }).click();
  await see(page, "सेटिंग");
  await page.getByRole("radio", { name: /गहरा|डार्क|Dark/ }).click();
  await page.waitForTimeout(600);
  await page.reload();
  await see(page, "सेटिंग");
  expect(
    await page.evaluate(() => {
      const lum = (e: Element) => getComputedStyle(e).backgroundColor;
      return [...document.querySelectorAll("div")].some((e) => /rgb\((\d|1\d|2\d), /.test(lum(e)));
    }),
  ).toBe(true);
  await page.getByRole("radio", { name: "తెలుగు" }).click();
  await see(page, "సెట్టింగ్‌లు");
  await fits(page);
});
for (const scheme of ["light", "dark"] as const)
  test(`main screens pass automated accessibility checks, ${scheme}`, async ({ page }) => {
    const f = await family();
    await enter(page, f.owner);
    await page.emulateMedia({ colorScheme: scheme });
    for (const to of ["/home", "/family", "/settings", "/emergency", "/pickup", "/calendar", `/child/${f.child}`, "/documents?add=1"]) {
      await page.goto(to);
      await page.waitForLoadState("networkidle");
      await a11y(page);
    }
  });
for (const [w, h, locale] of [
  [320, 640, "te"],
  [430, 932, "hi"],
  [820, 1180, "en"],
  [1280, 800, "hi"],
] as const)
  test(`main screens fit ${w}px in ${locale} with long names`, async ({ page }) => {
    const f = await family("Venkatanarasimharajuvaripeta Lakshmi", ["Satyanarayanamurthy Chandrasekhar"]);
    await must(f.owner.db.from("profiles").update({ locale }).eq("user_id", f.owner.id).select());
    await must(
      f.owner.db
        .from("expenses")
        .insert({
          family_id: f.id,
          title: "Annual transport, laboratory and examination fee for the whole year",
          category: "books",
          amount_minor: 123456789,
          currency: "INR",
          due_on: day(0),
        })
        .select(),
    );
    await page.setViewportSize({ width: w, height: h });
    await enter(page, f.owner);
    for (const to of [
      "/home",
      "/map",
      "/family",
      "/messages",
      "/more",
      "/settings",
      "/emergency",
      "/pickup",
      "/calendar",
      "/expenses",
      "/documents",
      "/plan",
      `/child/${f.child}?tab=education`,
    ]) {
      await page.goto(to);
      await page.waitForLoadState("networkidle");
      await fits(page);
    }
    await page.goto("/home");
    await page.waitForLoadState("networkidle");
    await page.screenshot({ path: `.local/shots/fit-${w}-home.png` });
    await page.goto("/expenses");
    await page.waitForLoadState("networkidle");
    await page.screenshot({ path: `.local/shots/fit-${w}-expenses.png` });
  });
