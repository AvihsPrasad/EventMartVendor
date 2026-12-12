import "server-only";
import { sql } from "./db";
import { deleteVendorPhoto } from "./storage";

/** Whether a business still uses this photo URL anywhere (cover, gallery or a package). */
export async function photoInUse(vendorId: number, url: string): Promise<boolean> {
  const [r] = await sql`
    SELECT EXISTS (
      SELECT 1 FROM vendors v WHERE v.v_id = ${vendorId} AND (v.business_image = ${url} OR v.gallery ? ${url})
      UNION ALL
      SELECT 1 FROM packages p WHERE p.vendor_id = ${vendorId} AND p.image_url = ${url}
    ) AS used`;
  return !!r?.used;
}

/** Delete the stored file once nothing references it any more. */
export async function releasePhoto(vendorId: number, url: string | null | undefined) {
  if (url && !(await photoInUse(vendorId, url))) await deleteVendorPhoto(vendorId, url);
}
