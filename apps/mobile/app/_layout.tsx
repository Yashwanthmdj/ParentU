import { QueryClientProvider } from "@tanstack/react-query";
import { Stack, usePathname, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as LocalAuthentication from "expo-local-authentication";
import { Lock } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppState, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { boot, queries, Session, useApp, useFamilies, useLive, useProfile, useT } from "@/lib/core";
import { refreshFix } from "@/lib/location";
import { notifications } from "@/lib/notifications";
import { sameLock } from "@/lib/lock";
import { secure } from "@/lib/store";
import { Button, Field, Problem, Screen, Skeleton, ThemeProvider, Toast, Txt, useTheme } from "@/ui";

const open = ["/welcome", "/sign", "/forgot", "/link-device", "/join", "/new-password"];
/** Decides where a person may be: signed out, onboarding, a supervised child, or the full app. */
function Gate({ children }: { children: ReactNode }) {
  const { ready, userId } = useApp(),
    path = usePathname(),
    r = useRouter(),
    p = useProfile(),
    f = useFamilies();
  useLive(userId);
  const child = f.data?.length === 1 && f.data[0]!.me.role === "child",
    isOpen = open.includes(path),
    loading = !ready || (!!userId && (p.data === undefined || f.data === undefined));
  const to = loading
    ? null
    : !userId
      ? isOpen
        ? null
        : "/welcome"
      : path === "/join" || path === "/new-password"
        ? null
        : child
          ? path.startsWith("/kid") || path.startsWith("/emergency") || path.startsWith("/messages/")
            ? null
            : "/kid"
          : !p.data?.onboarded_at || !f.data?.length
            ? path === "/onboarding" || path === "/link-device"
              ? null
              : "/onboarding"
            : isOpen || path === "/" || path === "/onboarding" || path.startsWith("/kid")
              ? "/home"
              : null;
  useEffect(() => {
    if (!to) return;
    if (r.canDismiss()) r.dismissAll();
    r.replace(to as "/");
  }, [to, r]);
  useEffect(() => {
    if (p.data) useApp.getState().set({ locale: p.data.locale });
  }, [p.data]);
  useEffect(() => {
    const s = AppState.addEventListener("change", (x) => {
      if (x === "active" && userId) void refreshFix().catch(() => {});
    });
    return () => s.remove();
  }, [userId]);
  useEffect(() => {
    if (!notifications) return;
    const s = notifications.addNotificationResponseReceivedListener((n) => {
      const l = n.notification.request.content.data?.link;
      if (typeof l === "string" && l.startsWith("/")) r.push(l as "/");
    });
    return () => s.remove();
  }, [r]);
  const bad = userId && ((p.data === undefined && p.error) || (f.data === undefined && f.error));
  return (
    <View style={{ flex: 1 }}>
      {children}
      {bad ? (
        <Cover>
          <Problem
            error={bad}
            retry={() => {
              void p.refetch();
              void f.refetch();
            }}
          />
        </Cover>
      ) : loading || to ? (
        <Cover>
          <Skeleton />
        </Cover>
      ) : null}
    </View>
  );
}
/** A screen only mounts once what it relies on is loaded, and unmounts the moment the person signs out. */
function Guard({ name, children }: { name: string; children: ReactNode }) {
  const uid = useApp((s) => s.userId),
    p = useProfile().data,
    f = useFamilies().data,
    session = useMemo(() => (p && f ? { profile: p, families: f } : null), [p, f]);
  if (name.startsWith("(auth)") || name === "index" || name === "join" || name === "+not-found") return children;
  return uid && session && (name === "onboarding" || session.families.length) ? <Session.Provider value={session}>{children}</Session.Provider> : null;
}
const Cover = ({ children }: { children: ReactNode }) => (
  <View style={{ position: "absolute", inset: 0 }}>
    <Screen back={false}>{children}</Screen>
  </View>
);
function AppLock({ children }: { children: ReactNode }) {
  const t = useT(),
    { c } = useTheme(),
    uid = useApp((s) => s.userId),
    [locked, setLocked] = useState(false),
    [pin, setPin] = useState(""),
    [err, setErr] = useState(""),
    away = useRef(0);
  const ask = useCallback(async () => {
    if ((await secure.get("pin")) && uid) {
      setLocked(true);
      if (
        (await LocalAuthentication.hasHardwareAsync()) &&
        (await LocalAuthentication.isEnrolledAsync()) &&
        (await LocalAuthentication.authenticateAsync({ promptMessage: "ParentOS" })).success
      )
        setLocked(false);
    }
  }, [uid]);
  useEffect(() => {
    void ask();
    const s = AppState.addEventListener("change", (x) => {
      if (x === "background") away.current = Date.now();
      else if (x === "active" && away.current && Date.now() - away.current > 30_000) {
        away.current = 0;
        void ask();
      }
    });
    return () => s.remove();
  }, [ask]);
  return (
    <View style={{ flex: 1 }}>
      {children}
      {locked ? (
        <View style={{ position: "absolute", inset: 0, backgroundColor: c.bg, justifyContent: "center", padding: 24, gap: 16 }}>
          <Lock size={36} color={c.brand} />
          <Txt v="heading">{t("set.locked")}</Txt>
          <Field label={t("set.pin")} value={pin} onChange={setPin} secure error={err} />
          <Button
            label={t("set.unlock")}
            onPress={async () => {
              if (await sameLock(pin)) {
                setLocked(false);
                setPin("");
                setErr("");
              } else setErr("error.not_allowed");
            }}
          />
        </View>
      ) : null}
    </View>
  );
}
const Themed = () => {
  const { c, dark } = useTheme();
  return (
    <>
      <StatusBar style={dark ? "light" : "dark"} />
      <AppLock>
        <Gate>
          <Stack
            screenLayout={({ children, route }) => <Guard name={route.name}>{children}</Guard>}
            screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}
          />
        </Gate>
      </AppLock>
      <Toast />
    </>
  );
};
export default function Root() {
  useEffect(() => {
    void boot();
  }, []);
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queries}>
        <ThemeProvider>
          <Themed />
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
