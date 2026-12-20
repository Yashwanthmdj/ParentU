// Short summary of the last Playwright run.
import { readFileSync } from "node:fs";
const r = JSON.parse(readFileSync("test-results/e2e.json", "utf8"));
const strip = (s) => s.replace(new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g"), "");
const walk = (s, p) => {
  for (const x of s.specs ?? [])
    for (const t of x.tests) {
      const l = t.results.at(-1);
      if (l?.status !== "passed")
        console.log(
          `✘ [${t.projectName}] ${x.title}\n   ${strip(l?.error?.message ?? l?.status ?? "not run")
            .split("\n")
            .slice(0, 14)
            .join("\n   ")
            .slice(0, 1100)}\n   at line ${l?.error?.location?.line}:${l?.error?.location?.column}`,
        );
    }
  for (const c of s.suites ?? []) walk(c, p);
};
for (const s of r.suites) walk(s);
console.log(JSON.stringify(r.stats));
