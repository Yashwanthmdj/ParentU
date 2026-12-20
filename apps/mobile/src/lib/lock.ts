import * as Crypto from "expo-crypto";
import { secure } from "./store";
const digest = async (salt: string, pin: string) => {
  let h = `${salt}:${pin}`;
  for (let i = 0; i < 200; i++) h = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, h + salt);
  return h;
};
/** Five wrong PINs pause entry for 30 seconds, then longer. */
export async function sameLock(pin: string): Promise<boolean> {
  const saved = await secure.get("pin");
  if (!saved) return true;
  const [n, at] = ((await secure.get("pin.tries")) ?? "0:0").split(":").map(Number) as [number, number];
  if (n >= 5 && Date.now() - at < 30_000 * 2 ** (n - 5)) return false;
  const [salt, hash] = saved.split(":") as [string, string],
    ok = (await digest(salt, pin)) === hash;
  if (ok) await secure.remove("pin.tries");
  else await secure.set("pin.tries", `${n + 1}:${Date.now()}`);
  return ok;
}
export async function setLock(pin: string | null) {
  if (!pin) return secure.remove("pin");
  const salt = Crypto.randomUUID();
  await secure.set("pin", `${salt}:${await digest(salt, pin)}`);
}
export const hasLock = async () => !!(await secure.get("pin"));
