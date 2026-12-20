import { device, day, button, enter, expect, family, grant, join, must, second, see, sql, test, type Client } from "../kit.ts";
const all = (c: string) =>
  ["profile", "education", "health", "documents", "location", "expenses", "pickup", "memories", "calendar", "messages", "manage"].map((s) => grant(c, s, "edit"));
const talk = (db: Client, f: string, m: string) => must(db.rpc("start_conversation", { p_family: f, p_members: [m] }));
test("a message arrives on the other phone without refreshing (15, 16)", async ({ page, browser }) => {
  const f = await family(),
    r = await join(f, "parent", all(f.child)),
    id = await talk(f.owner.db, f.id, r.member);
  await enter(page, f.owner);
  const p = await second(browser, r);
  await page.goto(`/messages/${id}`);
  await p.goto(`/messages/${id}`);
  await see(p, "Nothing here yet");
  await p.waitForTimeout(800);
  await page.getByLabel("Message", { exact: true }).fill("Can you collect Mira?");
  await button(page, "Send").click();
  await see(p, "Can you collect Mira?");
  await see(page, /Read/);
});
test("messages written offline are sent once when the connection returns (17, 41)", async ({ page, context }) => {
  const f = await family(),
    r = await join(f, "parent", all(f.child)),
    id = await talk(f.owner.db, f.id, r.member);
  await enter(page, f.owner);
  await page.goto(`/messages/${id}`);
  await see(page, "Nothing here yet");
  await context.setOffline(true);
  for (const b of ["First, from the lift", "Second, still offline"]) {
    await page.getByLabel("Message", { exact: true }).fill(b);
    await button(page, "Send").click();
    await see(page, b);
  }
  expect(await must(f.owner.db.from("messages").select("id").eq("conversation_id", id))).toHaveLength(0);
  await context.setOffline(false);
  await expect
    .poll(async () => (await must(f.owner.db.from("messages").select("body").eq("conversation_id", id).order("created_at"))).map((m) => m.body), { timeout: 20_000 })
    .toEqual(["First, from the lift", "Second, still offline"]);
  await page.reload();
  await expect(page.getByText("First, from the lift")).toHaveCount(1);
});
test("a pickup is asked, accepted and followed to the end (18)", async ({ page, browser }) => {
  const f = await family(),
    r = await join(f, "grandparent", [grant(f.child, "pickup"), grant(f.child, "profile")], { name: "Lata" });
  await must(
    f.owner.db.rpc("create_pickups", {
      p_child: f.child,
      p_assignee: r.member,
      p_starts: [new Date(Date.now() + 20 * 6e4).toISOString()],
      p_minutes: 30,
      p_place: "North gate",
      p_notes: null,
    }),
  );
  const p = await second(browser, r);
  await p.goto("/pickup");
  await button(p, /^Mira/).click();
  for (const [act, state] of [
    ["Accept", "Accepted"],
    ["I'm on the way", "On the way"],
    ["I've arrived", "Arrived"],
    ["Child is with me", "Collected"],
  ]) {
    await button(p, act!).click();
    await see(p, state!);
  }
  await enter(page, f.owner);
  await page.goto("/pickup");
  await see(page, "Collected");
  await button(p, "Dropped off").click();
  await expect(button(p, "Dropped off")).toHaveCount(0);
  await page.reload();
  await see(page, "Dropped off");
});
test("a declined pickup shows who can't come and can be given to someone else (19)", async ({ page }) => {
  const f = await family(),
    r = await join(f, "grandparent", [grant(f.child, "pickup")], { name: "Lata" });
  const ids = (await must(
    f.owner.db.rpc("create_pickups", {
      p_child: f.child,
      p_assignee: r.member,
      p_starts: [new Date(Date.now() + 36e5).toISOString()],
      p_minutes: 30,
      p_place: "North gate",
      p_notes: null,
    }),
  )) as unknown as string[];
  expect(ids).toHaveLength(1);
  await must(r.db.rpc("pickup_transition", { p_id: ids[0]!, p_action: "decline", p_version: 1, p_assignee: null, p_late: null }));
  await enter(page, f.owner);
  await page.goto(`/pickup/${ids[0]}`);
  await see(page, "Lata can't make it. Choose someone else.");
  await button(page, "Ask someone else").click();
  await button(page, "Asha").last().click();
  await see(page, "Asha is collecting");
  await see(page, "Accepted"); // taking it yourself is an answer
});
test("a school notice becomes reminders only after it is checked, and only once (12, 13, 14)", async ({ page }) => {
  const f = await family();
  await enter(page, f.owner);
  await page.goto("/circular");
  await button(page, "Try an example").click();
  await button(page, "Read notice").click();
  await expect(page.getByLabel("Title")).toHaveValue("Annual Science Fair");
  expect(await must(f.owner.db.from("calendar_events").select("id").eq("family_id", f.id))).toHaveLength(0);
  await page.getByLabel("Title").fill("Science Fair 2027");
  await page.getByLabel("Name 2").fill("Steel bottle");
  await button(page, "Add to calendar and lists").click();
  await see(page, "Added to the calendar and lists");
  const [ev, bag, fee] = await Promise.all([
    must(f.owner.db.from("calendar_events").select("title").eq("family_id", f.id)),
    must(f.owner.db.from("packing_items").select("label").eq("child_id", f.child)),
    must(f.owner.db.from("expenses").select("amount_minor").eq("family_id", f.id)),
  ]);
  expect(ev.map((e) => e.title)).toEqual(["Science Fair 2027"]);
  expect(bag.map((b) => b.label)).toContain("Steel bottle");
  expect(bag.map((b) => b.label)).not.toContain("Water bottle");
  expect(fee).toEqual([{ amount_minor: 25000 }]);
  await page.goto("/circular");
  await button(page, "Try an example").click();
  await button(page, "Read notice").click();
  await button(page, "Add to calendar and lists").click();
  await see(page, /already added this notice/);
  expect(await must(f.owner.db.from("calendar_events").select("id").eq("family_id", f.id))).toHaveLength(1);
});
test("a document is added, found and opened, and the opening is recorded (9)", async ({ page }) => {
  const f = await family();
  await enter(page, f.owner);
  await page.goto("/documents?add=1");
  const [choose] = await Promise.all([page.waitForEvent("filechooser"), button(page, "Choose a file").click()]);
  await choose.setFiles({
    name: "birth_certificate.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF"),
  });
  await page.getByLabel("Title").fill("Mira birth certificate");
  await button(page, "Save").click();
  await button(page, /^Mira birth certificate/)
    .first()
    .click();
  await see(page, "Versions");
  await button(page, "Open").first().click();
  await expect.poll(async () => (await must(f.owner.db.from("document_access_logs").select("action"))).length).toBeGreaterThan(0);
});
test("a report card is read, corrected and only then saved (11, 12)", async ({ page }) => {
  const f = await family();
  await enter(page, f.owner);
  await page.goto(`/child/${f.child}?tab=education`);
  await button(page, "Add results, Exam results").click();
  await page.getByLabel("Read a report card").first().fill("Half yearly exam\nMathematics 42/50\nScience 37/50\nEnglish 4O/50");
  await button(page, "Read a report card").click();
  await expect(page.getByLabel(/Marks/).first()).toHaveValue("42");
  expect(await must(f.owner.db.from("examinations").select("id").eq("child_id", f.child))).toHaveLength(0);
  await page.getByLabel(/Marks/).first().fill("44");
  await page.getByLabel("Exam name").fill("Half yearly");
  await button(page, "Save").last().click();
  await expect
    .poll(async () => (await must(f.owner.db.from("examination_results").select("subject,marks").eq("child_id", f.child).eq("subject", "Mathematics")))[0]?.marks)
    .toBe(44);
});
test("an expense is added once and the total is exact (30, 31)", async ({ page }) => {
  const f = await family();
  for (const amount_minor of [1010, 2020, 3030])
    await must(
      f.owner.db
        .from("expenses")
        .insert({ family_id: f.id, title: `Item ${amount_minor}`, category: "books", amount_minor, currency: "INR", due_on: day(0), paid_on: day(0) })
        .select(),
    );
  await enter(page, f.owner);
  await page.goto("/expenses?add=1");
  await page.getByLabel("Title").fill("Notebooks");
  await page.getByLabel("Amount (INR)").fill("12.345");
  await button(page, "Save").click();
  await expect(page.getByRole("alert").first()).toBeVisible();
  await page.getByLabel("Amount (INR)").fill("0.40");
  await button(page, "Save").dblclick();
  await see(page, "Notebooks");
  await see(page, "₹61");
  expect(await must(f.owner.db.from("expenses").select("id").eq("title", "Notebooks").eq("family_id", f.id))).toHaveLength(1);
});
test("sharing a location works, can be stopped, and an old position says so (22, 24, 25)", async ({ page, browser }) => {
  const f = await family(),
    r = await join(f, "parent", all(f.child));
  await page.context().grantPermissions(["geolocation"]);
  await page.context().setGeolocation({ latitude: 17.44, longitude: 78.38, accuracy: 12 });
  await enter(page, f.owner);
  await page.goto("/map");
  await button(page, "Share my location").click();
  await button(page, "Share my location").last().click();
  await see(page, "Sharing with Ravi");
  const p = await second(browser, r);
  await p.goto("/map");
  await see(p, "Live");
  await sql("update public.latest_locations set recorded_at = now() - interval '2 hours', received_at = now() - interval '2 hours' where family_id = $1", [f.id]);
  await p.reload();
  await see(p, /Not current\. Last seen/);
  await expect(p.getByText("Live", { exact: true })).toHaveCount(0);
  await button(page, "Stop sharing").click();
  await expect(button(page, "Stop sharing")).toHaveCount(0);
  await p.reload();
  await see(p, "Saved places");
  await expect(p.getByText(/Last seen/)).toHaveCount(0);
});
test("refusing location permission explains itself and shares nothing (23)", async ({ browser }) => {
  const f = await family();
  await join(f, "parent", all(f.child));
  const p = await second(browser, f.owner, "app", { permissions: [] });
  await p.goto("/map");
  await button(p, "Share my location").click();
  await button(p, "Share my location").last().click();
  await see(p, /Location is turned off for ParentOS/);
  expect(await must(f.owner.db.from("location_shares").select("id").eq("family_id", f.id).is("revoked_at", null))).toHaveLength(0);
});
test("a practice alert needs a full hold, is marked as a test, and shows honest delivery (28, 29)", async ({ page, browser }) => {
  const f = await family(),
    r = await join(f, "parent", all(f.child));
  await enter(page, f.owner);
  await page.goto("/emergency");
  await page.getByRole("switch", { name: "Practice mode" }).click();
  const hold = button(page, /Hold for 2 seconds to alert your family/);
  await hold.click({ delay: 400 });
  await page.waitForTimeout(300);
  expect(await must(f.owner.db.from("emergency_alerts").select("id").eq("family_id", f.id))).toHaveLength(0);
  await hold.click({ delay: 2300 });
  await page.waitForURL(/emergency\/.+/);
  await see(page, "Test alert raised");
  await see(page, /No phone registered/);
  expect(await must(f.owner.db.from("emergency_alerts").select("is_test").eq("family_id", f.id))).toEqual([{ is_test: true }]);
  const p = await second(browser, r);
  await p.goto(new URL(page.url()).pathname);
  await button(p, "I've seen this").click();
  await see(page, "Seen");
});
test("an alert that can't be sent says so and offers to call (29, 41)", async ({ page }) => {
  const f = await family();
  await join(f, "parent", all(f.child));
  await enter(page, f.owner);
  await page.goto("/emergency");
  await page.getByRole("switch", { name: "Practice mode" }).click();
  await page.route("**/rpc/raise_emergency", (r) => r.abort());
  await button(page, /Hold for 2 seconds to alert your family/).click({ delay: 2300 });
  await see(page, "The alert was not sent. Call now, or try again.");
  await expect(button(page, "Call 112")).toBeVisible();
  await page.unroute("**/rpc/raise_emergency");
  await button(page, "Try again").click();
  await page.waitForURL(/emergency\/.+/);
});
test("a child's device links with a code, checks in, and stays inside child mode (8)", async ({ page, browser }) => {
  const f = await family("Asha", ["Mira"]);
  await enter(page, f.owner);
  await page.goto(`/child/${f.child}?tab=permissions`);
  await button(page, "Connect a device").click();
  const code = (await page.getByText(/^[A-Z2-9]{8}$/).textContent())!,
    k = await device(browser);
  await k.goto("/link-device");
  await k.getByLabel("Code").fill("ABCDEFGH");
  await button(k, "Continue").click();
  await see(k, /didn't work/);
  await k.getByLabel("Code").fill(code);
  await button(k, "Continue").click();
  await see(k, "Hi Mira");
  await button(k, "I reached home").click();
  await expect.poll(async () => (await must(f.owner.db.from("check_ins").select("code").eq("family_id", f.id))).map((x) => x.code)).toEqual(["reached_home"]);
  for (const to of ["/expenses", "/documents", "/settings", "/home"]) {
    await k.goto(to);
    await k.waitForURL("**/kid");
  }
});
test("moving between tabs by tapping keeps every screen working, with the data the last one loaded", async ({ page }) => {
  const f = await family();
  await enter(page, f.owner);
  await see(page, "Mira");
  // Opening a screen by its address starts afresh, and so never notices two screens saving different data under one name.
  for (const [tab, shows] of [
    ["Map", "Saved places"],
    ["Home", "Mira"],
    ["Map", "Saved places"],
    ["Family", "Mira"],
    ["Home", "Mira"],
    ["Messages", "Messages"],
    ["More", "Documents"],
    ["Map", "Saved places"],
  ] as const) {
    await page
      .getByRole("tab", { name: tab })
      .or(page.getByRole("link", { name: tab }))
      .filter({ visible: true })
      .first()
      .click();
    await see(page, shows);
  }
});
