// Writes the scenario tables in docs/COST_MODEL.md. Change an assumption here, run `node scripts/cost-model.mjs`, and the tables follow.
import { readFileSync, writeFileSync } from "node:fs";
export const A = {
  india: 0.8,
  yearly: 0.6,
  inrPerUsd: 90,
  gst: 0.18,
  store: 0.15,
  revenueCat: 0.01,
  revenueCatFree: 2500,
  mau: 2.3,
  dbMb: 4,
  storeMb: [40, 800],
  egressMb: [150, 600],
  peak: 0.03,
  rtMsgs: 400,
  fnCalls: 40,
  ai: [2, 20],
  aiUsd: 2500 * 1e-7 + 600 * 5e-7,
  emails: 3,
  emailUsd: 0.001,
  supportRate: 0.01,
  supportUsd: 1,
  compute: { 100: 10, 1000: 15, 10000: 60, 100000: 410, 1000000: 3730 },
  tools: { 100: 25, 1000: 50, 10000: 150, 100000: 600, 1000000: 3000 },
};
const over = (use, free, each) => Math.max(0, use - free) * each;
export function scenario(n, conv) {
  const paid = n * conv,
    mix = (f, p) => (n - paid) * f + paid * p;
  const inr = ((1 - A.yearly) * 49 + (A.yearly * 499) / 12) / A.inrPerUsd,
    usd = (1 - A.yearly) * 2.99 + (A.yearly * 29.99) / 12;
  const gross = paid * (A.india * inr + (1 - A.india) * usd),
    noTax = paid * (A.india * (inr / (1 + A.gst)) + (1 - A.india) * usd);
  const fees = noTax * A.store + (gross > A.revenueCatFree ? gross * A.revenueCat : 0);
  const base =
    25 -
    10 +
    A.compute[n] +
    over((n * A.dbMb) / 1000, 8, 0.125) +
    over(mix(...A.storeMb) / 1000, 100, 0.0213) +
    over(mix(...A.egressMb) / 1000, 250, 0.09) +
    over(n * A.mau, 1e5, 0.00325);
  const live = Math.ceil(over(n * A.mau * A.peak, 500, 1) / 1000) * 10 + over((n * A.rtMsgs) / 1e6, 5, 2.5) + over((n * A.fnCalls) / 1e6, 2, 2);
  const ai = mix(...A.ai) * A.aiUsd,
    people = n * A.emails * A.emailUsd + n * A.supportRate * A.supportUsd,
    tools = A.tools[n];
  const cost = base + live + ai + people + tools,
    net = noTax - fees;
  return { paid, net, base: base + live, ai, people, tools, cost, profit: net - cost, margin: net ? (net - cost) / net : 0 };
}
function breakEven(n) {
  let lo = 0,
    hi = 1;
  if (scenario(n, 1).profit < 0) return NaN;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (scenario(n, mid).profit < 0) lo = mid;
    else hi = mid;
  }
  return hi;
}
const m = (x) => `${x < 0 ? "-" : ""}$${Math.abs(x) < 100 ? Math.abs(x).toFixed(2) : Math.round(Math.abs(x)).toLocaleString("en-US")}`,
  pc = (x) => `${(x * 100).toFixed(1)}%`,
  sizes = [100, 1e3, 1e4, 1e5, 1e6];
const t1 =
  `| Families | Paying (4%) | Income after tax and store | Hosting | AI | Email and support | Tools | Total cost | Left over | Margin |\n|---|---|---|---|---|---|---|---|---|---|\n` +
  sizes
    .map((n) => {
      const s = scenario(n, 0.04);
      return `| ${n.toLocaleString("en-US")} | ${s.paid.toLocaleString("en-US")} | ${m(s.net)} | ${m(s.base)} | ${m(s.ai)} | ${m(s.people)} | ${m(s.tools)} | ${m(s.cost)} | ${m(s.profit)} | ${pc(s.margin)} |`;
    })
    .join("\n");
const t2 =
  `| Families | Left over at 2% | at 4% | at 8% | Share that must pay to break even |\n|---|---|---|---|---|\n` +
  sizes.map((n) => `| ${n.toLocaleString("en-US")} | ${[0.02, 0.04, 0.08].map((c) => m(scenario(n, c).profit)).join(" | ")} | ${pc(breakEven(n))} |`).join("\n");
const f = "docs/COST_MODEL.md",
  s = readFileSync(f, "utf8");
writeFileSync(f, s.replace(/(<!-- tables -->)[\s\S]*(<!-- \/tables -->)/, `$1\n\n${t1}\n\n${t2}\n\n$2`));
console.log(`${t1}\n\n${t2}`);
