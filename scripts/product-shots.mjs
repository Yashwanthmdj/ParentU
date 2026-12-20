// Takes the website's product images from the running app with the fictional seed family. Needs pnpm dev:mobile and a seeded database.
import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import sharp from "sharp";
const base = "http://localhost:8081",
  out = "apps/web/public/shots";
await mkdir(out, { recursive: true });
const b = await chromium.launch({ channel: "chrome" }),
  open = (colorScheme) => b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme, locale: "en-IN" });
const snap = async (p, name) => {
  await p.waitForLoadState("networkidle", { timeout: 4000 }).catch(() => {});
  await p.waitForTimeout(500);
  await sharp(await p.screenshot())
    .webp({ quality: 82 })
    .toFile(`${out}/${name}.webp`);
  console.log(name);
};
const signIn = async (p, who) => {
  await p.goto(`${base}/sign`);
  await p.getByLabel("Email", { exact: true }).fill(`${who}@example.test`);
  await p.getByLabel("Password", { exact: true }).fill("parentos-demo");
  await p.getByRole("button", { name: "Sign in", exact: true }).click();
  await p.waitForURL("**/home");
};
async function parent(scheme, sfx) {
  const x = await open(scheme),
    p = await x.newPage();
  await signIn(p, "vikram");
  await snap(p, `home${sfx}`);
  await p
    .getByRole("button", { name: /^Aarav|^A Aarav/ })
    .first()
    .click();
  await p.getByRole("tab", { name: "Education" }).click();
  await p.getByText("Unit test 2", { exact: true }).first().scrollIntoViewIfNeeded();
  await p.getByText("Exam results").evaluate((e) => e.scrollIntoView({ block: "start" }));
  await snap(p, `education${sfx}`);
  await p.goto(`${base}/pickup`);
  await p
    .getByRole("button", { name: /^Aarav · / })
    .first()
    .click();
  await p.getByText("History").waitFor();
  await snap(p, `pickup${sfx}`);
  await p.goto(`${base}/documents`);
  await p
    .getByRole("button", { name: /passport/i })
    .first()
    .click();
  await p.getByText("Versions").waitFor();
  await snap(p, `documents${sfx}`);
  await p.goto(`${base}/circular`);
  await p.getByRole("button", { name: "Try an example" }).click();
  await p.getByRole("button", { name: "Read notice" }).click();
  await p.getByLabel("Title").waitFor();
  await snap(p, `notice${sfx}`);
  await x.close();
}
const ana = await (await open("light")).newPage();
await signIn(ana, "ananya");
await ana
  .getByRole("button", { name: /^Aarav|^A Aarav/ })
  .first()
  .click();
await ana.getByRole("tab", { name: "Permissions" }).click();
if (
  await ana
    .getByRole("button", { name: "Disconnect device" })
    .isVisible()
    .catch(() => false)
)
  await ana.getByRole("button", { name: "Disconnect device" }).click();
await ana.getByRole("button", { name: "Connect a device" }).click();
const code = (await ana.getByText(/^[A-Z2-9]{8}$/).textContent()).trim();
const kid = await (await open("light")).newPage();
kid.on("pageerror", (e) => console.log("kid error", e.message));
await kid.goto(`${base}/link-device`);
await kid.getByLabel("Code").fill(code);
await kid.getByRole("button", { name: "Continue" }).click();
await kid.waitForURL("**/kid");
await kid.getByText("Hi Aarav").waitFor();
await snap(kid, "kid");
await kid.emulateMedia({ colorScheme: "dark" });
await snap(kid, "kid-dark");
for (const x of ["/kid/todo", "/kid/talk"]) {
  await kid.goto(base + x);
  await kid.waitForTimeout(1500);
  await kid.screenshot({ path: `.local/shots/${x.slice(1).replace("/", "-")}.png`, scale: "css" });
}
await Promise.all([parent("light", ""), parent("dark", "-dark")]);
await b.close();
