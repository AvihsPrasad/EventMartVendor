import { revalidatePath } from "next/cache";
import { requireVendor } from "@/lib/server/auth";
import { auditQuery } from "@/lib/server/audit";
import { sql } from "@/lib/server/db";
import { releasePhoto } from "@/lib/server/photos";
import { MAX_GALLERY, MAX_PHOTO_BYTES, putVendorPhoto, sniffImage, storageConfigured } from "@/lib/server/storage";

export const dynamic = "force-dynamic";

const json = (status: number, body: object) => Response.json(body, { status });

/**
 * POST /api/uploads (multipart: file, purpose = "gallery" | "cover" | "package"). Owner only.
 * - gallery: stored and appended to the business gallery (max 20).
 * - cover:   stored and set as the cover photo (the old cover file is deleted if nothing else uses it).
 * - package: stored only; the URL is saved with the package form.
 * Files: JPEG / PNG / WebP by their real bytes, ≤ 5 MB.
 */
export async function POST(req: Request) {
  const { vendorId, actorId, role } = await requireVendor();
  if (role !== "owner") return json(403, { error: "Only the business owner can change photos." });
  if (!storageConfigured()) return json(503, { error: "Photo uploads aren’t set up on this server yet." });

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const purpose = form?.get("purpose");
  if (!(file instanceof File)) return json(400, { error: "Choose a photo to upload." });
  if (purpose !== "gallery" && purpose !== "cover" && purpose !== "package") return json(400, { error: "Invalid upload." });
  if (file.size > MAX_PHOTO_BYTES) return json(413, { error: "That photo is over 5 MB. Choose a smaller one." });

  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniffImage(bytes);
  if (!kind) return json(415, { error: "Use a JPEG, PNG or WebP photo." });

  if (purpose === "gallery") {
    const [{ n }] = (await sql`SELECT jsonb_array_length(gallery)::int AS n FROM vendors WHERE v_id = ${vendorId}`) as { n: number }[];
    if (n >= MAX_GALLERY) return json(409, { error: `The gallery holds up to ${MAX_GALLERY} photos. Remove one first.` });
  }

  const url = await putVendorPhoto(vendorId, bytes, kind.type, kind.ext);

  if (purpose === "gallery") {
    await sql.transaction([
      sql`UPDATE vendors SET gallery = gallery || jsonb_build_array(${url}::text) WHERE v_id = ${vendorId}`,
      auditQuery({ actor: actorId, vendorId, action: "photos.add", entity: "vendor", entityId: vendorId, after: { url } }),
    ]);
  } else if (purpose === "cover") {
    const [before] = (await sql`SELECT business_image FROM vendors WHERE v_id = ${vendorId}`) as { business_image: string | null }[];
    await sql.transaction([
      sql`UPDATE vendors SET business_image = ${url} WHERE v_id = ${vendorId}`,
      auditQuery({ actor: actorId, vendorId, action: "photos.cover", entity: "vendor", entityId: vendorId, before: { url: before?.business_image ?? null }, after: { url } }),
    ]);
    await releasePhoto(vendorId, before?.business_image);
  }
  if (purpose !== "package") revalidatePath("/business", "layout");
  return json(201, { url });
}
