"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Plus, Trash2, X } from "lucide-react";
import type { PackageOption } from "@/lib/server/calendar";
import { formatINR } from "@/lib/format";
import { formatTime } from "@/lib/dates";
import { createVendorBooking, type ActionResult } from "@/app/(vendor)/calendar/actions";

export type DialogSeed = { date: string; start: string | null; end: string | null };

type Line = { key: number; packageId: number | null; title: string; qty: number; unitPrice: number };

const TIMES = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);
const METHODS = [
  ["cash", "Cash"],
  ["upi", "UPI"],
  ["card", "Card"],
  ["bank_transfer", "Bank transfer"],
  ["netbanking", "Net banking"],
  ["other", "Other"],
] as const;

const field =
  "w-full rounded-xl border border-line bg-card-2 px-3 py-2.5 text-sm text-white [color-scheme:dark] placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-viz-line/50";

/** Modal form for a vendor-taken booking (walk-in / phone). Native <dialog>: focus trap + Esc for free. */
export function NewBookingDialog({
  seed,
  packages,
  onClose,
  onDone,
}: {
  seed: DialogSeed | null;
  packages: PackageOption[];
  onClose: () => void;
  onDone: (r: ActionResult) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (seed && !d.open) d.showModal();
    if (!seed && d.open) d.close();
  }, [seed]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-auto w-[min(720px,calc(100vw-24px))] rounded-[28px] border border-line bg-card p-0 text-fg shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-sm"
      aria-labelledby="nb-title"
    >
      {seed ? <BookingForm key={`${seed.date}-${seed.start}`} seed={seed} packages={packages} onClose={onClose} onDone={onDone} /> : null}
    </dialog>
  );
}

