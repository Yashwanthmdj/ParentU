// LOCAL ADAPTER. Stands in for Supabase's API gateway, Storage, Realtime and an inbox during development and tests.
// Auth and REST are the real servers. Storage and Realtime here are small re-implementations that still enforce the same SQL policies.
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { mkdirSync } from "node:fs";
import { readFile, rm, writeFile } from "node:fs/promises";
import http from "node:http";
import net from "node:net";
import { join } from "node:path";
import pg from "pg";
import { WebSocketServer } from "ws";
import { local, pgConfig, ports, secrets, sign } from "./config.mjs";

const s = secrets(),
  files = join(local, "storage"),
  mails = [];
mkdirSync(files, { recursive: true });
const pool = new pg.Pool({ ...pgConfig(), max: 8 });
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "*" };

const verify = (token) => {
  const [h, b, sig] = (token ?? "").split(".");
  if (!sig) return null;
  const want = createHmac("sha256", s.jwt).update(`${h}.${b}`).digest(),
    got = Buffer.from(sig, "base64url");
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  const c = JSON.parse(Buffer.from(b, "base64url"));
  return c.exp > Date.now() / 1000 ? c : null;
};
/** Runs fn inside a transaction as the caller's own database role, so row level security applies. */
async function as(claims, fn) {
  const c = await pool.connect();
  try {
    await c.query("begin");
    await c.query("select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)", [JSON.stringify(claims), claims.sub ?? ""]);
    await c.query(`set local role ${["anon", "authenticated", "service_role"].includes(claims.role) ? claims.role : "anon"}`);
    const r = await fn(c);
    await c.query("commit");
    return r;
  } catch (e) {
    await c.query("rollback");
    throw e;
  } finally {
    c.release();
  }
}
const body = async (req) => {
  const parts = [];
  for await (const p of req) parts.push(p);
  return Buffer.concat(parts);
};
const send = (res, code, value, headers = {}) => {
  const raw = Buffer.isBuffer(value);
  res.writeHead(code, { ...cors, "content-type": raw ? "application/octet-stream" : "application/json", ...headers });
  res.end(raw ? value : JSON.stringify(value));
};
const diskPath = (bucket, name) =>
  join(
    files,
    Buffer.from(`${bucket}/${name}`)
      .toString("base64url")
      .replace(/(.{200})/g, "$1_"),
  );

async function storage(req, res, path, query) {
  const claims = verify((req.headers.authorization ?? "").replace(/^Bearer /i, "")) ?? verify(req.headers.apikey) ?? { role: "anon" };
  const m = path.match(/^\/object(?:\/(sign|authenticated|public))?\/([^/]+)\/?(.*)$/);
  if (!m) return send(res, 404, { message: "Not implemented by the local storage adapter" });
  const [, mode, bucket, rawName] = m,
    name = decodeURIComponent(rawName);
  const err = (code, message) => send(res, code, { statusCode: String(code), error: message, message });
  if (mode === "sign" && req.method === "GET") {
    const t = verify(query.get("token"));
    if (!t || t.url !== `${bucket}/${name}`) return err(400, "InvalidJWT");
    const row = (await pool.query("select metadata from storage.objects where bucket_id=$1 and name=$2", [bucket, name])).rows[0];
    if (!row) return err(404, "Object not found");
    return send(res, 200, await readFile(diskPath(bucket, name)), { "content-type": row.metadata.mimetype, "cache-control": "private, no-store" });
  }
  const visible = (n) => as(claims, async (c) => (await c.query("select metadata from storage.objects where bucket_id=$1 and name=$2", [bucket, n])).rows[0]);
  if (mode === "sign") {
    const input = JSON.parse((await body(req)).toString() || "{}");
    const one = async (n) =>
      (await visible(n))
        ? `/object/sign/${bucket}/${n.split("/").map(encodeURIComponent).join("/")}?token=${sign({ url: `${bucket}/${n}`, exp: Math.floor(Date.now() / 1000) + Math.min(input.expiresIn, 3600) }, s.jwt)}`
        : null;
    if (!name)
      return send(
        res,
        200,
        await Promise.all(
          input.paths.map(async (p) => {
            const u = await one(p);
            return { path: p, signedURL: u, error: u ? null : "Either the object does not exist or you do not have access to it" };
          }),
        ),
      );
    const u = await one(name);
    return u ? send(res, 200, { signedURL: u }) : err(404, "Object not found");
  }
  if (req.method === "POST" || req.method === "PUT") {
    let data = await body(req),
      mime = req.headers["content-type"] ?? "";
    if (mime.startsWith("multipart/")) {
      const form = await new Response(data, { headers: { "content-type": mime } }).formData();
      const f = [...form.values()].find((v) => typeof v !== "string");
      data = Buffer.from(await f.arrayBuffer());
      mime = f.type;
    }
    mime = mime.split(";")[0];
    const b = (await pool.query("select * from storage.buckets where id=$1", [bucket])).rows[0];
    if (!b) return err(404, "Bucket not found");
    if (data.length > Number(b.file_size_limit)) return err(413, "The object exceeded the maximum allowed size");
    if (!b.allowed_mime_types.includes(mime)) return err(415, `mime type ${mime} is not supported`);
    try {
      await as(claims, (c) =>
        c.query("insert into storage.objects(bucket_id,name,owner_id,metadata) values ($1,$2,$3,$4)", [bucket, name, claims.sub, { mimetype: mime, size: data.length }]),
      );
    } catch (e) {
      return err(e.code === "23505" ? 409 : 403, e.code === "23505" ? "Duplicate" : "new row violates row-level security policy");
    }
    await writeFile(diskPath(bucket, name), data);
    return send(res, 200, { Key: `${bucket}/${name}`, Id: randomUUID() });
  }
  if (req.method === "DELETE") {
    const names = name ? [name] : JSON.parse((await body(req)).toString()).prefixes;
    const gone = await as(claims, async (c) => (await c.query("delete from storage.objects where bucket_id=$1 and name=any($2) returning name", [bucket, names])).rows);
    await Promise.all(gone.map((g) => rm(diskPath(bucket, g.name), { force: true })));
    return send(res, 200, gone);
  }
  const row = await visible(name);
  return row ? send(res, 200, await readFile(diskPath(bucket, name)), { "content-type": row.metadata.mimetype }) : err(404, "Object not found");
}

