import "server-only";
import { sql } from "./db";

export type InboxItem = { id: string; kind: string; title: string; body: string | null; read: boolean; at: string; context: string | null };

/** Latest notifications for a vendor user across all their businesses (+ unread count). */
export async function inbox(vendorUserId: number, limit = 30): Promise<{ unread: number; items: InboxItem[] }> {
  const id = String(vendorUserId);
  const [items, [{ unread }]] = (await Promise.all([
    sql`SELECT n.id::text, n.kind, n.title, n.body, n.read_at IS NOT NULL AS read, n.created_at AS at, trim(v.brandname) AS context
        FROM notifications n LEFT JOIN vendors v ON v.v_id = n.vendor_id
        WHERE n.recipient_type = 'vendor_user' AND n.recipient_id = ${id}
        ORDER BY n.created_at DESC LIMIT ${limit}`,
    sql`SELECT count(*)::int AS unread FROM notifications WHERE recipient_type = 'vendor_user' AND recipient_id = ${id} AND read_at IS NULL`,
  ])) as [InboxItem[], { unread: number }[]];
  return { unread, items };
}

export async function markAllRead(vendorUserId: number) {
  await sql`UPDATE notifications SET read_at = now() WHERE recipient_type = 'vendor_user' AND recipient_id = ${String(vendorUserId)} AND read_at IS NULL`;
}

/** Marks one of the user's own notifications read; returns its link and business. */
export async function openNotification(vendorUserId: number, id: string): Promise<{ link: string | null; vendorId: number | null } | null> {
  if (!/^\d{1,18}$/.test(id)) return null;
  const [row] = (await sql`
    UPDATE notifications SET read_at = coalesce(read_at, now())
    WHERE id = ${id}::bigint AND recipient_type = 'vendor_user' AND recipient_id = ${String(vendorUserId)}
    RETURNING link, vendor_id`) as { link: string | null; vendor_id: number | null }[];
  return row ? { link: row.link, vendorId: row.vendor_id } : null;
}
