"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireVendor } from "@/lib/server/auth";
import { auditQuery } from "@/lib/server/audit";
import { sql } from "@/lib/server/db";
import { releasePhoto } from "@/lib/server/photos";
import { isOwnPhotoUrl } from "@/lib/server/storage";
import { PACKAGE_UNITS_BY_KIND } from "@/lib/packages";

// Business details tabs: highlights & policies, map location, gallery, packages. Owner only; every change audited.
// (Profile basics are app/business/actions.ts; photo uploads are app/api/uploads.)

export type Result = { ok: true; message: string; id?: number } | { ok: false; error: string; field?: string };

const fail = (error: string, field?: string): Result => ({ ok: false, error, field });
const first = (e: z.ZodError) => ({ error: e.issues[0]?.message ?? "Check the form", field: e.issues[0]?.path.join(".") });

async function owner() {
  const ctx = await requireVendor();
  return ctx.role === "owner" ? ctx : null;
}
const NOT_OWNER = "Only the business owner can change these details.";

// ---------------------------------------------------------------------------------------------------------
// Highlights & policies (vendors.highlights / vendors.policies, jsonb string arrays)

const line = (min: number, max: number, what: string) =>
  z.string().trim().min(min, `Each ${what} needs at least ${min} characters`).max(max, `Keep each ${what} under ${max} characters`);
const Details = z
  .object({
    highlights: z.array(line(3, 120, "highlight")).max(12, "Up to 12 highlights"),
    policies: z.array(line(3, 240, "policy")).max(12, "Up to 12 policies"),
  })
  .strict();

export async function updateDetails(input: unknown): Promise<Result> {
  const ctx = await owner();
  if (!ctx) return fail(NOT_OWNER);
  const p = Details.safeParse(input);
  if (!p.success) return { ok: false, ...first(p.error) };
  const { highlights, policies } = p.data;
  const [before] = await sql`SELECT highlights, policies FROM vendors WHERE v_id = ${ctx.vendorId}`;
  await sql.transaction([
    sql`UPDATE vendors SET highlights = ${JSON.stringify(highlights)}::jsonb, policies = ${JSON.stringify(policies)}::jsonb WHERE v_id = ${ctx.vendorId}`,
    auditQuery({ actor: ctx.actorId, vendorId: ctx.vendorId, action: "business.details", entity: "vendor", entityId: ctx.vendorId, before, after: p.data }),
  ]);
  revalidatePath("/business", "layout");
  return { ok: true, message: "Highlights and policies saved" };
}

// ---------------------------------------------------------------------------------------------------------
// Map location (vendors.location = { lat, lng }), limited to India's bounding box

const Location = z.union([
  z.object({ lat: z.number().min(6).max(37.5), lng: z.number().min(68).max(98) }).strict(),
  z.object({ clear: z.literal(true) }).strict(),
]);

export async function updateLocation(input: unknown): Promise<Result> {
  const ctx = await owner();
  if (!ctx) return fail(NOT_OWNER);
  const p = Location.safeParse(input);
  if (!p.success) return fail("That point isn’t in India. Check the latitude and longitude.");
  const loc = "clear" in p.data ? null : { lat: Math.round(p.data.lat * 1e6) / 1e6, lng: Math.round(p.data.lng * 1e6) / 1e6 };
  const [before] = await sql`SELECT location FROM vendors WHERE v_id = ${ctx.vendorId}`;
  await sql.transaction([
    sql`UPDATE vendors SET location = ${loc ? JSON.stringify(loc) : null}::jsonb WHERE v_id = ${ctx.vendorId}`,
    auditQuery({ actor: ctx.actorId, vendorId: ctx.vendorId, action: "business.location", entity: "vendor", entityId: ctx.vendorId, before, after: { location: loc } }),
  ]);
  revalidatePath("/business", "layout");
  return { ok: true, message: loc ? "Location saved" : "Location removed" };
}

// ---------------------------------------------------------------------------------------------------------
// Gallery & cover (vendors.gallery jsonb array of URLs, vendors.business_image)

const PhotoRef = z.object({ url: z.string().url().max(500) }).strict();
const PhotoMove = z.object({ url: z.string().url().max(500), direction: z.enum(["up", "down"]) }).strict();

