import { currentUser } from "@clerk/nextjs/server";
import { cookies } from "next/headers";
import { parseTheme, THEME_COOKIE } from "@/lib/theme";
import { CircleCheck, Clock } from "lucide-react";
import { Sidebar } from "@/components/Sidebar";
import { BANNER_COOKIE, SIDEBAR_COOKIE, bannerKey, parseClosedBanners } from "@/lib/ui-prefs";
import { DismissibleBanner } from "@/components/DismissibleBanner";
import { TopBar } from "@/components/TopBar";
import { ToastProvider } from "@/components/toast/Toaster";
import { requireVendor } from "@/lib/server/auth";
import { latestStatusDecision, orderCounts, type StatusDecision } from "@/lib/server/queries";
import { ensureDailyDigest } from "@/lib/server/notify";
import { todayIST } from "@/lib/format";

export default async function VendorLayout({ children }: LayoutProps<"/">) {
  const { vendorId, vendor, memberships } = await requireVendor();
  const today = todayIST();
  const [counts, user, decision] = await Promise.all([
    orderCounts(vendorId, today),
    currentUser(),
    latestStatusDecision(vendorId),
    ensureDailyDigest(vendorId, today),
  ]);
  const userName = [user?.firstName, user?.lastName].filter(Boolean).join(" ") || user?.username || "Account";
  const jar = await cookies();
  const expanded = jar.get(SIDEBAR_COOKIE)?.value === "1";
  const theme = parseTheme(jar.get(THEME_COOKIE)?.value);
  const banner = bannerKey(vendorId, vendor.status, decision?.action);
  const bannerClosed = parseClosedBanners(jar.get(BANNER_COOKIE)?.value).includes(banner);

  return (
    <ToastProvider>
    <div className="flex min-h-screen">
      <Sidebar upcoming={counts.upcoming} initialExpanded={expanded} />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar userName={userName} vendors={memberships} activeId={vendorId} role={vendor.role} theme={theme} />
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 pb-28 pt-6 lg:px-8 lg:pb-10">
          {bannerClosed ? null : vendor.status !== "alive" ? (
            <VisibilityBanner bannerKey={banner} status={vendor.status} name={vendor.name} decision={decision} />
          ) : decision && ["business.approve", "business.reactivate"].includes(decision.action) && decision.daysAgo <= 3 ? (
            <LiveBanner bannerKey={banner} name={vendor.name} reactivated={decision.action === "business.reactivate"} />
          ) : null}
          {children}
        </main>
      </div>
    </div>
    </ToastProvider>
  );
}

const BANNER: Record<string, { title: string; body: string }> = {
  pending: {
    title: "is being reviewed by EventMart",
    body: "It isn’t visible to customers in the app yet. You can set up your calendar and details meanwhile; we’ll notify you when it’s live.",
  },
  inactive: { title: "is inactive", body: "Customers can’t find or book it in the app. Contact EventMart support to reactivate it." },
  suspended: { title: "is suspended", body: "Customers can’t book it in the app. Contact EventMart support for details." },
};

function VisibilityBanner({ bannerKey, status, name, decision }: { bannerKey: string; status: string; name: string; decision: StatusDecision | null }) {
  const b = BANNER[status] ?? BANNER.inactive;
  // Reason given by the EventMart admin when rejecting / suspending (only if it explains the current status).
  const reason =
    decision?.reason && ((status === "inactive" && decision.action === "business.reject") || (status === "suspended" && decision.action === "business.suspend"))
      ? decision.reason
      : null;
  return (
    <DismissibleBanner bannerKey={bannerKey} className="mb-6 flex gap-3 rounded-2xl bg-amber-400/10 px-5 py-4 text-amber-100 ring-1 ring-amber-300/25">
      <Clock size={18} className="mt-0.5 shrink-0 text-amber-200" aria-hidden />
      <div className="text-sm">
        <p className="font-medium text-amber-100">
          {name} {b.title}
        </p>
        {reason ? (
          <p className="mt-1 text-amber-100">
            <span className="text-amber-100/75">Reason from EventMart: </span>“{reason}”
          </p>
        ) : null}
        <p className="mt-0.5 text-amber-100/75">{b.body}</p>
      </div>
    </DismissibleBanner>
  );
}

function LiveBanner({ bannerKey, name, reactivated }: { bannerKey: string; name: string; reactivated: boolean }) {
  return (
    <DismissibleBanner bannerKey={bannerKey} className="mb-6 flex gap-3 rounded-2xl bg-emerald-400/10 px-5 py-4 text-emerald-100 ring-1 ring-emerald-300/25">
      <CircleCheck size={18} className="mt-0.5 shrink-0 text-emerald-300" aria-hidden />
      <div className="text-sm">
        <p className="font-medium text-emerald-100">
          {name} is {reactivated ? "live again" : "approved and live"}
        </p>
        <p className="mt-0.5 text-emerald-100/75">Customers can now find and book it in the EventMart app.</p>
      </div>
    </DismissibleBanner>
  );
}
