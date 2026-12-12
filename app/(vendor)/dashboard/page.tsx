import Link from "next/link";
import { ArrowUpRight, CalendarDays, Users } from "lucide-react";
import { Card, CardTitle, EmptyState, Initials, PageHeader, Segmented, StatusChip } from "@/components/ui";
import { RevenueChart } from "@/components/RevenueChart";
import { requireVendor } from "@/lib/server/auth";
import {
  dashboardStats,
  RANGES,
  recentOrders,
  revenueTrend,
  serviceMix,
  upcomingOrders,
  type MixSlice,
  type OrderRow,
  type Range,
  type RecentOrder,
} from "@/lib/server/queries";
import { formatDate, formatDay, formatINR, todayIST } from "@/lib/format";

export const metadata = { title: "Dashboard" };

const RANGE_LABEL: Record<Range, string> = { 12: "1 year", 6: "6 months", 3: "3 months" };
const KIND_TYPE: Record<string, string> = { hall: "Hall", menu: "Menu", service: "Service" };

export default async function Dashboard({ searchParams }: PageProps<"/dashboard">) {
  const sp = await searchParams;
  const range: Range = (RANGES as readonly number[]).includes(Number(sp.range)) ? (Number(sp.range) as Range) : 6;
  const { vendorId, vendor } = await requireVendor();
  const today = todayIST();
  const [stats, trend, mix, recent, next] = await Promise.all([
    dashboardStats(vendorId, today),
    revenueTrend(vendorId, today, range),
    serviceMix(vendorId, today, range),
    recentOrders(vendorId, 6),
    upcomingOrders(vendorId, today, 1),
  ]);
  const periodTotal = trend.reduce((s, p) => s + p.value, 0);
  const periodCount = trend.reduce((s, p) => s + p.count, 0);

  return (
    <>
      <PageHeader title="Dashboard" subtitle={`${vendor.name}${vendor.category ? ` · ${vendor.category}` : ""}`}>
        <div className="flex flex-wrap gap-2">
          <StatPill label="Upcoming" value={String(stats.upcoming)} />
          <StatPill label="Rating" value={stats.rating === null ? "New" : stats.rating.toFixed(1)} />
          <StatPill label="Open enquiries" value={String(stats.openEnquiries)} />
        </div>
      </PageHeader>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12 [&>*]:min-w-0">
        {/* Bookings value */}
        <Card className="p-5 sm:p-7 xl:col-span-8">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="text-2xl">Bookings value</CardTitle>
            <Segmented
              label="Time range"
              items={RANGES.map((r) => ({ href: `/dashboard?range=${r}`, label: RANGE_LABEL[r], active: r === range }))}
            />
          </div>
          <RevenueChart points={trend} />
          <div className="mt-4 flex flex-wrap gap-x-8 gap-y-1 text-sm text-muted">
            <span>
              {RANGE_LABEL[range]} total <span className="tabular ml-1.5 font-medium text-white">{formatINR(periodTotal)}</span>
            </span>
            <span>
              Bookings <span className="tabular ml-1.5 font-medium text-white">{periodCount}</span>
            </span>
            <span>
              Monthly average <span className="tabular ml-1.5 font-medium text-white">{formatINR(periodTotal / range)}</span>
            </span>
          </div>
        </Card>

        {/* Next event: the reference's "card" */}
        <Card className="flex flex-col p-5 sm:p-7 xl:col-span-4">
          <CardTitle className="text-2xl">Next event</CardTitle>
          <NextEventCard order={next[0]} />
          <dl className="mt-5 grid grid-cols-3 gap-3 text-center">
            <MiniStat label="Next 7 days" value={String(stats.next7)} />
            <MiniStat label="Packages" value={String(stats.packages)} />
            <MiniStat label="Blocked days" value={String(stats.blockedDays)} />
          </dl>
        </Card>

        {/* Recent bookings */}
        <Card className="self-start overflow-hidden xl:col-span-8">
          <div className="flex items-center justify-between px-5 pb-2 pt-6 sm:px-7">
            <CardTitle className="text-2xl">Recent bookings</CardTitle>
            <Link href="/orders?tab=all" className="rounded-full border border-line bg-white/[0.04] px-4 py-2 text-sm text-fg hover:bg-white/10">
              See all
            </Link>
          </div>
          <RecentTable rows={recent} today={today} />
        </Card>

        {/* Revenue by service */}
        <Card className="p-5 sm:p-7 xl:col-span-4">
          <CardTitle className="text-2xl">By service</CardTitle>
          <ServiceMix slices={mix} rangeLabel={RANGE_LABEL[range]} />
        </Card>
      </div>
    </>
  );
}

