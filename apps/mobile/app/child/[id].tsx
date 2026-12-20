import { addDays, ageOn, clockLabel, formatDate, formatMoney, todayIn, type Scope } from "@parentos/core";
import { useLocalSearchParams, useRouter } from "expo-router";
import { FilePlus2, Phone, ShieldOff, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { Platform, View } from "react-native";
import { act, client, memberName, useApp, useCan, useData, useFamily, useT } from "@/lib/core";
import { call, copy } from "@/lib/device";
import { Avatar, Button, Card, Chips, Confirm, Empty, FormSheet, IconButton, Item, List, Load, Screen, Section, Sheet, Switcher, Tag, Txt } from "@/ui";
import { Education } from "@/ui/education";
import { Health } from "@/ui/health";
const tabs = ["overview", "education", "health", "documents", "activities", "expenses", "memories", "permissions"] as const,
  need: Record<(typeof tabs)[number], Scope> = {
    overview: "profile",
    education: "education",
    health: "health",
    documents: "documents",
    activities: "calendar",
    expenses: "expenses",
    memories: "memories",
    permissions: "manage",
  },
  colours = ["sage", "apricot", "sky", "plum", "clay", "moss"];
export default function Child() {
  const p = useLocalSearchParams<{ id: string; tab?: string }>(),
    t = useT(),
    f = useFamily(),
    can = useCan(),
    k = f.children.find((c) => c.id === p.id),
    [tab, setTab] = useState<(typeof tabs)[number]>(tabs.find((x) => x === p.tab) ?? "overview");
  if (!k)
    return (
      <Screen>
        <Txt tone="muted">{t("err.not_found")}</Txt>
      </Screen>
    );
  const ok = can(k.id, need[tab]),
    edit = can(k.id, need[tab], true);
  return (
    <Screen
      title={k.name}
      wide
      top={
        <View style={{ paddingHorizontal: 16, paddingBottom: 8, width: "100%", maxWidth: 1040, alignSelf: "center" }}>
          <Chips label={k.name} value={tab} onChange={setTab} options={tabs.map((x) => ({ id: x, label: t(`child.${x}`) }))} />
        </View>
      }
    >
      {!ok ? (
        <Empty icon={ShieldOff} text={t("child.no_access", { name: k.name })} />
      ) : tab === "overview" ? (
        <Overview k={k} edit={edit} go={setTab} />
      ) : tab === "education" ? (
        <Education child={k} edit={edit} />
      ) : tab === "health" ? (
        <Health child={k} edit={edit} />
      ) : tab === "permissions" ? (
        <Access k={k} />
      ) : (
        <Records key={tab} k={k} tab={tab} />
      )}
    </Screen>
  );
}
type K = ReturnType<typeof useFamily>["children"][number];
function Overview({ k, edit, go }: { k: K; edit: boolean; go: (t: (typeof tabs)[number]) => void }) {
  const t = useT(),
    f = useFamily(),
    l = useApp((s) => s.locale),
    tz = f.family.timezone,
    today = todayIn(tz),
    can = useCan(),
    [form, setForm] = useState<"edit" | "contact" | null>(null),
    [gone, setGone] = useState(false),
    r = useRouter();
  const q = useData(["overview", k.id], async () => {
    const [contacts, events, school] = await Promise.all([
      client.rows("emergency_contacts", { family_id: f.family.id }, { order: "priority" }),
      client.calendar(f.family.id, today, addDays(today, 7), k.id),
      client.rows("schools", { child_id: k.id, is_current: true }),
    ]);
    return { contacts: contacts.filter((x) => !x.child_id || x.child_id === k.id), events, school: school[0] };
  });
  return (
    <>
      <View style={{ flexDirection: "row", gap: 16, alignItems: "center" }}>
        <Avatar name={k.name} color={k.avatar_color} size={72} />
        <View style={{ flex: 1, gap: 2 }}>
          {k.date_of_birth ? <Txt v="title">{t("child.age", { count: ageOn(k.date_of_birth, today) })}</Txt> : null}
          <Txt tone="muted">
            {[q.data?.school?.name, q.data?.school?.class_name && `${t("edu.class")} ${q.data.school.class_name}${q.data.school.section ?? ""}`].filter(Boolean).join(" · ")}
          </Txt>
        </View>
        {edit ? <Button small kind="soft" label={t("act.edit")} onPress={() => setForm("edit")} /> : null}
      </View>
      {k.hobbies.length ? (
        <View style={{ gap: 8 }}>
          <Txt v="caption" bold>
            {t("child.hobbies")}
          </Txt>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {k.hobbies.map((h) => (
              <Tag key={h} label={h} />
            ))}
          </View>
        </View>
      ) : null}
      <Load q={q}>
        {(d) => (
          <>
            <Section title={t("home.week")} action={{ label: t("act.see_all"), onPress: () => go("activities") }}>
              <List
                data={d.events.slice(0, 4)}
                empty={t("cal.empty")}
                render={(e, z) => (
                  <Item
                    key={e.key}
                    last={z}
                    title={e.event.title}
                    detail={`${formatDate(e.date, l)}${e.event.all_day ? "" : ` · ${clockLabel(e.event.starts_local.slice(11, 16), l)}`}`}
                  />
                )}
              />
            </Section>
            <Section title={t("child.contacts")} action={edit || can(null, "profile") ? { label: t("act.add"), onPress: () => setForm("contact") } : undefined}>
              <List
                data={d.contacts}
                render={(x, z) => (
                  <Item
                    key={x.id}
                    last={z}
                    title={x.name}
                    detail={[x.relationship, x.phone].filter(Boolean).join(" · ")}
                    right={
                      <View style={{ flexDirection: "row" }}>
                        <IconButton icon={Phone} tone="brand" label={`${t("sos.call", { number: x.name })}`} onPress={() => void call(x.phone)} />
                        {edit ? (
                          <IconButton
                            icon={Trash2}
                            tone="muted"
                            label={`${t("act.delete")}, ${x.name}`}
                            onPress={() => void act(() => client.drop("emergency_contacts", x.id), ["overview", "contacts"])}
                          />
                        ) : null}
                      </View>
                    }
                  />
                )}
              />
            </Section>
          </>
        )}
      </Load>
      {edit ? <Button kind="plain" label={t("child.archive")} onPress={() => setGone(true)} /> : null}
      <FormSheet
        open={form === "edit"}
        title={k.name}
        tz={tz}
        onClose={() => setForm(null)}
        fields={[
          { id: "name", label: t("field.name"), initial: k.name },
          { id: "dob", kind: "date", optional: true, label: t("field.dob"), initial: k.date_of_birth ?? "" },
          { id: "color", kind: "select", label: t("child.colour"), initial: k.avatar_color, options: colours.map((x) => ({ id: x, label: t(`colour.${x}`) })) },
          { id: "hobbies", optional: true, label: t("child.hobbies"), placeholder: t("health.comma"), initial: k.hobbies.join(", ") },
        ]}
        onSubmit={(v) =>
          act(
            () =>
              client.edit("children", k.id, {
                name: v.name!,
                date_of_birth: v.dob || null,
                avatar_color: v.color!,
                hobbies: (v.hobbies ?? "")
                  .split(",")
                  .map((x) => x.trim())
                  .filter(Boolean),
              }),
            ["families", "home"],
            "state.saved",
          )
        }
      />
      <FormSheet
        open={form === "contact"}
        title={t("sos.add_contact")}
        onClose={() => setForm(null)}
        fields={[
          { id: "name", label: t("field.name") },
          { id: "rel", optional: true, label: t("fam.relationship") },
          { id: "phone", kind: "phone", label: t("field.phone") },
        ]}
        check={(v): Record<string, string> => (/^\+?[0-9 ()-]{3,20}$/.test(v.phone ?? "") ? {} : { phone: "form.phone" })}
        onSubmit={(v) =>
          act(
            () => client.add("emergency_contacts", { family_id: f.family.id, child_id: k.id, name: v.name!, relationship: v.rel || null, phone: v.phone! }),
            ["overview", "contacts"],
            "state.saved",
          )
        }
      />
      <Confirm
        open={gone}
        title={t("child.archive")}
        body={t("child.archive_body")}
        yes={t("child.archive")}
        onClose={() => setGone(false)}
        onYes={async () => {
          if (await act(() => client.edit("children", k.id, { archived_at: new Date().toISOString() }), ["families", "home"])) r.replace("/family");
        }}
      />
    </>
  );
}
function Records({ k, tab }: { k: K; tab: "documents" | "activities" | "expenses" | "memories" }) {
  const t = useT(),
    r = useRouter(),
    f = useFamily(),
    l = useApp((s) => s.locale),
    today = todayIn(f.family.timezone),
    d = (s: string) => formatDate(s, l);
  const q = useData(["child-records", k.id, tab], async () =>
    tab === "documents"
      ? (await client.documents(f.family.id, { child: k.id })).map((x) => ({
          id: x.id,
          title: x.title,
          detail: [t(`cat.${x.category}`), x.expires_on ? t("doc.expires", { date: d(x.expires_on) }) : null].filter(Boolean).join(" · "),
          to: `/documents/${x.id}`,
        }))
      : tab === "activities"
        ? (await client.calendar(f.family.id, today, addDays(today, 60), k.id)).slice(0, 40).map((x) => ({
            id: x.key,
            title: x.event.title,
            detail: `${d(x.date)}${x.event.all_day ? "" : ` · ${clockLabel(x.event.starts_local.slice(11, 16), l)}`}`,
            to: "/calendar",
          }))
        : tab === "expenses"
          ? (await client.rows("expenses", { child_id: k.id }, { order: "due_on", desc: true, limit: 50 })).map((x) => ({
              id: x.id,
              title: x.title,
              detail: `${formatMoney(x.amount_minor, x.currency, l)} · ${d(x.due_on)} · ${t(x.paid_on ? "exp.paid" : "exp.unpaid")}`,
              to: "/expenses",
            }))
          : (await client.rows("memories", { child_id: k.id }, { order: "happened_on", desc: true, limit: 50 })).map((x) => ({
              id: x.id,
              title: x.title,
              detail: d(x.happened_on),
              to: "/memories",
            })),
  );
  const meta = {
      documents: ["doc.add", `/documents?add=1&child=${k.id}`, "doc.empty"],
      activities: ["cal.add", `/calendar?add=1&child=${k.id}`, "cal.empty"],
      expenses: ["exp.add", `/expenses?add=1&child=${k.id}`, "exp.empty"],
      memories: ["mem.add", `/memories?add=1&child=${k.id}`, "mem.empty"],
    }[tab] as [string, string, string],
    add = <Button kind="soft" label={t(meta[0])} onPress={() => r.push(meta[1] as "/")} />;
  return (
    <Load q={q}>
      {(rows) =>
        rows.length ? (
          <>
            <List data={rows} render={(x, z) => <Item key={x.id} last={z} title={x.title} detail={x.detail} onPress={() => r.push(x.to as "/")} />} />
            {add}
          </>
        ) : (
          <Empty icon={FilePlus2} text={t(meta[2])} action={add} />
        )
      }
    </Load>
  );
}
function Access({ k }: { k: K }) {
  const t = useT(),
    r = useRouter(),
    f = useFamily(),
    m = f.members.find((x) => x.child_id === k.id),
    [code, setCode] = useState<string | null>(null),
    [share, setShare] = useState<{ on: string[] } | null>(null),
    l = useApp((s) => s.locale);
  const q = useData(["child-access", k.id], async () => {
      const [c, s] = await Promise.all([client.consents(), client.shares(f.family.id)]);
      return { loc: c.some((x) => x.child_id === k.id && x.purpose === "child_location"), shares: s.filter((x) => x.member_id === m?.id) };
    }),
    adults = f.members.filter((x) => x.role !== "child" && f.grants.some((g) => g.member_id === x.id && g.child_id === k.id && g.scope === "location"));
  return (
    <>
      <Section title={t("fam.members")}>
        <List
          data={f.members.filter((x) => x.role !== "child")}
          render={(x, z) => {
            const n = f.grants.filter((g) => g.member_id === x.id && g.child_id === k.id);
            return (
              <Item
                key={x.id}
                last={z}
                left={<Avatar name={x.display_name} color="sky" size={40} />}
                title={x.display_name}
                detail={n.length ? n.map((g) => t(`scope.${g.scope}`)).join(", ") : t("fam.no_access")}
                onPress={() => r.push(`/member/${x.id}`)}
              />
            );
          }}
        />
      </Section>
      <Section title={t("link.create")}>
        <Card style={{ gap: 12 }}>
          {m ? (
            <>
              <Tag tone="success" label={t("link.linked")} />
              <Button small kind="danger" label={t("link.unlink")} onPress={() => act(() => client.removeMember(m.id), ["families", "child-access"])} />
            </>
          ) : code ? (
            <>
              <Txt>{t("link.share")}</Txt>
              <Txt v="display" selectable accessibilityLabel={code.split("").join(" ")} style={{ letterSpacing: 4 }}>
                {code}
              </Txt>
              <Button
                small
                kind="soft"
                label={t(Platform.OS === "web" ? "act.copy" : "act.share")}
                onPress={() => act(() => copy(code), [], Platform.OS === "web" ? "act.copied" : undefined)}
              />
            </>
          ) : (
            <>
              <Txt tone="muted">{t("link.share")}</Txt>
              <Button kind="soft" label={t("link.create")} onPress={() => act(async () => setCode(await client.childCode(k.id)))} />
            </>
          )}
        </Card>
      </Section>
      <Section title={t("scope.location")}>
        <Load q={q} n={1}>
          {(d) => (
            <Card style={{ paddingVertical: 4 }}>
              <Switcher
                label={t("set.consent_location")}
                body={t("map.disclaimer")}
                on={d.loc}
                onChange={(v) => act(() => client.setConsent("child_location", v, k.id), ["child-access", "locations"])}
              />
              {m && d.loc ? (
                <Item
                  last
                  title={d.shares.length ? t("map.sharing_with", { names: d.shares.map((x) => memberName(f, x.viewer_id)).join(", ") }) : t("kid.sharing_off")}
                  detail={d.shares[0]?.expires_at ? t("plan.until", { date: formatDate(d.shares[0].expires_at.slice(0, 10), l) }) : null}
                  right={
                    <Button
                      small
                      kind={d.shares.length ? "danger" : "soft"}
                      label={t(d.shares.length ? "map.stop" : "act.share")}
                      onPress={() => (d.shares.length ? act(() => client.stopSharing(m.id), ["child-access", "locations"]) : setShare({ on: adults.map((a) => a.id) }))}
                    />
                  }
                />
              ) : null}
            </Card>
          )}
        </Load>
      </Section>
      <Sheet open={!!share} title={t("scope.location")} onClose={() => setShare(null)}>
        <Txt>{t("map.child_sees")}</Txt>
        <Card style={{ paddingVertical: 4 }}>
          {adults.map((a) => (
            <Switcher
              key={a.id}
              label={a.display_name}
              on={!!share?.on.includes(a.id)}
              onChange={(v) => setShare({ on: v ? [...share!.on, a.id] : share!.on.filter((x) => x !== a.id) })}
            />
          ))}
        </Card>
        <Button
          label={t("act.share")}
          disabled={!share?.on.length}
          onPress={async () => {
            if (await act(() => client.share(m!.id, share!.on, null), ["child-access", "locations"], "state.saved")) setShare(null);
          }}
        />
      </Sheet>
    </>
  );
}
