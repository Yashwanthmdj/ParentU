import { useRouter } from "expo-router";
import { Calendar, CarFront, FileText, HandHelping, Images, MessageSquareText, Settings, Siren, Sparkles, Star, Wallet } from "lucide-react-native";
import { View } from "react-native";
import { useFamily, useProfile, useT } from "@/lib/core";
import { Avatar, Card, Item, Screen, Txt, useTheme } from "@/ui";
export default function More() {
  const t = useT(),
    r = useRouter(),
    { c } = useTheme(),
    f = useFamily(),
    p = useProfile().data;
  const groups = [
    [
      { i: Calendar, k: "nav.calendar", to: "/calendar" },
      { i: CarFront, k: "nav.pickup", to: "/pickup" },
      { i: MessageSquareText, k: "nav.circular", to: "/circular" },
    ],
    [
      { i: FileText, k: "nav.documents", to: "/documents" },
      { i: Wallet, k: "nav.expenses", to: "/expenses" },
      { i: Images, k: "nav.memories", to: "/memories" },
      { i: Sparkles, k: "nav.assistant", to: "/assistant" },
    ],
    [
      { i: Siren, k: "sos.title", to: "/emergency" },
      { i: Star, k: "nav.plan", to: "/plan" },
      { i: Settings, k: "nav.settings", to: "/settings" },
      { i: HandHelping, k: "set.support", to: "/settings?go=support" },
    ],
  ];
  return (
    <Screen back={false} title={t("nav.more")}>
      <View style={{ flexDirection: "row", gap: 14, alignItems: "center" }}>
        <Avatar name={p?.display_name ?? "?"} color={p?.avatar_color} size={56} />
        <View style={{ flex: 1 }}>
          <Txt v="title">{p?.display_name}</Txt>
          <Txt tone="muted">{`${f.family.name} · ${t(`role.${f.me.role}`)}`}</Txt>
        </View>
      </View>
      {groups.map((g, n) => (
        <Card key={n} style={{ paddingVertical: 4 }}>
          {g.map((x, i) => (
            <Item
              key={x.k}
              last={i === g.length - 1}
              left={<x.i size={22} color={x.k === "sos.title" ? c.danger : c.brand} />}
              title={t(x.k)}
              onPress={() => r.push(x.to as "/")}
            />
          ))}
        </Card>
      ))}
    </Screen>
  );
}