function proxy(req, res, port, path) {
  const headers = { ...req.headers, host: `127.0.0.1:${port}` };
  if (!headers.authorization && headers.apikey) headers.authorization = `Bearer ${headers.apikey}`;
  const up = http.request({ host: "127.0.0.1", port, path, method: req.method, headers }, (r) => {
    const h = { ...r.headers, ...cors };
    res.writeHead(r.statusCode, h);
    r.pipe(res);
  });
  up.on("error", () => {
    if (!res.headersSent) send(res, 502, { message: "Upstream is not running" });
  });
  req.pipe(up);
}
const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, "http://x"),
      p = u.pathname;
    if (req.method === "OPTIONS") return send(res, 200, {});
    if (p === "/health") return send(res, 200, { ok: true });
    if (p === "/mail") return send(res, 200, mails.slice(-50));
    if (p.startsWith("/auth/v1")) return proxy(req, res, ports.auth, p.slice(8) + u.search);
    if (p.startsWith("/rest/v1")) return proxy(req, res, ports.rest, p.slice(8) + u.search);
    if (p.startsWith("/functions/v1")) return proxy(req, res, ports.functions, p.slice(13) + u.search);
    if (p.startsWith("/storage/v1")) return await storage(req, res, p.slice(11), u.searchParams);
    send(res, 404, { message: "Not found" });
  } catch (e) {
    console.error(e.message);
    if (!res.headersSent) send(res, 500, { message: "Local gateway error" });
  }
});

