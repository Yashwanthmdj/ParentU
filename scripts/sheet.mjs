// Joins screenshots side by side for review: node scripts/sheet.mjs out.png a.png b.png ...
import sharp from "sharp";
const [out, ...f] = process.argv.slice(2).map((x) => x.replace(/^.local.shots./, "")),
  d = ".local/shots/",
  m = await Promise.all(f.map((x) => sharp(d + x).metadata())),
  h = Math.max(...m.map((x) => x.height));
let left = 0;
const composite = f.map((x, i) => {
  const c = { input: d + x, left, top: 0 };
  left += m[i].width + 16;
  return c;
});
await sharp({ create: { width: left, height: h, channels: 3, background: "#888" } })
  .composite(composite)
  .png()
  .toFile(d + out);
