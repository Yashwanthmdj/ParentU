import { Platform } from "react-native";
import Purchases from "react-native-purchases";
export interface Offer {
  period: "month" | "year";
  price?: string;
  buy(): Promise<void>;
}
const key = Platform.OS === "ios" ? process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY : process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY;
export const purchasesReady = !!key;
let who: string | null = null;
/** The store account is keyed to the family, so the webhook upgrades the family rather than one phone. */
async function connect(family: string) {
  if (!key) throw new Error("payments_unavailable");
  if (!who) Purchases.configure({ apiKey: key, appUserID: family });
  else if (who !== family) await Purchases.logIn(family);
  who = family;
}
export async function offers(family: string): Promise<Offer[]> {
  await connect(family);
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
  await connect(family);
  await Purchases.restorePurchases();
};
