"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sql } from "@/lib/server/db";
import { ACTIVE_VENDOR_COOKIE, getMemberships, getVendorUser, requireVendor } from "@/lib/server/auth";
import { auditQuery } from "@/lib/server/audit";
import { getCategories } from "@/lib/server/business";
import { findCity } from "@/lib/cities";
import { notifyAdmins, notifyVendor } from "@/lib/server/notify";

export type BusinessResult =
  | { ok: true; vendorId: number; message: string }
  | { ok: false; error: string; field?: string };

const MAX_OWNED = 25;

const Business = z
  .object({
    name: z.string().trim().min(2, "Enter your business name (2+ characters)").max(80, "Keep the name under 80 characters"),
    categoryId: z.number().int().positive("Choose a category"),
    city: z.string().trim().min(1, "Choose your city"),
    address: z.string().trim().min(8, "Enter the full business address").max(200),
    phone: z
      .string()
      .trim()
      .transform((s) => s.replace(/[\s-]/g, "").replace(/^(\+91|91|0)(?=\d{10}$)/, ""))
      .refine((s) => /^[6-9]\d{9}$/.test(s), "Enter a 10-digit Indian mobile number"),
    email: z.string().trim().toLowerCase().email("Enter a valid email").max(120),
    description: z.string().trim().max(1000, "Keep the description under 1000 characters"),
    serviceAreas: z.array(z.string().trim()).max(20, "Choose up to 20 cities"),
    dailyCapacity: z.number().int().min(1, "At least 1").max(100, "At most 100"),
  })
  .strict();

type Parsed = z.infer<typeof Business> & { state: string; areas: string[] };

async function validate(input: unknown): Promise<{ ok: true; data: Parsed } | { ok: false; error: string; field?: string }> {
  const parsed = Business.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, error: issue?.message ?? "Check the form", field: issue?.path[0]?.toString() };
  }
  const d = parsed.data;
  const city = findCity(d.city);
  if (!city) return { ok: false, error: "Choose a city from the list", field: "city" };
  const categories = await getCategories();
  if (!categories.some((c) => c.id === d.categoryId)) return { ok: false, error: "Choose a category", field: "categoryId" };
  // Canonical names only; the business city is always a service area.
  const areas = [...new Set([city.name, ...d.serviceAreas.map((a) => findCity(a)?.name).filter((x): x is string => !!x)])];
  return { ok: true, data: { ...d, city: city.name, state: city.state, areas } };
}

async function setActive(vendorId: number) {
  (await cookies()).set(ACTIVE_VENDOR_COOKIE, String(vendorId), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 180,
  });
}

/**
 * Creates a business owned by the signed-in user. Starts as `pending` (hidden from the mobile app until approved).
 * One statement: vendor row + owner membership + service areas + audit, so nothing is left half-created.
 */
