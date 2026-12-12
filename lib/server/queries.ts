import "server-only";
import { sql } from "./db";
import { displayName } from "./calendar";

// Every function takes vendorId from requireVendor(). Never pass an id from the URL or a form.

export type OrderStatus = "confirmed" | "cancelled" | "completed" | "requested" | "declined" | "expired";

export type OrderRow = {
  id: number;
  ref: string;
  eventDate: string; // YYYY-MM-DD
  guests: number | null;
  total: number;
  amountPaid: number;
  status: OrderStatus;
  createdAt: string; // YYYY-MM-DD (IST)
  customer: string; // app: first name + last initial (PII rule V3); vendor booking: name the vendor entered
  source: "app" | "vendor";
};

export type OrderLine = { kind: string; title: string; qty: number; unit: string; unitPrice: number; amount: number };

export type OrderDetail = OrderRow & {
  lines: OrderLine[];
  payOption: string | null;
  paymentMethod: string | null;
  notes: string | null;
  cancelledAt: string | null;
  cancelledBy: "customer" | "vendor" | "admin" | null;
  cancelReason: string | null;
  refunded: number;
  /** Only for bookings the vendor took themselves (their own customer data). App contacts: see SECURITY.md V3. */
  contactPhone: string | null;
  start: string | null;
  end: string | null;
};

function mapRow(r: Record<string, unknown>): OrderRow {
  return {
    id: Number(r.id),
    ref: String(r.ref),
    eventDate: String(r.event_date),
    guests: r.guests === null ? null : Number(r.guests),
    total: Number(r.total ?? 0),
    amountPaid: Number(r.amount_paid ?? 0),
    status: r.status as OrderStatus,
    createdAt: String(r.created_at),
    customer: displayName(r),
    source: r.source === "vendor" ? "vendor" : "app",
  };
}

export const ORDER_TABS = ["upcoming", "past", "cancelled", "all"] as const;
export type OrderTab = (typeof ORDER_TABS)[number];

export async function listOrders(vendorId: number, tab: OrderTab, today: string, q: string): Promise<OrderRow[]> {
  const term = q.trim().slice(0, 40);
  const like = term ? `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%` : null;
  const rows = await sql`
    SELECT b.id, b.ref, to_char(b.event_date, 'YYYY-MM-DD') AS event_date, b.guests, b.total, b.amount_paid,
           b.status, to_char(b.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS created_at, u.firstname, u.lastname, b.source, b.contact_name
    FROM bookings b
    LEFT JOIN users u ON u.clerk_id = b.user_clerk_id
    WHERE b.vendor_id = ${vendorId}
      AND (
        ${tab} = 'all'
        OR (${tab} = 'upcoming'  AND b.status = 'confirmed' AND b.event_date >= ${today}::date)
        OR (${tab} = 'past'      AND b.status IN ('confirmed', 'completed') AND b.event_date < ${today}::date)
        OR (${tab} = 'cancelled' AND b.status = 'cancelled')
      )
      AND (${like}::text IS NULL OR b.ref ILIKE ${like} OR u.firstname ILIKE ${like} OR u.lastname ILIKE ${like} OR b.contact_name ILIKE ${like})
    ORDER BY CASE WHEN ${tab} = 'upcoming' THEN b.event_date END ASC,
             b.event_date DESC, b.created_at DESC
    LIMIT 100`;
  return rows.map(mapRow);
}

export async function orderCounts(vendorId: number, today: string): Promise<Record<OrderTab, number>> {
  const [r] = await sql`
    SELECT count(*) FILTER (WHERE status = 'confirmed' AND event_date >= ${today}::date)::int AS upcoming,
           count(*) FILTER (WHERE status IN ('confirmed','completed') AND event_date < ${today}::date)::int AS past,
           count(*) FILTER (WHERE status = 'cancelled')::int AS cancelled,
           count(*)::int AS all
    FROM bookings WHERE vendor_id = ${vendorId}`;
  return { upcoming: r.upcoming, past: r.past, cancelled: r.cancelled, all: r.all };
}

