"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ChevronRight, House } from "lucide-react";

type Crumb = { label: string; href?: string };

const SECTION: Record<string, string> = {
  dashboard: "Dashboard",
  orders: "Orders",
  calendar: "Calendar",
  business: "Businesses",
  packages: "Packages",
  reviews: "Reviews",
  payments: "Payments",
  notifications: "Notifications",
  enquiries: "Enquiries",
  settings: "Profile",
  profile: "Profile",
  help: "Help",
};
const BUSINESS_TAB: Record<string, string> = { photos: "Photos", details: "Highlights & policies", packages: "Packages", status: "Status" };
const CALENDAR_VIEW: Record<string, string> = { day: "Day", week: "Week", month: "Month" };
const ORDER_TAB: Record<string, string> = { past: "Past", cancelled: "Cancelled", all: "All" };

/** Where you are, built from the URL: Home › Businesses › Sri Lakshmi Hall › Photos. Replaces the top-bar search. */
export function Breadcrumbs({ businesses }: { businesses: { vendorId: number; name: string }[] }) {
  const path = usePathname();
  const sp = useSearchParams();
  return <BreadcrumbTrail {...buildCrumbs(path, sp, businesses)} />;
}

/** URL → crumbs (pure, so it can be previewed / tested without a router). */
export function buildCrumbs(path: string, sp: { get(k: string): string | null }, businesses: { vendorId: number; name: string }[]) {
  const [section, sub] = path.split("/").filter(Boolean);
  const crumbs: Crumb[] = [];

  if (section && section !== "dashboard") {
    crumbs.push({ label: SECTION[section] ?? section.replace(/-/g, " "), href: `/${section}` });
    if (section === "business" && sub) {
      if (sub === "new") crumbs.push({ label: "New business" });
      else {
        const b = businesses.find((x) => String(x.vendorId) === sub);
        const tab = BUSINESS_TAB[sp.get("tab") ?? ""];
        crumbs.push({ label: b?.name || `Business ${sub}`, href: tab ? `/business/${sub}` : undefined });
        if (tab) crumbs.push({ label: tab });
      }
    } else if (section === "orders") {
      if (sub) crumbs.push({ label: decodeURIComponent(sub) });
      else if (ORDER_TAB[sp.get("tab") ?? ""]) crumbs.push({ label: ORDER_TAB[sp.get("tab")!] });
    } else if (section === "calendar" && CALENDAR_VIEW[sp.get("view") ?? ""]) {
      crumbs.push({ label: CALENDAR_VIEW[sp.get("view")!] });
    } else if (section === "notifications" && sub) {
      crumbs.push({ label: "Notification" });
    } else if (section === "reviews" && sp.get("filter") === "unreplied") {
      crumbs.push({ label: "Needs reply" });
    } else if (section === "profile" && ["businesses", "security", "activity"].includes(sp.get("tab") ?? "")) {
      crumbs.push({ label: { businesses: "Businesses", security: "Security", activity: "Activity" }[sp.get("tab")!]! });
    } else if (section === "payments" && sp.get("view") === "refunds") {
      crumbs.push({ label: "Refunds" });
    }
  }
  // The last crumb is the current page: never a link.
  if (crumbs.length) delete crumbs[crumbs.length - 1].href;
  return { crumbs, onDashboard: !section || section === "dashboard" };
}

export function BreadcrumbTrail({ crumbs, onDashboard }: { crumbs: Crumb[]; onDashboard: boolean }) {
  return (
    <nav aria-label="Breadcrumb" className="order-last w-full min-w-0 sm:order-none sm:w-auto sm:flex-1 lg:max-w-[640px]">
      <ol className="flex h-11 min-w-0 items-center gap-1 rounded-full border border-line bg-white/[0.04] px-2 text-sm">
        <li className="shrink-0">
          <Link
            href="/dashboard"
            aria-current={onDashboard ? "page" : undefined}
            className={`flex h-8 items-center gap-2 rounded-full px-3 ${onDashboard ? "bg-pill font-medium text-ink" : "text-muted hover:bg-white/[0.06] hover:text-white"}`}
          >
            <House size={16} aria-hidden />
            <span className={onDashboard ? "" : "sr-only sm:not-sr-only"}>Dashboard</span>
          </Link>
        </li>
        {crumbs.map((c, i) => {
          const last = i === crumbs.length - 1;
          // On narrow screens keep the first section and the current page; hide the middle ones.
          const middle = !last && i > 0;
          return (
            <li key={`${c.label}-${i}`} className={`flex min-w-0 items-center gap-1 ${middle ? "hidden md:flex" : ""} ${last ? "min-w-0 flex-1 sm:flex-none" : "shrink-0"}`}>
              <ChevronRight size={15} className="shrink-0 text-muted/70" aria-hidden />
              {c.href ? (
                <Link href={c.href} className="truncate rounded-full px-2.5 py-1 text-muted hover:bg-white/[0.06] hover:text-white">
                  {c.label}
                </Link>
              ) : (
                <span aria-current="page" className="truncate rounded-full bg-pill px-3 py-1 font-medium text-ink" title={c.label}>
                  {c.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
