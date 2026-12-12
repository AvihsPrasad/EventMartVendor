import { notFound } from "next/navigation";
import { PrintActions } from "@/components/orders/PrintActions";
import { getBusiness, getCategories } from "@/lib/server/business";
import { getOrder, getOrderPayments } from "@/lib/server/queries";
import { formatTime } from "@/lib/dates";
import { formatDate, formatINR, todayIST } from "@/lib/format";
import { PAYMENT_KIND_LABEL, PAYMENT_METHOD_LABEL } from "@/lib/banks";

const STATUS: Record<string, { label: string; color: string }> = {
  confirmed: { label: "CONFIRMED", color: "#067647" },
  completed: { label: "COMPLETED", color: "#175CD3" },
  cancelled: { label: "CANCELLED", color: "#B42318" },
  requested: { label: "REQUESTED", color: "#B54708" },
  declined: { label: "DECLINED", color: "#B42318" },
  expired: { label: "EXPIRED", color: "#667085" },
};
const PAY_STATUS: Record<string, string> = { succeeded: "Paid", pending: "Pending", failed: "Failed", refunded: "Refunded" };
const PAY_OPTION: Record<string, string> = { advance: "Part payment (advance)", full: "Paid in full" };

/** "Monday" for a YYYY-MM-DD date (UTC math, no timezone shift). */
function weekday(ymd: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-IN", { weekday: "long", timeZone: "UTC" });
}

function stamp(s: string) {
  const [d, t = "00:00"] = s.split("T");
  return `${formatDate(d)}, ${formatTime(t)}`;
}

/**
 * Printable order acknowledgement (A4). Same data and PII rules as the order page: app customers appear as
 * "First L."; phone only for bookings the vendor added. Not a tax invoice.
 */