/** Looked up by (ref, vendor_id): another vendor's ref is simply not found. */
export async function getOrder(vendorId: number, ref: string): Promise<OrderDetail | null> {
  if (!/^[A-Z0-9-]{4,20}$/i.test(ref)) return null;
  const [r] = await sql`
    SELECT b.id, b.ref, to_char(b.event_date, 'YYYY-MM-DD') AS event_date, b.guests, b.total, b.amount_paid,
           b.status, to_char(b.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS created_at, b.lines, b.pay_option, b.payment_method, b.notes, b.cancelled_at,
           to_char(b.cancelled_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS cancelled_day, b.cancelled_by, b.cancel_reason,
           (SELECT coalesce(sum(p.amount), 0) FROM payments p WHERE p.booking_id = b.id AND p.kind = 'refund') AS refunded,
           u.firstname, u.lastname, b.source, b.contact_name,
           CASE WHEN b.source = 'vendor' THEN b.contact_phone END AS contact_phone,
           to_char(b.start_time, 'HH24:MI') AS start_time, to_char(b.end_time, 'HH24:MI') AS end_time
    FROM bookings b
    LEFT JOIN users u ON u.clerk_id = b.user_clerk_id
    WHERE b.vendor_id = ${vendorId} AND b.ref = ${ref.toUpperCase()}`;
  if (!r) return null;
  const lines = Array.isArray(r.lines) ? (r.lines as Record<string, unknown>[]) : [];
  return {
    ...mapRow(r),
    lines: lines.map((l) => ({
      kind: String(l.kind ?? ""),
      title: String(l.title ?? ""),
      qty: Number(l.qty ?? 1),
      unit: String(l.unit ?? ""),
      unitPrice: Number(l.unitPrice ?? 0),
      amount: Number(l.amount ?? 0),
    })),
    payOption: r.pay_option ?? null,
    paymentMethod: r.payment_method ?? null,
    notes: r.notes ?? null,
    cancelledAt: r.cancelled_day ? String(r.cancelled_day) : null,
    cancelledBy: r.cancelled_by ?? null,
    cancelReason: r.cancel_reason ?? null,
    refunded: Number(r.refunded ?? 0),
    contactPhone: r.contact_phone ?? null,
    start: r.start_time ?? null,
    end: r.end_time ?? null,
  };
}

export type DashboardStats = {
  upcoming: number;
  next7: number;
  monthRevenue: number;
  rating: number | null;
  reviewCount: number;
  openEnquiries: number;
  packages: number;
  blockedDays: number;
};

export async function dashboardStats(vendorId: number, today: string): Promise<DashboardStats> {
  const [b] = await sql`
    SELECT count(*) FILTER (WHERE status = 'confirmed' AND event_date >= ${today}::date)::int AS upcoming,
           count(*) FILTER (WHERE status = 'confirmed' AND event_date BETWEEN ${today}::date AND ${today}::date + 6)::int AS next7,
           coalesce(sum(total) FILTER (WHERE status <> 'cancelled'
             AND date_trunc('month', created_at AT TIME ZONE 'Asia/Kolkata') = date_trunc('month', ${today}::date)), 0)::float AS month_revenue
    FROM bookings WHERE vendor_id = ${vendorId}`;
  const [v] = await sql`
    SELECT v.rating, v.review_count,
           (SELECT count(*)::int FROM enquiries e WHERE e.vendor_id = v.v_id AND e.status = 'open') AS open_enquiries,
           (SELECT count(*)::int FROM packages p WHERE p.vendor_id = v.v_id) AS packages,
           (SELECT count(*)::int FROM vendor_availability a WHERE a.vendor_id = v.v_id AND a.day >= ${today}::date) AS blocked
    FROM vendors v WHERE v.v_id = ${vendorId}`;
  return {
    upcoming: b.upcoming,
    next7: b.next7,
    monthRevenue: Number(b.month_revenue),
    rating: v?.rating === null || v?.rating === undefined ? null : Number(v.rating),
    reviewCount: Number(v?.review_count ?? 0),
    openEnquiries: v?.open_enquiries ?? 0,
    packages: v?.packages ?? 0,
    blockedDays: v?.blocked ?? 0,
  };
}

export async function upcomingOrders(vendorId: number, today: string, limit = 5): Promise<OrderRow[]> {
  const rows = await sql`
    SELECT b.id, b.ref, to_char(b.event_date, 'YYYY-MM-DD') AS event_date, b.guests, b.total, b.amount_paid,
           b.status, to_char(b.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS created_at, u.firstname, u.lastname, b.source, b.contact_name
    FROM bookings b LEFT JOIN users u ON u.clerk_id = b.user_clerk_id
    WHERE b.vendor_id = ${vendorId} AND b.status = 'confirmed' AND b.event_date >= ${today}::date
    ORDER BY b.event_date, b.created_at
    LIMIT ${limit}`;
  return rows.map(mapRow);
}

export const RANGES = [12, 6, 3] as const;
export type Range = (typeof RANGES)[number];

export type TrendPoint = { ym: string; value: number; count: number; cumulative: number };

/** Booked value per month (by booking date, IST), cancelled excluded, for the last `months` months incl. this one. */
export async function revenueTrend(vendorId: number, today: string, months: Range): Promise<TrendPoint[]> {
  const rows = await sql`
    SELECT to_char(m, 'YYYY-MM') AS ym,
           coalesce(sum(b.total), 0)::float AS value,
           count(b.id)::int AS n
    FROM generate_series(
           date_trunc('month', ${today}::date) - make_interval(months => ${months - 1}),
           date_trunc('month', ${today}::date),
           interval '1 month') AS m
    LEFT JOIN bookings b
      ON b.vendor_id = ${vendorId}
     AND b.status <> 'cancelled'
     AND date_trunc('month', b.created_at AT TIME ZONE 'Asia/Kolkata') = m
    GROUP BY m ORDER BY m`;
  let run = 0;
  return rows.map((r) => {
    run += Number(r.value);
    return { ym: String(r.ym), value: Number(r.value), count: Number(r.n), cumulative: run };
  });
}

