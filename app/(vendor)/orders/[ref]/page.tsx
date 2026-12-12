import { notFound } from "next/navigation";
import { BackButton } from "@/components/BackButton";
import { CalendarDays, CircleX, Lock, Phone, Printer, Smartphone, Store, Users } from "lucide-react";
import { CancelBooking } from "@/components/orders/CancelBooking";
import { formatTime } from "@/lib/dates";
import { Card, CardTitle, Initials, StatusChip } from "@/components/ui";
import { requireVendor } from "@/lib/server/auth";
import { getOrder } from "@/lib/server/queries";
import { formatDate, formatDay, formatINR, todayIST } from "@/lib/format";

export async function generateMetadata({ params }: PageProps<"/orders/[ref]">) {
  return { title: `Order ${(await params).ref}` };
}

const PAY_OPTION: Record<string, string> = { advance: "Part payment", full: "Paid in full" };
const METHOD: Record<string, string> = {
  upi: "UPI",
  card: "Card",
  netbanking: "Net banking",
  cash: "Cash",
  bank_transfer: "Bank transfer",
  other: "Other",
};

export default async function OrderDetail({ params }: PageProps<"/orders/[ref]">) {
  const { ref } = await params;
  const { vendorId } = await requireVendor();
  const order = await getOrder(vendorId, ref);
  if (!order) notFound();

  const today = todayIST();
  const cancelled = order.status === "cancelled";
  const due = cancelled ? 0 : Math.max(0, order.total - order.amountPaid);
  const paidPct = order.total ? Math.min(100, Math.round((order.amountPaid / order.total) * 100)) : 0;

  return (
    <>
      <BackButton fallback="/orders" />

      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-[40px]">{formatDate(order.eventDate)}</h1>
            <StatusChip status={order.status} past={order.eventDate < today} />
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-3 py-1 text-xs text-fg ring-1 ring-line">
              {order.source === "vendor" ? <Store size={12} aria-hidden /> : <Smartphone size={12} aria-hidden />}
              {order.source === "vendor" ? "Walk-in / phone" : "EventMart app"}
            </span>
          </div>
          <p className="mt-2 text-sm text-muted">
            Ref <span className="font-mono text-fg">{order.ref}</span>
            {order.start ? ` · ${formatTime(order.start)} – ${formatTime(order.end)}` : ""} · booked {formatDate(order.createdAt)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {order.status === "confirmed" && order.eventDate >= today ? (
            <CancelBooking bookingRef={order.ref} refund={order.amountPaid} isApp={order.source === "app"} dateLabel={`${formatDate(order.eventDate)} · ${order.customer}`} />
          ) : null}
          <a
            href={`/print/orders/${order.ref}?print=1`}
            target="_blank"
            rel="noopener"
            className="inline-flex items-center gap-2 rounded-full bg-blue-600 px-5 py-2.5 text-sm font-medium text-[#ffffff] shadow-[0_8px_24px_-12px_rgba(37,99,235,0.8)] hover:bg-blue-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
          >
            <Printer size={16} aria-hidden /> Print acknowledgement
          </a>
          <button type="button" disabled title="Coming in the next milestone" className="cursor-not-allowed rounded-full bg-pill/40 px-5 py-2.5 text-sm font-medium text-ink/60">
            Mark completed
          </button>
        </div>
      </div>

      {order.status === "cancelled" ? (
        <div role="status" className="mb-5 flex gap-3 rounded-2xl bg-rose-500/10 px-5 py-4 ring-1 ring-rose-400/25">
          <CircleX size={18} className="mt-0.5 shrink-0 text-rose-300" aria-hidden />
          <div className="text-sm">
            <p className="font-medium text-rose-100">
              Cancelled {order.cancelledBy === "vendor" ? "by your business" : order.cancelledBy === "admin" ? "by EventMart" : "by the customer"}
              {order.cancelledAt ? ` on ${formatDate(order.cancelledAt)}` : ""}
            </p>
            {order.cancelReason ? <p className="mt-0.5 text-rose-100/80">Reason: {order.cancelReason}</p> : null}
            {order.refunded > 0 ? <p className="mt-0.5 text-rose-100/80">Refund recorded: {formatINR(order.refunded)}</p> : null}
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12 [&>*]:min-w-0">
        <Card className="overflow-hidden xl:col-span-8">
          <CardTitle className="px-7 pb-2 pt-6 text-2xl">Items</CardTitle>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted">
                <tr>
                  <th scope="col" className="px-7 py-3 font-normal">Item</th>
                  <th scope="col" className="px-4 py-3 text-right font-normal">Qty</th>
                  <th scope="col" className="px-4 py-3 text-right font-normal">Rate</th>
                  <th scope="col" className="px-7 py-3 text-right font-normal">Amount</th>
                </tr>
              </thead>
              <tbody>
                {order.lines.map((l, i) => (
                  <tr key={i} className="border-t border-line">
                    <td className="px-7 py-4">
                      <div className="font-medium text-white">{l.title}</div>
                      <div className="text-xs capitalize text-muted">{l.kind}</div>
                    </td>
                    <td className="tabular px-4 py-4 text-right text-fg">
                      {l.qty} {l.unit && l.unit !== "event" ? <span className="text-muted">{l.unit}{l.qty === 1 ? "" : "s"}</span> : null}
                    </td>
                    <td className="tabular px-4 py-4 text-right text-muted">{formatINR(l.unitPrice)}</td>
                    <td className="tabular px-7 py-4 text-right font-medium text-white">{formatINR(l.amount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-line">
                  <td colSpan={3} className="px-7 py-4 text-right text-muted">Total</td>
                  <td className="tabular px-7 py-4 text-right text-xl font-semibold text-white">{formatINR(order.total)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          {order.notes ? (
            <div className="mx-5 mb-5 rounded-2xl bg-white/[0.04] px-5 py-4 text-sm ring-1 ring-line">
              <div className="mb-1 font-medium text-white">Customer notes</div>
              <p className="whitespace-pre-line text-fg">{order.notes}</p>
            </div>
          ) : null}
        </Card>

        <div className="space-y-5 xl:col-span-4">
          <Card className="p-6 sm:p-7">
            <CardTitle className="text-2xl">Payment</CardTitle>
            <div className="mt-5">
              <div className="flex items-end justify-between">
                <div>
                  <div className="text-xs text-muted">{cancelled ? "Refunded" : "Balance due"}</div>
                  <div className="tabular text-3xl font-semibold text-white">{formatINR(cancelled ? order.refunded : due)}</div>
                </div>
                <div className="tabular text-sm text-muted">{cancelled ? "Cancelled" : `${paidPct}% paid`}</div>
              </div>
              <div className="mt-3 h-2.5 rounded-full bg-white/[0.06]" role="img" aria-label={`${paidPct}% paid`}>
                <div className={`h-2.5 rounded-full ${cancelled ? "bg-white/20" : "bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.5)]"}`} style={{ width: `${paidPct}%` }} />
              </div>
            </div>
            <dl className="mt-5 space-y-2.5 text-sm">
              <Row label="Plan" value={order.payOption ? PAY_OPTION[order.payOption] ?? order.payOption : "—"} />
              <Row label="Method" value={order.paymentMethod ? METHOD[order.paymentMethod] ?? order.paymentMethod : "—"} />
              <Row label="Paid" value={formatINR(order.amountPaid)} />
            </dl>
          </Card>

          <Card className="p-6 sm:p-7">
            <CardTitle className="text-2xl">Customer</CardTitle>
            <div className="mt-4 flex items-center gap-3">
              <Initials name={order.customer} />
              <div>
                <div className="font-medium text-white">{order.customer}</div>
                <div className="flex items-center gap-3 text-xs text-muted">
                  <span className="flex items-center gap-1"><CalendarDays size={13} aria-hidden /> {formatDay(order.eventDate)}</span>
                  {order.guests ? <span className="flex items-center gap-1"><Users size={13} aria-hidden /> {order.guests}</span> : null}
                </div>
              </div>
            </div>
            {order.source === "vendor" ? (
              <div className="mt-4 rounded-2xl bg-white/[0.04] p-3.5 text-sm ring-1 ring-line">
                {order.contactPhone ? (
                  <a href={`tel:+91${order.contactPhone}`} className="flex items-center gap-2 text-white hover:underline">
                    <Phone size={14} aria-hidden /> +91 {order.contactPhone.slice(0, 5)} {order.contactPhone.slice(5)}
                  </a>
                ) : (
                  <span className="text-muted">No phone saved</span>
                )}
                <p className="mt-1 text-xs text-muted">You added this booking, so its contact details are yours to see.</p>
              </div>
            ) : (
              <div className="mt-4 flex gap-2 rounded-2xl bg-white/[0.04] p-3.5 text-xs text-muted ring-1 ring-line">
                <Lock size={14} className="mt-0.5 shrink-0" aria-hidden />
                Phone and event address appear here for confirmed bookings once the app starts saving them with each booking.
              </div>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <dt className="text-muted">{label}</dt>
      <dd className="tabular font-medium text-white">{value}</dd>
    </div>
  );
}
