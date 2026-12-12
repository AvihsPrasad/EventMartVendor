"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Building2, Check, ChevronDown, Copy, Landmark, LoaderCircle, MoreHorizontal, Pencil, Plus, ShieldCheck, Smartphone, Star, Trash2 } from "lucide-react";
import { useToast } from "@/components/toast/Toaster";
import { addPayoutAccount, removePayoutAccount, setPrimaryPayoutAccount, updatePayoutAccount, type PayoutResult } from "@/app/(vendor)/payments/actions";
import { ACCOUNT_RE, IFSC_RE, UPI_RE, bankFromIfsc, maskAccount, maskUpi } from "@/lib/banks";
import { formatDate } from "@/lib/format";

export type PayoutAccountView = {
  id: number;
  kind: "bank" | "upi";
  holderName: string;
  bankName: string | null;
  ifsc: string | null;
  accountType: "savings" | "current" | null;
  last4: string | null;
  upiId: string | null;
  isPrimary: boolean;
  addedBy: string | null;
  createdAt: string;
};

const field =
  "w-full rounded-xl border border-line bg-card-2 px-3.5 py-2.5 text-sm text-white placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-viz-line/50 disabled:opacity-60";

function Logo({ a }: { a: PayoutAccountView }) {
  if (a.kind === "upi")
    return (
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/[0.06] ring-1 ring-line">
        <Smartphone size={20} className="text-emerald-300" aria-hidden />
      </span>
    );
  const b = a.ifsc ? bankFromIfsc(a.ifsc) : null;
  return (
    <span
      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-[10px] font-bold tracking-tight text-white ring-1 ring-white/10"
      style={{ background: b?.color ?? "rgba(255,255,255,0.06)" }}
      aria-hidden
    >
      {b?.short ?? <Landmark size={20} />}
    </span>
  );
}

const title = (a: PayoutAccountView) => (a.kind === "upi" ? "UPI" : (a.bankName ?? (a.ifsc ? bankFromIfsc(a.ifsc)?.name : null) ?? "Bank account"));
const number = (a: PayoutAccountView) => (a.kind === "upi" ? maskUpi(a.upiId ?? "") : maskAccount(a.last4 ?? "0000"));

