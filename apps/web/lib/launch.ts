/**
 * Before launch only the public pages are open: NEXT_PUBLIC_LAUNCH=waitlist hides sign-in and the family dashboard.
 * Leave it unset to open everything.
 */
export const webOpen = process.env.NEXT_PUBLIC_LAUNCH !== "waitlist";
/** Store pages, once the apps are released. Until then the buttons say "very soon". */
export const stores = { android: process.env.NEXT_PUBLIC_PLAY_STORE_URL ?? null, ios: process.env.NEXT_PUBLIC_APP_STORE_URL ?? null };
