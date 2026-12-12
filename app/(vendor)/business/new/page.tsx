import { currentUser } from "@clerk/nextjs/server";
import { PageHeader } from "@/components/ui";
import { BackButton } from "@/components/BackButton";
import { BusinessForm } from "@/components/business/BusinessForm";
import { requireVendor } from "@/lib/server/auth";
import { getCategories } from "@/lib/server/business";

export const metadata = { title: "New business" };

/** Add another business to this account (the user becomes its owner and it becomes the active business). */
export default async function NewBusinessPage() {
  await requireVendor();
  const [categories, user] = await Promise.all([getCategories(), currentUser()]);
  return (
    <div className="w-full">
      <BackButton fallback="/business" />
      <PageHeader title="New business" subtitle="Add another business you run. You can switch between them from the top bar." />
      <BusinessForm mode="create" categories={categories} defaultEmail={user?.primaryEmailAddress?.emailAddress ?? ""} cancelTo="/business" />
    </div>
  );
}