export async function removePhoto(input: unknown): Promise<Result> {
  const ctx = await owner();
  if (!ctx) return fail(NOT_OWNER);
  const p = PhotoRef.safeParse(input);
  if (!p.success) return fail("Invalid photo");
  const { url } = p.data;
  const [row] = await sql`
    UPDATE vendors SET gallery = gallery - ${url}::text WHERE v_id = ${ctx.vendorId} AND gallery ? ${url} RETURNING v_id`;
  if (!row) return fail("That photo isn’t in your gallery any more.");
  await auditQuery({ actor: ctx.actorId, vendorId: ctx.vendorId, action: "photos.remove", entity: "vendor", entityId: ctx.vendorId, before: { url } });
  await releasePhoto(ctx.vendorId, url);
  revalidatePath("/business", "layout");
  return { ok: true, message: "Photo removed" };
}

export async function movePhoto(input: unknown): Promise<Result> {
  const ctx = await owner();
  if (!ctx) return fail(NOT_OWNER);
  const p = PhotoMove.safeParse(input);
  if (!p.success) return fail("Invalid photo");
  const [v] = await sql`SELECT gallery FROM vendors WHERE v_id = ${ctx.vendorId}`;
  const g: string[] = Array.isArray(v?.gallery) ? v.gallery : [];
  const i = g.indexOf(p.data.url);
  const j = p.data.direction === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= g.length) return { ok: true, message: "" };
  const next = [...g];
  [next[i], next[j]] = [next[j], next[i]];
  // Only apply if nobody changed the gallery meanwhile.
  const [row] = await sql`
    UPDATE vendors SET gallery = ${JSON.stringify(next)}::jsonb
    WHERE v_id = ${ctx.vendorId} AND gallery = ${JSON.stringify(g)}::jsonb RETURNING v_id`;
  if (!row) return fail("The gallery changed. Refresh and try again.");
  await auditQuery({ actor: ctx.actorId, vendorId: ctx.vendorId, action: "photos.reorder", entity: "vendor", entityId: ctx.vendorId, after: { url: p.data.url, direction: p.data.direction } });
  revalidatePath("/business", "layout");
  return { ok: true, message: "Order saved" };
}

/** Use a gallery photo (or one of our stored photos) as the cover. */
export async function setCover(input: unknown): Promise<Result> {
  const ctx = await owner();
  if (!ctx) return fail(NOT_OWNER);
  const p = PhotoRef.safeParse(input);
  if (!p.success) return fail("Invalid photo");
  const { url } = p.data;
  const [inGallery] = await sql`SELECT 1 FROM vendors WHERE v_id = ${ctx.vendorId} AND gallery ? ${url}`;
  if (!inGallery && !isOwnPhotoUrl(ctx.vendorId, url)) return fail("Choose one of your gallery photos.");
  const [before] = await sql`SELECT business_image FROM vendors WHERE v_id = ${ctx.vendorId}`;
  await sql.transaction([
    sql`UPDATE vendors SET business_image = ${url} WHERE v_id = ${ctx.vendorId}`,
    auditQuery({ actor: ctx.actorId, vendorId: ctx.vendorId, action: "photos.cover", entity: "vendor", entityId: ctx.vendorId, before: { url: before?.business_image ?? null }, after: { url } }),
  ]);
  await releasePhoto(ctx.vendorId, before?.business_image);
  revalidatePath("/business", "layout");
  return { ok: true, message: "Cover photo updated" };
}

export async function removeCover(): Promise<Result> {
  const ctx = await owner();
  if (!ctx) return fail(NOT_OWNER);
  const [before] = await sql`SELECT business_image FROM vendors WHERE v_id = ${ctx.vendorId}`;
  if (!before?.business_image) return { ok: true, message: "No cover photo" };
  await sql.transaction([
    sql`UPDATE vendors SET business_image = NULL WHERE v_id = ${ctx.vendorId}`,
    auditQuery({ actor: ctx.actorId, vendorId: ctx.vendorId, action: "photos.cover", entity: "vendor", entityId: ctx.vendorId, before: { url: before.business_image }, after: { url: null } }),
  ]);
  await releasePhoto(ctx.vendorId, before.business_image);
  revalidatePath("/business", "layout");
  return { ok: true, message: "Cover photo removed" };
}

// ---------------------------------------------------------------------------------------------------------
// Packages (halls, menus, services, rentals). Rules match the customer app's pricing (newEMApple/lib/pricing.ts).

