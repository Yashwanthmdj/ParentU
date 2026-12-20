import { isRunningInExpoGo } from "expo";
import { Platform } from "react-native";
/** Store purchases need a real build, so the library loads only when someone is about to buy. */
const store = async () => (await import("react-native-purchases")).default;
export interface Offer {
  period: "month" | "year";
  price?: string;
  buy(): Promise<void>;
}
const key = Platform.OS === "ios" ? process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY : process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY;
export const purchasesReady = !!key && !isRunningInExpoGo();
let who: string | null = null;
/** The store account is keyed to the family, so the webhook upgrades the family rather than one phone. */
async function connect(family: string) {
  if (!key || !purchasesReady) throw new Error("payments_unavailable");
  const Purchases = await store();
  if (!who) Purchases.configure({ apiKey: key, appUserID: family });
  else if (who !== family) await Purchases.logIn(family);
  who = family;
  return Purchases;
}
export async function offers(family: string): Promise<Offer[]> {
  const Purchases = await connect(family);
  const o = (await Purchases.getOfferings()).current;
  return (
    [
      ["month", o?.monthly],
      ["year", o?.annual],
    ] as const
  ).flatMap(([period, p]) =>
    p
      ? [
          {
            period,
            price: p.product.priceString,
            buy: async () => {
              try {
                await Purchases.purchasePackage(p);
              } catch (e) {
                if (!(e as { userCancelled?: boolean }).userCancelled) throw e;
              }
            },
          },
        ]
      : [],
  );
}
export const restore = async (family: string) => {
  const Purchases = await connect(family);
  await Purchases.restorePurchases();
};