/** Payout methods: expandable rows (reference: "Payment Methods"), add / edit dialog, set primary, remove. Owner only. */
export function PayoutAccounts({ accounts, bankEnabled }: { accounts: PayoutAccountView[]; bankEnabled: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState<number | null>(accounts.find((a) => a.isPrimary)?.id ?? null);
  const [menu, setMenu] = useState<number | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [dialog, setDialog] = useState<{ mode: "add" } | { mode: "edit"; account: PayoutAccountView } | null>(null);
  const [, start] = useTransition();

  useEffect(() => {
    if (menu === null) return;
    const close = (e: MouseEvent) => !(e.target as HTMLElement).closest("[data-menu]") && setMenu(null);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setMenu(null);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [menu]);

  const run = (id: number, fn: () => Promise<PayoutResult>) => {
    setMenu(null);
    setBusy(id);
    start(async () => {
      const r = await fn();
      setBusy(null);
      if (!r.ok) return void toast({ tone: "error", title: "Not saved", body: r.error });
      toast({ tone: "success", title: r.message });
      router.refresh();
    });
  };
  const remove = (a: PayoutAccountView) => {
    if (!window.confirm(`Remove ${title(a)} ${number(a)}?${a.isPrimary && accounts.length > 1 ? " Your oldest other account becomes primary." : ""}`)) return;
    run(a.id, () => removePayoutAccount({ id: a.id }));
  };
  const copy = async (a: PayoutAccountView) => {
    const lines =
      a.kind === "upi"
        ? [`Account holder: ${a.holderName}`, `UPI ID: ${a.upiId}`]
        : [`Account holder: ${a.holderName}`, `Bank: ${title(a)}`, `IFSC: ${a.ifsc}`, `Account: ${maskAccount(a.last4 ?? "")} (${a.accountType})`];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      toast({ tone: "success", title: "Details copied" });
    } catch {
      toast({ tone: "error", title: "Couldn’t copy", body: "Your browser blocked clipboard access." });
    }
  };

  return (
    <section aria-labelledby="payout-heading">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="payout-heading" className="text-2xl font-semibold text-white">Payout methods</h2>
          <p className="mt-0.5 text-sm text-muted">Where EventMart sends the money customers pay you. The primary one receives settlements.</p>
        </div>
        <button
          type="button"
          onClick={() => setDialog({ mode: "add" })}
          disabled={accounts.length >= 5}
          className="inline-flex items-center gap-2 rounded-full bg-pill px-5 py-2.5 text-sm font-medium text-ink hover:bg-white disabled:opacity-50"
        >
          Add new <Plus size={16} aria-hidden />
        </button>
      </div>

      {accounts.length === 0 ? (
        <div className="card flex flex-col items-center gap-3 px-6 py-12 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/[0.06]">
            <Building2 size={22} className="text-muted" aria-hidden />
          </span>
          <p className="font-medium text-white">No payout account yet</p>
          <p className="max-w-md text-sm text-muted">Add your bank account or UPI ID so EventMart knows where to send your booking money.</p>
          <button type="button" onClick={() => setDialog({ mode: "add" })} className="mt-1 inline-flex items-center gap-2 rounded-full bg-pill px-5 py-2 text-sm font-medium text-ink hover:bg-white">
            <Plus size={16} aria-hidden /> Add payout account
          </button>
        </div>
      ) : (
        <ul className="space-y-3">
          {accounts.map((a) => {
            const expanded = open === a.id;
            return (
              <li key={a.id} className="card overflow-visible">
                <div className="flex items-center gap-x-4 px-4 py-4 sm:gap-x-6 sm:px-6">
                  <Logo a={a} />
                  <div className="min-w-0 flex-1 md:flex-none md:basis-56">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium text-white">
                      {title(a)}
                      {a.isPrimary ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/15 px-2 py-0.5 text-[11px] font-medium text-emerald-300 ring-1 ring-inset ring-emerald-300/30">
                          <Check size={11} aria-hidden /> Primary
                        </span>
                      ) : null}
                    </p>
                    <p className="truncate text-xs text-muted">
                      {a.kind === "upi" ? "UPI ID" : `${a.accountType === "current" ? "Current" : "Savings"} account`}
                      <span className="lg:hidden"> · {a.kind === "upi" ? number(a) : `••${a.last4}`}</span>
                    </p>
                  </div>
                  <p className="hidden min-w-0 flex-1 truncate text-sm text-muted md:block">
                    Account: <span className="text-fg">{a.holderName}</span>
                  </p>
                  <p className="tabular hidden text-sm text-muted lg:block">
                    {a.kind === "upi" ? "ID: " : "Number: "}
                    <span className="text-fg">{number(a)}</span>
                  </p>
                  <div className="ml-auto flex shrink-0 items-center gap-1">
                    {busy === a.id ? <LoaderCircle size={16} className="mr-2 animate-spin text-muted" aria-label="Saving" /> : null}
                    <div className="relative" data-menu>
                      <button
                        type="button"
                        onClick={() => setMenu(menu === a.id ? null : a.id)}
                        aria-haspopup="menu"
                        aria-expanded={menu === a.id}
                        aria-label={`More actions for ${title(a)}`}
                        className="flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-white/10 hover:text-white"
                      >
                        <MoreHorizontal size={18} aria-hidden />
                      </button>
                      {menu === a.id ? (
                        <div role="menu" className="absolute right-0 top-10 z-30 w-52 overflow-hidden rounded-2xl border border-line bg-card p-1.5 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.8)]">
                          {!a.isPrimary ? (
                            <button role="menuitem" type="button" onClick={() => run(a.id, () => setPrimaryPayoutAccount({ id: a.id }))} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-fg hover:bg-white/[0.06]">
                              <Star size={15} aria-hidden /> Make primary
                            </button>
                          ) : null}
                          <button role="menuitem" type="button" onClick={() => { setMenu(null); setDialog({ mode: "edit", account: a }); }} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-fg hover:bg-white/[0.06]">
                            <Pencil size={15} aria-hidden /> Edit
                          </button>
                          <button role="menuitem" type="button" onClick={() => { setMenu(null); void copy(a); }} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-fg hover:bg-white/[0.06]">
                            <Copy size={15} aria-hidden /> Copy info
                          </button>
                          <button role="menuitem" type="button" onClick={() => remove(a)} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-rose-300 hover:bg-rose-500/10">
                            <Trash2 size={15} aria-hidden /> Remove
                          </button>
                        </div>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      onClick={() => setOpen(expanded ? null : a.id)}
                      aria-expanded={expanded}
                      aria-controls={`payout-${a.id}`}
                      aria-label={expanded ? `Hide details of ${title(a)}` : `Show details of ${title(a)}`}
                      className="flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-white/10 hover:text-white"
                    >
                      <ChevronDown size={18} className={`transition-transform ${expanded ? "rotate-180" : ""}`} aria-hidden />
                    </button>
                  </div>
                </div>

                {expanded ? (
                  <div id={`payout-${a.id}`} className="grid gap-6 border-t border-line px-5 py-5 sm:px-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
                    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-3 text-sm">
                      <dt className="text-muted">Account holder</dt>
                      <dd className="text-right text-white sm:text-left">{a.holderName}</dd>
                      {a.kind === "bank" ? (
                        <>
                          <dt className="text-muted">Bank name</dt>
                          <dd className="text-right text-white sm:text-left">{title(a)}</dd>
                          <dt className="text-muted">IFSC</dt>
                          <dd className="tabular text-right font-mono text-white sm:text-left">{a.ifsc}</dd>
                          <dt className="text-muted">Account number</dt>
                          <dd className="tabular text-right text-white sm:text-left">{maskAccount(a.last4 ?? "")}</dd>
                          <dt className="text-muted">Account type</dt>
                          <dd className="text-right capitalize text-white sm:text-left">{a.accountType}</dd>
                        </>
                      ) : (
                        <>
                          <dt className="text-muted">UPI ID</dt>
                          <dd className="text-right text-white sm:text-left">{a.upiId}</dd>
                        </>
                      )}
                      <dt className="text-muted">Added</dt>
                      <dd className="text-right text-fg sm:text-left">
                        {formatDate(a.createdAt)}
                        {a.addedBy ? ` by ${a.addedBy}` : ""}
                      </dd>
                    </dl>
                    <div className="flex flex-col justify-between gap-4">
                      <p className="flex items-start gap-2 text-xs text-muted">
                        <ShieldCheck size={15} className="mt-px shrink-0 text-emerald-300" aria-hidden />
                        {a.kind === "bank"
                          ? "The full account number is encrypted and never shown here. To change it, add the new account and remove this one."
                          : "To change the UPI ID, add the new one and remove this one."}
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <button type="button" onClick={() => void copy(a)} className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm text-brand-secondary hover:bg-white/5">
                          <Copy size={15} aria-hidden /> Copy info
                        </button>
                        <span className="flex-1" />
                        {!a.isPrimary ? (
                          <button type="button" onClick={() => run(a.id, () => setPrimaryPayoutAccount({ id: a.id }))} className="rounded-full bg-pill px-4 py-2 text-sm font-medium text-ink hover:bg-white">
                            Make primary
                          </button>
                        ) : null}
                        <button type="button" onClick={() => setDialog({ mode: "edit", account: a })} className="inline-flex items-center gap-1.5 rounded-full border border-line px-4 py-2 text-sm text-fg hover:bg-white/10">
                          <Pencil size={14} aria-hidden /> Edit
                        </button>
                        <button type="button" onClick={() => remove(a)} className="inline-flex items-center gap-1.5 rounded-full border border-line px-4 py-2 text-sm text-fg hover:border-rose-400/40 hover:text-rose-300">
                          <Trash2 size={14} aria-hidden /> Remove
                        </button>
                      </div>
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {dialog ? (
        <AccountDialog
          key={dialog.mode === "edit" ? dialog.account.id : "add"}
          mode={dialog.mode}
          account={dialog.mode === "edit" ? dialog.account : null}
          bankEnabled={bankEnabled}
          hasAccounts={accounts.length > 0}
          onClose={() => setDialog(null)}
          onSaved={(msg) => {
            setDialog(null);
            toast({ tone: "success", title: msg });
            router.refresh();
          }}
        />
      ) : null}
    </section>
  );
}

function AccountDialog({
  mode,
  account,
  bankEnabled,
  hasAccounts,
  onClose,
  onSaved,
}: {
  mode: "add" | "edit";
  account: PayoutAccountView | null;
  bankEnabled: boolean;
  hasAccounts: boolean;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [kind, setKind] = useState<"bank" | "upi">(account?.kind ?? (bankEnabled ? "bank" : "upi"));
  const [v, setV] = useState({
    holderName: account?.holderName ?? "",
    ifsc: "",
    bankName: account?.bankName ?? "",
    accountNumber: "",
    confirmNumber: "",
    accountType: (account?.accountType ?? "savings") as "savings" | "current",
    upiId: "",
    makePrimary: false,
  });
  const [error, setError] = useState<{ text: string; field?: string } | null>(null);
  const [pending, start] = useTransition();
  const set = <K extends keyof typeof v>(k: K, val: (typeof v)[K]) => setV((s) => ({ ...s, [k]: val }));

  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    const cancel = (e: Event) => {
      e.preventDefault();
      onClose();
    };
    d?.addEventListener("cancel", cancel);
    return () => d?.removeEventListener("cancel", cancel);
  }, [onClose]);

  const ifsc = v.ifsc.trim().toUpperCase();
  const guessed = IFSC_RE.test(ifsc) ? bankFromIfsc(ifsc) : null;
  const digits = v.accountNumber.replace(/\s/g, "");
  const err = (f: string) => (error?.field === f ? error.text : null);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    start(async () => {
      const r =
        mode === "edit" && account
          ? await updatePayoutAccount({
              id: account.id,
              holderName: v.holderName,
              ...(account.kind === "bank" ? { bankName: v.bankName, accountType: v.accountType } : {}),
            })
          : kind === "bank"
            ? await addPayoutAccount({
                kind,
                holderName: v.holderName,
                ifsc,
                bankName: v.bankName || guessed?.name || "",
                accountNumber: v.accountNumber,
                confirmNumber: v.confirmNumber,
                accountType: v.accountType,
                makePrimary: v.makePrimary,
              })
            : await addPayoutAccount({ kind, holderName: v.holderName, upiId: v.upiId, makePrimary: v.makePrimary });
      if (!r.ok) return setError({ text: r.error, field: r.field });
      onSaved(r.message);
    });
  };

  const isBank = (mode === "edit" ? account?.kind : kind) === "bank";
  const canSubmit =
    v.holderName.trim().length >= 2 &&
    (mode === "edit" || (kind === "bank" ? IFSC_RE.test(ifsc) && ACCOUNT_RE.test(digits) && v.confirmNumber.replace(/\s/g, "") === digits : UPI_RE.test(v.upiId.trim())));

  return (
    <dialog ref={ref} aria-labelledby="payout-dialog-title" className="m-auto w-[min(560px,calc(100vw-24px))] rounded-3xl border border-line bg-card p-0 text-fg backdrop:bg-black/60">
      <form onSubmit={submit} className="space-y-5 p-6 sm:p-7" noValidate>
        <div>
          <h2 id="payout-dialog-title" className="text-xl font-semibold text-white">
            {mode === "edit" ? `Edit ${account?.kind === "upi" ? "UPI" : "bank account"}` : "Add payout account"}
          </h2>
          <p className="mt-1 text-sm text-muted">
            {mode === "edit" ? "You can change the names here. A different number or UPI ID is a new account." : "EventMart sends your booking money here. Use an account in your business’s or your own name."}
          </p>
        </div>

        {mode === "add" ? (
          <div role="radiogroup" aria-label="Account type" className="grid grid-cols-2 gap-2">
            {(["bank", "upi"] as const).map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={kind === k}
                disabled={k === "bank" && !bankEnabled}
                onClick={() => { setKind(k); setError(null); }}
                className={`flex items-center gap-3 rounded-2xl p-3.5 text-left ring-1 transition disabled:opacity-50 ${kind === k ? "bg-white/[0.07] ring-viz-line/60" : "ring-line hover:bg-white/[0.03]"}`}
              >
                {k === "bank" ? <Landmark size={18} className="text-sky-200" aria-hidden /> : <Smartphone size={18} className="text-emerald-300" aria-hidden />}
                <span>
                  <span className="block text-sm font-medium text-white">{k === "bank" ? "Bank account" : "UPI ID"}</span>
                  <span className="block text-xs text-muted">{k === "bank" ? "Account number + IFSC" : "e.g. name@okhdfcbank"}</span>
                </span>
              </button>
            ))}
          </div>
        ) : null}

        <label className="block">
          <span className="mb-1.5 block text-sm text-muted">Account holder name <span className="text-brand-secondary">*</span></span>
          <input value={v.holderName} onChange={(e) => set("holderName", e.target.value)} maxLength={100} placeholder="As printed on the passbook / UPI app" className={field} autoFocus />
          {err("holderName") ? <span className="mt-1 block text-xs text-rose-300">{err("holderName")}</span> : null}
        </label>

        {isBank ? (
          <>
            {mode === "add" ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-sm text-muted">IFSC code <span className="text-brand-secondary">*</span></span>
                  <input value={v.ifsc} onChange={(e) => set("ifsc", e.target.value.toUpperCase())} maxLength={11} placeholder="SBIN0001234" autoCapitalize="characters" className={`font-mono uppercase ${field}`} />
                  <span className={`mt-1 block text-xs ${err("ifsc") ? "text-rose-300" : "text-muted"}`}>
                    {err("ifsc") ?? (guessed ? guessed.name : ifsc.length === 11 && !IFSC_RE.test(ifsc) ? "That doesn’t look like an IFSC code" : "11 characters, on your cheque book")}
                  </span>
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-sm text-muted">Bank name</span>
                  <input value={v.bankName} onChange={(e) => set("bankName", e.target.value)} maxLength={80} placeholder={guessed?.name ?? "e.g. Karnataka Bank"} className={field} />
                </label>
              </div>
            ) : (
              <label className="block">
                <span className="mb-1.5 block text-sm text-muted">Bank name</span>
                <input value={v.bankName} onChange={(e) => set("bankName", e.target.value)} maxLength={80} className={field} />
              </label>
            )}
            {mode === "add" ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-sm text-muted">Account number <span className="text-brand-secondary">*</span></span>
                  <input value={v.accountNumber} onChange={(e) => set("accountNumber", e.target.value.replace(/[^\d\s]/g, ""))} inputMode="numeric" autoComplete="off" maxLength={22} placeholder="9–18 digits" className={`tabular ${field}`} />
                  {err("accountNumber") ? <span className="mt-1 block text-xs text-rose-300">{err("accountNumber")}</span> : null}
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-sm text-muted">Confirm account number <span className="text-brand-secondary">*</span></span>
                  <input
                    value={v.confirmNumber}
                    onChange={(e) => set("confirmNumber", e.target.value.replace(/[^\d\s]/g, ""))}
                    onPaste={(e) => e.preventDefault()}
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={22}
                    placeholder="Type it again"
                    className={`tabular ${field}`}
                  />
                  <span className={`mt-1 block text-xs ${err("confirmNumber") || (v.confirmNumber && v.confirmNumber.replace(/\s/g, "") !== digits) ? "text-rose-300" : "text-muted"}`}>
                    {err("confirmNumber") ?? (v.confirmNumber && v.confirmNumber.replace(/\s/g, "") !== digits ? "Numbers don’t match yet" : "Pasting is off, to catch typos")}
                  </span>
                </label>
              </div>
            ) : null}
            <fieldset>
              <legend className="mb-1.5 text-sm text-muted">Account type</legend>
              <div className="flex gap-2">
                {(["savings", "current"] as const).map((t) => (
                  <label key={t} className={`flex cursor-pointer items-center gap-2 rounded-full px-4 py-2 text-sm ring-1 ${v.accountType === t ? "bg-white/[0.07] text-white ring-viz-line/60" : "text-muted ring-line"}`}>
                    <input type="radio" name="accountType" value={t} checked={v.accountType === t} onChange={() => set("accountType", t)} className="sr-only" />
                    {t === "savings" ? "Savings" : "Current"}
                  </label>
                ))}
              </div>
            </fieldset>
          </>
        ) : mode === "add" ? (
          <label className="block">
            <span className="mb-1.5 block text-sm text-muted">UPI ID <span className="text-brand-secondary">*</span></span>
            <input value={v.upiId} onChange={(e) => set("upiId", e.target.value.trim())} maxLength={100} placeholder="name@okhdfcbank" autoCapitalize="none" autoComplete="off" className={field} />
            <span className={`mt-1 block text-xs ${err("upiId") ? "text-rose-300" : "text-muted"}`}>{err("upiId") ?? "Find it in your UPI app (GPay, PhonePe, Paytm) under your profile."}</span>
          </label>
        ) : (
          <p className="rounded-xl bg-white/[0.04] px-4 py-3 text-sm text-fg">UPI ID: {account?.upiId}</p>
        )}

        {mode === "add" && hasAccounts ? (
          <label className="flex items-center gap-2.5 text-sm text-fg">
            <input type="checkbox" checked={v.makePrimary} onChange={(e) => set("makePrimary", e.target.checked)} className="h-4 w-4 accent-[var(--color-brand-secondary)]" />
            Make this the primary account (receives settlements)
          </label>
        ) : null}

        {error && !error.field ? <p role="alert" className="rounded-xl bg-rose-500/15 px-4 py-3 text-sm text-rose-200">{error.text}</p> : null}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="rounded-full border border-line px-5 py-2.5 text-sm text-fg hover:bg-white/10">Cancel</button>
          <button type="submit" disabled={pending || !canSubmit} className="inline-flex items-center gap-2 rounded-full bg-pill px-6 py-2.5 text-sm font-medium text-ink hover:bg-white disabled:opacity-50">
            {pending ? <LoaderCircle size={15} className="animate-spin" aria-hidden /> : null}
            {mode === "edit" ? "Save changes" : "Add account"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