// ---------- realtime: the subset of the Phoenix protocol supabase-js uses ----------
const wss = new WebSocketServer({ server, path: "/realtime/v1/websocket" });
const sockets = new Set();
wss.on("connection", (ws, req) => {
  const st = { ws, array: new URL(req.url, "http://x").searchParams.get("vsn")?.startsWith("2"), topics: new Map() };
  sockets.add(st);
  ws.on("close", () => sockets.delete(st));
  ws.on("message", async (raw, binary) => {
    if (binary) return;
    let m = JSON.parse(raw);
    if (Array.isArray(m)) m = { join_ref: m[0], ref: m[1], topic: m[2], event: m[3], payload: m[4] };
    const reply = (status, response = {}) => push(st, m.topic, "phx_reply", { status, response }, m.ref, m.join_ref);
    if (m.event === "heartbeat") return reply("ok");
    if (m.event === "phx_join") {
      const claims = verify(m.payload.access_token) ?? { role: "anon" },
        cfg = m.payload.config ?? {},
        name = m.topic.replace(/^realtime:/, "");
      if (
        cfg.private &&
        !(await as(claims, (c) => c.query("select app.can_join_topic($1) ok", [name]))
          .then((r) => r.rows[0].ok)
          .catch(() => false))
      )
        return reply("error", { reason: "Unauthorized" });
      const changes = (cfg.postgres_changes ?? []).map((c, i) => ({ ...c, id: i + 1 }));
      st.topics.set(m.topic, { claims, changes, join: m.join_ref, self: cfg.broadcast?.self });
      reply("ok", { postgres_changes: changes });
      return push(st, m.topic, "system", { status: "ok", extension: "postgres_changes", message: "Subscribed to PostgreSQL", channel: name });
    }
    const t = st.topics.get(m.topic);
    if (m.event === "access_token" && t) {
      t.claims = verify(m.payload.access_token) ?? { role: "anon" };
      return;
    }
    if (m.event === "phx_leave") {
      st.topics.delete(m.topic);
      return reply("ok");
    }
    if (m.event === "broadcast" && t) {
      for (const o of sockets) if (o.topics.has(m.topic) && (o !== st || t.self)) push(o, m.topic, "broadcast", m.payload);
      return reply("ok");
    }
  });
});
const push = (st, topic, event, payload, ref = null, join = st.topics.get(topic)?.join ?? null) =>
  st.ws.readyState === 1 && st.ws.send(JSON.stringify(st.array ? [join, ref, topic, event, payload] : { topic, event, payload, ref, join_ref: join }));
const ident = (n) => `"${n.replace(/"/g, '""')}"`;
async function change(raw) {
  const { table, type, key } = JSON.parse(raw),
    cols = Object.keys(key);
  for (const st of sockets)
    for (const [topic, t] of st.topics) {
      const hits = t.changes.filter((c) => c.table === table && (c.event === "*" || c.event === type));
      if (!hits.length) continue;
      const row =
        type === "DELETE"
          ? null
          : await as(t.claims, (c) =>
              c.query(
                `select to_jsonb(x) r from public.${ident(table)} x where ${cols.map((k, i) => `x.${ident(k)}::text = $${i + 1}`).join(" and ")}`,
                cols.map((k) => String(key[k])),
              ),
            )
              .then((r) => r.rows[0]?.r)
              .catch(() => null);
      if (type !== "DELETE" && !row) continue; // the subscriber is not allowed to see this row
      const ids = hits
        .filter((c) => {
          const f = c.filter?.match(/^(\w+)=eq\.(.+)$/);
          return !f || !row || String(row[f[1]]) === f[2];
        })
        .map((c) => c.id);
      if (ids.length)
        push(st, topic, "postgres_changes", {
          ids,
          data: {
            schema: "public",
            table,
            type,
            commit_timestamp: new Date().toISOString(),
            columns: Object.keys(row ?? key).map((name) => ({ name, type: "text" })),
            record: row ?? {},
            old_record: type === "INSERT" ? {} : key,
            errors: null,
          },
        });
    }
}
async function listen() {
  const c = new pg.Client(pgConfig());
  c.on("error", () => setTimeout(listen, 500));
  c.on("notification", (n) => change(n.payload).catch((e) => console.error(e.message)));
  await c.connect();
  await c.query("listen parentos_changes");
}
await listen();

// ---------- inbox: accepts mail and never delivers it ----------
net
  .createServer((sock) => {
    let data = "",
      inData = false;
    sock.write("220 local\r\n");
    sock.on("error", () => {});
    sock.on("data", (d) => {
      data += d;
      for (;;) {
        if (inData) {
          const e = data.indexOf("\r\n.\r\n");
          if (e < 0) return;
          const raw = data.slice(0, e).replace(/=\r\n/g, "").replace(/=3D/g, "=");
          mails.push({ at: new Date().toISOString(), to: raw.match(/^To: (.*)$/m)?.[1], subject: raw.match(/^Subject: (.*)$/m)?.[1], body: raw });
          data = data.slice(e + 5);
          inData = false;
          sock.write("250 ok\r\n");
          continue;
        }
        const i = data.indexOf("\r\n");
        if (i < 0) return;
        const line = data.slice(0, i).toUpperCase();
        data = data.slice(i + 2);
        if (line.startsWith("DATA")) {
          inData = true;
          sock.write("354 go\r\n");
        } else if (line.startsWith("QUIT")) {
          sock.end("221 bye\r\n");
          return;
        } else sock.write("250 ok\r\n");
      }
    });
  })
  .listen(ports.smtp, "127.0.0.1");
server.listen(ports.gateway, "127.0.0.1", () => console.log(`gateway on ${ports.gateway}`));
