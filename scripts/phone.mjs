// Opens the app to phones on the same Wi-Fi, for DEVELOPMENT only.
//   pnpm phone      the web version, in the phone's browser: builds it, then serves it and the local backend from one https address
//   pnpm phone:go   the real native app, inside Expo Go: opens the local backend to the Wi-Fi, then starts Expo
// https matters: phone browsers refuse location, uploads and secure ids on a plain http address. The certificate is self-made, so phones warn once.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { createServer as plainServer, request } from "node:http";
import { createServer } from "node:https";
import { connect } from "node:net";
import { networkInterfaces } from "node:os";
import { extname, join, normalize } from "node:path";
import { local, ports, root, secrets, url } from "./stack/config.mjs";

const go = process.argv.includes("--go"),
  port = Number(process.env.PHONE_PORT ?? (go ? 8444 : 8443)),
  nets = Object.entries(networkInterfaces()).flatMap(([n, a]) =>
    a.filter((x) => x.family === "IPv4" && !x.internal && /^(192\.168|10|172\.(1[6-9]|2\d|3[01]))\./.test(x.address)).map((x) => [n, x.address]),
  ),
  ip = (nets.find(([n]) => n === "en0") ?? nets[0])?.[1];
if (!ip) {
  console.error("This computer isn't on Wi-Fi. Connect it to the same network as the phone and try again.");
  process.exit(1);
}
const origin = `${go ? "http" : "https"}://${ip}:${port}`,
  dir = join(local, "phone"),
  app = join(dir, "app"),
  key = join(dir, `${ip}.key`),
  cert = join(dir, `${ip}.crt`);
mkdirSync(dir, { recursive: true });
execFileSync(process.execPath, [join(root, "scripts/stack/stack.mjs"), "start"], { stdio: "inherit" });
if (!go && !existsSync(cert))
  execFileSync(
    "openssl",
    [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-days",
      "365",
      "-subj",
      "/CN=ParentOS local test",
      "-addext",
      `subjectAltName=IP:${ip}`,
      "-addext",
      "extendedKeyUsage=serverAuth",
      "-keyout",
      key,
      "-out",
      cert,
    ],
    { stdio: "ignore" },
  );
const env = { ...process.env, EXPO_PUBLIC_SUPABASE_URL: origin, EXPO_PUBLIC_SUPABASE_ANON_KEY: secrets().anon, EXPO_PUBLIC_APP_ENV: "development" };
if (!go) {
  console.log("Building the app for your phone (about half a minute)…");
  try {
    execFileSync(join(root, "node_modules/.bin/expo"), ["export", "-p", "web", "--output-dir", app, "--clear"], {
      cwd: join(root, "apps/mobile"),
      stdio: "pipe",
      env,
    });
  } catch (e) {
    console.error(String(e.stderr ?? e).slice(-3000));
    process.exit(1);
  }
}

// Only what the app itself uses. The local email inbox and the database stay on this computer.
const backend = /^\/(auth|rest|storage|functions|realtime)\/v1(\/|\?|$)/,
  types = {
    ".js": "text/javascript",
    ".html": "text/html",
    ".css": "text/css",
    ".png": "image/png",
    ".ico": "image/x-icon",
    ".json": "application/json",
    ".ttf": "font/ttf",
    ".svg": "image/svg+xml",
  },
  to = { host: "127.0.0.1", port: ports.gateway };
const answer = (q, r) => {
  if (backend.test(q.url)) {
    const up = request({ ...to, path: q.url, method: q.method, headers: { ...q.headers, host: `127.0.0.1:${ports.gateway}`, "accept-encoding": "identity" } }, (a) => {
      // File links come back with this computer's private address; give the phone one it can open.
      if (!q.url.startsWith("/functions/") || !/json/.test(a.headers["content-type"] ?? "")) return a.pipe(r.writeHead(a.statusCode, a.headers));
      const parts = [];
      a.on("data", (d) => parts.push(d)).on("end", () => {
        const body = Buffer.concat(parts).toString().replaceAll(url, origin),
          h = { ...a.headers, "content-length": Buffer.byteLength(body) };
        delete h["transfer-encoding"];
        r.writeHead(a.statusCode, h).end(body);
      });
    });
    up.on("error", () => (r.headersSent ? r.destroy() : r.writeHead(502).end()));
    return q.pipe(up);
  }
  if (go) return r.writeHead(404).end();
  const p = normalize(decodeURI(new URL(q.url, origin).pathname)),
    file = join(app, p),
    real = extname(p) && file.startsWith(app + "/") && existsSync(file);
  if (extname(p) && !real) return r.writeHead(404).end();
  r.writeHead(200, { "content-type": types[real ? extname(p) : ".html"] ?? "application/octet-stream" }).end(readFileSync(real ? file : join(app, "index.html")));
};
const server = go ? plainServer(answer) : createServer({ key: readFileSync(key), cert: readFileSync(cert) }, answer);
server.on("upgrade", (q, s, head) => {
  if (!backend.test(q.url)) return s.destroy();
  const up = connect(to.port, to.host, () => {
    up.write(`${q.method} ${q.url} HTTP/1.1\r\n${q.rawHeaders.map((h, i) => (i % 2 ? `${h}\r\n` : `${h}: `)).join("")}\r\n`);
    up.write(head);
    up.pipe(s).pipe(up);
  });
  for (const x of [up, s]) x.on("error", () => (up.destroy(), s.destroy()));
});
server.on("error", (e) => {
  console.error(e.code === "EADDRINUSE" ? `Port ${port} is busy. It may already be running in another window.` : e.message);
  process.exit(1);
});
server.listen(port, "0.0.0.0", () => {
  if (go) {
    console.log(
      "\nOpen Expo Go on a phone using the same Wi-Fi and scan the code below (iPhone: use the Camera app).\nAnyone on this Wi-Fi can reach the test data while this runs. Press Ctrl + C to stop.\n",
    );
    const expo = spawn(join(root, "node_modules/.bin/expo"), ["start", "--go", "--lan", "--clear", "--port", process.env.EXPO_PORT ?? "8085"], {
      cwd: join(root, "apps/mobile"),
      stdio: "inherit",
      // Leave out apps/mobile/.env.local, which holds this computer's private address.
      env: { ...env, EXPO_NO_DOTENV: "1", REACT_NATIVE_PACKAGER_HOSTNAME: ip },
    });
    for (const x of ["SIGINT", "SIGTERM"]) process.on(x, () => expo.kill(x));
    expo.on("exit", (c) => process.exit(c ?? 0));
  } else
    console.log(
      `\nReady. On a phone using the same Wi-Fi, open:\n\n   ${origin}\n\nThe phone warns about the certificate once; that is expected for this local test.\nAnyone on this Wi-Fi can open it while it runs, so use a network you trust. Press Ctrl + C to stop.\n`,
    );
});
