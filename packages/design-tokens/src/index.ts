// Brand tokens from the brief. Where a brief colour failed WCAG AA as text, the `*Text` variant is the adjusted one.
export const palette = {
  light: {
    brand: "#315C53",
    brandPressed: "#264A42",
    onBrand: "#FFFFFF",
    accent: "#D8EDE4",
    onAccent: "#1F453C",
    warm: "#F5C78E",
    warmSoft: "#FDF1E0",
    onWarm: "#4A2E08",
    bg: "#F7F8F6",
    card: "#FFFFFF",
    sunken: "#EEF1ED",
    line: "#DDE3DE",
    control: "#7F8D86",
    text: "#15231F",
    muted: "#57655F",
    success: "#1B7346",
    successSoft: "#DDF1E5",
    warning: "#8F5510",
    warningSoft: "#FBEBD3",
    danger: "#B92B37",
    dangerSoft: "#FBE3E4",
    overlay: "rgba(15,28,24,0.48)",
  },
  dark: {
    brand: "#8CC9B8",
    brandPressed: "#A6D8CA",
    onBrand: "#0D201B",
    accent: "#24433B",
    onAccent: "#CDEBE0",
    warm: "#E9B877",
    warmSoft: "#3A2C18",
    onWarm: "#FBE6C8",
    bg: "#0F1714",
    card: "#18221E",
    sunken: "#0A110F",
    line: "#2B3833",
    control: "#75857D",
    text: "#EDF3F0",
    muted: "#A3B2AB",
    success: "#74CF9C",
    successSoft: "#17372A",
    warning: "#EBB565",
    warningSoft: "#3A2B12",
    danger: "#FF9299",
    dangerSoft: "#45191E",
    overlay: "rgba(0,0,0,0.62)",
  },
} as const;
export type Theme = { [K in keyof (typeof palette)["light"]]: string };
export const space = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 } as const;
export const radius = { sm: 10, md: 14, lg: 20, pill: 999 } as const;
export const type = { caption: 13, body: 16, title: 18, heading: 22, display: 30 } as const;
export const touch = 48;
/** People are recognised by colour plus initials, so nobody has to upload a photo of a child. */
export const avatars = {
  sage: ["#CFE5DB", "#1F453C"],
  apricot: ["#FADDB9", "#5A3608"],
  sky: ["#CFE2F3", "#173F61"],
  plum: ["#E7D7EC", "#4F2A5C"],
  clay: ["#F3D3C8", "#66280F"],
  moss: ["#DDE6BE", "#3C4812"],
} as const satisfies Record<string, readonly [string, string]>;
export type AvatarColor = keyof typeof avatars;
export const avatar = (c: string | null | undefined) => avatars[(c ?? "sage") as AvatarColor] ?? avatars.sage;
/** Muted series colours for charts, distinguishable without relying on red versus green. */
export const series = { light: ["#315C53", "#C77F2B", "#4A7FA8", "#8A5A99", "#B4553A"], dark: ["#8CC9B8", "#E9B877", "#8DBDE0", "#C9A0D6", "#EE9C82"] } as const;

const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
};
export const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m) as [number, number];
  return (x + 0.05) / (y + 0.05);
};
const kebab = (s: string) => s.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
export const cssVariables = (t: Theme) =>
  Object.entries(t)
    .map(([k, v]) => `--${kebab(k)}:${v}`)
    .join(";");
