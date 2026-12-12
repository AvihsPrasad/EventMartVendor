"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sql } from "@/lib/server/db";
import { requireVendor } from "@/lib/server/auth";
import { auditQuery } from "@/lib/server/audit";
import { addDays, daysBetween, isYmd } from "@/lib/dates";
import { formatDate, formatINR, todayIST } from "@/lib/format";
import { notifyIfDayFull, notifyVendor } from "@/lib/server/notify";

export type ActionResult = { ok: true; message: string; ref?: string } | { ok: false; error: string };

const REF_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // same alphabet as the client app
function newRef(): string {
  const bytes = new Uint8Array(6);
  globalThis.crypto.getRandomValues(bytes);
  return "EM" + Array.from(bytes, (b) => REF_ALPHABET[b % REF_ALPHABET.length]).join("");
}

const ymd = z.string().refine(isYmd, "Invalid date");
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Invalid time");
const money = z.number().finite().min(0).max(10_000_000);

const NewBooking = z
  .object({
    customerName: z.string().trim().min(1, "Enter the customer’s name").max(80),
    phone: z
      .string()
      .trim()
      .transform((s) => s.replace(/[\s-]/g, "").replace(/^(\+91|91|0)(?=\d{10}$)/, ""))
      .refine((s) => s === "" || /^[6-9]\d{9}$/.test(s), "Enter a 10-digit Indian mobile number")
      .optional(),
    date: ymd,
    start: hhmm.nullable(),
    end: hhmm.nullable(),
    guests: z.number().int().min(1).max(5000).nullable(),
    lines: z
      .array(
        z.object({
          packageId: z.number().int().positive().nullable(),
          title: z.string().trim().min(1, "Every item needs a name").max(80),
          qty: z.number().int().min(1).max(100_000),
          unitPrice: money,
        }),
      )
      .min(1, "Add at least one item")
      .max(20),
    amountReceived: money,
    method: z.enum(["cash", "upi", "card", "netbanking", "bank_transfer", "other"]),
    notes: z.string().trim().max(500).optional(),
  })
  .strict()
  .refine((b) => (b.start === null) === (b.end === null), "Set both start and end time, or neither")
  .refine((b) => b.start === null || b.end === null || b.end > b.start, "End time must be after start time");

