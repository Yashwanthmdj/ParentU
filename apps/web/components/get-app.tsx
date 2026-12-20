"use client";
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { button } from "@/components/site";
import { stores } from "@/lib/launch";
const shops = [
  ["android", "Download for Android", "Google Play"],
  ["ios", "Download for iPhone", "the App Store"],
] as const;
/** Download buttons. A store that isn't open yet answers with a "very soon" message instead of a broken link. */
export function GetApp({ joined = false }: { joined?: boolean }) {
  const [open, setOpen] = useState(joined),
    ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (open && !d?.open) d?.showModal();
    if (!open && d?.open) d.close();
  }, [open]);
  const released = shops.some(([k]) => stores[k]);
  return (
    <>
      <div className="flex flex-wrap gap-3">
        {shops.map(([k, label]) =>
          stores[k] ? (
            <a key={k} href={stores[k]} className={button.solid}>
              {label}
            </a>
          ) : (
            <button key={k} type="button" onClick={() => setOpen(true)} className={button.solid}>
              {label}
            </button>
          ),
        )}
      </div>
      <dialog
        ref={ref}
        aria-labelledby="soon"
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === e.currentTarget) setOpen(false);
        }}
        className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-3xl bg-bg p-0 text-ink backdrop:bg-black/50"
      >
        <div className="grid gap-4 p-7">
          <div className="flex items-start justify-between gap-4">
            <h2 id="soon" className="font-display text-2xl font-bold">
              {released ? "Get the ParentOS app" : "The app is coming very soon"}
            </h2>
            <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="-mr-2 -mt-2 grid size-11 shrink-0 place-items-center rounded-lg hover:bg-sunken">
              <X size={20} />
            </button>
          </div>
          {joined ? <p className="text-lg font-semibold text-brand">{"You're on the list. Thank you!"}</p> : null}
          <ul className="grid gap-2">
            {shops.map(([k, label, shop]) => (
              <li key={k} className="rounded-2xl bg-accent p-4 text-on-accent">
                {stores[k] ? (
                  <a href={stores[k]} className="font-semibold underline underline-offset-4">
                    {label}
                  </a>
                ) : (
                  <>
                    <span className="font-semibold">{k === "android" ? "Android" : "iPhone"}</span>: very soon on {shop}
                  </>
                )}
              </li>
            ))}
          </ul>
          {released ? null : (
            <p className="text-muted">
              {joined ? "We'll email you once, when you can download it." : "It isn't in the stores yet. Join the waitlist and we'll email you once, when you can download it."}
            </p>
          )}
          <button type="button" onClick={() => setOpen(false)} className={button.solid}>
            Got it
          </button>
        </div>
      </dialog>
    </>
  );
}
