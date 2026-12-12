import { currentUser } from "@clerk/nextjs/server";
import { SignOutButton, UserButton } from "@clerk/nextjs";
import { redirect } from "next/navigation";
import { ArrowLeft, BadgeCheck, CalendarDays, ReceiptText, Store } from "lucide-react";
import { Logo } from "@/components/Brand";
import { BusinessForm } from "@/components/business/BusinessForm";
import { getMemberships, getVendorUser } from "@/lib/server/auth";
import { getCategories } from "@/lib/server/business";

export const metadata = { title: "Create your business" };

/** First run: the signed-in user has no business yet. Explain, then collect the required details. */
export default async function Onboarding() {
  const me = await getVendorUser();
  if (!me) redirect("/sign-in");
  if ((await getMemberships(me.id)).length > 0) redirect("/dashboard");
  const [categories, user] = await Promise.all([getCategories(), currentUser()]);
  const first = user?.firstName?.trim();

  return (
    <div className="min-h-screen">
      <header className="flex items-center justify-between px-4 py-5 sm:px-8">
        <Logo subtitle="Business" />
        <UserButton />
      </header>

      <main className="mx-auto max-w-7xl px-4 pb-16 sm:px-8">
        {/* No business yet, so there's no portal page to go back to: "back" means leaving this account. */}
        <SignOutButton redirectUrl="/sign-in">
          <button type="button" className="mb-5 inline-flex items-center gap-2 rounded-full border border-line bg-white/[0.04] px-4 py-2 text-sm text-fg hover:bg-white/10">
            <ArrowLeft size={16} aria-hidden /> Back to sign in
          </button>
        </SignOutButton>
        {/* Notice */}
        <div
          role="status"
          className="theme-dark relative overflow-hidden rounded-[28px] p-7 ring-1 ring-white/10 sm:p-9"
          style={{ background: "radial-gradient(120% 120% at 90% 0%, #E5628A 0%, #A4243B 40%, #3A1230 75%, #131B30 100%)" }}
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 text-white">
            <Store size={24} aria-hidden />
          </div>
          <h1 className="mt-5 text-3xl font-semibold text-white sm:text-4xl">
            {first ? `Welcome, ${first}!` : "Welcome!"} You don’t have a business yet.
          </h1>
          <p className="mt-3 max-w-xl text-white/85">
            Create your business to start receiving bookings from the EventMart app. It takes about 2 minutes, and you can
            add more businesses later.
          </p>
          <ul className="mt-6 grid gap-3 text-sm text-white/90 sm:grid-cols-3">
            <li className="flex items-center gap-2"><ReceiptText size={16} aria-hidden /> See app bookings</li>
            <li className="flex items-center gap-2"><CalendarDays size={16} aria-hidden /> Manage your calendar</li>
            <li className="flex items-center gap-2"><BadgeCheck size={16} aria-hidden /> Reviewed by EventMart</li>
          </ul>
        </div>

        <h2 className="mb-4 mt-10 text-2xl font-semibold text-white">Business details</h2>
        <BusinessForm mode="create" categories={categories} defaultEmail={user?.primaryEmailAddress?.emailAddress ?? ""} />
      </main>
    </div>
  );
}
