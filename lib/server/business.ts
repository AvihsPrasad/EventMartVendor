import "server-only";
import { cache } from "react";
import { sql } from "./db";

export type Category = { id: number; title: string };

export type BusinessDetails = {
  id: number;
  name: string;
  categoryId: number;
  city: string;
  address: string;
  phone: string; // 10 digits, no +91
  email: string;
  description: string;
  serviceAreas: string[];
  dailyCapacity: number;
  status: string;
  createdAt: string;
  highlights: string[];
  policies: string[];
  cover: string | null;
  gallery: string[];
  location: { lat: number; lng: number } | null;
};

export type PackageRow = {
  id: number;
  kind: "hall" | "menu" | "service" | "rental";
  title: string;
  descp: string;
  price: number;
  unit: "event" | "plate" | "person" | "item" | "day";
  capacity: number | null;
  minQty: number;
  items: string[];
  imageUrl: string | null;
  active: boolean;
  /** Bookings that include it: booked packages can be hidden but not deleted. */
  bookings: number;
};

export const getCategories = cache(async (): Promise<Category[]> => {
  const rows = await sql`SELECT id, title FROM category ORDER BY sort_order, id`;
  return rows.map((r) => ({ id: Number(r.id), title: String(r.title) }));
});

/** Business profile for the edit form. vendorId comes from requireVendor(). */
export async function getBusiness(vendorId: number): Promise<BusinessDetails | null> {
  const [r] = await sql`
    SELECT v.v_id, v.brandname, v.cat_id, v.city, v.address, v.phonenumber, v.email, v.description, v.daily_capacity,
           v.highlights, v.policies, v.gallery, v.business_image, v.location,
           v.status, to_char(v.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS created_at,
           coalesce((SELECT array_agg(s.city ORDER BY s.city) FROM vendor_service_areas s WHERE s.vendor_id = v.v_id), '{}') AS areas
    FROM vendors v WHERE v.v_id = ${vendorId}`;
  if (!r) return null;
  const digits = String(r.phonenumber ?? "").replace(/\D/g, "");
  return {
    id: Number(r.v_id),
    name: String(r.brandname ?? "").trim(),
    categoryId: Number(r.cat_id),
    city: String(r.city ?? ""),
    address: String(r.address ?? ""),
    phone: digits.length >= 10 ? digits.slice(-10) : digits,
    email: String(r.email ?? ""),
    description: String(r.description ?? ""),
    serviceAreas: (r.areas as string[]) ?? [],
    dailyCapacity: Number(r.daily_capacity ?? 1),
    status: String(r.status ?? "alive"),
    createdAt: String(r.created_at ?? ""),
    highlights: strings(r.highlights),
    policies: strings(r.policies),
    cover: r.business_image ? String(r.business_image) : null,
    gallery: strings(r.gallery),
    location: toLocation(r.location),
  };
}

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

