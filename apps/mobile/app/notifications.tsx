import { formatDate, formatTime, localIn } from "@parentos/core";
import { useRouter } from "expo-router";
import { Bell, CalendarClock, CarFront, FileText, GraduationCap, MapPin, MessageCircle, Siren, Wallet } from "lucide-react-native";
import { act, client, useApp, useData, useFamily, useT } from "@/lib/core";
import { Button, Card, Empty, Item, Load, Screen, Tag, useTheme } from "@/ui";
const icons: Record<string, typeof Bell> = {
  safety: Siren,
  location: MapPin,
  education: GraduationCap,
  expenses: Wallet,
  documents: FileText,
  messages: MessageCircle,
  pickup: CarFront,
  tasks: CalendarClock,
};
export default function Notifications() {
  const t = useT(),
    r = useRouter(),
    f = useFamily(),
    { c } = useTheme(),
    l = useApp((s) => s.locale),
    q = useData(["notifications"], () => client.notifications()),
    tz = f.family.timezone;
  return (
    <Screen title={t("nav.notifications")} onRefresh={() => q.refetch()}>
      <Load q={q}>
        {(rows) =>
          rows.length ? (
            <>
              {rows.some((n) => !n.read_at) ? <Button small kind="soft" label={t("note.mark_all")} onPress={() => act(() => client.readAll(), ["notifications"])} /> : null}
              <Card style={{ paddingVertical: 4 }}>
                {rows.map((n, i) => {
                  const sos = n.template.startsWith("sos"),
                    I = n.category === "safety" && !sos ? MapPin : (icons[n.category] ?? Bell);
                  return (
                    <Item
                      key={n.id}
                      last={i === rows.length - 1}
                      left={<I size={22} color={sos ? c.danger : n.read_at ? c.muted : c.brand} />}
                      title={t(`n.${n.template}`, n.params as Record<string, string>)}
                      detail={`${formatDate(localIn(tz, new Date(n.created_at)).slice(0, 10), l)}, ${formatTime(new Date(n.created_at), tz, l)}${n.occurrences > 1 ? ` · ×${n.occurrences}` : ""}`}
                      right={n.read_at ? undefined : <Tag label={t("note.new")} />}
                      onPress={() => {
                        if (!n.read_at) void act(() => client.edit("notifications", n.id, { read_at: new Date().toISOString() }), ["notifications"]);
                        if (n.link) r.push(n.link as "/");
                      }}
                    />
                  );
                })}
              </Card>
            </>
          ) : (
            <Empty icon={Bell} text={t("note.empty")} />
          )
        }
      </Load>
    </Screen>
  );
}
