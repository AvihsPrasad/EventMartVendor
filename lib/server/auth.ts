import "server-only";
import { auth, clerkClient, currentUser } from "@clerk/nextjs/server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { sql } from "./db";

/*
 * Identity (docs/SECURITY.md V1): the vendor portal uses its OWN Clerk application ("EventMart Business").
 * Its users live in `vendor_users`; customer accounts (mobile app, `users` table) are a different Clerk app.
 * The same email/password may exist in both, but they are separate accounts. Never compare the two id spaces.
 */

export type VendorRole = "owner" | "staff";
export type BusinessStatus = "alive" | "pending" | "inactive" | "suspended";
export type Membership = { vendorId: number; name: string; category: string | null; role: VendorRole; status: BusinessStatus; city: string | null };
export type VendorUser = { id: number; clerkId: string; email: string | null };
export type VendorContext = {
  vendorUser: VendorUser;
  /** For audit_log.actor_id (actor_type 'vendor_user'). */
  actorId: string;
  vendorId: number;
  role: VendorRole;
  vendor: Membership;
  memberships: Membership[];
};

export const ACTIVE_VENDOR_COOKIE = "em_vendor";

// Vendor users already synced in this server process (bounded).
const synced = new Set<string>();

/**
 * The signed-in vendor-portal account, creating/updating its `vendor_users` row on first sight and claiming any
 * memberships waiting for its verified email (legacy owners, later team invites). Null when signed out.
 */
export const getVendorUser = cache(async (): Promise<VendorUser | null> => {
  const { userId } = await auth();
  if (!userId) return null;

  if (synced.has(userId)) {
    const [row] = await sql`SELECT id, email FROM vendor_users WHERE clerk_id = ${userId} AND status = 'active'`;
    if (row) return { id: Number(row.id), clerkId: userId, email: row.email ?? null };
  }

  const u = await currentUser();
  const primary = u?.primaryEmailAddress;
  const verifiedEmail = primary && primary.verification?.status === "verified" ? primary.emailAddress.toLowerCase() : null;
  const [row] = await sql`
    INSERT INTO vendor_users (clerk_id, email, firstname, lastname)
    VALUES (${userId}, ${verifiedEmail}, ${u?.firstName ?? null}, ${u?.lastName ?? null})
    ON CONFLICT (clerk_id) DO UPDATE
      SET email = coalesce(EXCLUDED.email, vendor_users.email), firstname = EXCLUDED.firstname,
          lastname = EXCLUDED.lastname, updated_at = now()
    RETURNING id, email, status`;
  if (row.status !== "active") return null;
  const vendorUser = { id: Number(row.id), clerkId: userId, email: row.email ?? null };
  if (verifiedEmail) {
    await releaseDeletedAccounts(vendorUser.id, verifiedEmail);
    await claimPendingMemberships(vendorUser.id, verifiedEmail);
  }

  if (synced.size > 5000) synced.clear();
  synced.add(userId);
  return vendorUser;
});

/**
 * Stopgap for the missing `user.deleted` webhook: another active vendor_users row with the same verified email whose
 * Clerk account is confirmed deleted (404) is disabled, and its memberships go back to pending claims for that email
 * (then claimed below). An account that still exists in Clerk is never touched.
 */
async function releaseDeletedAccounts(vendorUserId: number, email: string) {
  const others = await sql`
    SELECT id, clerk_id FROM vendor_users
    WHERE lower(email) = ${email} AND id <> ${vendorUserId} AND status = 'active'`;
  if (!others.length) return;
  const client = await clerkClient();
  for (const o of others) {
    const gone = await client.users.getUser(String(o.clerk_id)).then(
      () => false,
      (e: { status?: number }) => e?.status === 404,
    );
    if (!gone) continue;
    await sql.transaction([
      sql`UPDATE vendor_users SET status = 'disabled', updated_at = now() WHERE id = ${o.id}`,
      sql`UPDATE vendor_members SET vendor_user_id = NULL, pending_email = ${email} WHERE vendor_user_id = ${o.id}`,
      sql`INSERT INTO audit_log (actor_id, actor_type, vendor_id, action, entity, entity_id, after)
          VALUES ('auth:deleted-account', 'system', NULL, 'vendor_user.release', 'vendor_user', ${String(o.id)},
                  jsonb_build_object('reason', 'clerk_user_deleted', 'reclaimed_by', ${vendorUserId}::int))`,
    ]);
  }
}

