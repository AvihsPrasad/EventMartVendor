import { redirect } from "next/navigation";
import { requireVendor } from "@/lib/server/auth";

/** Packages live on Business details → Packages of the active business (sidebar "Packages" lands there). */
export default async function PackagesPage() {
  const { vendorId } = await requireVendor();
  redirect(`/business/${vendorId}?tab=packages`);
}
