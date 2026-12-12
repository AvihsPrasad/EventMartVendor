import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, ChevronLeft, ChevronRight, Clock, IndianRupee, Info, Lock, RotateCcw, Smartphone, Store } from "lucide-react";
import { Card, EmptyState, Initials, PageHeader, Segmented } from "@/components/ui";
import { PayoutAccounts } from "@/components/payments/PayoutAccounts";
import { PaymentsToolbar } from "@/components/payments/PaymentsToolbar";
import {
  listPayments,
  listPayoutAccounts,
  PAYMENT_VIEWS,
  PAYMENTS_PER_PAGE,
  paymentSummary,
  payoutEncryptionReady,
  type PaymentView,
} from "@/lib/server/payouts";
import { PAYMENT_KIND_LABEL, PAYMENT_METHOD_LABEL } from "@/lib/banks";
import { formatDate, formatINR, todayIST } from "@/lib/format";

const VIEW_LABEL: Record<PaymentView, string> = { app: "App payments", all: "All", refunds: "Refunds" };
const STATUS: Record<string, { label: string; cls: string }> = {
  succeeded: { label: "Paid", cls: "bg-emerald-400/15 text-emerald-300 ring-emerald-300/30" },
  pending: { label: "Pending", cls: "bg-amber-400/15 text-amber-200 ring-amber-300/30" },
  failed: { label: "Failed", cls: "bg-rose-500/15 text-rose-300 ring-rose-400/30" },
  refunded: { label: "Refunded", cls: "bg-sky-400/15 text-sky-200 ring-sky-300/25" },
};