export async function AcknowledgementView({ vendorId, orderRef, auto }: { vendorId: number; orderRef: string; auto: boolean }) {
  const order = await getOrder(vendorId, orderRef);
  if (!order) notFound();
  const [business, categories, payments] = await Promise.all([getBusiness(vendorId), getCategories(), getOrderPayments(vendorId, order.id)]);
  if (!business) notFound();

  const today = todayIST();
  const status = order.status === "confirmed" && order.eventDate < today ? STATUS.completed : (STATUS[order.status] ?? STATUS.confirmed);
  const cancelled = order.status === "cancelled";
  const paid = payments.filter((p) => p.kind !== "refund" && p.status === "succeeded").reduce((s, p) => s + p.amount, 0) || order.amountPaid;
  const refunded = order.refunded;
  const due = cancelled ? 0 : Math.max(0, order.total - order.amountPaid);
  const category = categories.find((c) => c.id === business.categoryId)?.title ?? null;
  const phone = business.phone ? `+91 ${business.phone.slice(0, 5)} ${business.phone.slice(5)}` : null;
  const initials = business.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

  return (
    <div className="min-h-screen bg-[#eef0f4] px-4 py-8 text-[#101828] print:bg-[#ffffff] print:p-0">
      <style>{`@page { size: A4; margin: 0; } @media print { :root, html, body { background: #fff !important; background-image: none !important; } }`}</style>
      <PrintActions backHref={`/orders/${order.ref}`} auto={auto} />

      <article className="mx-auto max-w-[210mm] bg-[#ffffff] p-10 shadow-[0_10px_40px_-12px_rgba(16,24,40,0.25)] print:max-w-none print:p-[12mm] print:shadow-none" aria-label="Order acknowledgement">
        {/* Header: the vendor */}
        <header className="flex items-start justify-between gap-6 border-b-2 border-[#A4243B] pb-6 print:pb-4">
          <div className="flex items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-[#A4243B] text-lg font-semibold text-[#ffffff]" aria-hidden>
              {initials || "EM"}
            </div>
            <div>
              <h1 className="text-2xl font-semibold leading-tight">{business.name}</h1>
              {category ? <p className="text-sm text-[#475467]">{category}</p> : null}
              <p className="mt-1.5 max-w-[95mm] text-xs leading-relaxed text-[#475467]">
                {business.address}
                {business.city && !business.address.toLowerCase().includes(business.city.toLowerCase()) ? `, ${business.city}` : ""}
              </p>
              <p className="text-xs text-[#475467]">{[phone, business.email].filter(Boolean).join("  ·  ")}</p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#A4243B]">Order acknowledgement</p>
            <p className="mt-1 font-mono text-lg font-semibold">{order.ref}</p>
            <p className="text-xs text-[#475467]">Issued {formatDate(today)}</p>
            <p className="mt-2 inline-block rounded border-2 px-2 py-0.5 text-xs font-bold tracking-wider" style={{ color: status.color, borderColor: status.color }}>
              {status.label}
            </p>
          </div>
        </header>

        {/* Customer + event */}
        <section className="grid grid-cols-2 gap-8 py-6 print:py-4">
          <div>
            <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#667085]">Booked by</h2>
            <p className="font-medium">{order.customer}</p>
            {order.source === "vendor" && order.contactPhone ? (
              <p className="text-sm text-[#475467]">+91 {order.contactPhone.slice(0, 5)} {order.contactPhone.slice(5)}</p>
            ) : null}
            <p className="text-sm text-[#475467]">{order.source === "vendor" ? "Booked directly with the business" : "Booked on the EventMart app"}</p>
            <p className="text-sm text-[#475467]">Booked on {formatDate(order.createdAt)}</p>
          </div>
          <div>
            <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#667085]">Event</h2>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="text-[#667085]">Date</dt>
              <dd className="font-medium">{weekday(order.eventDate)}, {formatDate(order.eventDate)}</dd>
              {order.start ? (
                <>
                  <dt className="text-[#667085]">Time</dt>
                  <dd>{formatTime(order.start)} – {formatTime(order.end)}</dd>
                </>
              ) : null}
              {order.guests ? (
                <>
                  <dt className="text-[#667085]">Guests</dt>
                  <dd>{order.guests}</dd>
                </>
              ) : null}
            </dl>
          </div>
        </section>

        {/* Items */}
        <section>
          <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#667085]">Order details</h2>
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-[#f2f4f7] text-left text-xs text-[#475467]">
                <th scope="col" className="px-3 py-2 font-medium">#</th>
                <th scope="col" className="px-3 py-2 font-medium">Item</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Qty</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Rate</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody>
              {order.lines.map((l, i) => (
                <tr key={i} className="border-b border-[#eaecf0] [break-inside:avoid]">
                  <td className="px-3 py-2.5 print:py-1.5 align-top text-[#667085]">{i + 1}</td>
                  <td className="px-3 py-2.5 print:py-1.5">
                    <span className="font-medium">{l.title}</span>
                    <span className="block text-xs capitalize text-[#667085]">{l.kind}</span>
                  </td>
                  <td className="px-3 py-2.5 print:py-1.5 text-right tabular-nums">
                    {l.qty}
                    {l.unit && l.unit !== "event" ? ` ${l.unit}${l.qty === 1 ? "" : "s"}` : ""}
                  </td>
                  <td className="px-3 py-2.5 print:py-1.5 text-right tabular-nums">{formatINR(l.unitPrice)}</td>
                  <td className="px-3 py-2.5 print:py-1.5 text-right font-medium tabular-nums">{formatINR(l.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-3 flex justify-end">
            <dl className="w-[80mm] text-sm">
              <div className="flex justify-between border-b border-[#eaecf0] py-1.5">
                <dt className="font-semibold">Order total</dt>
                <dd className="font-semibold tabular-nums">{formatINR(order.total)}</dd>
              </div>
              <div className="flex justify-between py-1.5">
                <dt className="text-[#475467]">Paid</dt>
                <dd className="tabular-nums">{formatINR(paid)}</dd>
              </div>
              {refunded > 0 ? (
                <div className="flex justify-between py-1.5">
                  <dt className="text-[#475467]">Refunded</dt>
                  <dd className="tabular-nums text-[#B42318]">− {formatINR(refunded)}</dd>
                </div>
              ) : null}
              <div className="mt-1 flex justify-between rounded bg-[#f2f4f7] px-2 py-2">
                <dt className="font-semibold">{cancelled ? "Balance (cancelled)" : "Balance due"}</dt>
                <dd className="font-semibold tabular-nums">{formatINR(due)}</dd>
              </div>
            </dl>
          </div>
        </section>

        {/* Payments */}
        <section className="mt-6 print:mt-4 [break-inside:avoid]">
          <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#667085]">Payments</h2>
          <p className="mb-2 text-sm text-[#475467]">
            Plan: {order.payOption ? (PAY_OPTION[order.payOption] ?? order.payOption) : "—"}
            {order.paymentMethod ? ` · Method: ${PAYMENT_METHOD_LABEL[order.paymentMethod] ?? order.paymentMethod}` : ""}
          </p>
          {payments.length ? (
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-[#f2f4f7] text-left text-xs text-[#475467]">
                  <th scope="col" className="px-3 py-2 font-medium">Date</th>
                  <th scope="col" className="px-3 py-2 font-medium">Payment ID</th>
                  <th scope="col" className="px-3 py-2 font-medium">For</th>
                  <th scope="col" className="px-3 py-2 font-medium">Method</th>
                  <th scope="col" className="px-3 py-2 font-medium">Status</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id} className="border-b border-[#eaecf0]">
                    <td className="px-3 py-2">{stamp(p.at)}</td>
                    <td className="px-3 py-2 font-mono text-xs">{p.ref}</td>
                    <td className="px-3 py-2">{PAYMENT_KIND_LABEL[p.kind] ?? p.kind}</td>
                    <td className="px-3 py-2">{PAYMENT_METHOD_LABEL[p.method] ?? p.method}</td>
                    <td className="px-3 py-2">{PAY_STATUS[p.status] ?? p.status}</td>
                    <td className={`px-3 py-2 text-right tabular-nums ${p.kind === "refund" ? "text-[#B42318]" : ""}`}>
                      {p.kind === "refund" ? "− " : ""}
                      {formatINR(p.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-sm text-[#667085]">No payments recorded yet.</p>
          )}
        </section>

        {cancelled ? (
          <section className="mt-6 rounded border border-[#fda29b] bg-[#fef3f2] p-3 text-sm text-[#912018] [break-inside:avoid]">
            <p className="font-semibold">
              Cancelled {order.cancelledBy === "vendor" ? "by the business" : order.cancelledBy === "admin" ? "by EventMart" : "by the customer"}
              {order.cancelledAt ? ` on ${formatDate(order.cancelledAt)}` : ""}
            </p>
            {order.cancelReason ? <p>Reason: {order.cancelReason}</p> : null}
          </section>
        ) : null}

        {order.notes ? (
          <section className="mt-6 print:mt-4 [break-inside:avoid]">
            <h2 className="mb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#667085]">Customer notes</h2>
            <p className="whitespace-pre-line text-sm">{order.notes}</p>
          </section>
        ) : null}

        {business.policies.length ? (
          <section className="mt-6 print:mt-4 [break-inside:avoid]">
            <h2 className="mb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#667085]">Terms &amp; policies</h2>
            <ol className="list-decimal space-y-0.5 pl-5 text-xs text-[#475467]">
              {business.policies.map((p, i) => (
                <li key={i}>{p}</li>
              ))}
            </ol>
          </section>
        ) : null}

        <footer className="mt-10 print:mt-6 flex items-end justify-between gap-6 border-t border-[#eaecf0] pt-4 [break-inside:avoid]">
          <p className="max-w-[110mm] text-[11px] leading-relaxed text-[#667085]">
            This acknowledges the booking above. It is computer-generated and is not a tax invoice. Please quote ref{" "}
            <span className="font-mono">{order.ref}</span> in all communication. Booked through EventMart.
          </p>
          <div className="text-center">
            <div className="h-10 w-44 border-b border-[#98a2b3]" />
            <p className="mt-1 text-[11px] text-[#667085]">For {business.name}</p>
          </div>
        </footer>
      </article>
    </div>
  );
}