const PackageInput = z
  .object({
    id: z.number().int().positive().optional(),
    kind: z.enum(["hall", "menu", "service", "rental"]),
    title: z.string().trim().min(2, "Give the package a name (2+ characters)").max(80, "Keep the name under 80 characters"),
    descp: z.string().trim().max(300, "Keep the description under 300 characters"),
    price: z.number({ error: "Enter a price" }).int("Use whole rupees").min(0, "Price can’t be negative").max(10_000_000, "That price is too high"),
    unit: z.enum(["event", "plate", "person", "item", "day"]),
    capacity: z.number().int().min(1, "Capacity must be at least 1").max(5000, "Capacity can be up to 5000 guests").nullable(),
    minQty: z.number().int().min(1, "Minimum must be at least 1").max(5000, "That minimum is too high"),
    items: z.array(z.string().trim().min(1).max(80, "Keep each item under 80 characters")).max(15, "Up to 15 included items"),
    imageUrl: z.string().url().max(500).nullable(),
  })
  .strict()
  .superRefine((p, ctx) => {
    if (!PACKAGE_UNITS_BY_KIND[p.kind].includes(p.unit)) ctx.addIssue({ code: "custom", path: ["unit"], message: "That price unit doesn’t fit this kind of package" });
    if (p.kind === "hall" && !p.capacity) ctx.addIssue({ code: "custom", path: ["capacity"], message: "Enter how many guests the hall seats" });
    if ((p.unit === "item" || p.unit === "day") && p.minQty > 500) ctx.addIssue({ code: "custom", path: ["minQty"], message: "Minimum can be up to 500" });
  });

export async function savePackage(input: unknown): Promise<Result> {
  const ctx = await owner();
  if (!ctx) return fail(NOT_OWNER);
  const p = PackageInput.safeParse(input);
  if (!p.success) return { ok: false, ...first(p.error) };
  const d = p.data;
  if (d.imageUrl && !isOwnPhotoUrl(ctx.vendorId, d.imageUrl)) return fail("Upload the package photo again.", "imageUrl");
  const capacity = d.kind === "hall" ? d.capacity : null;
  const minQty = d.unit === "event" ? 1 : d.minQty;
  const items = d.items.filter(Boolean);
  const after = { kind: d.kind, title: d.title, price: d.price, unit: d.unit, capacity, minQty, items: items.length, image: !!d.imageUrl };

  try {
    if (d.id) {
      const [before] = await sql`SELECT kind, title, price, unit, capacity, min_qty, image_url FROM packages WHERE id = ${d.id} AND vendor_id = ${ctx.vendorId}`;
      if (!before) return fail("That package no longer exists.");
      await sql.transaction([
        sql`UPDATE packages SET kind = ${d.kind}, title = ${d.title}, descp = ${d.descp || null}, price = ${d.price}, unit = ${d.unit},
                   capacity = ${capacity}, min_qty = ${minQty}, items = ${JSON.stringify(items)}::jsonb, image_url = ${d.imageUrl},
                   is_seed = false, updated_at = now()
            WHERE id = ${d.id} AND vendor_id = ${ctx.vendorId}`,
        auditQuery({ actor: ctx.actorId, vendorId: ctx.vendorId, action: "package.update", entity: "package", entityId: d.id, before, after }),
      ]);
      if (before.image_url !== d.imageUrl) await releasePhoto(ctx.vendorId, before.image_url);
      revalidatePath("/business", "layout");
      return { ok: true, message: `${d.title} saved`, id: d.id };
    }
    const [{ n }] = (await sql`SELECT count(*)::int AS n FROM packages WHERE vendor_id = ${ctx.vendorId}`) as { n: number }[];
    if (n >= 100) return fail("A business can have up to 100 packages.");
    const [row] = await sql`
      WITH ins AS (
        INSERT INTO packages (vendor_id, kind, title, descp, price, unit, capacity, min_qty, items, image_url, sort_order, is_active)
        SELECT ${ctx.vendorId}, ${d.kind}, ${d.title}, ${d.descp || null}, ${d.price}, ${d.unit}, ${capacity}, ${minQty},
               ${JSON.stringify(items)}::jsonb, ${d.imageUrl},
               coalesce((SELECT max(sort_order) + 1 FROM packages WHERE vendor_id = ${ctx.vendorId}), 0), true
        RETURNING id
      ), a AS (
        INSERT INTO audit_log (actor_id, actor_type, vendor_id, action, entity, entity_id, after)
        SELECT ${ctx.actorId}, 'vendor_user', ${ctx.vendorId}, 'package.create', 'package', id::text, ${JSON.stringify(after)}::jsonb FROM ins
      )
      SELECT id FROM ins`;
    revalidatePath("/business", "layout");
    return { ok: true, message: `${d.title} added`, id: Number(row.id) };
  } catch (e) {
    if ((e as { code?: string }).code === "23505") return fail(`You already have a ${d.kind} called “${d.title}”.`, "title");
    throw e;
  }
}

