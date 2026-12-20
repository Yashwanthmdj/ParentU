import { a11y, alert, button, day, enter, expect, family, fits, grant, join, must, premium, second, see, sql, test, user } from "../kit.ts";
const all = (c: string) =>
  ["profile", "education", "health", "documents", "location", "expenses", "pickup", "memories", "calendar", "messages", "manage"].map((s) => grant(c, s, "edit"));
test("signing up on the web leads to a working family", async ({ page }) => {
  const u = await user("Nila");
  await page.goto("/app");
  await page.waitForURL("**/login");
  await enter(page, u, "web");
  await see(page, "Set up your family");
  await page.getByLabel("Family name").fill("Nila family");
  await page.getByLabel("Add your child").fill("Kavi");
  await button(page, "Continue").click();
  await expect(page.getByRole("link", { name: "Kavi" }).first()).toBeVisible();
});
test("joining by invitation on the web keeps the token out of the address bar (4)", async ({ page }) => {
  const f = await family(),
    inv = (await must(
      f.owner.db.rpc("create_invitation", { p_family: f.id, p_role: "parent", p_relationship: null, p_email: null, p_grants: all(f.child), p_member_expires_at: null }),
    )) as { token: string },
    u = await user("Ravi");
  await page.goto(`/join?token=${inv.token}`);
  await see(page, "Join Asha family");
  expect(page.url()).not.toContain("token");
  await page.getByRole("link", { name: "I already have an account" }).click();
  await page.getByLabel("Email").fill(u.email);
  await page.getByLabel("Password").fill(u.password);
  await button(page, "Sign in").click();
  await button(page, "Join family").click();
  await page.waitForURL("**/app");
  await expect(page.getByRole("link", { name: "Mira" }).first()).toBeVisible();
});
test("documents upload, download, go to the bin and come back (9)", async ({ page }) => {
  const f = await family();
  await enter(page, f.owner, "web");
  await page.goto("/app/documents");
  await button(page, "Add document").click();
  const pdf = { name: "a.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF") };
  await page.getByLabel("Choose a file").setInputFiles(pdf);
  await page.getByLabel("Title").fill("Admission letter");
  await button(page, "Save").click();
  await expect(page.getByRole("rowheader", { name: "Admission letter" })).toBeVisible();
  const [tab] = await Promise.all([page.waitForEvent("popup"), button(page, "Open: Admission letter").click()]);
  await expect.poll(() => tab.url()).toMatch(/token|storage/);
  await button(page, "Move to trash: Admission letter").click();
  await button(page, "Confirm").click();
  await expect(page.getByRole("rowheader")).toHaveCount(0);
  await page.getByRole("radio", { name: "Recently deleted" }).click();
  await button(page, "Restore").click();
  await page.getByRole("radio", { name: "Documents" }).click();
  await expect(page.getByRole("rowheader", { name: "Admission letter" })).toBeVisible();
});
test("a permission switched off hides the records straight away (7, 10)", async ({ page, browser }) => {
  const f = await family(),
    r = await join(f, "grandparent", [grant(f.child, "profile"), grant(f.child, "education")], { name: "Lata" });
  await must(
    f.owner.db
      .from("assignments")
      .insert({ family_id: f.id, child_id: f.child, title: "Spelling list", kind: "homework", due_on: day(1) })
      .select(),
  );
  const p = await second(browser, r, "web");
  await p.goto(`/app/children/${f.child}`);
  await see(p, "Spelling list");
  await enter(page, f.owner, "web");
  await page.goto("/app/family");
  await page.getByLabel("Lata, Education, Mira").selectOption("");
  await see(page, "Saved");
  await p.reload();
  await expect(p.getByRole("heading", { name: "Mira" })).toBeVisible();
  await expect(p.getByText("Spelling list")).toHaveCount(0);
  expect(await must(r.db.from("assignments").select("id"))).toHaveLength(0);
});
test("two people editing at once both keep their changes (44)", async ({ page, browser }) => {
  const f = await family(),
    r = await join(f, "parent", all(f.child)),
    ids = (await must(
      f.owner.db.rpc("create_pickups", {
        p_child: f.child,
        p_assignee: r.member,
        p_starts: [new Date(Date.now() + 36e5).toISOString()],
        p_minutes: 30,
        p_place: "Gate",
        p_notes: null,
      }),
    )) as unknown as string[];
  expect(ids).toHaveLength(1);
  await enter(page, f.owner, "web");
  const p = await second(browser, r, "web");
  for (const x of [page, p]) {
    await x.goto("/app/pickups");
    await button(x, /^Open: Mira/).click();
  }
  await page.route("**/rpc/pickup_transition", async (q) => {
    await p.getByRole("button", { name: "Accept" }).click();
    await expect.poll(async () => (await must(r.db.from("pickup_requests").select("status").eq("id", ids[0]!).single())).status).toBe("accepted");
    await q.continue();
  });
  await button(page, "Cancel pickup").click();
  await expect(alert(page)).toContainText(/changed|someone/i);
  expect((await must(r.db.from("pickup_requests").select("status").eq("id", ids[0]!).single())).status).toBe("accepted");
});
test("exporting gives the records, and deleting an account erases them (40)", async ({ page }) => {
  const f = await family();
  await must(
    f.owner.db
      .from("expenses")
      .insert({ family_id: f.id, title: "Tiffin box", category: "food", amount_minor: 30000, currency: "INR", due_on: day(0) })
      .select(),
  );
  await enter(page, f.owner, "web");
  await page.goto("/app/settings");
  const [dl] = await Promise.all([page.waitForEvent("download"), button(page, "Export my data").click()]);
  const s = await dl.createReadStream();
  let text = "";
  for await (const c of s) text += c;
  expect(text).toContain("Tiffin box");
  await button(page, "Delete account").click();
  await see(page, "Asha family");
  const d = page.getByRole("dialog");
  await d.getByLabel("Type your password to delete").fill("wrong-password");
  await d.getByRole("button", { name: "Delete account" }).click();
  await expect(alert(page)).toBeVisible();
  await d.getByLabel("Type your password to delete").fill(f.owner.password);
  await d.getByRole("button", { name: "Delete account" }).click();
  await page.waitForURL("**/login");
  expect(await sql("select 1 from public.families where id = $1", [f.id])).toHaveLength(0);
  expect(await sql("select 1 from auth.users where id = $1", [f.owner.id])).toHaveLength(0);
});
test("the plan page shows entitlements, and paying without a provider says so (37, 39)", async ({ page }) => {
  const f = await family();
  await enter(page, f.owner, "web");
  await page.goto("/app/plan");
  await button(page, /₹499/).click();
  await expect(alert(page)).toBeVisible();
  await must(premium(f.id));
  await page.reload();
  await expect(page.locator("section").filter({ hasText: "Premium Family" })).toContainText("Your plan");
  await sql("update public.subscriptions set current_period_end = now() - interval '60 days', grace_until = null where family_id = $1", [f.id]);
  await page.reload();
  await expect(page.locator("section").filter({ has: page.getByRole("heading", { name: "Free", exact: true }) })).toContainText("Your plan");
  await expect(page.getByRole("link", { name: "Mira" }).first()).toBeVisible();
});
for (const [w, scheme] of [
  [320, "dark"],
  [1440, "light"],
] as const)
  test(`dashboard screens pass accessibility checks and fit ${w}px, ${scheme}`, async ({ page }) => {
    const f = await family();
    await must(
      f.owner.db
        .from("expenses")
        .insert({ family_id: f.id, title: "Books", category: "books", amount_minor: 120000, currency: "INR", due_on: day(0), paid_on: day(0) })
        .select(),
    );
    await enter(page, f.owner, "web");
    await page.setViewportSize({ width: w, height: 800 });
    await page.emulateMedia({ colorScheme: scheme });
    for (const p of ["", "/calendar", "/documents", "/expenses", "/messages", "/pickups", "/family", "/notices", "/plan", "/settings", `/children/${f.child}`]) {
      await page.goto(`/app${p}`);
      await page.waitForLoadState("networkidle");
      await fits(page);
      await a11y(page);
    }
  });
