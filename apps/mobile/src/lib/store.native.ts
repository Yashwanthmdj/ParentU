// Phones: an SQLCipher-encrypted database whose random key lives in the Keychain or Keystore.
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import * as SQLite from "expo-sqlite";
const opts = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
let opening: Promise<SQLite.SQLiteDatabase> | null = null;
async function open() {
  let key = await SecureStore.getItemAsync("cache_key", opts);
  if (!key) {
    key = hex(Crypto.getRandomBytes(32));
    await SecureStore.setItemAsync("cache_key", key, opts);
  }
  const db = await SQLite.openDatabaseAsync("cache.db");
  await db.execAsync(`pragma key = "x'${key}'"`);
  // Expo Go's database has no encryption and ignores the key without saying so. Keep no offline copy rather than a readable one.
  if (!(await db.getFirstAsync("pragma cipher_version"))) {
    await db.closeAsync();
    throw new Error("no_encryption");
  }
  await db.execAsync("create table if not exists kv (k text primary key, v text not null)");
  return db;
}
const db = () =>
  (opening ??= open().catch((e: Error) => {
    if (e.message !== "no_encryption") opening = null; // trying again can't add encryption
    throw e;
  }));
export async function readStore<T>(key: string): Promise<T | null> {
  try {
    const r = await (await db()).getFirstAsync<{ v: string }>("select v from kv where k = ?", key);
    return r ? (JSON.parse(r.v) as T) : null;
  } catch {
    return null;
  }
}
export async function writeStore(key: string, value: unknown): Promise<void> {
  try {
    await (await db()).runAsync("insert into kv(k, v) values (?, ?) on conflict(k) do update set v = excluded.v", key, JSON.stringify(value));
  } catch {
    /* offline copy is best effort */
  }
}
export async function clearStore(): Promise<void> {
  try {
    await (await db()).runAsync("delete from kv");
  } catch {
    /* nothing cached */
  }
}
export const secure = {
  get: (k: string) => SecureStore.getItemAsync(k, opts),
  set: (k: string, v: string) => SecureStore.setItemAsync(k, v, opts),
  remove: (k: string) => SecureStore.deleteItemAsync(k, opts),
};
/** Sessions exceed SecureStore's per-item size on some devices, so they are stored in pieces. */
export const authStorage = {
  async getItem(k: string) {
    const n = Number(await secure.get(`${k}.n`));
    if (!n) return null;
    const p = await Promise.all(Array.from({ length: n }, (_, i) => secure.get(`${k}.${i}`)));
    return p.some((x) => x === null) ? null : p.join("");
  },
  async setItem(k: string, v: string) {
    const p = v.match(/[\s\S]{1,1800}/g) ?? [];
    await Promise.all(p.map((x, i) => secure.set(`${k}.${i}`, x)));
    await secure.set(`${k}.n`, String(p.length));
  },
  async removeItem(k: string) {
    const n = Number(await secure.get(`${k}.n`));
    await secure.remove(`${k}.n`);
    await Promise.all(Array.from({ length: n || 0 }, (_, i) => secure.remove(`${k}.${i}`)));
  },
};