const PackageRef = z.object({ id: z.number().int().positive() }).strict();

/** Hide (customers can't see or book it) or show again. Existing bookings are untouched. */
export async function setPackageActive(input: unknown): Promise<Result> {
  const ctx = await owner();
  if (!ctx) return fail(NOT_OWNER);
  const p = z.object({ id: z.number().int().positive(), active: z.boolean() }).strict().safeParse(input);
  if (!p.success) return fail("Invalid package");
  const [row] = await sql`
    WITH u AS (
      UPDATE packages SET is_active = ${p.data.active}, updated_at = now()
      WHERE id = ${p.data.id} AND vendor_id = ${ctx.vendorId} RETURNING id, title
    ), a AS (
      INSERT INTO audit_log (actor_id, actor_type, vendor_id, action, entity, entity_id, after)
      SELECT ${ctx.actorId}, 'vendor_user', ${ctx.vendorId}, ${p.data.active ? "package.show" : "package.hide"}, 'package', id::text,
             jsonb_build_object('title', title) FROM u
    )
    SELECT title FROM u`;
  if (!row) return fail("That package no longer exists.");
  revalidatePath("/business", "layout");
  return { ok: true, message: p.data.active ? `${row.title} is visible to customers` : `${row.title} is hidden from customers` };
}

/** Move a package up or down within its kind (the order customers see). */
export async function movePackage(input: unknown): Promise<Result> {
  const ctx = await owner();
  if (!ctx) return fail(NOT_OWNER);
  const p = z.object({ id: z.number().int().positive(), direction: z.enum(["up", "down"]) }).strict().safeParse(input);
  if (!p.success) return fail("Invalid package");
  const [me] = await sql`SELECT kind FROM packages WHERE id = ${p.data.id} AND vendor_id = ${ctx.vendorId}`;
  if (!me) return fail("That package no longer exists.");
  const list = (await sql`SELECT id FROM packages WHERE vendor_id = ${ctx.vendorId} AND kind = ${me.kind} ORDER BY sort_order, id`).map((r) => Number(r.id));
  const i = list.indexOf(p.data.id);
  const j = p.data.direction === "up" ? i - 1 : i + 1;
  if (j < 0 || j >= list.length) return { ok: true, message: "" };
  [list[i], list[j]] = [list[j], list[i]];
  await sql.transaction([
    sql`
      UPDATE packages AS p SET sort_order = o.pos, updated_at = now()
      FROM unnest(${list}::int[]) WITH ORDINALITY AS o(id, pos)
      WHERE p.id = o.id AND p.vendor_id = ${ctx.vendorId}`,
    auditQuery({ actor: ctx.actorId, vendorId: ctx.vendorId, action: "package.reorder", entity: "package", entityId: p.data.id, after: { direction: p.data.direction } }),
  ]);
  revalidatePath("/business", "layout");
  return { ok: true, message: "Order saved" };
}

/** Delete a package that has never been booked; booked ones can only be hidden (booking history refers to them). */
export async function deletePackage(input: unknown): Promise<Result> {
  const ctx = await owner();
  if (!ctx) return fail(NOT_OWNER);
  const p = PackageRef.safeParse(input);
  if (!p.success) return fail("Invalid package");
  const { id } = p.data;
  const [used] = await sql`
    SELECT EXISTS (
      SELECT 1 FROM bookings WHERE vendor_id = ${ctx.vendorId}
        AND (hall_package_id = ${id} OR lines @> ${JSON.stringify([{ packageId: id }])}::jsonb)
    ) AS used`;
  if (used?.used) return fail("This package has bookings, so it can’t be deleted. Hide it instead.");
  const [row] = await sql`
    WITH d AS (DELETE FROM packages WHERE id = ${id} AND vendor_id = ${ctx.vendorId} RETURNING id, title, image_url),
    a AS (
      INSERT INTO audit_log (actor_id, actor_type, vendor_id, action, entity, entity_id, before)
      SELECT ${ctx.actorId}, 'vendor_user', ${ctx.vendorId}, 'package.delete', 'package', id::text, jsonb_build_object('title', title) FROM d
    )
    SELECT title, image_url FROM d`;
  if (!row) return fail("That package no longer exists.");
  await releasePhoto(ctx.vendorId, row.image_url);
  revalidatePath("/business", "layout");
  return { ok: true, message: `${row.title} deleted` };
}