export async function createBusiness(input: unknown): Promise<BusinessResult> {
  const me = await getVendorUser();
  if (!me) return { ok: false, error: "Please sign in again." };
  const v = await validate(input);
  if (!v.ok) return v;
  const d = v.data;

  const owned = (await getMemberships(me.id)).filter((m) => m.role === "owner").length;
  if (owned >= MAX_OWNED) return { ok: false, error: `You can own up to ${MAX_OWNED} businesses. Contact support for more.` };

  // Ownership lives only in vendor_members (vendors.clerk_id is the retired customer-account link: left NULL).
  const [row] = await sql`
    WITH v AS (
      INSERT INTO vendors (brandname, cat_id, city, state, country, address, phonenumber, email, description,
                           daily_capacity, status, is_demo)
      VALUES (${d.name}, ${d.categoryId}, ${d.city}, ${d.state}, 'India', ${d.address}, ${`+91${d.phone}`}, ${d.email},
              ${d.description || null}, ${d.dailyCapacity}, 'pending', false)
      RETURNING v_id
    ), m AS (
      INSERT INTO vendor_members (vendor_id, vendor_user_id, role) SELECT v_id, ${me.id}, 'owner' FROM v
    ), s AS (
      INSERT INTO vendor_service_areas (vendor_id, city) SELECT v.v_id, a FROM v, unnest(${d.areas}::text[]) AS a
    ), a AS (
      INSERT INTO audit_log (actor_id, actor_type, vendor_id, action, entity, entity_id, after)
      SELECT ${String(me.id)}, 'vendor_user', v_id, 'business.create', 'vendor', v_id::text,
             ${JSON.stringify({ name: d.name, categoryId: d.categoryId, city: d.city, areas: d.areas })}::jsonb FROM v
    )
    SELECT v_id FROM v`;
  const vendorId = Number(row.v_id);
  // V7 (the new owner) + A1 (admins: review queue).
  await notifyVendor(vendorId, {
    kind: "business.submitted",
    title: `${d.name} is in review`,
    body: "EventMart usually reviews new businesses within 48 hours. Meanwhile you can set up your calendar.",
    link: `/business/${vendorId}`,
    key: `business-${vendorId}-submitted`,
  });
  await notifyAdmins({
    kind: "business.submitted",
    title: `New business to review: ${d.name}`,
    body: `${d.city} · submitted by ${me.email ?? "a vendor"}.`,
    link: `/businesses?status=pending&q=${vendorId}`,
    key: `business-${vendorId}-submitted`,
  }, ["super_admin", "admin"]);
  await setActive(vendorId);
  revalidatePath("/", "layout");
  return { ok: true, vendorId, message: `${d.name} created` };
}

/** Updates the active business. Owner only. */
export async function updateBusiness(input: unknown): Promise<BusinessResult> {
  const { actorId, vendorId, role } = await requireVendor();
  if (role !== "owner") return { ok: false, error: "Only the business owner can change these details." };
  const v = await validate(input);
  if (!v.ok) return v;
  const d = v.data;

  const [before] = await sql`
    SELECT brandname, cat_id, city, address, phonenumber, email, description, daily_capacity, status FROM vendors WHERE v_id = ${vendorId}`;
  await sql.transaction([
    sql`
      UPDATE vendors SET brandname = ${d.name}, cat_id = ${d.categoryId}, city = ${d.city}, state = ${d.state},
             address = ${d.address}, phonenumber = ${`+91${d.phone}`}, email = ${d.email},
             description = ${d.description || null}, daily_capacity = ${d.dailyCapacity}
      WHERE v_id = ${vendorId}`,
    sql`DELETE FROM vendor_service_areas WHERE vendor_id = ${vendorId} AND NOT (city = ANY(${d.areas}::text[]))`,
    sql`
      INSERT INTO vendor_service_areas (vendor_id, city)
      SELECT ${vendorId}, a FROM unnest(${d.areas}::text[]) AS a
      WHERE NOT EXISTS (SELECT 1 FROM vendor_service_areas s WHERE s.vendor_id = ${vendorId} AND s.city = a)`,
    auditQuery({
      actor: actorId,
      vendorId,
      action: "business.update",
      entity: "vendor",
      entityId: vendorId,
      before,
      after: { brandname: d.name, cat_id: d.categoryId, city: d.city, address: d.address, email: d.email, daily_capacity: d.dailyCapacity, areas: d.areas },
    }),
  ]);
  // A4: a live business changing who it is (name, phone, category) gets a second look from admins.
  const changed = [
    before.brandname?.trim() !== d.name ? `name “${String(before.brandname).trim()}” → “${d.name}”` : null,
    before.phonenumber !== `+91${d.phone}` ? "phone number" : null,
    Number(before.cat_id) !== d.categoryId ? "category" : null,
  ].filter(Boolean);
  if (before.status === "alive" && changed.length) {
    await notifyAdmins({
      kind: "business.key_details_changed",
      title: `${d.name} changed its ${changed.length === 1 && !changed[0]!.startsWith("name") ? changed[0] : "details"}`,
      body: `Live business #${vendorId}: ${changed.join(", ")}. Check it still matches what was approved.`,
      link: `/audit?q=${vendorId}`,
    }, ["super_admin", "admin"]);
  }
  revalidatePath("/", "layout");
  return { ok: true, vendorId, message: "Business details saved" };
}
