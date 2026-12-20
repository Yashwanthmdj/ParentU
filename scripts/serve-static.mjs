// Serves an Expo web export with single-page fallback: node scripts/serve-static.mjs dir port
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
const [dir, port] = process.argv.slice(2),
  types = {
    ".js": "text/javascript",
    ".html": "text/html",
    ".css": "text/css",
    ".png": "image/png",
    ".ico": "image/x-icon",
    ".json": "application/json",
    ".ttf": "font/ttf",
    ".svg": "image/svg+xml",
  };
createServer(async (q, r) => {
  const p = normalize(new URL(q.url, "http://x").pathname).replace(/^(\.\.[/\\])+/, "");
  for (const f of [p, "index.html"])
    try {
      if (f === p && !extname(p)) continue;
      const b = await readFile(join(dir, f));
      r.writeHead(200, { "content-type": types[extname(f)] ?? "application/octet-stream" });
      return r.end(b);
    } catch {
      if (extname(p)) break;
    }
  r.writeHead(404);
  r.end();
}).listen(+port, "127.0.0.1");
