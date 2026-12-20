import { Tabs } from "expo-router";
import { Ellipsis, House, Map, MessageCircle, Users } from "lucide-react-native";
import { useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { client, useData, useFamily, useT } from "@/lib/core";
import { useTheme } from "@/ui";
export default function TabLayout() {
  const { c } = useTheme(),
    ins = useSafeAreaInsets(),
    t = useT(),
    f = useFamily(),
    width = useWindowDimensions().width,
    wide = width >= 900,
    chats = useData(["conversations", f.family.id], () => client.conversations(f.family.id)),
    unread = chats.data?.reduce((n, x) => n + Number(x.unread), 0) ?? 0;
  const icon =
    (I: typeof House) =>
    ({ color }: { color: unknown }) => <I size={24} color={color as string} />;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarPosition: wide ? "left" : "bottom",
        tabBarActiveTintColor: c.brand,
        tabBarInactiveTintColor: c.muted,
        tabBarActiveBackgroundColor: wide ? c.accent : undefined,
        tabBarLabelStyle: { fontSize: wide ? 15 : width < 360 ? 10.5 : 12, fontWeight: "600" },
        tabBarStyle: {
          backgroundColor: c.card,
          borderColor: c.line,
          ...(wide ? { width: 220, minWidth: 220, maxWidth: 220, paddingTop: 24 } : { height: 64 + ins.bottom, paddingTop: 4, paddingBottom: ins.bottom + 6 }),
        },
        sceneStyle: { backgroundColor: c.bg },
        tabBarAllowFontScaling: true,
        tabBarLabelPosition: wide ? "beside-icon" : "below-icon",
      }}
    >
      <Tabs.Screen name="home" options={{ title: t("nav.home"), tabBarIcon: icon(House) }} />
      <Tabs.Screen name="map" options={{ title: t("nav.map"), tabBarIcon: icon(Map) }} />
      <Tabs.Screen name="family" options={{ title: t("nav.family"), tabBarIcon: icon(Users) }} />
      <Tabs.Screen
        name="messages"
        options={{ title: t("nav.messages"), tabBarIcon: icon(MessageCircle), tabBarBadge: unread || undefined, tabBarBadgeStyle: { backgroundColor: c.danger, color: c.card } }}
      />
      <Tabs.Screen name="more" options={{ title: t("nav.more"), tabBarIcon: icon(Ellipsis) }} />
    </Tabs>
  );
}
