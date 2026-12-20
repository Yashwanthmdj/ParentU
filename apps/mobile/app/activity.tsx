import { formatDate, formatTime, localIn } from "@parentos/core";
import { client, useApp, useData, useFamily, useT } from "@/lib/core";
import { Item, List, Load, Screen } from "@/ui";
/** Plain words for what the log records. Contents of records are never logged. */
export default function Activity() {
  const t = useT(),
    f = useFamily(),
    l = useApp((s) => s.locale),
    q = useData(["activity", f.family.id], () => client.rows("audit_logs", { family_id: f.family.id }, { order: "id", desc: true, limit: 100 }));
  const word = (a: string) => {
    const k = `log.${a}`,
      s = t(k);
    return s === k ? a.replace(/[._]/g, " ").replace(/^./, (x) => x.toUpperCase()) : s;
  };
  return (
    <Screen title={t("fam.activity")} onRefresh={() => q.refetch()}>
      <Load q={q}>
        {(rows) => (
          <List
            data={rows}
            render={(x, last) => (
              <Item
                key={x.id}
                last={last}
                title={word(x.action)}
                detail={[
                  f.members.find((m) => m.user_id === x.actor_id)?.display_name,
                  f.children.find((c) => c.id === x.child_id)?.name,
                  `${formatDate(localIn(f.family.timezone, new Date(x.created_at)).slice(0, 10), l)} ${formatTime(new Date(x.created_at), f.family.timezone, l)}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              />
            )}
          />
        )}
      </Load>
    </Screen>
  );
}
