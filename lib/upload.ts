// Browser side of photo uploads (server: app/api/uploads/route.ts, which re-checks everything).

export const PHOTO_ACCEPT = "image/jpeg,image/png,image/webp";
const MAX_BYTES = 5 * 1024 * 1024;

export type UploadPurpose = "gallery" | "cover" | "package";
export type UploadResult = { ok: true; url: string } | { ok: false; error: string };

/** Quick check before sending, so obvious problems don't cost an upload. */
export function precheckPhoto(file: File): string | null {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return `${file.name}: use a JPEG, PNG or WebP photo.`;
  if (file.size > MAX_BYTES) return `${file.name} is over 5 MB. Choose a smaller photo.`;
  return null;
}

export async function uploadPhoto(file: File, purpose: UploadPurpose): Promise<UploadResult> {
  const problem = precheckPhoto(file);
  if (problem) return { ok: false, error: problem };
  const body = new FormData();
  body.set("file", file);
  body.set("purpose", purpose);
  try {
    const res = await fetch("/api/uploads", { method: "POST", body });
    const json = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
    return res.ok && json.url ? { ok: true, url: json.url } : { ok: false, error: json.error ?? `Upload failed (HTTP ${res.status}).` };
  } catch {
    return { ok: false, error: "Upload failed. Check your connection and try again." };
  }
}
