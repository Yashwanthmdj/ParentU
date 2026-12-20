import { Tabs } from "expo-router";
import { ListChecks, MessageCircle, Sun } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useT } from "@/lib/core";
import { useTheme } from "@/ui";
export default function KidLayout() {
  const { c } = useTheme(),
    ins = useSafeAreaInsets(),
    t = useT();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.brand,
        tabBarInactiveTintColor: c.muted,
        tabBarStyle: { backgroundColor: c.card, borderColor: c.line, height: 68 + ins.bottom, paddingTop: 4, paddingBottom: ins.bottom + 8 },
        tabBarLabelStyle: { fontSize: 13, fontWeight: "600" },
        sceneStyle: { backgroundColor: c.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t("kid.today"), tabBarIcon: ({ color }) => <Sun size={26} color={color as string} /> }} />
      <Tabs.Screen name="todo" options={{ title: t("kid.tasks"), tabBarIcon: ({ color }) => <ListChecks size={26} color={color as string} /> }} />
      <Tabs.Screen name="talk" options={{ title: t("kid.family"), tabBarIcon: ({ color }) => <MessageCircle size={26} color={color as string} /> }} />
    </Tabs>
  );
}
