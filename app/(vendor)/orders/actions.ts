"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireVendor } from "@/lib/server/auth";
import { sql } from "@/lib/server/db";
import { notifyAdmins, notifyVendor, pushToCustomer } from "@/lib/server/notify";
import { formatDate, formatINR, todayIST } from "@/lib/format";
import { CANCEL_REASON_KEYS, CANCEL_REASONS } from "@/lib/cancel-reasons";

export type CancelResult = { ok: true; message: string } | { ok: false; error: string };

const Input = z
  .object({
    ref: z.string().regex(/^[A-Z0-9-]{4,20}$/i, "Invalid booking"),
    reason: z.enum(CANCEL_REASON_KEYS, { error: "Choose a reason" }),
    note: z.string().trim().max(300, "Keep the note under 300 characters").optional().default(""),
  })
  .strict()
  .refine((v) => v.reason !== "other" || v.note.length >= 5, { message: "Tell the customer why (at least 5 characters)", path: ["note"] });

/**
 * Vendor cancels a confirmed, upcoming booking (owner or staff). docs/WORKFLOW.md "→ cancelled (vendor)":
 * reason required, full refund row, push to the customer, audit row — all in one statement, notifications after.
 */
export async function cancelBooking(input: unknown): Promise<CancelResult> {
  const { vendorId, actorId, vendor } = await requireVendor();
  const parsed = Input.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the form" };
  const { ref, reason, note } = parsed.data;
  const label = CANCEL_REASONS[reason];
  const reasonText = note ? `${label}: ${note}` : label;
  const today = todayIST();

  // Conditional update on (vendor, ref, still confirmed, not in the past): a concurrent customer cancel or a
  // double click can't both win. The refund row has a unique index per booking as a second guard.
  const [row] = (await sql`
    WITH b AS (
      UPDATE bookings SET status = 'cancelled', cancelled_at = now(), cancelled_by = 'vendor', cancel_reason = ${reasonText}
      WHERE vendor_id = ${vendorId} AND ref = ${ref.toUpperCase()} AND status = 'confirmed' AND event_date >= ${today}::date
      RETURNING id, ref, user_clerk_id, source, amount_paid, payment_method, to_char(event_date, 'YYYY-MM-DD') AS event_date,
                hall_package_id
    ), refund AS (
      INSERT INTO payments (booking_id, kind, amount, method, status, gateway)
      SELECT b.id, 'refund', b.amount_paid, coalesce(b.payment_method, 'other'), 'succeeded',
             CASE WHEN b.source = 'vendor' THEN 'offline' ELSE 'mock' END
      FROM b WHERE b.amount_paid > 0
      ON CONFLICT DO NOTHING
      RETURNING amount
    ), audit AS (
      INSERT INTO audit_log (actor_id, actor_type, vendor_id, action, entity, entity_id, before, after)
      SELECT ${actorId}, 'vendor_user', ${vendorId}, 'booking.cancel', 'booking', b.ref,
             '{"status":"confirmed"}'::jsonb,
             jsonb_build_object('status', 'cancelled', 'by', 'vendor', 'reason', ${reasonText}::text, 'refund', b.amount_paid)
      FROM b
    )
    SELECT b.*, (SELECT coalesce(sum(amount), 0) FROM refund) AS refunded FROM b`) as {
    id: number; ref: string; user_clerk_id: string | null; source: string; amount_paid: string; event_date: string; refunded: string;
  }[];

  if (!row) {
    const [b] = await sql`SELECT status, to_char(event_date, 'YYYY-MM-DD') AS d FROM bookings WHERE vendor_id = ${vendorId} AND ref = ${ref.toUpperCase()}`;
    if (!b) return { ok: false, error: "Booking not found." };
    if (b.status === "cancelled") return { ok: false, error: "This booking is already cancelled." };
    if (b.d < today) return { ok: false, error: "Past bookings can’t be cancelled." };
    return { ok: false, error: "This booking can’t be cancelled." };
  }

  const refund = Number(row.amount_paid);
  const when = formatDate(row.event_date);
  const business = vendor.name;

  // C3: the customer (app bookings only; walk-in customers were added by the vendor and have no app account).
  if (row.source === "app" && row.user_clerk_id) {
    await pushToCustomer(row.user_clerk_id, {
      category: "bookings",
      bookingId: row.id,
      key: `booking-${row.id}-vendor-cancelled`,
      title: "Your booking was cancelled",
      body: `${business} cancelled your booking for ${when}. Reason: ${label}.${refund > 0 ? ` Full refund of ${formatINR(refund)}.` : ""}`,
    });
  }
  // The rest of the team, and A3: admins follow up on vendor cancellations.
  const [who] = await sql`SELECT coalesce(nullif(trim(concat_ws(' ', firstname, lastname)), ''), email, 'A team member') AS name FROM vendor_users WHERE id = ${Number(actorId)}`;
  await notifyVendor(vendorId, {
    kind: "booking.cancelled_by_vendor",
    title: `${who?.name ?? "A team member"} cancelled booking ${row.ref}`,
    body: `${when} · ${reasonText}${refund > 0 ? ` · refund ${formatINR(refund)}` : ""}`,
    link: `/orders/${row.ref}`,
    key: `booking-${row.id}-vendor-cancelled`,
  }, { except: Number(actorId) });
  await notifyAdmins({
    kind: "booking.cancelled_by_vendor",
    title: `${business} cancelled booking ${row.ref}`,
    body: `${when} · ${reasonText}${refund > 0 ? ` · refund ${formatINR(refund)}` : ""}${row.source === "app" ? " · app customer notified" : " · walk-in booking"}`,
    link: `/bookings?tab=cancelled&q=${row.ref}`,
    key: `booking-${row.id}-vendor-cancelled`,
  }, ["super_admin", "admin"]);

  revalidatePath("/orders");
  revalidatePath("/dashboard");
  revalidatePath("/calendar");
  return { ok: true, message: `Booking ${row.ref} cancelled${refund > 0 ? `. ${formatINR(refund)} refund recorded` : ""}.` };
}
