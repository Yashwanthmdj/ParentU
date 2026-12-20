// Downloads the official PostgREST and Supabase Auth builds and refuses anything whose SHA-256 differs from the pinned value.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { local } from "./config.mjs";

const gh = "https://github.com";
const builds = {
  "darwin-arm64": {
    postgrest: [`${gh}/PostgREST/postgrest/releases/download/v16.8/postgrest-v16.8-macos-aarch64.tar.xz`, "44d414776e6f3f2ee0082557e7bfbc63fbebe258431a6de6a71d4d010033bcad"],
    auth: [`${gh}/supabase/auth/releases/download/v2.200.0/auth-v2.200.0-darwin-arm64.tar.gz`, "efd84a45ee53120da82cc469773c1cedd19c315dc4d271d57033b15b12b17a83"],
  },
  "linux-x64": {
    postgrest: [`${gh}/PostgREST/postgrest/releases/download/v16.8/postgrest-v16.8-linux-static-x86-64.tar.xz`, "b71a3d14938c9539d04080d14ecfb21bf2ee010feb8f20261abd38eabcaf2fac"],
    auth: [`${gh}/supabase/auth/releases/download/v2.200.0/auth-v2.200.0-amd64.tar.xz`, "99584134a45538a950f880ed53edc2a08164e08b1d5fd8c61afde968c856bb3f"],
  },
};
export async function install() {
  const set = builds[`${process.platform}-${process.arch}`];
  if (!set) throw new Error(`No pinned native build for ${process.platform}-${process.arch}. Use the Supabase CLI with Docker instead.`);
  await Promise.all(
    Object.entries(set).map(async ([name, [href, sha]]) => {
      const dir = join(local, "bin", name);
      if (existsSync(join(dir, ".ok"))) return;
      mkdirSync(dir, { recursive: true });
      console.log(`Downloading ${name}…`);
      const res = await fetch(href);
      if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
      const data = Buffer.from(await res.arrayBuffer());
      const got = createHash("sha256").update(data).digest("hex");
      if (got !== sha) throw new Error(`${name}: checksum mismatch (${got})`);
      const archive = join(dir, href.endsWith("xz") ? "a.tar.xz" : "a.tar.gz");
      writeFileSync(archive, data);
      execFileSync("tar", ["-xf", archive, "-C", dir]);
      writeFileSync(join(dir, ".ok"), sha);
      console.log(`${name}: verified, ${readdirSync(dir).join(" ")}`);
    }),
  );
}
if (import.meta.url === `file://${process.argv[1]}` || process.argv[2] === "--run") await install();
