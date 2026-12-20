"use client";
import { formatDate } from "@parentos/core";
import { locales } from "@parentos/i18n";
import { useState } from "react";
import { Btn, FormModal, Head, input, Load, Modal, Panel, Rows, Two } from "@/components/kit";
import { useApp, useQ } from "@/lib/app";
import { client, db } from "@/lib/db";
import { save as saveFile } from "@/lib/file";
const device = (u: string | null) => {
  const s = u ?? "";
  return /iPhone|iPad/.test(s)
    ? "iPhone / iPad"
    : /Android|okhttp/i.test(s)
      ? "Android"
      : /Macintosh/.test(s)
        ? "Mac"
        : /Windows/.test(s)
          ? "Windows"
          : /Linux/.test(s)
            ? "Linux"
            : "–";
};
export default function Settings() {
  const { f, t, l, me, run } = useApp(),
    [open, setOpen] = useState<"support" | "delete" | "name" | null>(null),
    [pw, setPw] = useState(""),
    sessions = useQ(["sessions"], () => client.sessions()),
    consents = useQ(["consents"], () => client.consents()),
    tickets = useQ(["tickets"], () => client.rows("support_tickets", {}, { order: "created_at", desc: true, limit: 10 })),
    gone = useQ(["deletion"], () => client.deletionPreview(), open === "delete"),
    ai = consents.data?.some((c) => c.purpose === "ai_processing") ?? false,
    save = (x: Parameters<typeof client.saveProfile>[0]) => run(() => client.saveProfile(x), "state.saved");
  return (
    <>
      <Head title={t("nav.settings")}>
        <Btn kind="soft" onClick={() => db.auth.signOut({ scope: "local" })}>
          {t("auth.sign_out")}
        </Btn>
      </Head>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Panel title={t("set.account")}>
          <div className="grid gap-4 p-5">
            <div className="flex items-center">
              <Two a={me.display_name} b={t("field.your_name")} />
              <Btn kind="plain" onClick={() => setOpen("name")}>
                {t("act.change")}
              </Btn>
            </div>
            <label className="font-semibold">
              {t("set.language")}
              <select value={l} onChange={(e) => save({ locale: e.target.value as "en" })} className={`${input} mt-1.5 font-normal`}>
                {locales.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="font-semibold">
              {t("set.theme")}
              <select value={me.theme} onChange={(e) => save({ theme: e.target.value as "system" })} className={`${input} mt-1.5 font-normal`}>
                {["system", "light", "dark"].map((x) => (
                  <option key={x} value={x}>
                    {t(`set.theme_${x}`)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </Panel>
        <Panel title={t("set.privacy")}>
          <div className="grid gap-3 p-5">
            <label className="flex gap-3">
              <input
                type="checkbox"
                checked={ai}
                disabled={!consents.data}
                onChange={(e) => run(() => client.setConsent("ai_processing", e.target.checked))}
                className="mt-1 size-5 accent-brand"
              />
              <span>
                <span className="block font-semibold">{t("set.consent_ai")}</span>
                <span className="text-muted">{t("set.consent_ai_body")}</span>
              </span>
            </label>
            <div className="flex flex-wrap gap-2">
              <Btn
                kind="soft"
                onClick={() =>
                  run(async () => saveFile("parentos-export.json", JSON.stringify(await client.exportData(f.family.id), null, 2), "application/json"), "set.export_ready")
                }
              >
                {t("set.export")}
              </Btn>
              <a href="/privacy" className="inline-flex min-h-11 items-center rounded-xl px-4 font-semibold text-brand hover:bg-sunken">
                {t("set.policy")}
              </a>
              <Btn
                kind="danger"
                onClick={() => {
                  setPw("");
                  setOpen("delete");
                }}
              >
                {t("set.delete")}
              </Btn>
            </div>
          </div>
        </Panel>
        <Panel
          title={t("set.devices")}
          action={
            <Btn kind="plain" onClick={() => db.auth.signOut({ scope: "global" })}>
              {t("set.sign_out_all")}
            </Btn>
          }
        >
          <Load q={sessions}>
            {(rows) => (
              <Rows
                data={rows}
                render={(s) => (
                  <>
                    <Two a={device(s.user_agent)} b={s.is_current ? t("set.this_device") : formatDate((s.refreshed_at ?? s.created_at).slice(0, 10), l)} />
                    {s.is_current ? null : (
                      <Btn kind="plain" onClick={() => run(() => client.revokeSession(s.id))}>
                        {t("act.remove")}
                      </Btn>
                    )}
                  </>
                )}
              />
            )}
          </Load>
        </Panel>
        <Panel
          title={t("set.support")}
          action={
            <Btn kind="plain" onClick={() => setOpen("support")}>
              {t("web.write_us")}
            </Btn>
          }
        >
          <Load q={tickets}>{(rows) => <Rows data={rows} empty={t("web.no_tickets")} render={(x) => <Two a={x.subject} b={x.reply ?? t("set.waiting")} />} />}</Load>
        </Panel>
      </div>
      <FormModal
        open={open === "name"}
        title={t("field.your_name")}
        onClose={() => setOpen(null)}
        fields={[{ id: "n", label: t("field.your_name"), initial: me.display_name }]}
        onSave={(v) => save({ display_name: v.n! })}
      />
      <FormModal
        open={open === "support"}
        title={t("set.support")}
        save={t("act.send")}
        onClose={() => setOpen(null)}
        fields={[
          { id: "s", label: t("set.subject") },
          { id: "b", type: "long", label: t("set.message") },
        ]}
        onSave={(v) => run(() => client.add("support_tickets", { subject: v.s!, body: v.b! }), "set.support_sent")}
      />
      <Modal open={open === "delete"} title={t("set.delete")} onClose={() => setOpen(null)}>
        <Load q={gone}>
          {(g) =>
            g.blocked_families.length ? (
              <p className="rounded-xl bg-warm-soft p-4 text-on-warm">{t("set.delete_blocked", { names: g.blocked_families.join(", ") })}</p>
            ) : (
              <>
                <p>{t("set.delete_body")}</p>
                {g.families_to_delete.map((x) => (
                  <p key={x} className="font-semibold text-danger">
                    {x}
                  </p>
                ))}
                <label className="font-semibold">
                  {t("set.delete_confirm")}
                  <input type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} className={`${input} mt-1.5 font-normal`} />
                </label>
                <Btn
                  kind="danger"
                  disabled={!pw}
                  onClick={async () => {
                    if (await run(() => client.deleteAccount(pw))) await db.auth.signOut({ scope: "local" });
                  }}
                >
                  {t("set.delete")}
                </Btn>
              </>
            )
          }
        </Load>
      </Modal>
    </>
  );
}
