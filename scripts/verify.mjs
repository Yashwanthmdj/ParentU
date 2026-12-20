// Everything that must pass before a release, with a plain table at the end. Needs `pnpm db:start`.
import { spawn } from "node:child_process";
const results = [];
const run = (name, cmd) =>
  new Promise((done) => {
    const t = Date.now(),
      c = spawn("sh", ["-c", cmd], { env: { ...process.env, PATH: `${process.cwd()}/node_modules/.bin:${process.env.PATH}` } });
    let out = "";
    for (const s of [c.stdout, c.stderr]) s.on("data", (d) => (out += d));
    c.on("close", (code) => {
      results.push([name, code === 0 ? "PASS" : "FAIL", `${((Date.now() - t) / 1000).toFixed(0)}s`]);
      console.log(`${code === 0 ? "PASS" : "FAIL"} ${name}`);
      if (code) console.log(out.slice(-4000));
      done();
    });
  });
const light = [
  ["format", "prettier --check . --log-level warn"],
  ["lint", "eslint . --max-warnings 0"],
  ["types", "sh scripts/typecheck.sh"],
  ["unit tests", "vitest run --project unit"],
  ["translation keys", "node scripts/check-keys.mjs"],
];
await Promise.all(light.map((x) => run(...x)));
await Promise.all([run("integration and security tests", "vitest run --project integration"), run("production builds", "sh scripts/build-all.sh")]);
await run("download sizes", "node scripts/check-size.mjs");
await run("browser tests", "playwright test");
console.log("");
console.table(Object.fromEntries(results.map(([n, r, t]) => [n, { result: r, time: t }])));
process.exit(results.some((r) => r[1] === "FAIL") ? 1 : 0);
