// Visits screens in a real browser, saves screenshots to .local/shots and reports page errors and sideways scrolling.
// node scripts/tour.mjs [--w 390] [--h 844] [--dark] [--as ananya] [--base http://localhost:8081] [--tag name] path...
import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";
const a = process.argv.slice(2),
  opt = (k, d) => {
    const i = a.indexOf(`--${k}`);
    if (i < 0) return d;
    const v = a[i + 1];
    a.splice(i, 2);
    return v;
  },
  dark = a.includes("--dark") && a.splice(a.indexOf("--dark"), 1);
const w = +opt("w", 390),
  h = +opt("h", 844),
  as = opt("as", "ananya"),
  base = opt("base", "http://localhost:8081"),
  tag = opt("tag", ""),
  signIn = opt("sign", "/sign");
const full = a.includes("--full") && !!a.splice(a.indexOf("--full"), 1);
await mkdir(".local/shots", { recursive: true });
const b = await chromium.launch({ channel: "chrome" }),
  ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, colorScheme: dark ? "dark" : "light", locale: "en-IN" }),
  p = await ctx.newPage();
p.setDefaultTimeout(12000);
let where = "",
  bad = 0;
p.on("console", (m) => {
  if (["error", "warning"].includes(m.type()) && !/useNativeDriver|Download the React DevTools|shadow\*|push token changes|pointerEvents is deprecated/.test(m.text())) {
    bad++;
    console.log(`[${where}] ${m.type()}: ${m.text().slice(0, 400)}`);
  }
});
p.on("pageerror", (e) => {
  bad++;
  console.log(`[${where}] PAGE ERROR ${e.message.slice(0, 400)}`);
});
p.on("response", (r) => {
  if (r.status() >= 400) {
    bad++;
    console.log(`[${where}] ${r.status()} ${r.request().method()} ${r.url().slice(0, 160)}`);
  }
});
if (as !== "none") {
  where = "sign in";
  await p.goto(base + signIn);
  await p.getByLabel("Email", { exact: true }).fill(`${as}@example.test`);
  await p.getByLabel("Password", { exact: true }).fill("parentos-demo");
  await p.getByRole("button", { name: "Sign in", exact: true }).click();
  await p.waitForURL((u) => !/sign|login/.test(u.pathname), { timeout: 20000 });
  await p.waitForTimeout(1200);
  const s = await ctx.storageState();
  void s;
}
for (const path of a) {
  where = path;
  await p.goto(base + path);
  await p.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
  await p.waitForTimeout(700);
  const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (o > 1) {
    bad++;
    console.log(`[${path}] scrolls sideways by ${o}px`);
  }
  const name = `${tag || as}-${w}${dark ? "d" : ""}-${path.replace(/[/?=&]+/g, "_").replace(/^_/, "") || "root"}.png`;
  await p.screenshot({ path: `.local/shots/${name}`, fullPage: full });
  console.log(`shot ${name} ${new URL(p.url()).pathname}`);
}
console.log(bad ? `${bad} problem(s)` : "no problems");
await b.close();
