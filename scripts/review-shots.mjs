// Screens that need a special state (new parent, invitation, limited member, languages, admin), for visual review.
import { chromium } from "@playwright/test";
import { createHmac, randomUUID } from "node:crypto";
import pg from "pg";
import { pgConfig } from "./stack/config.mjs";
const app = "http://localhost:4081",
  b = await chromium.launch({ channel: "chrome" }),
  ctx = (w = 390, h = 844, o = {}) => b.newContext({ viewport: { width: w, height: h }, locale: "en-IN", ...o });
const snap = async (p, n) => {
  await p.waitForLoadState("networkidle", { timeout: 3000 }).catch(() => {});
  await p.waitForTimeout(400);
  await p.screenshot({ path: `.local/shots/r-${n}.png` });
};
const sign = async (p, who, base = app, path = "/sign") => {
  await p.goto(base + path);
  await p.getByLabel("Email", { exact: true }).fill(`${who}@example.test`);
  await p.getByLabel("Password", { exact: true }).fill("parentos-demo");
  await p.getByRole("button", { name: "Sign in", exact: true }).click();
};
const c = new pg.Client(pgConfig());
await c.connect();
await Promise.all([
  (async () => {
    const p = await (await ctx()).newPage();
    await snap(await p.goto(app).then(() => p), "welcome");
    await sign(p, "newparent");
    await p.getByText("Set up your family").waitFor();
    await snap(p, "onboard");
    await p.goto(`${app}/link-device`);
    await snap(p, "link");
  })(),
  (async () => {
    const p = await (await ctx()).newPage();
    await sign(p, "lakshmi");
    await p.waitForURL("**/home");
    await snap(p, "lakshmi-home");
    await p.goto(`${app}/more`);
    await snap(p, "lakshmi-more");
    await p.goto(`${app}/documents`);
    await snap(p, "lakshmi-docs");
  })(),
  (async () => {
    const p = await (await ctx()).newPage();
    await sign(p, "vikram");
    await p.waitForURL("**/home");
    for (const [l, n] of [
      ["hi", "हिन्दी"],
      ["te", "తెలుగు"],
    ]) {
      await p.goto(`${app}/settings`);
      await p.getByRole("radio", { name: n }).click();
      await p.waitForTimeout(700);
      for (const x of ["home", "emergency", "more"]) {
        await p.goto(`${app}/${x}`);
        await snap(p, `${l}-${x}`);
      }
    }
    await p.goto(`${app}/settings`);
    await p.getByRole("radio", { name: "English" }).click();
    await p.waitForTimeout(700);
    await p.goto(`${app}/pickup`);
    await p.getByRole("button", { name: /Plan a pickup/ }).click();
    await snap(p, "sheet");
  })(),
  (async () => {
    // a staff account of its own, so the seeded admin keeps no second factor
    const p = await (await ctx(1280, 800)).newPage(),
      email = `staff.${randomUUID().slice(0, 8)}@example.test`;
    const { anon } = (await import("./stack/config.mjs")).secrets();
    const r = await (
      await fetch("http://127.0.0.1:55321/auth/v1/signup", {
        method: "POST",
        headers: { apikey: anon, "content-type": "application/json" },
        body: JSON.stringify({ email, password: "parentos-demo" }),
      })
    ).json();
    await c.query("insert into public.platform_admins values ($1,'super')", [r.user.id]);
    await sign(p, email.split("@")[0], "http://localhost:4001", "/");
    await p.getByText("Can't scan it?").click();
    const s = await p.getByTestId("secret").textContent();
    await snap(p, "admin-mfa");
    const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567",
      k = Buffer.from(
        [...s]
          .map((x) => A.indexOf(x).toString(2).padStart(5, "0"))
          .join("")
          .match(/.{8}/g)
          .map((x) => parseInt(x, 2)),
      ),
      t = Buffer.alloc(8);
    t.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
    const h = createHmac("sha1", k).update(t).digest(),
      o = h[19] & 15;
    await p.getByLabel("6-digit code").fill(String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, "0"));
    await p.getByRole("button", { name: "Confirm" }).click();
    await p.getByText("Totals only.").waitFor();
    await snap(p, "admin");
    await p.getByRole("button", { name: "Flags" }).click();
    await snap(p, "admin-flags");
    await p.getByRole("button", { name: "Support" }).click();
    await snap(p, "admin-support");
    await c.query("delete from auth.users where id=$1", [r.user.id]).catch((e) => console.log(e.message));
  })(),
]);
await c.end();
await b.close();
