"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { ACTIVE_VENDOR_COOKIE, getMemberships, getVendorUser } from "@/lib/server/auth";

const SwitchVendor = z.object({ vendorId: z.coerce.number().int().positive() });

/** Changes the active business. Only allowed for businesses the vendor user is a member of. */
export async function switchVendor(formData: FormData) {
  const me = await getVendorUser();
  if (!me) redirect("/sign-in");
  const parsed = SwitchVendor.safeParse({ vendorId: formData.get("vendorId") });
  if (!parsed.success) return;
  const memberships = await getMemberships(me.id);
  if (!memberships.some((m) => m.vendorId === parsed.data.vendorId)) return;
  await setActiveCookie(parsed.data.vendorId);
  redirect("/dashboard");
}

/**
 * Opens one business's details from the Business list: makes it the active business (so every edit on the
 * details page applies to it) and goes to /business/<id>. Members only.
 */
export async function openBusiness(formData: FormData) {
  const me = await getVendorUser();
  if (!me) redirect("/sign-in");
  const parsed = SwitchVendor.safeParse({ vendorId: formData.get("vendorId") });
  if (!parsed.success) redirect("/business");
  const memberships = await getMemberships(me.id);
  if (!memberships.some((m) => m.vendorId === parsed.data.vendorId)) redirect("/business");
  await setActiveCookie(parsed.data.vendorId);
  const tab = String(formData.get("tab") ?? "");
  redirect(`/business/${parsed.data.vendorId}${/^(photos|details|packages|status)$/.test(tab) ? `?tab=${tab}` : ""}`);
}

async function setActiveCookie(vendorId: number) {
  (await cookies()).set(ACTIVE_VENDOR_COOKIE, String(vendorId), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 180,
  });
}
