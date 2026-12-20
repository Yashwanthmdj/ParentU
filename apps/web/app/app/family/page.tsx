"use client";
import { ageOn, formatDate, roles, scopes, suggestedGrants, type Role } from "@parentos/core";
import { UserPlus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Badge, Btn, Face, FormModal, Head, input, Modal, Panel, Rows, Two } from "@/components/kit";
import { useApp, useQ } from "@/lib/app";
import { client } from "@/lib/db";
export default function Family() {
  const { f, t, l, kids, can, run, today } = useApp(),
    core = ["owner", "parent", "guardian"].includes(f.me.role),
    [add, setAdd] = useState<"child" | "invite" | null>(null),
    [role, setRole] = useState<Exclude<Role, "owner" | "child">>("grandparent"),
    [link, setLink] = useState(""),
    [gone, setGone] = useState<string | null>(null),
    inv = useQ(["invites", f.family.id], () => client.invitations(f.family.id), core),
    adults = f.members.filter((m) => m.role !== "child"),
    mine = kids.filter((k) => can(k.id, "manage", true));
  const level = (m: string, k: string, s: string) => f.grants.find((g) => g.member_id === m && g.child_id === k && g.scope === s)?.level ?? "";
  return (
    <>
      <Head title={f.family.name}>
        {core ? (
          <>
            <Btn kind="soft" onClick={() => setAdd("child")}>
              {t("web.add_child")}
            </Btn>
            <Btn
              onClick={() => {
                setLink("");
                setAdd("invite");
              }}
            >
              <UserPlus size={18} />
              {t("fam.invite")}
            </Btn>
          </>
        ) : null}
      </Head>
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Panel title={t("fam.members")}>
          <Rows
            data={f.members}
            render={(m) => (
              <>
                <Face name={m.display_name} />
                <Two
                  a={m.display_name}
                  b={[m.relationship ?? t(`role.${m.role}`), m.expires_at ? t("fam.access_until", { date: formatDate(m.expires_at.slice(0, 10), l) }) : null]
                    .filter(Boolean)
                    .join(" · ")}
                />
                <Badge tone="plain">{t(`role.${m.role}`)}</Badge>
                {core && m.id !== f.me.id && m.role !== "owner" ? (
                  <Btn kind="plain" aria-label={`${t("act.remove")}: ${m.display_name}`} onClick={() => setGone(m.id)}>
                    {t("act.remove")}
                  </Btn>
                ) : null}
              </>
            )}
          />
        </Panel>
        <div className="grid gap-6">
          <Panel title={t("home.children")}>
            <Rows
              data={kids}
              render={(k) => (
                <>
                  <Face name={k.name} color={k.avatar_color} />
                  <Two
                    a={
                      <Link href={`/app/children/${k.id}`} className="hover:underline">
                        {k.name}
                      </Link>
                    }
                    b={k.date_of_birth ? t("child.age", { count: ageOn(k.date_of_birth, today) }) : null}
                  />
                </>
              )}
            />
          </Panel>
          {core && inv.data?.length ? (
            <Panel title={t("fam.invites")}>
              <Rows
                data={inv.data}
                render={(i) => (
                  <>
                    <Two a={i.relationship ?? t(`role.${i.role}`)} b={t("fam.access_until", { date: formatDate(i.expires_at.slice(0, 10), l) })} />
                    <Btn kind="plain" onClick={() => run(() => client.revokeInvite(i.id))}>
                      {t("fam.revoke")}
                    </Btn>
                  </>
                )}
              />
            </Panel>
          ) : null}
        </div>
      </div>
      {mine.map((k) => (
        <Panel key={k.id} className="mt-6" title={t("web.who_sees", { name: k.name })}>
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[44rem] text-left">
              <thead>
                <tr className="border-b border-line">
                  <th scope="col" className="px-5 py-3">
                    <span className="sr-only">{t("child.permissions")}</span>
                  </th>
                  {adults.map((m) => (
                    <th key={m.id} scope="col" className="px-3 py-3 font-semibold">
                      {m.display_name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {scopes.map((s) => (
                  <tr key={s}>
                    <th scope="row" className="px-5 py-1.5 font-medium">
                      {t(`scope.${s}`)}
                    </th>
                    {adults.map((m) => (
                      <td key={m.id} className="px-3 py-1.5">
                        <select
                          aria-label={`${m.display_name}, ${t(`scope.${s}`)}, ${k.name}`}
                          value={level(m.id, k.id, s)}
                          onChange={(e) => run(() => client.setGrant(m.id, k.id, s, (e.target.value || null) as "view" | null), "state.saved")}
                          className={`min-h-11 w-full min-w-32 rounded-lg border border-control px-2 ${level(m.id, k.id, s) === "edit" ? "bg-accent text-on-accent" : "bg-card"}`}
                        >
                          <option value="">{t("fam.no_access")}</option>
                          <option value="view">{t("fam.view")}</option>
                          <option value="edit">{t("fam.edit")}</option>
                        </select>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      ))}
      <FormModal
        open={add === "child"}
        title={t("web.add_child")}
        onClose={() => setAdd(null)}
        fields={[
          { id: "name", label: t("field.name") },
          { id: "dob", type: "date", optional: true, label: t("field.dob") },
        ]}
        onSave={(v) => run(() => client.createChild(f.family.id, v.name!, v.dob || null, ["sage", "apricot", "sky", "plum", "clay", "moss"][kids.length % 6]!), "state.saved")}
      />
      <Modal open={add === "invite"} title={t("fam.invite")} onClose={() => setAdd(null)}>
        {link ? (
          <>
            <p>{t("fam.invite_link")}</p>
            <p className="break-all rounded-xl bg-accent p-4 font-semibold text-on-accent">{link}</p>
            <Btn onClick={() => run(() => navigator.clipboard.writeText(link), "act.copied")}>{t("fam.copy")}</Btn>
          </>
        ) : (
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              const d = new FormData(e.currentTarget),
                until = String(d.get("until") ?? ""),
                rel = String(d.get("rel") ?? "").trim();
              void run(async () => {
                if (role === "caregiver" && !until) throw new Error("expiry_required");
                const r = await client.invite({
                  family: f.family.id,
                  role,
                  relationship: rel || t(`role.${role}`),
                  until: until ? `${until}T23:59:00Z` : null,
                  grants: mine.filter((k) => d.get(k.id)).flatMap((k) => suggestedGrants[role].map((g) => ({ child_id: k.id, scope: g.scope, level: g.level }))),
                });
                setLink(`${location.origin}/join?token=${r.token}`);
              });
            }}
          >
            <p className="text-muted">{t("web.invite_body")}</p>
            <label className="font-semibold">
              {t("field.role")}
              <select value={role} onChange={(e) => setRole(e.target.value as "parent")} className={`${input} mt-1.5 font-normal`}>
                {roles
                  .filter((r) => r !== "owner" && r !== "child")
                  .map((r) => (
                    <option key={r} value={r}>
                      {t(`role.${r}`)}
                    </option>
                  ))}
              </select>
            </label>
            <p className="text-sm text-muted">
              {suggestedGrants[role].map((g) => `${t(`scope.${g.scope}`)}: ${t(g.level === "edit" ? "fam.edit" : "fam.view").toLowerCase()}`).join(", ")}
            </p>
            <label className="font-semibold">
              {t("fam.relationship")}
              <input name="rel" className={`${input} mt-1.5 font-normal`} />
            </label>
            <label className="font-semibold">
              {t("fam.until")}
              <input name="until" type="date" className={`${input} mt-1.5 font-normal`} />
            </label>
            <fieldset className="grid gap-1">
              <legend className="font-semibold">{t("home.children")}</legend>
              {mine.map((k) => (
                <label key={k.id} className="flex min-h-11 items-center gap-3">
                  <input type="checkbox" name={k.id} defaultChecked className="size-5 accent-brand" />
                  {k.name}
                </label>
              ))}
            </fieldset>
            <Btn type="submit">{t("act.next")}</Btn>
          </form>
        )}
      </Modal>
      <Modal open={!!gone} title={t("act.remove")} onClose={() => setGone(null)}>
        <p>{t("fam.remove_body", { name: f.members.find((m) => m.id === gone)?.display_name ?? "" })}</p>
        <div className="flex gap-2">
          <Btn
            kind="danger"
            onClick={async () => {
              if (await run(() => client.removeMember(gone!))) setGone(null);
            }}
          >
            {t("act.confirm")}
          </Btn>
          <Btn kind="plain" onClick={() => setGone(null)}>
            {t("act.cancel")}
          </Btn>
        </div>
      </Modal>
    </>
  );
}