export type MixSlice = { key: string; label: string; amount: number };

const KIND_LABEL: Record<string, string> = { hall: "Halls", menu: "Catering menus", service: "Services" };

/** Booked value split by line kind (hall / menu / service / other) over the same window as the trend. */
export async function serviceMix(vendorId: number, today: string, months: Range): Promise<MixSlice[]> {
  const rows = await sql`
    SELECT coalesce(l->>'kind', 'other') AS kind, sum((l->>'amount')::numeric)::float AS amount
    FROM bookings b
    CROSS JOIN LATERAL jsonb_array_elements(b.lines::jsonb) AS l
    WHERE b.vendor_id = ${vendorId}
      AND b.status <> 'cancelled'
      AND b.created_at AT TIME ZONE 'Asia/Kolkata' >= date_trunc('month', ${today}::date) - make_interval(months => ${months - 1})
    GROUP BY 1 ORDER BY 2 DESC`;
  // Known kinds keep fixed slots (color follows the entity); anything else folds into "Other".
  const out = new Map<string, MixSlice>();
  for (const r of rows) {
    const key = KIND_LABEL[r.kind] ? String(r.kind) : "other";
    const prev = out.get(key);
    out.set(key, { key, label: KIND_LABEL[key] ?? "Other", amount: (prev?.amount ?? 0) + Number(r.amount) });
  }
  return ["hall", "menu", "service", "other"].flatMap((k) => (out.has(k) ? [out.get(k)!] : []));
}

export type RecentOrder = OrderRow & { kinds: string[] };

export async function recentOrders(vendorId: number, limit = 6): Promise<RecentOrder[]> {
  const rows = await sql`
    SELECT b.id, b.ref, to_char(b.event_date, 'YYYY-MM-DD') AS event_date, b.guests, b.total, b.amount_paid,
           b.status, to_char(b.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS created_at,
           u.firstname, u.lastname, b.source, b.contact_name,
           (SELECT array_agg(DISTINCT l->>'kind') FROM jsonb_array_elements(b.lines::jsonb) l) AS kinds
    FROM bookings b LEFT JOIN users u ON u.clerk_id = b.user_clerk_id
    WHERE b.vendor_id = ${vendorId}
    ORDER BY b.created_at DESC
    LIMIT ${limit}`;
  return rows.map((r) => ({ ...mapRow(r), kinds: ((r.kinds as string[] | null) ?? []).filter(Boolean) }));
}

/** New bookings in the last 48 h (drives the bell dot until vendor_notifications exists). */
export async function newBookingsCount(vendorId: number): Promise<number> {
  const [r] = await sql`
    SELECT count(*)::int AS n FROM bookings
    WHERE vendor_id = ${vendorId} AND created_at > now() - interval '48 hours'`;
  return r.n;
}

export type StatusDecision = { action: string; reason: string | null; daysAgo: number };

/** Latest admin decision on this business (approve / reject / suspend / reactivate), for the portal banner. */
export async function latestStatusDecision(vendorId: number): Promise<StatusDecision | null> {
  const [row] = (await sql`
    SELECT action, after->>'reason' AS reason, (current_date - (created_at AT TIME ZONE 'Asia/Kolkata')::date)::int AS "daysAgo"
    FROM audit_log
    WHERE vendor_id = ${vendorId} AND actor_type = 'admin'
      AND action IN ('business.approve', 'business.reject', 'business.suspend', 'business.reactivate')
    ORDER BY created_at DESC LIMIT 1`) as StatusDecision[];
  return row ?? null;
}

export type OrderPayment = { id: number; ref: string; kind: string; method: string; status: string; amount: number; at: string };

/** Payments recorded against one booking of this business, oldest first (for the order acknowledgement). */
export async function getOrderPayments(vendorId: number, bookingId: number): Promise<OrderPayment[]> {
  const rows = await sql`
    SELECT p.id, p.gateway_ref, p.kind, p.method, p.status, p.amount,
           to_char(p.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD"T"HH24:MI') AS at
    FROM payments p JOIN bookings b ON b.id = p.booking_id
    WHERE p.booking_id = ${bookingId} AND b.vendor_id = ${vendorId}
    ORDER BY p.created_at, p.id`;
  return rows.map((r) => ({
    id: Number(r.id),
    ref: r.gateway_ref ? String(r.gateway_ref) : `PAY-${r.id}`,
    kind: String(r.kind),
    method: String(r.method),
    status: String(r.status),
    amount: Number(r.amount),
    at: String(r.at),
  }));
}