/** Older rows store lat/lng as strings; accept either. */
function toLocation(v: unknown): { lat: number; lng: number } | null {
  const o = v as { lat?: unknown; lng?: unknown } | null;
  const lat = Number(o?.lat);
  const lng = Number(o?.lng);
  return o && Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

/** All packages of a business (hidden ones too), in the order customers see them. */
export async function listPackages(vendorId: number): Promise<PackageRow[]> {
  const rows = await sql`
    SELECT p.id, p.kind, p.title, p.descp, p.price, p.unit, p.capacity, p.min_qty, p.items, p.image_url, p.is_active,
           (SELECT count(*)::int FROM bookings b
             WHERE b.vendor_id = p.vendor_id AND (b.hall_package_id = p.id OR b.lines @> jsonb_build_array(jsonb_build_object('packageId', p.id)))) AS bookings
    FROM packages p WHERE p.vendor_id = ${vendorId}
    ORDER BY CASE p.kind WHEN 'hall' THEN 0 WHEN 'menu' THEN 1 WHEN 'service' THEN 2 ELSE 3 END, p.sort_order, p.id`;
  return rows.map((r) => ({
    id: Number(r.id),
    kind: r.kind,
    title: String(r.title),
    descp: String(r.descp ?? ""),
    price: Number(r.price),
    unit: r.unit,
    capacity: r.capacity === null ? null : Number(r.capacity),
    minQty: Number(r.min_qty ?? 1),
    items: strings(r.items),
    imageUrl: r.image_url ?? null,
    active: !!r.is_active,
    bookings: Number(r.bookings ?? 0),
  }));
}

/** Where a business stands in EventMart's review. `decision` is the latest admin action that explains `status`. */
export type ReviewInfo = {
  status: string;
  submittedOn: string;
  decision: { action: string; reason: string | null; on: string } | null;
};

export type MyBusiness = ReviewInfo & {
  id: number;
  name: string;
  category: string | null;
  city: string | null;
  role: string;
  cover: string | null;
  packages: number;
  photos: number;
};

/** Every business the vendor user belongs to, with review status, for the Business list. */
export async function listMyBusinesses(vendorUserId: number): Promise<MyBusiness[]> {
  const rows = await sql`
    SELECT v.v_id, v.brandname, v.city, v.status, v.business_image, m.role, c.title AS category,
           to_char(v.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS submitted_on,
           coalesce(jsonb_array_length(CASE WHEN jsonb_typeof(v.gallery) = 'array' THEN v.gallery END), 0) AS photos,
           (SELECT count(*) FROM packages p WHERE p.vendor_id = v.v_id AND p.is_active)::int AS packages,
           d.action, d.reason, d.decided_on
    FROM vendor_members m
    JOIN vendors v ON v.v_id = m.vendor_id
    LEFT JOIN category c ON c.id = v.cat_id
    LEFT JOIN LATERAL (
      SELECT a.action, a.after->>'reason' AS reason, to_char(a.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS decided_on
      FROM audit_log a
      WHERE a.vendor_id = v.v_id AND a.actor_type = 'admin'
        AND a.action IN ('business.approve', 'business.reject', 'business.suspend', 'business.reactivate')
      ORDER BY a.created_at DESC LIMIT 1
    ) d ON true
    WHERE m.vendor_user_id = ${vendorUserId}
    ORDER BY (v.status = 'pending') DESC, v.brandname`;
  return rows.map((r) => ({
    id: Number(r.v_id),
    name: String(r.brandname ?? "").trim(),
    category: r.category ?? null,
    city: r.city ?? null,
    role: String(r.role),
    cover: r.business_image ? String(r.business_image) : null,
    packages: Number(r.packages ?? 0),
    photos: Number(r.photos ?? 0),
    status: String(r.status ?? "alive"),
    submittedOn: String(r.submitted_on ?? ""),
    decision: r.action ? { action: String(r.action), reason: r.reason ?? null, on: String(r.decided_on ?? "") } : null,
  }));
}

/** Review status of one business (the caller has already checked membership). */
export async function getReview(vendorId: number): Promise<ReviewInfo | null> {
  const [r] = await sql`
    SELECT v.status, to_char(v.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS submitted_on, d.action, d.reason, d.decided_on
    FROM vendors v
    LEFT JOIN LATERAL (
      SELECT a.action, a.after->>'reason' AS reason, to_char(a.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS decided_on
      FROM audit_log a
      WHERE a.vendor_id = v.v_id AND a.actor_type = 'admin'
        AND a.action IN ('business.approve', 'business.reject', 'business.suspend', 'business.reactivate')
      ORDER BY a.created_at DESC LIMIT 1
    ) d ON true
    WHERE v.v_id = ${vendorId}`;
  if (!r) return null;
  return {
    status: String(r.status ?? "alive"),
    submittedOn: String(r.submitted_on ?? ""),
    decision: r.action ? { action: String(r.action), reason: r.reason ?? null, on: String(r.decided_on ?? "") } : null,
  };
}

export type ReviewEvent = { action: string; reason: string | null; on: string };

/** Every EventMart decision on this business, newest first (for the Status tab). */
export async function getReviewHistory(vendorId: number): Promise<ReviewEvent[]> {
  const rows = await sql`
    SELECT action, after->>'reason' AS reason, to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS decided_on
    FROM audit_log
    WHERE vendor_id = ${vendorId} AND actor_type = 'admin'
      AND action IN ('business.approve', 'business.reject', 'business.suspend', 'business.reactivate')
    ORDER BY created_at DESC LIMIT 20`;
  return rows.map((r) => ({ action: String(r.action), reason: r.reason ?? null, on: String(r.decided_on) }));
}
