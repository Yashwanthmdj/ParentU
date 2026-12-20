// Fails when a screen asks for a translation key that English doesn't have.
import { globSync, readFileSync } from "node:fs";
import { en } from "../packages/i18n/src/en.ts";
const bad = new Set(),
  keys = Object.keys(en);
for (const f of globSync(["apps/{mobile,web}/{app,src,components,lib}/**/*.{ts,tsx}", "packages/core/src/*.ts"])) {
  if (f.includes(".test.")) continue;
  const s = readFileSync(f, "utf8");
  for (const m of s.matchAll(
    /["'`]((?:act|state|form|field|auth|link|onb|home|child|edu|att|bag|circ|doubt|health|doc|cat|cal|task|exp|ecat|mem|msg|pick|pstat|pact|map|place|sos|del|fam|role|scope|ai|n|set|plan|error|err|nav|kid|quick|greet|due|note|web|colour)\.[a-z0-9_.]+)(["'`]|\$\{)/g,
  ))
    if (m[2] === "${" ? !keys.some((k) => k.startsWith(m[1])) : !(m[1] in en)) bad.add(`${f}: ${m[1]}`);
}
if (bad.size) {
  console.error([...bad].join("\n"));
  process.exit(1);
}
console.log(`All translation keys used by the screens exist (${keys.length}).`);
