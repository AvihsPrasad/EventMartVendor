"use server";

import { revalidatePath } from "next/cache";
import { clerkClient } from "@clerk/nextjs/server";
import { z } from "zod";
import { requireVendor } from "@/lib/server/auth";
import { auditQuery } from "@/lib/server/audit";
import { sql } from "@/lib/server/db";
import { LANGUAGES, PHONE_RE } from "@/lib/profile";

// The signed-in person's own profile. Name goes to Clerk (EventMart Business) and vendor_users; the other fields
// are the portal's own. Email, password, photo and two-step login are managed in the Security tab (Clerk).

export type ProfileResult = { ok: true; message: string } | { ok: false; error: string; field?: string };

const Personal = z
  .object({
    firstName: z.string().trim().min(1, "Enter your first name").max(50, "Keep it under 50 characters"),
    lastName: z.string().trim().max(50, "Keep it under 50 characters"),
    phone: z
      .string()
      .trim()
      .transform((s) => s.replace(/[\s-]/g, "").replace(/^(\+91|91|0)(?=\d{10}$)/, ""))
      .refine((s) => s === "" || PHONE_RE.test(s), "Enter a 10-digit Indian mobile number"),
    jobTitle: z.string().trim().max(60, "Keep it under 60 characters").refine((s) => s === "" || s.length >= 2, "At least 2 characters"),
    language: z.enum(Object.keys(LANGUAGES) as [string, ...string[]]),
  })
  .strict();

export async function updatePersonal(input: unknown): Promise<ProfileResult> {
  const { vendorUser, actorId, vendorId } = await requireVendor();
  const p = Personal.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Check the form", field: p.error.issues[0]?.path.join(".") };
  const d = p.data;

  const [before] = await sql`SELECT firstname, lastname, phone, job_title, language FROM vendor_users WHERE id = ${vendorUser.id}`;
  try {
    await (await clerkClient()).users.updateUser(vendorUser.clerkId, { firstName: d.firstName, lastName: d.lastName });
  } catch {
    return { ok: false, error: "Couldn’t save your name right now. Try again in a minute." };
  }
  await sql.transaction([
    sql`UPDATE vendor_users SET firstname = ${d.firstName}, lastname = ${d.lastName || null}, phone = ${d.phone || null},
          job_title = ${d.jobTitle || null}, language = ${d.language}, updated_at = now()
        WHERE id = ${vendorUser.id}`,
    auditQuery({
      actor: actorId,
      vendorId,
      action: "profile.update",
      entity: "vendor_user",
      entityId: vendorUser.id,
      before: { firstName: before?.firstname, lastName: before?.lastname, phone: before?.phone, jobTitle: before?.job_title, language: before?.language },
      after: { firstName: d.firstName, lastName: d.lastName, phone: d.phone || null, jobTitle: d.jobTitle || null, language: d.language },
    }),
  ]);
  revalidatePath("/", "layout");
  return { ok: true, message: "Profile saved" };
}