/** Booking taken by the vendor (walk-in / phone). Same availability + capacity rules as app bookings. */
export async function createVendorBooking(input: unknown): Promise<ActionResult> {
  const { actorId, vendorId } = await requireVendor();
  const parsed = NewBooking.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the form" };
  const b = parsed.data;

  const today = todayIST();
  if (b.date < today) return { ok: false, error: "The event date can’t be in the past." };
  if (b.date > addDays(today, 730)) return { ok: false, error: "Bookings open up to 2 years ahead." };

  // Package lines must belong to this vendor; take kind from the package, not the client.
  const ids = [...new Set(b.lines.map((l) => l.packageId).filter((x): x is number => x !== null))];
  const pkgs = ids.length
    ? await sql`SELECT id, kind, unit FROM packages WHERE vendor_id = ${vendorId} AND is_active AND id = ANY(${ids}::int[])`
    : [];
  const byId = new Map(pkgs.map((p) => [Number(p.id), p]));
  if (ids.some((id) => !byId.has(id))) return { ok: false, error: "One of the packages no longer exists. Reload and try again." };

  const lines = b.lines.map((l) => {
    const p = l.packageId ? byId.get(l.packageId) : null;
    const unitPrice = Math.round(l.unitPrice);
    return {
      qty: l.qty,
      kind: p ? String(p.kind) : "custom",
      unit: p ? String(p.unit ?? "event") : "item",
      title: l.title,
      amount: unitPrice * l.qty,
      packageId: l.packageId,
      unitPrice,
    };
  });
  const halls = lines.filter((l) => l.kind === "hall");
  if (halls.length > 1) return { ok: false, error: "Add only one hall per booking." };
  const hallId = halls[0]?.packageId ?? null;
  const total = lines.reduce((s, l) => s + l.amount, 0);
  const paid = Math.round(b.amountReceived);
  if (paid > total) return { ok: false, error: "Amount received can’t be more than the total." };
  const payOption = paid >= total ? "full" : "advance";
  const day = Number(b.date.replaceAll("-", ""));
  const phone = b.phone || null;
  const notes = b.notes || null;

  for (let attempt = 0; attempt < 3; attempt++) {
    const ref = newRef();
    try {
      // Twin of the client app's POST /bookings: lock (vendor, day), insert only if the day isn't blocked and
      // non-hall capacity remains. Halls are guarded per hall by bookings_hall_date_key.
      const [, inserted] = await sql.transaction([
        sql`SELECT pg_advisory_xact_lock(${vendorId}, ${day})`,
        sql`
          INSERT INTO bookings (ref, user_clerk_id, vendor_id, event_date, guests, lines, total, pay_option, amount_paid,
                                payment_method, hall_package_id, notes, source, created_by_vendor_user_id, contact_name,
                                contact_phone, start_time, end_time)
          SELECT ${ref}, NULL, ${vendorId}, ${b.date}::date, ${b.guests}, ${JSON.stringify(lines)}::jsonb, ${total},
                 ${payOption}, ${paid}, ${b.method}, ${hallId}::int, ${notes}, 'vendor', ${Number(actorId)}, ${b.customerName},
                 ${phone}, ${b.start}::time, ${b.end}::time
          WHERE NOT EXISTS (SELECT 1 FROM vendor_availability a WHERE a.vendor_id = ${vendorId} AND a.day = ${b.date}::date)
            AND (${hallId}::int IS NOT NULL OR (
              SELECT count(*) FROM bookings x
              WHERE x.vendor_id = ${vendorId} AND x.event_date = ${b.date}::date
                AND x.status = 'confirmed' AND x.hall_package_id IS NULL
            ) < (SELECT daily_capacity FROM vendors WHERE v_id = ${vendorId}))
          RETURNING id`,
        sql`
          INSERT INTO payments (booking_id, kind, amount, method, status, gateway)
          SELECT id, ${payOption}, ${paid}, ${b.method}, 'succeeded', 'offline'
          FROM bookings WHERE ref = ${ref} AND ${paid} > 0`,
        sql`
          INSERT INTO audit_log (actor_id, actor_type, vendor_id, action, entity, entity_id, after)
          SELECT ${actorId}, 'vendor_user', ${vendorId}, 'booking.create', 'booking', ${ref},
                 ${JSON.stringify({ date: b.date, start: b.start, end: b.end, total, paid, lines: lines.length })}::jsonb
          WHERE EXISTS (SELECT 1 FROM bookings WHERE ref = ${ref})`,
      ]);
      if (!inserted.length) {
        const [blocked] = await sql`SELECT 1 FROM vendor_availability WHERE vendor_id = ${vendorId} AND day = ${b.date}::date`;
        return {
          ok: false,
          error: blocked
            ? "This date is marked unavailable. Make it available first."
            : "You’re fully booked that day (daily capacity reached). Increase your daily capacity or pick another date.",
        };
      }
      // V12: the rest of the team hears about bookings added by someone else. V13: day now full?
      const [who] = await sql`SELECT coalesce(nullif(trim(concat_ws(' ', firstname, lastname)), ''), email, 'A team member') AS name FROM vendor_users WHERE id = ${Number(actorId)}`;
      await notifyVendor(vendorId, {
        kind: "booking.added_by_team",
        title: `${who?.name ?? "A team member"} added booking ${ref}`,
        body: `${b.customerName} · ${formatDate(b.date)} · ${formatINR(total)}`,
        link: `/orders/${ref}`,
        key: `booking-${ref}-added`,
      }, { except: Number(actorId) });
      if (!hallId) await notifyIfDayFull(vendorId, b.date);
      revalidatePath("/calendar");
      revalidatePath("/dashboard");
      revalidatePath("/orders");
      return { ok: true, message: `Booking ${ref} created`, ref };
    } catch (e) {
      const err = e as { code?: string; constraint?: string };
      if (err.code === "23505" && err.constraint === "bookings_hall_date_key") {
        return { ok: false, error: `${halls[0]?.title ?? "This hall"} is already booked on that date.` };
      }
      if (!(err.code === "23505" && err.constraint === "bookings_ref_key")) throw e;
    }
  }
  return { ok: false, error: "Could not create the booking. Please try again." };
}

