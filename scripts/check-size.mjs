// Download budgets, measured on the last production build. Raising a limit should be a decision, not an accident.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const gz = (f) => gzipSync(readFileSync(f)).length / 1024;
let bad = 0;
const row = (name, kb, max) => {
  if (kb > max) bad++;
  console.log(`${kb > max ? "✘" : "✔"} ${name}: ${kb.toFixed(0)} KB gzip (limit ${max})`);
};
for (const d of ["apps/mobile/dist", "apps/web/.next", "apps/admin/.next"])
  if (!existsSync(d)) {
    console.error(`${d} is missing. Run pnpm build first.`);
    process.exit(1);
  }
row(
  "mobile bundle, all JavaScript",
  walk("apps/mobile/dist")
    .filter((f) => f.endsWith(".js"))
    .reduce((n, f) => n + gz(f), 0),
  1050,
);
// What a visitor downloads: the scripts each prerendered page names.
const page = (app, html) =>
  [...new Set(readFileSync(`apps/${app}/.next/server/app/${html}.html`, "utf8").match(/\/_next\/static\/[^"\\]+\.js/g))].reduce(
    (n, u) => n + gz(`apps/${app}/.next/${u.slice(7)}`),
    0,
  );
row("website home page", page("web", "index"), 260);
row("website pricing page", page("web", "pricing"), 260);
row("admin sign-in", page("admin", "index"), 260);
process.exit(bad ? 1 : 0);
