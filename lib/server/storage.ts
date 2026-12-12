import "server-only";
import { randomUUID } from "node:crypto";
import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

// Vendor photos (cover, gallery, package photos) in Neon object storage, bucket PHOTO_BUCKET (public read).
// Uploads go through our server (app/api/uploads) so we check the real file type and size first (docs/SECURITY.md V5).
// Objects are written once under a new key and never overwritten, so they can be cached forever.

const endpoint = process.env.AWS_ENDPOINT_URL_S3?.replace(/\/+$/, "");
const bucket = process.env.PHOTO_BUCKET;

export const storageConfigured = () => !!(endpoint && bucket && process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY);

let client: S3Client | null = null;
const s3 = () => (client ??= new S3Client({ forcePathStyle: true, region: process.env.AWS_REGION ?? "us-east-2" }));

/** Public base URL of the photo bucket, e.g. https://br-….storage…/eventmartvendor */
const base = () => `${endpoint}/${bucket}`;

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export const MAX_GALLERY = 20;

/** Real type from the first bytes (never trust the browser's Content-Type or the file name). */
export function sniffImage(bytes: Uint8Array): { type: "image/jpeg" | "image/png" | "image/webp"; ext: string } | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { type: "image/jpeg", ext: "jpg" };
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return { type: "image/png", ext: "png" };
  const ascii = (a: number, b: number) => String.fromCharCode(...bytes.slice(a, b));
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return { type: "image/webp", ext: "webp" };
  return null;
}

/** Stores a photo for a business and returns its public URL. */
export async function putVendorPhoto(vendorId: number, bytes: Uint8Array, type: string, ext: string): Promise<string> {
  const key = `vendors/${vendorId}/${randomUUID()}.${ext}`;
  await s3().send(
    new PutObjectCommand({ Bucket: bucket, Key: key, Body: bytes, ContentType: type, CacheControl: "public, max-age=31536000, immutable" }),
  );
  return `${base()}/${key}`;
}

/** True if the URL is a photo we stored for this business (the only URLs vendors may save). */
export const isOwnPhotoUrl = (vendorId: number, url: string) =>
  !!endpoint && !!bucket && url.startsWith(`${base()}/vendors/${vendorId}/`) && !/[?#]|\.\./.test(url);

/** Deletes one of this business's stored photos. Other URLs (older demo images) are left alone. Never throws. */
export async function deleteVendorPhoto(vendorId: number, url: string | null | undefined) {
  if (!url || !isOwnPhotoUrl(vendorId, url)) return;
  try {
    await s3().send(new DeleteObjectCommand({ Bucket: bucket, Key: url.slice(base().length + 1) }));
  } catch (e) {
    console.error("Photo delete failed:", e instanceof Error ? e.message : e);
  }
}
