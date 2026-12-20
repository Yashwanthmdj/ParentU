// The launch build, with sign-in closed. Usage: build the website with NEXT_PUBLIC_LAUNCH=waitlist, then SITE=http://localhost:4000 node tests/e2e/launch.check.ts
const site = process.env.SITE ?? "http://localhost:4000",
  seen = new Set<string>(["/"]),
  bad: string[] = [];
for (const p of seen) {
  const r = await fetch(site + p),
    html = await r.text();
  if (r.status !== 200) bad.push(`${p} answered ${r.status}`);
  if (/127\.0\.0\.1|localhost/.test(html) && !site.includes("localhost")) bad.push(`${p} mentions a development address`);
  if (/on the web<\/a>|>Sign in</.test(html)) bad.push(`${p} offers sign-in`);
  for (const [, h] of html.matchAll(/<a[^>]+href="(\/[^"#?]*)/g)) seen.add(h!);
}
for (const p of ["/login", "/login?mode=up", "/app", "/app/settings", "/join", "/new-password"]) {
  const r = await fetch(site + p, { redirect: "manual" }),
    to = r.headers.get("location") ?? "";
  if (r.status !== 307 || !to.endsWith("/waitlist")) bad.push(`${p} is open (${r.status} ${to})`);
}
for (const b of bad) console.error(`✘ ${b}`);
console.log(`${seen.size} pages checked, ${bad.length} problems`);
process.exit(bad.length ? 1 : 0);
export {};