function Chip({ status, refund }: { status: string; refund: boolean }) {
  const s = refund && status === "succeeded" ? STATUS.refunded : (STATUS[status] ?? STATUS.pending);
  return <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset ${s.cls}`}>{s.label}</span>;
}

/** "26 Nov 2026, 1:05 pm" from an IST "YYYY-MM-DDTHH:MI" string. */
function when(stamp: string) {
  const [d, t = "00:00"] = stamp.split("T");
  const [h, m] = t.split(":").map(Number);
  return { date: formatDate(d), time: `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}` };
}

/** Payments page body: summary, payout accounts (owner), payment history. Caller resolves the business. */
export async function PaymentsView({
  vendorId,
  role,
  sp,
  previewAccounts,
}: {
  vendorId: number;
  role: string;
  sp: Record<string, string | string[] | undefined>;
  /** Layout previews only. */
  previewAccounts?: Awaited<ReturnType<typeof listPayoutAccounts>>;
}) {
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const view: PaymentView = PAYMENT_VIEWS.includes(str("view") as PaymentView) ? (str("view") as PaymentView) : "app";
  const sort = (["newest", "oldest", "highest", "lowest"] as const).find((s) => s === str("sort")) ?? "newest";
  const q = str("q").slice(0, 40);
  const page = Math.max(1, Math.min(1000, Number(str("page")) || 1));
  const today = todayIST();
  const isOwner = role === "owner";

  const [summary, { rows, total }, accounts] = await Promise.all([
    paymentSummary(vendorId, today),
    listPayments(vendorId, { view, q, sort, page }),
    previewAccounts ? Promise.resolve(previewAccounts) : isOwner ? listPayoutAccounts(vendorId) : Promise.resolve([]),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAYMENTS_PER_PAGE));
  const primary = accounts.find((a) => a.isPrimary);
  const href = (over: Record<string, string | number | null>) => {
    const p = new URLSearchParams();
    const cur: Record<string, string | number | null> = { view: view === "app" ? null : view, sort: sort === "newest" ? null : sort, q: q || null, page: null, ...over };
    for (const [k, v] of Object.entries(cur)) if (v !== null && v !== "") p.set(k, String(v));
    return `/payments${p.size ? `?${p}` : ""}`;
  };

  const tiles = [
    { label: "Received this month", value: formatINR(summary.receivedThisMonth), icon: ArrowDownLeft, tone: "text-emerald-300" },
    { label: "Total received", value: formatINR(summary.receivedAllTime), icon: IndianRupee, tone: "text-sky-200", hint: "After refunds" },
    { label: "Refunded to customers", value: formatINR(summary.refunded), icon: RotateCcw, tone: "text-rose-300" },
    { label: "Still due from customers", value: formatINR(summary.dueFromCustomers), icon: Clock, tone: "text-amber-200", hint: "Balance on upcoming bookings" },
  ];

  return (
    <div className="w-full space-y-10">
      <div>
        <PageHeader title="Payments" subtitle="Where your money goes, and what customers have paid you through the EventMart app." />
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {tiles.map((t) => (
            <li key={t.label} className="card flex items-start gap-4 p-5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/[0.06]">
                <t.icon size={19} className={t.tone} aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block text-sm text-muted">{t.label}</span>
                <span className="tabular mt-0.5 block text-2xl font-semibold text-white">{t.value}</span>
                {t.hint ? <span className="block text-xs text-muted">{t.hint}</span> : null}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-4 flex items-start gap-2 rounded-2xl bg-white/[0.04] px-4 py-3 text-sm text-muted ring-1 ring-line">
          <Info size={16} className="mt-0.5 shrink-0 text-sky-200" aria-hidden />
          <span>
            Customers pay EventMart in the app; EventMart then settles the money to your <span className="text-fg">primary payout account</span>
            {isOwner ? (primary ? ` (${primary.kind === "upi" ? "UPI" : (primary.bankName ?? "bank")} ••${primary.last4 ?? primary.upiId?.split("@")[1] ?? ""})` : ": add one below") : ""}.
            Automatic settlements start when EventMart switches on payouts; until then EventMart pays you manually.
          </span>
        </p>
      </div>

      {isOwner ? (
        <PayoutAccounts accounts={accounts} bankEnabled={payoutEncryptionReady()} />
      ) : (
        <section className="card flex items-start gap-3 p-6">
          <Lock size={18} className="mt-0.5 shrink-0 text-muted" aria-hidden />
          <div>
            <h2 className="font-medium text-white">Payout methods</h2>
            <p className="mt-0.5 text-sm text-muted">Only the business owner can see and change where money is paid. You can see the payment history below.</p>
          </div>
        </section>
      )}

      <section aria-labelledby="history-heading">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="history-heading" className="text-2xl font-semibold text-white">Payment history</h2>
            <p className="mt-0.5 text-sm text-muted">Advance, full and balance payments customers made, and refunds.</p>
          </div>
        </div>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <Segmented
            label="Payment filter"
            items={PAYMENT_VIEWS.map((v) => ({ href: href({ view: v === "app" ? null : v }), label: VIEW_LABEL[v], active: v === view, count: v === "app" ? summary.appPayments : undefined }))}
          />
          <PaymentsToolbar q={q} sort={sort} />
        </div>

        <Card className="overflow-hidden">
          {rows.length === 0 ? (
            <EmptyState
              title={q ? `No payments match “${q}”` : view === "refunds" ? "No refunds" : "No payments yet"}
              body={!q && view !== "refunds" ? "When a customer pays for a booking in the EventMart app, it shows up here instantly." : undefined}
            />
          ) : (
            <>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs text-muted">
                    <tr>
                      <th scope="col" className="px-6 py-4 font-normal">Payment</th>
                      <th scope="col" className="px-4 py-4 font-normal">Customer</th>
                      <th scope="col" className="px-4 py-4 font-normal">Status</th>
                      <th scope="col" className="px-4 py-4 font-normal">Payment date</th>
                      <th scope="col" className="px-4 py-4 text-right font-normal">Amount</th>
                      <th scope="col" className="px-4 py-4 font-normal">Payment for</th>
                      <th scope="col" className="px-4 py-4 font-normal">Method</th>
                      <th scope="col" className="w-14 px-4 py-4"><span className="sr-only">Open booking</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((p) => {
                      const w = when(p.at);
                      const refund = p.kind === "refund";
                      return (
                        <tr key={p.id} className="border-t border-line hover:bg-white/[0.03]">
                          <td className="px-6 py-3.5 font-mono text-xs text-muted">{p.ref}</td>
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-3">
                              <Initials name={p.customer} />
                              <span className="min-w-0">
                                <span className="block font-medium text-white">{p.customer}</span>
                                <span className="flex items-center gap-1 text-xs text-muted">
                                  {p.source === "app" ? <Smartphone size={12} aria-hidden /> : <Store size={12} aria-hidden />}
                                  {p.source === "app" ? "EventMart app" : "Walk-in"}
                                </span>
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3.5"><Chip status={p.status} refund={refund} /></td>
                          <td className="tabular px-4 py-3.5 text-fg">
                            {w.date}
                            <span className="block text-xs text-muted">{w.time}</span>
                          </td>
                          <td className={`tabular px-4 py-3.5 text-right font-medium ${refund ? "text-rose-300" : "text-white"}`}>
                            {refund ? "−" : ""}
                            {formatINR(p.amount)}
                          </td>
                          <td className="px-4 py-3.5 text-fg">
                            {PAYMENT_KIND_LABEL[p.kind] ?? p.kind}
                            <span className="block text-xs text-muted">Event {formatDate(p.eventDate)}</span>
                          </td>
                          <td className="px-4 py-3.5 text-fg">{PAYMENT_METHOD_LABEL[p.method] ?? p.method}</td>
                          <td className="px-4 py-3.5">
                            <Link href={`/orders/${p.bookingRef}`} aria-label={`Open booking ${p.bookingRef}`} title={`Booking ${p.bookingRef}`} className="flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-white/10 hover:text-white">
                              <ArrowUpRight size={17} aria-hidden />
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <ul className="divide-y divide-line md:hidden">
                {rows.map((p) => {
                  const w = when(p.at);
                  const refund = p.kind === "refund";
                  return (
                    <li key={p.id}>
                      <Link href={`/orders/${p.bookingRef}`} className="flex items-center gap-3 px-5 py-4 hover:bg-white/[0.03]">
                        <Initials name={p.customer} />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-2">
                            <span className="truncate font-medium text-white">{p.customer}</span>
                            <span className={`tabular font-medium ${refund ? "text-rose-300" : "text-white"}`}>{refund ? "−" : ""}{formatINR(p.amount)}</span>
                          </span>
                          <span className="mt-0.5 flex items-center justify-between gap-2 text-xs text-muted">
                            <span>{PAYMENT_KIND_LABEL[p.kind] ?? p.kind} · {PAYMENT_METHOD_LABEL[p.method] ?? p.method} · {w.date}</span>
                            <Chip status={p.status} refund={refund} />
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </Card>

        {pages > 1 ? (
          <nav className="mt-4 flex items-center justify-between text-sm" aria-label="Pages">
            <span className="text-muted">
              Showing <span className="tabular">{(page - 1) * PAYMENTS_PER_PAGE + 1}</span>–<span className="tabular">{Math.min(page * PAYMENTS_PER_PAGE, total)}</span> of{" "}
              <span className="tabular">{total}</span>
            </span>
            <span className="flex gap-2">
              {page > 1 ? (
                <Link href={href({ page: page - 1 === 1 ? null : page - 1 })} className="inline-flex items-center gap-1 rounded-full border border-line px-4 py-2 text-fg hover:bg-white/10">
                  <ChevronLeft size={16} aria-hidden /> Previous
                </Link>
              ) : null}
              {page < pages ? (
                <Link href={href({ page: page + 1 })} className="inline-flex items-center gap-1 rounded-full border border-line px-4 py-2 text-fg hover:bg-white/10">
                  Next <ChevronRight size={16} aria-hidden />
                </Link>
              ) : null}
            </span>
          </nav>
        ) : null}
      </section>
    </div>
  );
}