const Availability = z
  .object({ date: ymd, available: z.boolean(), note: z.string().trim().max(120).optional() })
  .strict();

/** Mark one date available / unavailable for new bookings (app and vendor). Existing bookings are untouched. */
export async function setDayAvailability(input: unknown): Promise<ActionResult> {
  const { actorId, vendorId } = await requireVendor();
  const parsed = Availability.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const { date, available } = parsed.data;
  const note = parsed.data.note || null;
  if (date < todayIST()) return { ok: false, error: "Past dates can’t be changed." };

  await sql.transaction([
    available
      ? sql`DELETE FROM vendor_availability WHERE vendor_id = ${vendorId} AND day = ${date}::date`
      : sql`INSERT INTO vendor_availability (vendor_id, day, status, note) VALUES (${vendorId}, ${date}::date, 'blocked', ${note})
            ON CONFLICT (vendor_id, day) DO UPDATE SET note = EXCLUDED.note`,
    auditQuery({ actor: actorId, vendorId, action: available ? "availability.open" : "availability.block", entity: "day", entityId: date, after: { note } }),
  ]);
  revalidatePath("/calendar");
  return { ok: true, message: available ? "Date is open for bookings" : "Date marked unavailable" };
}

const BlockRange = z.object({ from: ymd, to: ymd, note: z.string().trim().max(120).optional(), available: z.boolean() }).strict();

/** Block (or reopen) a range of up to 92 days. */
export async function setRangeAvailability(input: unknown): Promise<ActionResult> {
  const { actorId, vendorId } = await requireVendor();
  const parsed = BlockRange.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const { to, available } = parsed.data;
  const from = parsed.data.from < todayIST() ? todayIST() : parsed.data.from;
  const note = parsed.data.note || null;
  if (to < from) return { ok: false, error: "The end date must be on or after the start date (and not in the past)." };
  const n = daysBetween(from, to) + 1;
  if (n > 92) return { ok: false, error: "Choose a range of 3 months or less." };

  await sql.transaction([
    available
      ? sql`DELETE FROM vendor_availability WHERE vendor_id = ${vendorId} AND day BETWEEN ${from}::date AND ${to}::date`
      : sql`INSERT INTO vendor_availability (vendor_id, day, status, note)
            SELECT ${vendorId}, d::date, 'blocked', ${note}
            FROM generate_series(${from}::date, ${to}::date, interval '1 day') d
            ON CONFLICT (vendor_id, day) DO UPDATE SET note = EXCLUDED.note`,
    auditQuery({ actor: actorId, vendorId, action: available ? "availability.open_range" : "availability.block_range", entity: "day", entityId: `${from}..${to}`, after: { note } }),
  ]);
  revalidatePath("/calendar");
  return { ok: true, message: available ? `${n} day${n === 1 ? "" : "s"} reopened` : `${n} day${n === 1 ? "" : "s"} marked unavailable` };
}

const Capacity = z.object({ capacity: z.number().int().min(1).max(100) }).strict();

/** Max non-hall bookings per day (halls are limited per hall). Owner only. */
export async function setDailyCapacity(input: unknown): Promise<ActionResult> {
  const { actorId, vendorId, role } = await requireVendor();
  if (role !== "owner") return { ok: false, error: "Only the business owner can change capacity." };
  const parsed = Capacity.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Capacity must be between 1 and 100." };
  const [before] = await sql`SELECT daily_capacity FROM vendors WHERE v_id = ${vendorId}`;
  await sql.transaction([
    sql`UPDATE vendors SET daily_capacity = ${parsed.data.capacity} WHERE v_id = ${vendorId}`,
    auditQuery({ actor: actorId, vendorId, action: "vendor.capacity", entity: "vendor", entityId: vendorId, before: { capacity: before?.daily_capacity }, after: parsed.data }),
  ]);
  revalidatePath("/calendar");
  return { ok: true, message: `Daily capacity set to ${parsed.data.capacity}` };
}
