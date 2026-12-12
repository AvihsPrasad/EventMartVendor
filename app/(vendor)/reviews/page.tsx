import { requireVendor } from "@/lib/server/auth";
import { ReviewsView } from "@/components/reviews/ReviewsView";

export const metadata = { title: "Reviews" };

/** Reviews of the active business (owner and staff can reply). */
export default async function ReviewsPage({ searchParams }: PageProps<"/reviews">) {
  const { vendorId, vendor } = await requireVendor();
  return <ReviewsView vendorId={vendorId} vendor={vendor} sp={await searchParams} />;
}