/** Links memberships waiting for this verified email to the vendor user (skips businesses it already has). */
async function claimPendingMemberships(vendorUserId: number, email: string) {
  await sql`
    WITH claimed AS (
      UPDATE vendor_members m
      SET vendor_user_id = ${vendorUserId}, pending_email = NULL
      WHERE m.vendor_user_id IS NULL AND lower(m.pending_email) = ${email}
        AND NOT EXISTS (SELECT 1 FROM vendor_members x WHERE x.vendor_id = m.vendor_id AND x.vendor_user_id = ${vendorUserId})
      RETURNING m.vendor_id, m.role
    ), audited AS (
      INSERT INTO audit_log (actor_id, actor_type, vendor_id, action, entity, entity_id, after)
      SELECT ${String(vendorUserId)}, 'vendor_user', vendor_id, 'membership.claim', 'vendor_member', vendor_id::text,
             jsonb_build_object('role', role, 'via', 'verified_email')
      FROM claimed
    )
    -- V11: tell the person which business they now have access to.
    INSERT INTO notifications (recipient_type, recipient_id, vendor_id, kind, title, body, link, dedupe_key)
    SELECT 'vendor_user', ${String(vendorUserId)}, c.vendor_id, 'team.access_granted',
           'You now have access to ' || trim(v.brandname),
           CASE WHEN c.role = 'owner' THEN 'You''re the owner: you can edit the business and manage bookings.'
                ELSE 'You''ve joined as staff: you can see and add bookings.' END,
           '/dashboard', 'access-' || c.vendor_id || '-' || ${String(vendorUserId)}
    FROM claimed c JOIN vendors v ON v.v_id = c.vendor_id
    ON CONFLICT (recipient_type, recipient_id, dedupe_key) DO NOTHING`;
}

/** All businesses the vendor user belongs to. */
export const getMemberships = cache(async (vendorUserId: number): Promise<Membership[]> => {
  const rows = await sql`
    SELECT m.vendor_id, m.role, v.brandname, v.status, v.city, c.title AS category
    FROM vendor_members m
    JOIN vendors v ON v.v_id = m.vendor_id
    LEFT JOIN category c ON c.id = v.cat_id
    WHERE m.vendor_user_id = ${vendorUserId}
    ORDER BY v.brandname`;
  return rows.map((r) => ({
    vendorId: Number(r.vendor_id),
    name: String(r.brandname ?? "").trim(),
    category: r.category ?? null,
    role: r.role as VendorRole,
    status: (r.status ?? "alive") as BusinessStatus,
    city: r.city ?? null,
  }));
});

/**
 * The single gate for vendor data (docs/SECURITY.md V2).
 * Resolves the vendor account, checks vendor_members, and returns the business to scope every query by.
 * The active-business cookie is only a preference; membership is re-checked on every call.
 */
export const requireVendor = cache(async (opts?: { role?: VendorRole }): Promise<VendorContext> => {
  const vendorUser = await getVendorUser();
  if (!vendorUser) redirect("/sign-in");

  const memberships = await getMemberships(vendorUser.id);
  if (memberships.length === 0) redirect("/onboarding");

  const preferred = Number((await cookies()).get(ACTIVE_VENDOR_COOKIE)?.value);
  const vendor = memberships.find((m) => m.vendorId === preferred) ?? memberships[0];

  if (opts?.role === "owner" && vendor.role !== "owner") redirect("/dashboard?denied=1");
  return { vendorUser, actorId: String(vendorUser.id), vendorId: vendor.vendorId, role: vendor.role, vendor, memberships };
});
