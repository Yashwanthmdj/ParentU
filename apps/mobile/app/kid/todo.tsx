import { addDays, formatDate } from "@parentos/core";
import { useT, client, enqueue, useApp, useData, useFamily, useOutbox } from "@/lib/core";
import { useDue } from "@/lib/due";
import { Item, List, Load, Screen, Section, Tick, Txt } from "@/ui";
export default function Todo() {
  const t = useT(),
    f = useFamily(),
    l = useApp((s) => s.locale),
    due = useDue(),
    q = useData(["kid", f.family.id, "todo"], () => client.home(f)),
    waiting = useOutbox((s) => s.items),
    flip = (kind: "assignment" | "packing" | "task", id: string, v: boolean) => enqueue({ id, kind: "done", payload: [kind, id, v] }),
    on = (id: string, v: boolean) => {
      const w = waiting.find((x) => x.id === id);
      return w?.kind === "done" ? w.payload[2] : v;
    };
  return (
    <Screen back={false} title={t("kid.tasks")} onRefresh={() => q.refetch()}>
      <Load q={q}>
        {(h) => {
          const all = h.bag.length + h.assignments.length + h.tasks.length;
          return (
            <>
              {all ? null : <Txt v="title">{t("kid.all_done")}</Txt>}
              <Section title={t("kid.bag")}>
                <Txt v="caption" tone="muted">
                  {formatDate(addDays(h.today, 1), l)}
                </Txt>
                <List
                  data={h.bag}
                  empty={t("bag.empty")}
                  render={(b, z) => (
                    <Item
                      key={b.id}
                      last={z}
                      strike={on(b.id, !!b.packed_at)}
                      left={<Tick on={on(b.id, !!b.packed_at)} label={b.label} onPress={() => flip("packing", b.id, !on(b.id, !!b.packed_at))} />}
                      title={`${b.quantity > 1 ? `${b.quantity} × ` : ""}${b.label}`}
                      detail={b.changed_note ? (b.changed_note === "added" ? t("bag.added") : t("bag.changed", { note: b.changed_note })) : null}
                      tone="warning"
                    />
                  )}
                />
              </Section>
              <Section title={t("kid.homework")}>
                <List
                  data={h.assignments}
                  empty={t("kid.all_done")}
                  render={(a, z) => (
                    <Item
                      key={a.id}
                      last={z}
                      strike={on(a.id, false)}
                      left={<Tick on={on(a.id, false)} label={a.title} onPress={() => flip("assignment", a.id, !on(a.id, false))} />}
                      title={a.title}
                      detail={due(h.today, a.due_on)}
                      tone={a.due_on < h.today ? "danger" : "muted"}
                    />
                  )}
                />
              </Section>
              <Section title={t("kid.tasks")}>
                <List
                  data={h.tasks}
                  empty={t("kid.all_done")}
                  render={(x, z) => (
                    <Item
                      key={x.id}
                      last={z}
                      strike={on(x.id, false)}
                      left={<Tick on={on(x.id, false)} label={x.title} onPress={() => flip("task", x.id, !on(x.id, false))} />}
                      title={x.title}
                      detail={x.due_on ? due(h.today, x.due_on) : null}
                    />
                  )}
                />
              </Section>
            </>
          );
        }}
      </Load>
    </Screen>
  );
}
