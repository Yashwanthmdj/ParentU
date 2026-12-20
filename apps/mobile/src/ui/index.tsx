import { avatar, palette, radius, space, touch, type, type Theme } from "@parentos/design-tokens";
import { clockLabel, errorKey, todayIn } from "@parentos/core";
import { useRouter } from "expo-router";
import { ArrowLeft, Check, ChevronLeft, ChevronRight, CircleAlert, WifiOff, X, type LucideIcon } from "lucide-react-native";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text as RNText,
  TextInput,
  useColorScheme,
  useWindowDimensions,
  View,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { act, useApp, useOutbox, useProfile, useT } from "@/lib/core";
import { tap } from "@/lib/device";

export { radius, space, touch };
const ThemeCtx = createContext<{ c: Theme; dark: boolean }>({ c: palette.light, dark: false });
export const useTheme = () => useContext(ThemeCtx);
export function ThemeProvider({ children }: { children: ReactNode }) {
  const sys = useColorScheme(),
    pref = useProfile().data?.theme ?? "system",
    dark = pref === "system" ? sys === "dark" : pref === "dark";
  return <ThemeCtx.Provider value={{ c: dark ? palette.dark : palette.light, dark }}>{children}</ThemeCtx.Provider>;
}

type Tone = "text" | "muted" | "brand" | "danger" | "success" | "warning" | "onBrand" | "onAccent" | "onWarm";
export function Txt({ v = "body", tone = "text", bold, style, ...p }: TextProps & { v?: "caption" | "body" | "title" | "heading" | "display"; tone?: Tone; bold?: boolean }) {
  const { c } = useTheme(),
    size = type[v];
  const base: TextStyle = {
    color: c[tone],
    fontSize: size,
    lineHeight: Math.round(size * (size > 20 ? 1.3 : 1.5)),
    fontWeight: v === "display" || v === "heading" ? "700" : bold || v === "title" ? "600" : "400",
    letterSpacing: size > 20 ? -0.4 : 0,
  };
  return <RNText accessibilityRole={v === "display" || v === "heading" ? "header" : undefined} maxFontSizeMultiplier={1.8} {...p} style={[base, style]} />;
}
export const Gap = ({ s = "md" }: { s?: keyof typeof space }) => <View style={{ height: space[s] }} />;
export const Line = () => {
  const { c } = useTheme();
  return <View style={{ height: 1, backgroundColor: c.line }} />;
};