function BookingForm({
  seed,
  packages,
  onClose,
  onDone,
}: {
  seed: DialogSeed;
  packages: PackageOption[];
  onClose: () => void;
  onDone: (r: ActionResult) => void;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [date, setDate] = useState(seed.date);
  const [allDay, setAllDay] = useState(seed.start === null);
  const [from, setFrom] = useState(seed.start ?? "10:00");
  const [to, setTo] = useState(seed.end ?? "13:00");
  const [guests, setGuests] = useState("");
  const [lines, setLines] = useState<Line[]>(() => [blankLine(packages, 1)]);
  const [received, setReceived] = useState("0");
  const [method, setMethod] = useState<(typeof METHODS)[number][0]>("cash");
  const [notes, setNotes] = useState("");
  const [nextKey, setNextKey] = useState(2);

  const total = lines.reduce((s, l) => s + Math.round(l.unitPrice) * l.qty, 0);
  const paid = Number(received) || 0;

  const update = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const pickPackage = (key: number, value: string) => {
    if (value === "custom") return update(key, { packageId: null, title: "", unitPrice: 0, qty: 1 });
    const p = packages.find((x) => x.id === Number(value));
    if (!p) return;
    const g = Number(guests) || 0;
    const qty = p.unit === "plate" ? Math.max(p.minQty, g || p.minQty) : Math.max(1, p.minQty);
    update(key, { packageId: p.id, title: p.title, unitPrice: p.price, qty });
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    start(async () => {
      const r = await createVendorBooking({
        customerName: name,
        phone,
        date,
        start: allDay ? null : from,
        end: allDay ? null : to,
        guests: guests ? Number(guests) : null,
        lines: lines.map((l) => ({ packageId: l.packageId, title: l.title, qty: l.qty, unitPrice: l.unitPrice })),
        amountReceived: paid,
        method,
        notes,
      });
      if (r.ok) onDone(r);
      else setError(r.error);
    });
  };

  return (
    <form onSubmit={submit} className="flex max-h-[min(860px,calc(100vh-32px))] flex-col">
      <div className="flex items-center justify-between border-b border-line px-6 py-4">
        <h2 id="nb-title" className="text-xl font-medium text-white">New booking</h2>
        <button type="button" onClick={onClose} className="flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-white/10 hover:text-white" aria-label="Close">
          <X size={18} aria-hidden />
        </button>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm text-muted">
            Customer name *
            <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} autoFocus className={`mt-1 ${field}`} placeholder="e.g. Priya Sharma" />
          </label>
          <label className="text-sm text-muted">
            Phone
            <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" maxLength={16} className={`mt-1 ${field}`} placeholder="10-digit mobile" />
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
          <label className="text-sm text-muted">
            Event date *
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required className={`mt-1 ${field}`} />
          </label>
          <label className="flex items-end gap-2 pb-2.5 text-sm text-white">
            <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} className="h-4 w-4 accent-[#E5628A]" />
            All day
          </label>
        </div>
        {!allDay ? (
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm text-muted">
              Start
              <select value={from} onChange={(e) => setFrom(e.target.value)} className={`mt-1 ${field}`}>
                {TIMES.map((t) => <option key={t} value={t}>{formatTime(t)}</option>)}
              </select>
            </label>
            <label className="text-sm text-muted">
              End
              <select value={to} onChange={(e) => setTo(e.target.value)} className={`mt-1 ${field}`}>
                {TIMES.filter((t) => t > from).map((t) => <option key={t} value={t}>{formatTime(t)}</option>)}
              </select>
            </label>
          </div>
        ) : null}

        <label className="block text-sm text-muted sm:w-48">
          Guests
          <input type="number" min={1} max={5000} value={guests} onChange={(e) => setGuests(e.target.value)} className={`mt-1 ${field}`} />
        </label>

        {/* Items */}
        <fieldset>
          <legend className="mb-2 text-sm text-muted">Items *</legend>
          <div className="space-y-2">
            {lines.map((l) => (
              <div key={l.key} className="grid grid-cols-[1fr_76px_110px_36px] items-center gap-2 rounded-2xl bg-white/[0.03] p-2 ring-1 ring-line">
                <div className="space-y-1.5">
                  <select value={l.packageId ?? "custom"} onChange={(e) => pickPackage(l.key, e.target.value)} className={field} aria-label="Package">
                    {packages.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title} · {formatINR(p.price)}/{p.unit}
                      </option>
                    ))}
                    <option value="custom">Custom item…</option>
                  </select>
                  {l.packageId === null ? (
                    <input value={l.title} onChange={(e) => update(l.key, { title: e.target.value })} required maxLength={80} placeholder="Item name" aria-label="Item name" className={field} />
                  ) : null}
                </div>
                <input type="number" min={1} value={l.qty} onChange={(e) => update(l.key, { qty: Math.max(1, Number(e.target.value) || 1) })} aria-label="Quantity" className={`tabular ${field}`} />
                <input type="number" min={0} value={l.unitPrice} onChange={(e) => update(l.key, { unitPrice: Math.max(0, Number(e.target.value) || 0) })} aria-label="Unit price" className={`tabular ${field}`} />
                <button
                  type="button"
                  onClick={() => setLines((ls) => (ls.length > 1 ? ls.filter((x) => x.key !== l.key) : ls))}
                  disabled={lines.length === 1}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-white/10 hover:text-white disabled:opacity-30"
                  aria-label="Remove item"
                >
                  <Trash2 size={16} aria-hidden />
                </button>
              </div>
            ))}
          </div>
          <div className="mt-1 grid grid-cols-[1fr_76px_110px_36px] gap-2 px-2 text-[11px] text-muted">
            <span />
            <span>Qty</span>
            <span>Rate (₹)</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setLines((ls) => [...ls, blankLine(packages, nextKey)]);
              setNextKey((k) => k + 1);
            }}
            disabled={lines.length >= 20}
            className="mt-2 flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-brand-secondary hover:bg-white/5"
          >
            <Plus size={16} aria-hidden /> Add item
          </button>
        </fieldset>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm text-muted">
            Amount received (₹)
            <input type="number" min={0} max={total} value={received} onChange={(e) => setReceived(e.target.value)} className={`tabular mt-1 ${field}`} />
          </label>
          <label className="text-sm text-muted">
            Payment method
            <select value={method} onChange={(e) => setMethod(e.target.value as typeof method)} className={`mt-1 ${field}`}>
              {METHODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
        </div>

        <label className="block text-sm text-muted">
          Notes
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} rows={2} className={`mt-1 ${field}`} placeholder="Anything to remember for this booking" />
        </label>
      </div>

      <div className="border-t border-line px-6 py-4">
        {error ? <p role="alert" className="mb-3 rounded-xl bg-rose-500/15 px-3 py-2 text-sm text-rose-200">{error}</p> : null}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm text-muted">
            Total <span className="tabular ml-1 text-lg font-semibold text-white">{formatINR(total)}</span>
            {paid > 0 && paid < total ? <span className="ml-3">Due {formatINR(total - paid)}</span> : null}
            {paid > total ? <span className="ml-3 text-rose-300">Received is more than total</span> : null}
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="rounded-full px-5 py-2.5 text-sm text-muted hover:text-white">
              Cancel
            </button>
            <button type="submit" disabled={pending} className="rounded-full bg-pill px-6 py-2.5 text-sm font-medium text-ink hover:bg-white disabled:opacity-50">
              {pending ? "Saving…" : "Create booking"}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}

function blankLine(packages: PackageOption[], key: number): Line {
  const p = packages[0];
  return p
    ? { key, packageId: p.id, title: p.title, qty: Math.max(1, p.unit === "plate" ? p.minQty : 1), unitPrice: p.price }
    : { key, packageId: null, title: "", qty: 1, unitPrice: 0 };
}
