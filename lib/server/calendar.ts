import "server-only";
import { sql } from "./db";

export type CalBooking = {
  id: number;
  ref: string;
  date: string; // YYYY-MM-DD
  start: string | null; // HH:MM
  end: string | null;
  status: "confirmed" | "cancelled";
  source: "app" | "vendor";
  title: string; // customer display name
  items: string; // "Milan 21 + North Indian Menu"
  guests: number | null;
  total: number;
  isHall: boolean;
};

export type CalDay = { date: string; note: string | null };

export type PackageOption = { id: number; kind: string; title: string; price: number; unit: string; minQty: number };

export type CalendarData = {
  bookings: CalBooking[];
  blocked: CalDay[];
  capacity: number;
  packages: PackageOption[];
};

/** Everything the calendar needs for [from, to]. vendorId comes from requireVendor(). */
export async function calendarData(vendorId: number, from: string, to: string): Promise<CalendarData> {
  const [bookings, blocked, vendor, packages] = await Promise.all([
    sql`
      SELECT b.id, b.ref, to_char(b.event_date, 'YYYY-MM-DD') AS date,
             to_char(b.start_time, 'HH24:MI') AS start, to_char(b.end_time, 'HH24:MI') AS "end",
             b.status, b.source, b.guests, b.total::float AS total, b.hall_package_id,
             b.contact_name, u.firstname, u.lastname,
             (SELECT string_agg(l->>'title', ' + ') FROM jsonb_array_elements(b.lines) l) AS items
      FROM bookings b LEFT JOIN users u ON u.clerk_id = b.user_clerk_id
      WHERE b.vendor_id = ${vendorId} AND b.event_date BETWEEN ${from}::date AND ${to}::date
      ORDER BY b.event_date, b.start_time NULLS FIRST, b.created_at`,
    sql`
      SELECT to_char(day, 'YYYY-MM-DD') AS date, note FROM vendor_availability
      WHERE vendor_id = ${vendorId} AND day BETWEEN ${from}::date AND ${to}::date`,
    sql`SELECT daily_capacity FROM vendors WHERE v_id = ${vendorId}`,
    sql`SELECT id, kind, title, price::float AS price, unit, coalesce(min_qty, 1) AS min_qty
        FROM packages WHERE vendor_id = ${vendorId} AND is_active ORDER BY sort_order, id`,
  ]);
  return {
    bookings: bookings.map((r) => ({
      id: Number(r.id),
      ref: String(r.ref),
      date: String(r.date),
      start: r.start ?? null,
      end: r.end ?? null,
      status: r.status,
      source: r.source,
      title: displayName(r),
      items: r.items ?? "",
      guests: r.guests === null ? null : Number(r.guests),
      total: Number(r.total),
      isHall: r.hall_package_id !== null,
    })),
    blocked: blocked.map((r) => ({ date: String(r.date), note: r.note ?? null })),
    capacity: Number(vendor[0]?.daily_capacity ?? 1),
    packages: packages.map((p) => ({
      id: Number(p.id),
      kind: String(p.kind),
      title: String(p.title),
      price: Number(p.price),
      unit: String(p.unit ?? "event"),
      minQty: Number(p.min_qty),
    })),
  };
}

/** App bookings: "Priya S." (PII rule). Vendor bookings: the name the vendor entered. */
export function displayName(r: { source?: unknown; contact_name?: unknown; firstname?: unknown; lastname?: unknown }): string {
  if (r.source === "vendor" && r.contact_name) return String(r.contact_name);
  const f = String(r.firstname ?? "").trim();
  const l = String(r.lastname ?? "").trim();
  if (!f && !l) return "App customer";
  return l ? `${f} ${l[0].toUpperCase()}.`.trim() : f;
}