function StatPill({ label, value }: { label: string; value: string }) {
  return (
    <span className="flex items-center gap-2 rounded-full border border-line bg-white/[0.04] px-4 py-2 text-sm text-muted">
      {label} <span className="tabular font-medium text-white">{value}</span>
    </span>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-white/[0.04] px-2 py-3 ring-1 ring-line">
      <dd className="tabular text-xl font-semibold text-white">{value}</dd>
      <dt className="mt-0.5 text-xs text-muted">{label}</dt>
    </div>
  );
}

function NextEventCard({ order }: { order?: OrderRow }) {
  return (
    <div className="theme-dark relative mt-5 flex-1 overflow-hidden rounded-[24px] p-6 shadow-[0_24px_48px_-20px_rgba(164,36,59,0.65)] ring-1 ring-white/10"
      style={{ background: "radial-gradient(120% 90% at 85% 0%, #E5628A 0%, #A4243B 38%, #4A1430 70%, #1A1F3A 100%)" }}
    >
      {/* Rings watermark */}
      <svg className="pointer-events-none absolute -bottom-10 -right-12 opacity-15" width="220" height="136" viewBox="0 0 52 32" aria-hidden>
        <circle cx="19" cy="17" r="11" fill="none" stroke="#fff" strokeWidth="1.5" />
        <circle cx="33" cy="17" r="11" fill="none" stroke="#fff" strokeWidth="1.5" />
      </svg>
      {order ? (
        <Link href={`/orders/${order.ref}`} className="relative block focus:outline-none">
          <div className="flex items-center justify-between">
            <span className="rounded-full bg-emerald-300 px-3 py-1 text-xs font-semibold text-emerald-950">Confirmed</span>
            <span className="font-mono text-xs text-white/70">{order.ref}</span>
          </div>
          <div className="mt-8 flex items-center gap-2 text-sm text-white/80">
            <CalendarDays size={16} aria-hidden /> {formatDay(order.eventDate)}
            {order.guests ? (
              <>
                <Users size={16} className="ml-3" aria-hidden /> {order.guests} guests
              </>
            ) : null}
          </div>
          <div className="mt-1 text-lg font-medium text-white">{order.customer}</div>
          <div className="mt-6 text-sm text-white/70">Order value</div>
          <div className="tabular text-4xl font-semibold tracking-tight text-white">{formatINR(order.total)}</div>
          <div className="mt-1 text-sm text-white/80">
            Balance due <span className="tabular font-medium text-white">{formatINR(Math.max(0, order.total - order.amountPaid))}</span>
          </div>
          <span className="absolute bottom-0 right-0 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white">
            <ArrowUpRight size={18} aria-hidden />
            <span className="sr-only">Open order</span>
          </span>
        </Link>
      ) : (
        <div className="relative flex h-full min-h-[220px] flex-col justify-end">
          <div className="text-lg font-medium text-white">No upcoming events</div>
          <p className="mt-1 text-sm text-white/75">New bookings from the EventMart app appear here instantly.</p>
        </div>
      )}
    </div>
  );
}

