"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, TriangleAlert } from "lucide-react";
import { cancelBooking } from "@/app/(vendor)/orders/actions";
import { CANCEL_REASONS, type CancelReason } from "@/lib/cancel-reasons";
import { formatINR } from "@/lib/format";
import { useToast } from "@/components/toast/Toaster";

/** "Cancel booking" button + confirm dialog (native <dialog>: focus trap and Esc for free). */
export function CancelBooking({ bookingRef, refund, isApp, dateLabel }: { bookingRef: string; refund: number; isApp: boolean; dateLabel: string }) {
  const router = useRouter();
  const toast = useToast();
  const dialog = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState<CancelReason | "">("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const busy = saving || refreshing;

  const open = () => {
    setError(null);
    dialog.current?.showModal();
  };
  const close = () => {
    if (!busy) dialog.current?.close();
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason) return setError("Choose a reason");
    setSaving(true);
    setError(null);
    const res = await cancelBooking({ ref: bookingRef, reason, note });
    setSaving(false);
    if (!res.ok) return setError(res.error);
    toast({ tone: "warning", title: `Booking ${bookingRef} cancelled`, body: res.message.replace(/^Booking \S+ cancelled\.?\s*/, "") || (isApp ? "The customer has been notified." : null) });
    startRefresh(() => {
      dialog.current?.close();
      router.refresh();
    });
  };

  return (
    <>
      <button type="button" onClick={open} className="rounded-full border border-rose-400/40 px-5 py-2.5 text-sm text-rose-200 hover:bg-rose-500/10">
        Cancel booking
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="cancel-title"
        className="m-auto w-[min(520px,calc(100vw-24px))] rounded-[28px] border border-line bg-card p-0 text-fg shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-sm"
        onCancel={(e) => busy && e.preventDefault()}
      >
        <form onSubmit={submit} className="space-y-5 p-7">
          <div>
            <h2 id="cancel-title" className="text-2xl font-semibold text-white">Cancel booking {bookingRef}?</h2>
            <p className="mt-1.5 text-sm text-muted">{dateLabel}. This can’t be undone; the date becomes free for new bookings.</p>
          </div>

          <div className="flex gap-3 rounded-2xl bg-amber-400/10 px-4 py-3 text-sm ring-1 ring-amber-300/25">
            <TriangleAlert size={18} className="mt-0.5 shrink-0 text-amber-200" aria-hidden />
            <div className="text-amber-100">
              {refund > 0 ? (
                isApp ? (
                  <>The customer gets a <b>full refund of {formatINR(refund)}</b> and a notification with your reason.</>
                ) : (
                  <>A refund of <b>{formatINR(refund)}</b> is recorded. Return it to the customer yourself (walk-in booking).</>
                )
              ) : isApp ? (
                <>Nothing was paid yet. The customer gets a notification with your reason.</>
              ) : (
                <>Nothing was paid, so there’s no refund. Let the customer know yourself (walk-in booking).</>
              )}
              <span className="mt-1 block text-amber-100/70">Cancellations are visible to EventMart and affect your cancellation rate.</span>
            </div>
          </div>

          <fieldset>
            <legend className="mb-2 text-sm font-medium text-white">Reason</legend>
            <div className="space-y-1.5">
              {(Object.keys(CANCEL_REASONS) as CancelReason[]).map((k) => (
                <label key={k} className={`flex cursor-pointer items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm ring-1 ${reason === k ? "bg-card-2 text-white ring-white/20" : "text-fg ring-line hover:bg-white/[0.03]"}`}>
                  <input type="radio" name="reason" value={k} checked={reason === k} onChange={() => { setReason(k); setError(null); }} className="accent-[#e5628a]" />
                  {CANCEL_REASONS[k]}
                </label>
              ))}
            </div>
          </fieldset>

          <label className="block text-sm font-medium text-white">
            Note for the customer {reason === "other" ? "" : <span className="font-normal text-muted">(optional)</span>}
            <textarea
              value={note}
              onChange={(e) => { setNote(e.target.value.slice(0, 300)); setError(null); }}
              rows={3}
              placeholder="e.g. Our hall is closed for renovation that week. Sorry for the trouble."
              className="mt-1.5 w-full rounded-xl border border-line bg-card-2 px-3.5 py-2.5 text-sm font-normal text-white placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-viz-line/50"
            />
            <span className="mt-1 block text-right text-xs font-normal text-muted">{note.length}/300</span>
          </label>

          {error ? <p role="alert" className="rounded-xl bg-rose-500/15 px-3 py-2 text-sm text-rose-200">{error}</p> : null}

          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" onClick={close} disabled={busy} className="rounded-full border border-line px-5 py-2.5 text-sm text-fg hover:bg-white/10 disabled:opacity-50">
              Keep booking
            </button>
            <button type="submit" disabled={busy || !reason} className="inline-flex items-center gap-2 rounded-full bg-rose-500 px-5 py-2.5 text-sm font-medium text-snow hover:bg-rose-400 disabled:opacity-50">
              {busy ? <LoaderCircle size={15} className="animate-spin" aria-hidden /> : null}
              {busy ? "Cancelling…" : "Cancel booking"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
