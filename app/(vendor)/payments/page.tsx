import { requireVendor } from "@/lib/server/auth";
import { PaymentsView } from "@/components/payments/PaymentsView";

export const metadata = { title: "Payments" };

/** Payout accounts (owner) + what customers paid this business through the app (everyone). */
export default async function PaymentsPage({ searchParams }: PageProps<"/payments">) {
  const { vendorId, role } = await requireVendor();
  return <PaymentsView vendorId={vendorId} role={role} sp={await searchParams} />;
}