export function Button({
  label,
  onPress,
  kind = "primary",
  icon: Icon,
  busy,
  disabled,
  small,
  style,
}: {
  label: string;
  onPress: () => unknown;
  kind?: "primary" | "soft" | "plain" | "danger";
  icon?: LucideIcon;
  busy?: boolean;
  disabled?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme(),
    [working, setWorking] = useState(false),
    off = disabled || busy || working;
  const bg = { primary: c.brand, soft: c.accent, plain: "transparent", danger: c.dangerSoft }[kind],
    fg = ({ primary: "onBrand", soft: "onAccent", plain: "brand", danger: "danger" } as const)[kind];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!off, busy: !!(busy || working) }}
      disabled={!!off}
      onPress={async () => {
        tap();
        const r = onPress();
        if (r instanceof Promise) {
          setWorking(true);
          try {
            await r;
          } finally {
            setWorking(false);
          }
        }
      }}
      style={({ pressed }) => [
        {
          minHeight: small ? 44 : 52,
          paddingVertical: 8,
          paddingHorizontal: small ? 14 : 20,
          borderRadius: radius.md,
          backgroundColor: kind === "primary" && pressed ? c.brandPressed : bg,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
        },
        style,
      ]}
    >
      {busy || working ? <ActivityIndicator color={c[fg]} /> : Icon ? <Icon size={20} color={c[fg]} /> : null}
      <Txt tone={fg} bold style={{ flexShrink: 1, textAlign: "center" }}>
        {label}
      </Txt>
    </Pressable>
  );
}
export function IconButton({
  icon: Icon,
  label,
  onPress,
  tone = "text",
  badge,
  filled,
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  tone?: Tone;
  badge?: number;
  filled?: boolean;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={badge ? `${label}, ${badge}` : label}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => ({
        width: touch,
        height: touch,
        borderRadius: radius.pill,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: filled ? c.accent : pressed ? c.sunken : "transparent",
      })}
    >
      <Icon size={22} color={c[tone]} />
      {badge ? (
        <View
          style={{
            position: "absolute",
            top: 6,
            right: 4,
            minWidth: 18,
            height: 18,
            borderRadius: 9,
            paddingHorizontal: 4,
            backgroundColor: c.danger,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <RNText style={{ color: c.card, fontSize: 11, fontWeight: "700" }}>{badge > 99 ? "99+" : badge}</RNText>
        </View>
      ) : null}
    </Pressable>
  );
}
export function Avatar({ name, color, size = 44, ring }: { name: string; color?: string | null; size?: number; ring?: boolean }) {
  const [bg, fg] = avatar(color),
    { c } = useTheme(),
    initials = name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => [...w][0])
      .join("")
      .toUpperCase();
  return (
    <View
      accessible={false}
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size,
        height: size,
        borderRadius: size / 2.6,
        backgroundColor: bg,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: ring ? 2 : 0,
        borderColor: c.brand,
      }}
    >
      <RNText allowFontScaling={false} style={{ color: fg, fontWeight: "700", fontSize: size * 0.38 }}>
        {initials}
      </RNText>
    </View>
  );
}
export function Card({ children, style, tone }: { children: ReactNode; style?: StyleProp<ViewStyle>; tone?: "warm" | "danger" | "accent" }) {
  const { c } = useTheme();
  return (
    <View
      style={[
        {
          backgroundColor: tone === "warm" ? c.warmSoft : tone === "danger" ? c.dangerSoft : tone === "accent" ? c.accent : c.card,
          borderRadius: radius.lg,
          padding: space.md,
          borderWidth: tone ? 0 : 1,
          borderColor: c.line,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
export function Section({ title, action, children }: { title: string; action?: { label: string; onPress: () => void }; children: ReactNode }) {
  return (
    <View style={{ gap: space.sm }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 32 }}>
        <Txt v="title" accessibilityRole="header" style={{ flexShrink: 1 }}>
          {title}
        </Txt>
        {action ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`${action.label}, ${title}`} hitSlop={12} onPress={action.onPress}>
            <Txt tone="brand" bold>
              {action.label}
            </Txt>
          </Pressable>
        ) : null}
      </View>
      {children}
    </View>
  );
}
export function Item({
  title,
  detail,
  left,
  right,
  onPress,
  tone,
  last,
  strike,
}: {
  title: string;
  detail?: string | null;
  left?: ReactNode;
  right?: ReactNode;
  onPress?: () => void;
  tone?: Tone;
  last?: boolean;
  strike?: boolean;
}) {
  // Beside a long button the words keep a readable width, and the button moves to the next line.
  const fill: ViewStyle = right ? { flexGrow: 1, flexShrink: 1, flexBasis: 130 } : { flex: 1 };
  const { c } = useTheme(),
    words = (
      <>
        {left}
        <View style={{ ...fill, gap: 1 }}>
          <Txt bold style={strike ? { textDecorationLine: "line-through", opacity: 0.6 } : undefined}>
            {title}
          </Txt>
          {detail ? (
            <Txt v="caption" tone={tone ?? "muted"}>
              {detail}
            </Txt>
          ) : null}
        </View>
      </>
    );
  const row: ViewStyle = { flexDirection: "row", alignItems: "center", gap: 12 },
    st: ViewStyle = { ...row, flexWrap: right ? "wrap" : "nowrap", rowGap: 4, minHeight: 56, paddingVertical: 10, borderBottomWidth: last ? 0 : 1, borderColor: c.line };
  // Controls on the right sit beside the pressable row, never inside it, so screen readers can reach both.
  return onPress ? (
    <View style={[st, { paddingVertical: 0 }]}>
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [row, { ...fill, ...(right && left ? { flexBasis: 190 } : null), minHeight: 56, paddingVertical: 10, opacity: pressed ? 0.6 : 1 }]}
      >
        {words}
        {right ? null : <ChevronRight size={20} color={c.muted} />}
      </Pressable>
      {right ? <View style={{ marginLeft: "auto" }}>{right}</View> : null}
    </View>
  ) : (
    <View style={st}>
      {words}
      {right ? <View style={{ marginLeft: "auto" }}>{right}</View> : null}
    </View>
  );
}
export const List = <V,>({ data, render, empty }: { data: V[]; render: (v: V, last: boolean) => ReactNode; empty?: string }) => {
  const t = useT();
  return (
    <Card style={{ paddingVertical: data.length ? 4 : space.md }}>
      {data.length ? data.map((v, i) => render(v, i === data.length - 1)) : <Txt tone="muted">{empty ?? t("state.empty")}</Txt>}
    </Card>
  );
};
export function Tag({ label, tone = "accent" }: { label: string; tone?: "accent" | "warm" | "danger" | "success" | "plain" }) {
  const { c } = useTheme(),
    m = {
      accent: [c.accent, "onAccent"],
      warm: [c.warningSoft, "warning"],
      danger: [c.dangerSoft, "danger"],
      success: [c.successSoft, "success"],
      plain: [c.sunken, "muted"],
    } as const;
  return (
    <View style={{ backgroundColor: m[tone][0], borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3, alignSelf: "flex-start" }}>
      <Txt v="caption" bold tone={m[tone][1]}>
        {label}
      </Txt>
    </View>
  );
}
export function Chips<V extends string>({ options, value, onChange, label }: { options: { id: V; label: string }[]; value: V; onChange: (v: V) => void; label: string }) {
  const { c } = useTheme(),
    bar = useRef<{ scrollTo(o: { x: number; animated: boolean }): void } | null>(null),
    at = useRef<Record<string, number>>({}),
    show = () => {
      const x = at.current[value];
      if (x !== undefined) bar.current?.scrollTo({ x: x < 160 ? 0 : x - 48, animated: false });
    };
  useEffect(show, [value]); // keeps the chosen chip in view
  return (
    <ScrollView
      ref={(r) => {
        bar.current = r as typeof bar.current;
      }}
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="tablist"
      accessibilityLabel={label}
      contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
      style={{ flexGrow: 0 }}
    >
      {options.map((o) => {
        const on = o.id === value;
        return (
          <Pressable
            key={o.id}
            onLayout={(e) => {
              at.current[o.id] = e.nativeEvent.layout.x;
              if (on) show();
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            aria-selected={on}
            onPress={() => {
              tap();
              onChange(o.id);
            }}
            style={{
              minHeight: 44,
              justifyContent: "center",
              paddingHorizontal: 16,
              borderRadius: radius.pill,
              backgroundColor: on ? c.brand : c.card,
              borderWidth: 1,
              borderColor: on ? c.brand : c.line,
            }}
          >
            <Txt bold={on} tone={on ? "onBrand" : "text"}>
              {o.label}
            </Txt>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
export function Tick({ on, label, onPress, round }: { on: boolean; label: string; onPress?: () => void; round?: boolean }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      aria-checked={on}
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      disabled={!onPress}
      onPress={() => {
        tap();
        onPress?.();
      }}
      hitSlop={10}
      style={{
        width: 28,
        height: 28,
        borderRadius: round ? 14 : 9,
        borderWidth: 2,
        borderColor: on ? c.brand : c.control,
        backgroundColor: on ? c.brand : "transparent",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {on ? <Check size={18} strokeWidth={3} color={c.onBrand} /> : null}
    </Pressable>
  );
}
export function Switcher({ on, label, body, onChange }: { on: boolean; label: string; body?: string; onChange: (v: boolean) => unknown }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      aria-checked={on}
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      onPress={() => {
        tap();
        void onChange(!on);
      }}
      style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingVertical: 8 }}
    >
      <View style={{ flex: 1 }}>
        <Txt bold>{label}</Txt>
        {body ? (
          <Txt v="caption" tone="muted">
            {body}
          </Txt>
        ) : null}
      </View>
      <View style={{ width: 50, height: 30, borderRadius: 15, padding: 3, backgroundColor: on ? c.brand : c.control, alignItems: on ? "flex-end" : "flex-start" }}>
        <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: c.card }} />
      </View>
    </Pressable>
  );
}

export function Skeleton({ h = 84, n = 3 }: { h?: number; n?: number }) {
  const { c } = useTheme(),
    t = useT(),
    o = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    const a = Animated.loop(
      Animated.sequence([1, 0.5].map((toValue) => Animated.timing(o, { toValue, duration: 800, easing: Easing.inOut(Easing.ease), useNativeDriver: Platform.OS !== "web" }))),
    );
    a.start();
    return () => a.stop();
  }, [o]);
  return (
    <View accessibilityLabel={t("state.loading")} accessibilityRole="progressbar" style={{ gap: 12 }}>
      {Array.from({ length: n }, (_, i) => (
        <Animated.View key={i} style={{ height: h, borderRadius: radius.lg, backgroundColor: c.line, opacity: o }} />
      ))}
    </View>
  );
}
export function Problem({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useT(),
    { c } = useTheme();
  return (
    <Card style={{ gap: 12, alignItems: "flex-start" }}>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <CircleAlert size={22} color={c.danger} />
        <Txt style={{ flexShrink: 1 }}>{t(errorKey(error))}</Txt>
      </View>
      <Button small kind="soft" label={t("act.retry")} onPress={retry} />
    </Card>
  );
}
export function Empty({ icon: Icon, text, action }: { icon: LucideIcon; text: string; action?: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ alignItems: "center", paddingVertical: space.xl, gap: 16 }}>
      <View style={{ width: 72, height: 72, borderRadius: 26, backgroundColor: c.accent, alignItems: "center", justifyContent: "center" }}>
        <Icon size={32} color={c.onAccent} />
      </View>
      <Txt tone="muted" style={{ textAlign: "center", maxWidth: 320 }}>
        {text}
      </Txt>
      {action}
    </View>
  );
}
interface Loadable<V> {
  data: V | undefined;
  error: unknown;
  refetch: () => unknown;
}
/** Loading, error and data in one place. Saved data stays visible when a refresh fails. */
export function Load<V>({ q, children, h, n }: { q: Loadable<V>; children: (v: V) => ReactNode; h?: number; n?: number }) {
  return q.data !== undefined ? <>{children(q.data)}</> : q.error ? <Problem error={q.error} retry={() => void q.refetch()} /> : <Skeleton h={h} n={n} />;
}

export function Screen({
  title,
  back = true,
  right,
  children,
  onRefresh,
  footer,
  wide,
  top,
}: {
  title?: string;
  back?: boolean;
  right?: ReactNode;
  children: ReactNode;
  onRefresh?: () => Promise<unknown>;
  footer?: ReactNode;
  wide?: boolean;
  top?: ReactNode;
}) {
  const { c } = useTheme(),
    i = useSafeAreaInsets(),
    r = useRouter(),
    t = useT(),
    online = useApp((s) => s.online),
    queued = useOutbox((s) => s.items.length),
    [busy, setBusy] = useState(false),
    w = useWindowDimensions().width,
    max = wide ? 1040 : 680;
  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ paddingTop: i.top }}>
        {!online || queued ? (
          <View
            accessibilityLiveRegion="polite"
            style={{ flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center", backgroundColor: c.warningSoft, paddingVertical: 8, paddingHorizontal: 16 }}
          >
            <WifiOff size={16} color={c.warning} />
            <Txt v="caption" tone="warning" style={{ flexShrink: 1 }}>
              {!online ? t("state.offline") : t("state.queued", { count: queued })}
            </Txt>
          </View>
        ) : null}
        {title || back || right ? (
          <View style={{ flexDirection: "row", alignItems: "center", minHeight: 56, paddingHorizontal: 8, gap: 4, width: "100%", maxWidth: max, alignSelf: "center" }}>
            {back ? <IconButton icon={ArrowLeft} label={t("act.back")} onPress={() => (r.canGoBack() ? r.back() : r.replace("/"))} /> : <View style={{ width: 8 }} />}
            <Txt v="heading" numberOfLines={1} style={{ flex: 1 }}>
              {title}
            </Txt>
            {right}
          </View>
        ) : null}
        {top}
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: w < 360 ? 12 : 16, paddingBottom: i.bottom + 32, gap: space.lg, width: "100%", maxWidth: max, alignSelf: "center" }}
        refreshControl={
          onRefresh && Platform.OS !== "web" ? (
            <RefreshControl
              tintColor={c.brand}
              refreshing={busy}
              onRefresh={async () => {
                setBusy(true);
                try {
                  await onRefresh();
                } finally {
                  setBusy(false);
                }
              }}
            />
          ) : undefined
        }
      >
        {children}
      </ScrollView>
      {footer ? (
        <View style={{ padding: 16, paddingBottom: i.bottom + 12, borderTopWidth: 1, borderColor: c.line, backgroundColor: c.card }}>
          <View style={{ width: "100%", maxWidth: max, alignSelf: "center" }}>{footer}</View>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}
export function Sheet({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const { c } = useTheme(),
    t = useT(),
    i = useSafeAreaInsets(),
    { height, width } = useWindowDimensions();
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, justifyContent: width > 700 ? "center" : "flex-end" }}>
        <Pressable accessibilityLabel={t("act.close")} accessibilityRole="button" onPress={onClose} style={{ position: "absolute", inset: 0, backgroundColor: c.overlay }} />
        <View
          accessibilityViewIsModal
          role="dialog"
          aria-label={title}
          style={{
            backgroundColor: c.bg,
            borderRadius: radius.lg,
            borderBottomLeftRadius: width > 700 ? radius.lg : 0,
            borderBottomRightRadius: width > 700 ? radius.lg : 0,
            maxHeight: height * 0.9,
            width: "100%",
            maxWidth: 560,
            alignSelf: "center",
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", paddingLeft: 20, paddingRight: 8, paddingTop: 8 }}>
            <Txt v="heading" style={{ flex: 1 }}>
              {title}
            </Txt>
            <IconButton icon={X} label={t("act.close")} onPress={onClose} />
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingTop: 8, paddingBottom: i.bottom + 20, gap: 16 }}>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
export function Confirm({ open, title, body, yes, onYes, onClose }: { open: boolean; title: string; body: string; yes: string; onYes: () => unknown; onClose: () => void }) {
  const t = useT();
  return (
    <Sheet open={open} title={title} onClose={onClose}>
      <Txt>{body}</Txt>
      <Button kind="danger" label={yes} onPress={onYes} />
      <Button kind="plain" label={t("act.cancel")} onPress={onClose} />
    </Sheet>
  );
}

export function MonthGrid({
  value,
  onPick,
  marks,
  tz,
  onMonth,
}: {
  value: string;
  onPick: (d: string) => void;
  onMonth?: (m: string) => void;
  marks?: Map<string, string[]>;
  tz: string;
}) {
  const { c } = useTheme(),
    t = useT(),
    l = useApp((s) => s.locale),
    [m, setM] = useState(value.slice(0, 7)),
    first = new Date(`${m}-01T00:00Z`),
    lead = (first.getUTCDay() + 6) % 7,
    n = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate(),
    today = todayIn(tz);
  const go = (k: number) => {
      const n = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + k, 1)).toISOString().slice(0, 7);
      setM(n);
      onMonth?.(n);
    },
    f = (o: Intl.DateTimeFormatOptions, d: Date) => new Intl.DateTimeFormat(`${l}-IN`, { ...o, timeZone: "UTC" }).format(d);
  return (
    <View>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <IconButton icon={ChevronLeft} label={`${t("act.back")}, ${t("cal.month")}`} onPress={() => go(-1)} />
        <Txt bold>{f({ month: "long", year: "numeric" }, first)}</Txt>
        <IconButton icon={ChevronRight} label={`${t("act.next")}, ${t("cal.month")}`} onPress={() => go(1)} />
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {Array.from({ length: 7 }, (_, i) => (
          <View key={`h${i}`} style={{ width: `${100 / 7}%`, alignItems: "center" }}>
            <Txt v="caption" tone="muted">
              {f({ weekday: "narrow" }, new Date(Date.UTC(2024, 0, 1 + i)))}
            </Txt>
          </View>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <View key={`l${i}`} style={{ width: `${100 / 7}%` }} />
        ))}
        {Array.from({ length: n }, (_, i) => {
          const d = `${m}-${String(i + 1).padStart(2, "0")}`,
            on = d === value,
            k = marks?.get(d) ?? [];
          return (
            <Pressable
              key={d}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={f({ weekday: "long", day: "numeric", month: "long" }, new Date(`${d}T00:00Z`)) + (k.length ? `, ${k.length}` : "")}
              onPress={() => onPick(d)}
              style={{ width: `${100 / 7}%`, height: 46, alignItems: "center", justifyContent: "center" }}
            >
              <View
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 13,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: on ? c.brand : d === today ? c.accent : "transparent",
                }}
              >
                <Txt tone={on ? "onBrand" : d === today ? "onAccent" : "text"} bold={on || d === today} style={{ lineHeight: 20 }}>
                  {i + 1}
                </Txt>
                <View style={{ flexDirection: "row", gap: 2, height: 4 }}>
                  {k.slice(0, 3).map((x, j) => (
                    <View key={j} style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: on ? c.onBrand : x }} />
                  ))}
                </View>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
export function Field({
  label,
  value,
  onChange,
  error,
  kind = "text",
  placeholder,
  options,
  optional,
  tz = "Asia/Kolkata",
  secure,
  autoFocus,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  kind?: FieldKind;
  placeholder?: string;
  options?: { id: string; label: string }[];
  optional?: boolean;
  tz?: string;
  secure?: boolean;
  autoFocus?: boolean;
}) {
  const { c } = useTheme(),
    t = useT(),
    [focus, setFocus] = useState(false),
    [pick, setPick] = useState(false),
    l = useApp((s) => s.locale),
    box = {
      minHeight: 52,
      borderRadius: radius.md,
      borderWidth: focus ? 2 : 1,
      borderColor: error ? c.danger : focus ? c.brand : c.control,
      backgroundColor: c.card,
      paddingHorizontal: 14,
    } as const;
  const shown = kind === "date" && value ? new Intl.DateTimeFormat(`${l}-IN`, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${value}T00:00Z`)) : "–";
  return (
    <View style={{ gap: 6 }}>
      <Txt v="caption" bold>
        {label}
        {optional ? <Txt v="caption" tone="muted">{`  ${t("form.optional")}`}</Txt> : null}
      </Txt>
      {kind === "select" ? (
        <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {options!.map((o) => {
            const on = o.id === value;
            return (
              <Pressable
                key={o.id}
                accessibilityRole="radio"
                aria-checked={on}
                accessibilityState={{ checked: on }}
                accessibilityLabel={o.label}
                onPress={() => {
                  tap();
                  onChange(o.id);
                }}
                style={{
                  minHeight: 44,
                  justifyContent: "center",
                  paddingHorizontal: 14,
                  borderRadius: radius.md,
                  borderWidth: on ? 2 : 1,
                  borderColor: on ? c.brand : c.line,
                  backgroundColor: on ? c.accent : c.card,
                }}
              >
                <Txt bold={on} tone={on ? "onAccent" : "text"}>
                  {o.label}
                </Txt>
              </Pressable>
            );
          })}
        </View>
      ) : kind === "date" ? (
        <>
          <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${shown}`} onPress={() => setPick(!pick)} style={[box, { justifyContent: "center" }]}>
            <Txt tone={value ? "text" : "muted"}>{shown}</Txt>
          </Pressable>
          {pick ? (
            <Card>
              <MonthGrid
                tz={tz}
                value={value || todayIn(tz)}
                onPick={(d) => {
                  onChange(d);
                  setPick(false);
                }}
              />
              {optional && value ? (
                <Button
                  small
                  kind="plain"
                  label={t("act.remove")}
                  onPress={() => {
                    onChange("");
                    setPick(false);
                  }}
                />
              ) : null}
            </Card>
          ) : null}
        </>
      ) : (
        <TextInput
          accessibilityLabel={label}
          aria-invalid={!!error}
          autoFocus={autoFocus}
          value={value}
          placeholder={placeholder}
          placeholderTextColor={c.muted}
          secureTextEntry={secure}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          multiline={kind === "long"}
          autoCapitalize={kind === "email" || secure ? "none" : "sentences"}
          autoComplete={kind === "email" ? "email" : secure ? "password" : undefined}
          keyboardType={
            kind === "money" ? "decimal-pad" : kind === "email" ? "email-address" : kind === "phone" ? "phone-pad" : kind === "time" ? "numbers-and-punctuation" : "default"
          }
          onChangeText={(v) => onChange(kind === "time" && /^\d{3,4}$/.test(v) && !value.endsWith(":") && v.length > value.length ? `${v.slice(0, 2)}:${v.slice(2)}` : v)}
          style={[
            box,
            { color: c.text, fontSize: 16, paddingVertical: 12 },
            kind === "long" && { minHeight: 120, textAlignVertical: "top" },
            Platform.OS === "web" && ({ outlineStyle: "none" } as object),
          ]}
        />
      )}
      {error ? (
        <Txt v="caption" tone="danger" accessibilityRole="alert" accessibilityLiveRegion="polite">
          {t(error)}
        </Txt>
      ) : null}
    </View>
  );
}
export type FieldKind = "text" | "long" | "date" | "time" | "money" | "email" | "phone" | "select";
export interface FormField {
  id: string;
  label: string;
  kind?: FieldKind;
  options?: { id: string; label: string }[];
  optional?: boolean;
  initial?: string;
  placeholder?: string;
  secure?: boolean;
}
/** One form pattern everywhere: labels above, errors beside the field, and the sheet closes only after the save succeeds. */
export function FormSheet({
  open,
  title,
  fields,
  submit,
  onSubmit,
  onClose,
  body,
  tz,
  check,
}: {
  open: boolean;
  title: string;
  fields: FormField[];
  submit?: string;
  onSubmit: (v: Record<string, string>) => Promise<boolean>;
  onClose: () => void;
  body?: ReactNode;
  tz?: string;
  check?: (v: Record<string, string>) => Record<string, string>;
}) {
  const t = useT(),
    init = () => Object.fromEntries(fields.map((f) => [f.id, f.initial ?? ""])),
    [v, setV] = useState(init),
    [err, setErr] = useState<Record<string, string>>({});
  useEffect(() => {
    if (open) {
      setV(init());
      setErr({});
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps -- reset only when the sheet opens
  const go = async () => {
    const e: Record<string, string> = {};
    for (const f of fields) if (!f.optional && !v[f.id]?.trim()) e[f.id] = "form.required";
    Object.assign(e, Object.fromEntries(Object.entries(check?.(v) ?? {}).filter(([k]) => !e[k])));
    setErr(e);
    if (!Object.keys(e).length && (await onSubmit(v))) onClose();
  };
  return (
    <Sheet open={open} title={title} onClose={onClose}>
      {body}
      {fields.map((f) => (
        <Field
          key={f.id}
          {...f}
          tz={tz}
          value={v[f.id] ?? ""}
          error={err[f.id]}
          onChange={(x) => {
            setV((p) => ({ ...p, [f.id]: x }));
            setErr(({ [f.id]: _, ...rest }) => rest);
          }}
        />
      ))}
      <Button label={submit ?? t("act.save")} onPress={go} />
    </Sheet>
  );
}
export function Toast() {
  const x = useApp((s) => s.toast),
    { c } = useTheme(),
    i = useSafeAreaInsets();
  useEffect(() => {
    if (!x) return;
    const h = setTimeout(() => useApp.getState().set({ toast: null }), x.bad ? 6000 : 2800);
    return () => clearTimeout(h);
  }, [x]);
  return x ? (
    <View pointerEvents="none" accessibilityLiveRegion="assertive" role="alert" style={{ position: "absolute", left: 16, right: 16, bottom: i.bottom + 84, alignItems: "center" }}>
      <View
        style={{
          flexDirection: "row",
          gap: 10,
          alignItems: "center",
          backgroundColor: x.bad ? c.dangerSoft : c.text,
          borderRadius: radius.md,
          paddingHorizontal: 18,
          paddingVertical: 12,
          maxWidth: 480,
        }}
      >
        {x.bad ? <CircleAlert size={20} color={c.danger} /> : <Check size={20} color={c.bg} />}
        <RNText style={{ color: x.bad ? c.danger : c.bg, fontSize: 16, fontWeight: "600", flexShrink: 1 }}>{x.text}</RNText>
      </View>
    </View>
  ) : null;
}
/** The day line: one thread through the day, with each child's own colour as the bead. */
export function DayLine({ rows, allDay }: { rows: { key: string; time: string | null; title: string; who?: string; color?: string | null; past?: boolean }[]; allDay: string }) {
  const { c } = useTheme(),
    l = useApp((s) => s.locale);
  return (
    <View>
      {rows.map((s, i) => {
        const [bg, fg] = avatar(s.color);
        return (
          <View key={s.key} style={{ flexDirection: "row", minHeight: 52 }}>
            <Txt v="caption" bold tone="muted" style={{ width: 68, paddingTop: 2, fontVariant: ["tabular-nums"] }}>
              {s.time ? clockLabel(s.time, l) : allDay}
            </Txt>
            <View style={{ width: 26, alignItems: "center" }}>
              {i < rows.length - 1 ? <View style={{ position: "absolute", top: 14, bottom: -6, width: 2, backgroundColor: c.line }} /> : null}
              <View style={{ marginTop: 5, width: 14, height: 14, borderRadius: 7, backgroundColor: s.past ? bg : fg, borderWidth: 3, borderColor: bg }} />
            </View>
            <View style={{ flex: 1, paddingLeft: 8, paddingBottom: 14 }}>
              <Txt bold>{s.title}</Txt>
              {s.who ? (
                <Txt v="caption" tone="muted">
                  {s.who}
                </Txt>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}
export { act };