function RecentTable({ rows, today }: { rows: RecentOrder[]; today: string }) {
  if (rows.length === 0) {
    return <EmptyState title="No bookings yet" body="When customers book you in the EventMart app, they show up here." />;
  }
  const type = (r: RecentOrder) => r.kinds.map((k) => KIND_TYPE[k] ?? "Other").join(" + ") || "—";
  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted">
            <tr>
              <th scope="col" className="px-7 py-3 font-normal">Customer</th>
              <th scope="col" className="px-4 py-3 font-normal">Status</th>
              <th scope="col" className="px-4 py-3 font-normal">Type</th>
              <th scope="col" className="px-4 py-3 text-right font-normal">Event</th>
              <th scope="col" className="px-4 py-3 text-right font-normal">Sum</th>
              <th scope="col" className="w-14 px-4 py-3"><span className="sr-only">Open</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-line hover:bg-white/[0.03]">
                <td className="px-7 py-3.5">
                  <div className="flex items-center gap-3">
                    <Initials name={r.customer} />
                    <div>
                      <div className="font-medium text-white">{r.customer}</div>
                      <div className="text-xs text-muted">Booked {formatDate(r.createdAt)}</div>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3.5"><StatusChip status={r.status} past={r.eventDate < today} /></td>
                <td className="px-4 py-3.5 text-fg">{type(r)}</td>
                <td className="tabular px-4 py-3.5 text-right text-fg">{formatDate(r.eventDate)}</td>
                <td className="tabular px-4 py-3.5 text-right font-medium text-white">{formatINR(r.total)}</td>
                <td className="px-4 py-3.5">
                  <Link href={`/orders/${r.ref}`} className="flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-white/10 hover:text-white" aria-label={`Open order ${r.ref}`}>
                    <ArrowUpRight size={18} aria-hidden />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="md:hidden">
        {rows.map((r) => (
          <li key={r.id} className="border-t border-line">
            <Link href={`/orders/${r.ref}`} className="flex items-center gap-3 px-5 py-3.5">
              <Initials name={r.customer} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium text-white">{r.customer}</div>
                <div className="text-xs text-muted">{formatDate(r.eventDate)} · {type(r)}</div>
              </div>
              <div className="text-right">
                <div className="tabular font-medium text-white">{formatINR(r.total)}</div>
                <StatusChip status={r.status} past={r.eventDate < today} />
              </div>
            </Link>
          </li>
        ))}
      </ul>
      <div className="h-3" />
    </>
  );
}

const MIX_COLOR: Record<string, string> = { hall: "var(--color-viz-1)", menu: "var(--color-viz-2)", service: "var(--color-viz-3)", other: "var(--color-viz-4)" };

function ServiceMix({ slices, rangeLabel }: { slices: MixSlice[]; rangeLabel: string }) {
  const total = slices.reduce((s, x) => s + x.amount, 0);
  if (total === 0) {
    return <EmptyState title="Nothing booked yet" body={`No bookings in the last ${rangeLabel}.`} />;
  }
  return (
    <>
      <p className="mt-4 text-sm text-muted">
        Booked <span className="tabular font-medium text-white">{formatINR(total)}</span> in the last {rangeLabel}
      </p>
      {/* Segmented bar: 2px surface gaps, rounded ends */}
      <div className="mt-4 flex h-2.5 gap-0.5" role="img" aria-label={slices.map((s) => `${s.label} ${Math.round((s.amount / total) * 100)}%`).join(", ")}>
        {slices.map((s) => (
          <div key={s.key} className="rounded-full" style={{ width: `${(s.amount / total) * 100}%`, background: MIX_COLOR[s.key], boxShadow: `0 0 12px ${MIX_COLOR[s.key]}66` }} />
        ))}
      </div>
      <ul className="mt-5 space-y-2.5">
        {slices.map((s) => (
          <li key={s.key} className="flex items-center gap-3 rounded-2xl bg-white/[0.04] px-4 py-3 ring-1 ring-line">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: MIX_COLOR[s.key] }} aria-hidden />
            <div className="min-w-0 flex-1">
              <div className="font-medium text-white">{s.label}</div>
              <div className="tabular text-xs text-muted">{formatINR(s.amount)}</div>
            </div>
            <span className="tabular text-sm font-medium text-fg">{Math.round((s.amount / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </>
  );
}
