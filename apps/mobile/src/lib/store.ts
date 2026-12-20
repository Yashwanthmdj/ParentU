// Web: kept for this tab only, so nothing private stays behind on a shared computer.
export async function readStore<T>(key: string): Promise<T | null> {
  try {
    const v = sessionStorage.getItem(`pos:${key}`);
    return v ? (JSON.parse(v) as T) : null;
  } catch {
    return null;
  }
}
export async function writeStore(key: string, value: unknown): Promise<void> {
  try {
    sessionStorage.setItem(`pos:${key}`, JSON.stringify(value));
  } catch {
    /* storage full or blocked: the app still works online */
  }
}
export async function clearStore(): Promise<void> {
  for (const k of Object.keys(sessionStorage)) if (k.startsWith("pos:")) sessionStorage.removeItem(k);
}
export const authStorage = undefined;
export const secure = { get: async (_k: string): Promise<string | null> => null, set: async (_k: string, _v: string) => {}, remove: async (_k: string) => {} };
