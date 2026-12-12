import Link from "next/link";
import { ArrowUpRight, Search } from "lucide-react";
import { Card, EmptyState, Initials, PageHeader, Segmented, StatusChip } from "@/components/ui";
import { requireVendor } from "@/lib/server/auth";
import { listOrders, orderCounts, ORDER_TABS, type OrderTab } from "@/lib/server/queries";
import { formatDate, formatINR, todayIST } from "@/lib/format";

export const metadata = { title: "Orders" };

const LABELS: Record<OrderTab, string> = { upcoming: "Upcoming", past: "Past", cancelled: "Cancelled", all: "All" };

export default async function Orders({ searchParams }: PageProps<"/orders">) {
  const sp = await searchParams;
  const tab: OrderTab = ORDER_TABS.includes(sp.tab as OrderTab) ? (sp.tab as OrderTab) : "upcoming";
  const q = typeof sp.q === "string" ? sp.q : "";
  const { vendorId } = await requireVendor();
  const today = todayIST();
  const [orders, counts] = await Promise.all([listOrders(vendorId, tab, today, q), orderCounts(vendorId, today)]);
  const href = (t: OrderTab) => `/orders?tab=${t}${q ? `&q=${encodeURIComponent(q)}` : ""}`;

  return (
    <>
      <PageHeader title="Orders" subtitle="Bookings customers made in the EventMart app." />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Segmented label="Order status" items={ORDER_TABS.map((t) => ({ href: href(t), label: LABELS[t], active: t === tab, count: counts[t] }))} />
        <form className="flex w-full items-center gap-2 rounded-full border border-line bg-white/[0.04] px-4 sm:w-80" role="search">
          <input type="hidden" name="tab" value={tab} />
          <Search size={17} className="shrink-0 text-muted" aria-hidden />
          <input
            name="q"
            defaultValue={q}
            maxLength={40}
            placeholder="Search ref or customer"
            aria-label="Search orders"
            className="min-w-0 flex-1 bg-transparent py-2.5 text-sm text-white placeholder:text-muted focus:outline-none"
          />
        </form>
      </div>

      <Card className="overflow-hidden">
        {orders.length === 0 ? (
          <EmptyState
            title={q ? `No orders match “${q}”` : `No ${LABELS[tab].toLowerCase()} orders`}
            body={tab === "upcoming" && !q ? "When a customer books you in the app, it appears here instantly." : undefined}
          />
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-muted">
                  <tr>
                    <th scope="col" className="px-7 py-4 font-normal">Customer</th>
                    <th scope="col" className="px-4 py-4 font-normal">Event date</th>
                    <th scope="col" className="px-4 py-4 font-normal">Ref</th>
                    <th scope="col" className="px-4 py-4 text-right font-normal">Guests</th>
                    <th scope="col" className="px-4 py-4 text-right font-normal">Total</th>
                    <th scope="col" className="px-4 py-4 text-right font-normal">Paid</th>
                    <th scope="col" className="px-4 py-4 font-normal">Status</th>
                    <th scope="col" className="w-14 px-4 py-4"><span className="sr-only">Open</span></th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((o) => (
                    <tr key={o.id} className="relative border-t border-line hover:bg-white/[0.03]">
                      <td className="px-7 py-3.5">
                        <div className="flex items-center gap-3">
                          <Initials name={o.customer} />
                          <span className="font-medium text-white">{o.customer}</span>
                        </div>
                      </td>
                      <td className="tabular px-4 py-3.5 text-fg">{formatDate(o.eventDate)}</td>
                      <td className="px-4 py-3.5 font-mono text-xs text-muted">{o.ref}</td>
                      <td className="tabular px-4 py-3.5 text-right text-fg">{o.guests ?? "—"}</td>
                      <td className="tabular px-4 py-3.5 text-right font-medium text-white">{formatINR(o.total)}</td>
                      <td className="tabular px-4 py-3.5 text-right text-muted">{formatINR(o.amountPaid)}</td>
                      <td className="px-4 py-3.5"><StatusChip status={o.status} past={o.eventDate < today} /></td>
                      <td className="px-4 py-3.5">
                        <Link
                          href={`/orders/${o.ref}`}
                          className="flex h-9 w-9 items-center justify-center rounded-full text-muted after:absolute after:inset-0 hover:bg-white/10 hover:text-white"
                          aria-label={`Open order ${o.ref}`}
                        >
                          <ArrowUpRight size={18} aria-hidden />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="md:hidden">
              {orders.map((o, i) => (
                <li key={o.id} className={i ? "border-t border-line" : ""}>
                  <Link href={`/orders/${o.ref}`} className="flex items-center gap-3 px-5 py-4">
                    <Initials name={o.customer} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium text-white">{o.customer}</div>
                      <div className="text-xs text-muted">{formatDate(o.eventDate)} · {o.ref}</div>
                    </div>
                    <div className="text-right">
                      <div className="tabular font-medium text-white">{formatINR(o.total)}</div>
                      <StatusChip status={o.status} past={o.eventDate < today} />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
    </>
  );
}
