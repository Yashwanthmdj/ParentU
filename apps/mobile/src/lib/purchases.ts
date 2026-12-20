import { invoke } from "@parentos/api-client";
import { db } from "./core";
export interface Offer {
  period: "month" | "year";
  price?: string;
  buy(): Promise<void>;
}
export const purchasesReady = true;
/** Web pays on the provider's own page. The plan changes only when the provider's signed webhook arrives. */
export const offers = async (family: string): Promise<Offer[]> =>
  (["month", "year"] as const).map((period) => ({
    period,
    buy: async () => {
      const { url } = await invoke<{ url: string }>(db, "checkout", { family_id: family, period });
      window.location.assign(url);
    },
  }));
export const restore = async (_family: string) => {};
