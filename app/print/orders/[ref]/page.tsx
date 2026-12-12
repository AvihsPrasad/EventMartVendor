import { requireVendor } from "@/lib/server/auth";
import { AcknowledgementView } from "@/components/orders/AcknowledgementView";

export async function generateMetadata({ params }: PageProps<"/print/orders/[ref]">) {
  return { title: `Order acknowledgement ${(await params).ref}` };
}

/** Printable order acknowledgement of the active business (A4, no portal chrome). `?print=1` opens the print dialog. */
export default async function OrderAcknowledgement({ params, searchParams }: PageProps<"/print/orders/[ref]">) {
  const [{ ref }, sp] = await Promise.all([params, searchParams]);
  const { vendorId } = await requireVendor();
  return <AcknowledgementView vendorId={vendorId} orderRef={ref} auto={sp.print === "1"} />;
}
