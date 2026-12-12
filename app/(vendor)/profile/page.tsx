import { currentUser } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { ProfileView, PROFILE_TABS, type AccountSummary, type ProfileTab } from "@/components/profile/ProfileView";
import { requireVendor } from "@/lib/server/auth";
import { getProfile, myActivity, myBusinessRoles } from "@/lib/server/profile";
import { todayIST } from "@/lib/format";

export const metadata = { title: "Profile" };

const ist = (ms: number | null | undefined, withTime = false) => {
  if (!ms) return null;
  const d = new Date(ms + 5.5 * 3600_000).toISOString();
  return withTime ? `${d.slice(0, 10)}T${d.slice(11, 16)}` : d.slice(0, 10);
};

/** The signed-in person's own account: personal info, businesses, security (Clerk), activity. */
export default async function ProfilePage({ searchParams }: PageProps<"/profile">) {
  const { vendorUser, vendorId, role } = await requireVendor();
  const u = await currentUser();
  if (!u) redirect("/sign-in");
  const sp = await searchParams;
  const tab: ProfileTab = PROFILE_TABS.includes(sp.tab as ProfileTab) ? (sp.tab as ProfileTab) : "personal";
  const [profile, businesses, activity] = await Promise.all([
    getProfile(vendorUser.id),
    myBusinessRoles(vendorUser.id),
    tab === "personal" || tab === "activity" ? myActivity(vendorUser.id) : Promise.resolve([]),
  ]);
  const account: AccountSummary = {
    id: u.id,
    vendorUserId: vendorUser.id,
    imageUrl: u.hasImage ? u.imageUrl : null,
    firstName: u.firstName ?? "",
    lastName: u.lastName ?? "",
    email: u.primaryEmailAddress?.emailAddress ?? vendorUser.email ?? "",
    createdAt: ist(u.createdAt) ?? todayIST(),
    lastSignInAt: ist(u.lastSignInAt, true),
    twoFactor: u.twoFactorEnabled,
    password: u.passwordEnabled,
    providers: u.externalAccounts.map((a) => a.provider),
  };
  return <ProfileView tab={tab} account={account} profile={profile} businesses={businesses} activity={activity} activeVendorId={vendorId} activeRole={role} today={todayIST()} />;
}
