"use client";
import { daysBetween, formatDate } from "@parentos/core";
import type { Row } from "@parentos/api-client";
import { Download, Eye, FilePlus2, Trash2, Undo2 } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { Badge, Btn, FormModal, Head, input, Load, Modal, Seg } from "@/components/kit";
import { useApp, useQ } from "@/lib/app";
import { client } from "@/lib/db";
import { docCats } from "@/lib/due";
import { sha256 } from "@/lib/file";
export default function Documents() {
  const { f, t, l, kids, today, can, run, say } = useApp(),
    [text, setText] = useState(""),
    term = useDeferredValue(text),
    [view, setView] = useState<"all" | "trash">("all"),
    [add, setAdd] = useState(false),
    [gone, setGone] = useState<Row<"documents"> | null>(null),
    q = useQ(["documents", f.family.id, term, view], () => client.documents(f.family.id, { search: term, trash: view === "trash" })),
    use = useQ(["storage", f.family.id], () => client.storage(f.family.id)),
    where = [
      ...(can(null, "documents") ? [{ id: "", label: t("field.whole_family") }] : []),
      ...kids.filter((k) => can(k.id, "documents", true)).map((k) => ({ id: k.id, label: k.name })),
    ],
    d = (s: string) => formatDate(s, l, { day: "numeric", month: "short", year: "numeric" });
  const open = (id: string, a: "preview" | "download") => {
    const w = window.open("about:blank", "_blank");
    return run(async () => {
      try {
        const { url } = await client.documentUrl(id, a);
        if (w) {
          w.opener = null;
          w.location.href = url;
        } else window.location.assign(url);
      } catch (e) {
        w?.close();
        throw e;
      }
    });
  };
  return (
    <>
      <Head title={t("nav.documents")}>
        {where.length ? (
          <Btn onClick={() => setAdd(true)}>
            <FilePlus2 size={18} />
            {t("doc.add")}
          </Btn>
        ) : null}
      </Head>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <input type="search" aria-label={t("doc.search")} placeholder={t("doc.search")} value={text} onChange={(e) => setText(e.target.value)} className={`${input} max-w-sm`} />
        <Seg
          label={t("nav.documents")}
          value={view}
          set={setView}
          options={[
            { id: "all", label: t("nav.documents") },
            { id: "trash", label: t("doc.trash") },
          ]}
        />
      </div>
      {view === "trash" ? <p className="mb-4 text-muted">{t("doc.trash_body")}</p> : null}
      <Load q={q}>
        {(rows) =>
          rows.length ? (
            <div className="relative overflow-x-auto rounded-2xl border border-line bg-card">
              <table className="w-full min-w-[44rem] text-left">
                <thead className="border-b border-line text-sm text-muted">
                  <tr>
                    {["field.title", "field.category", "field.child", "field.expires"].map((k) => (
                      <th key={k} scope="col" className="px-5 py-3 font-semibold">
                        {t(k)}
                      </th>
                    ))}
                    <th scope="col" className="px-5 py-3">
                      <span className="sr-only">{t("act.open")}</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows.map((x) => (
                    <tr key={x.id}>
                      <th scope="row" className="px-5 py-3 font-semibold">
                        {x.title}
                      </th>
                      <td className="px-5">{t(`cat.${x.category}`)}</td>
                      <td className="px-5">{kids.find((k) => k.id === x.child_id)?.name ?? t("field.whole_family")}</td>
                      <td className="px-5">{x.expires_on ? daysBetween(today, x.expires_on) < 30 ? <Badge tone="warm">{d(x.expires_on)}</Badge> : d(x.expires_on) : "–"}</td>
                      <td className="px-3">
                        <div className="flex justify-end">
                          {view === "all" ? (
                            <>
                              <Btn kind="plain" aria-label={`${t("act.open")}: ${x.title}`} onClick={() => open(x.id, "preview")}>
                                <Eye size={18} />
                              </Btn>
                              <Btn kind="plain" aria-label={`${t("act.download")}: ${x.title}`} onClick={() => open(x.id, "download")}>
                                <Download size={18} />
                              </Btn>
                              {can(x.child_id, "documents", true) ? (
                                <Btn kind="plain" aria-label={`${t("doc.move_trash")}: ${x.title}`} onClick={() => setGone(x)}>
                                  <Trash2 size={18} />
                                </Btn>
                              ) : null}
                            </>
                          ) : (
                            <>
                              <Btn kind="plain" onClick={() => run(() => client.edit("documents", x.id, { deleted_at: null }), "state.saved")}>
                                <Undo2 size={18} />
                                {t("act.restore")}
                              </Btn>
                              <Btn kind="danger" onClick={() => setGone(x)}>
                                {t("doc.delete_forever")}
                              </Btn>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="rounded-2xl border border-line bg-card p-8 text-muted">{term || view === "trash" ? t("state.empty") : t("doc.empty")}</p>
          )
        }
      </Load>
      {use.data ? (
        <p className="mt-4 text-sm text-muted">
          {t("doc.usage", {
            used: `${(use.data.used_bytes / 1048576).toFixed(1)} MB`,
            limit: use.data.limit_bytes >= 1073741824 ? `${use.data.limit_bytes / 1073741824} GB` : `${use.data.limit_bytes / 1048576} MB`,
          })}
        </p>
      ) : null}
      <FormModal
        open={add}
        title={t("doc.add")}
        onClose={() => setAdd(false)}
        fields={[
          { id: "file", type: "file", label: t("doc.choose") },
          { id: "title", label: t("field.title") },
          { id: "child", type: "select", optional: true, label: t("field.child"), options: where },
          { id: "category", type: "select", label: t("field.category"), initial: "school_record", options: docCats.map((c) => ({ id: c, label: t(`cat.${c}`) })) },
          { id: "expires", type: "date", optional: true, label: t("field.expires") },
        ]}
        onSave={(v, file) =>
          run(async () => {
            const data = await file!.arrayBuffer(),
              r = await client.upload({
                family: f.family.id,
                child: v.child || null,
                title: v.title!,
                category: v.category as "other",
                mime: file!.type,
                data,
                size: data.byteLength,
                sha256: await sha256(data),
                expires: v.expires,
              });
            say(t(r.status !== "ready" ? "doc.rejected" : r.duplicate_of ? "doc.duplicate" : "state.saved"), r.status !== "ready");
          })
        }
      />
      <Modal open={!!gone} title={t(view === "trash" ? "doc.delete_forever" : "doc.move_trash")} onClose={() => setGone(null)}>
        <p>{t(view === "trash" ? "doc.forever_body" : "doc.remove_body")}</p>
        <p className="font-semibold">{gone?.title}</p>
        <div className="flex gap-2">
          <Btn
            kind="danger"
            onClick={async () => {
              if (await run(() => (view === "trash" ? client.drop("documents", gone!.id) : client.edit("documents", gone!.id, { deleted_at: new Date().toISOString() }))))
                setGone(null);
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
