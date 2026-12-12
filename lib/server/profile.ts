import "server-only";
import { sql } from "./db";

export type ProfileRow = { phone: string | null; jobTitle: string | null; language: string; joinedOn: string };

export async function getProfile(vendorUserId: number): Promise<ProfileRow> {
  const [r] = await sql`
    SELECT phone, job_title, language, to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS joined_on
    FROM vendor_users WHERE id = ${vendorUserId}`;
  return { phone: r?.phone ?? null, jobTitle: r?.job_title ?? null, language: r?.language ?? "en", joinedOn: String(r?.joined_on ?? "") };
}

export type MyBusinessRole = { vendorId: number; name: string; role: string; status: string; category: string | null; city: string | null; since: string };

/** The businesses this account belongs to, with when it joined each. */
export async function myBusinessRoles(vendorUserId: number): Promise<MyBusinessRole[]> {
  const rows = await sql`
    SELECT m.vendor_id, trim(v.brandname) AS name, m.role, v.status, v.city, c.title AS category,
           to_char(m.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS since
    FROM vendor_members m JOIN vendors v ON v.v_id = m.vendor_id LEFT JOIN category c ON c.id = v.cat_id
    WHERE m.vendor_user_id = ${vendorUserId}
    ORDER BY m.role = 'owner' DESC, v.brandname`;
  return rows.map((r) => ({
    vendorId: Number(r.vendor_id),
    name: String(r.name),
    role: String(r.role),
    status: String(r.status ?? "alive"),
    category: r.category ?? null,
    city: r.city ?? null,
    since: String(r.since ?? ""),
  }));
}

export type ActivityRow = { id: number; action: string; entity: string; business: string | null; at: string };

/** What this account did in the portal (its own audit rows), newest first. */
export async function myActivity(vendorUserId: number, limit = 40): Promise<ActivityRow[]> {
  const rows = await sql`
    SELECT a.id, a.action, a.entity, trim(v.brandname) AS business,
           to_char(a.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD"T"HH24:MI') AS at
    FROM audit_log a LEFT JOIN vendors v ON v.v_id = a.vendor_id
    WHERE a.actor_type = 'vendor_user' AND a.actor_id = ${String(vendorUserId)}
    ORDER BY a.created_at DESC, a.id DESC
    LIMIT ${limit}`;
  return rows.map((r) => ({ id: Number(r.id), action: String(r.action), entity: String(r.entity ?? ""), business: r.business ?? null, at: String(r.at) }));
}
