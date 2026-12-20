// Draws the ParentOS mark (a parent's arc sheltering a child's) into every icon size. Run: node scripts/assets.mjs
import { mkdir, writeFile } from "node:fs/promises";
import sharp from "sharp";
const arcs = (a, b, d) =>
  `<path d="M13 43V33a19 19 0 0 1 38 0v10" fill="none" stroke="${a}" stroke-width="6.5" stroke-linecap="round"/><path d="M23.5 43v-9a8.5 8.5 0 0 1 17 0v9" fill="none" stroke="${b}" stroke-width="5.5" stroke-linecap="round"/><circle cx="32" cy="44.5" r="4" fill="${d}"/>`;
const white = arcs("#fff", "#D8EDE4", "#F5C78E"),
  svg = (inner, box = "0 0 64 64") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">${inner}</svg>`;
const tile = svg(`<rect width="64" height="64" rx="18" fill="#315C53"/>${white}`),
  square = svg(`<rect width="64" height="64" fill="#315C53"/><g transform="translate(6.4 6.4) scale(.8)">${white}</g>`);
const png = (s, size, path) =>
  sharp(Buffer.from(s), { density: 72 * (size / 64) * 1.5 })
    .resize(size, size)
    .png()
    .toFile(path);
const m = "apps/mobile/assets";
await mkdir(m, { recursive: true });
await Promise.all([
  sharp(Buffer.from(square), { density: 1600 }).resize(1024, 1024).flatten({ background: "#315C53" }).removeAlpha().png().toFile(`${m}/icon.png`),
  png(svg(white, "-20 -20 104 104"), 1024, `${m}/adaptive-icon.png`),
  png(tile, 512, `${m}/splash.png`),
  png(tile, 512, `${m}/splash-dark.png`),
]);
for (const app of ["web", "admin"]) {
  const d = `apps/${app}/public`;
  await mkdir(d, { recursive: true });
  await writeFile(`${d}/icon.svg`, tile);
  await png(square, 180, `${d}/apple-icon.png`);
  if (app === "web") await Promise.all([png(square, 192, `${d}/icon-192.png`), png(square, 512, `${d}/icon-512.png`)]);
}
