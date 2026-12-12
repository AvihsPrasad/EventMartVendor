/* eslint-disable @next/next/no-img-element -- Clerk avatar URLs */
import Link from "next/link";
import { UserProfile } from "@clerk/nextjs";
import { Activity, CalendarDays, CircleCheck, KeyRound, Mail, ShieldCheck, ShieldOff, Store, UserRound } from "lucide-react";
import { BusinessTabs } from "@/components/business/BusinessTabs";
import { StatusBadge } from "@/components/business/StatusBadge";
import { PersonalInfoCard } from "./PersonalInfoCard";
import { openBusiness } from "@/app/actions";
import type { ActivityRow, MyBusinessRole, ProfileRow } from "@/lib/server/profile";
import { formatDate } from "@/lib/format";

export type AccountSummary = {
  id: string;
  vendorUserId: number;
  imageUrl: string | null;
  firstName: string;
  lastName: string;
  email: string;
  createdAt: string; // YYYY-MM-DD
  lastSignInAt: string | null; // YYYY-MM-DDTHH:MI (IST)
  twoFactor: boolean;
  password: boolean;
  providers: string[];
};

const TABS = { personal: "Personal", businesses: "Businesses", security: "Security", activity: "Activity" } as const;
export type ProfileTab = keyof typeof TABS;
export const PROFILE_TABS = Object.keys(TABS) as ProfileTab[];

const ACTION: Record<string, string> = {
  "business.create": "Created the business",
  "business.update": "Updated business profile",
  "business.details": "Updated highlights & policies",
  "business.location": "Updated map location",
  "photos.add": "Added gallery photos",
  "photos.remove": "Removed a gallery photo",
  "photos.reorder": "Reordered gallery photos",
  "photos.cover": "Changed the cover photo",
  "package.create": "Added a package",
  "package.update": "Edited a package",
  "package.delete": "Deleted a package",
  "package.hide": "Hid a package",
  "package.show": "Showed a package",
  "package.reorder": "Reordered packages",
  "booking.create": "Added a booking",
  "booking.cancel": "Cancelled a booking",
  "vendor.capacity": "Changed daily capacity",
  "availability.block": "Blocked a date",
  "availability.open": "Opened a date",
  "review.reply": "Replied to a review",
  "review.reply_edit": "Edited a review reply",
  "review.reply_delete": "Removed a review reply",
  "payout.add": "Added a payout account",
  "payout.edit": "Edited a payout account",
  "payout.primary": "Changed the primary payout account",
  "payout.remove": "Removed a payout account",
  "profile.update": "Updated your profile",
  "membership.claim": "Got access to the business",
  "contact.view": "Viewed a customer’s phone",
};
const humanize = (a: string) => ACTION[a] ?? a.replace(/[._]/g, " ").replace(/^\w/, (c) => c.toUpperCase());

function ago(ymd: string, today: string) {
  const [y1, m1, d1] = ymd.split("-").map(Number);
  const [y2, m2, d2] = today.split("-").map(Number);
  const days = Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
  if (days < 1) return "today";
  if (days < 31) return `${days} day${days === 1 ? "" : "s"} ago`;
  const months = Math.floor(days / 30.44);
  if (months < 12) return `${months} month${months === 1 ? "" : "s"} ago`;
  const years = days / 365.25;
  return `${years < 10 ? years.toFixed(1).replace(/\.0$/, "") : Math.floor(years)} years ago`;
}
function stamp(s: string) {
  const [d, t = "00:00"] = s.split("T");
  const [h, m] = t.split(":").map(Number);
  return `${formatDate(d)}, ${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-1 text-[15px] text-white">{children}</dd>
    </div>
  );
}

/** The signed-in person's profile (reference: employee profile with tabs). */
export function ProfileView({
  tab,
  account,
  profile,
  businesses,
  activity,
  activeVendorId,
  activeRole,
  today,
  security = true,
}: {
  tab: ProfileTab;
  account: AccountSummary;
  profile: ProfileRow;
  businesses: MyBusinessRole[];
  activity: ActivityRow[];
  activeVendorId: number;
  activeRole: string;
  today: string;
  /** Layout previews pass false (no Clerk session there). */
  security?: boolean;
}) {
  const name = [account.firstName, account.lastName].filter(Boolean).join(" ") || account.email || "Your profile";
  const initials = (account.firstName[0] ?? account.email[0] ?? "U") + (account.lastName[0] ?? "");
  const signIn = [account.password ? "Email & password" : null, ...account.providers.map((p) => p.replace(/^oauth_/, "").replace(/^\w/, (c) => c.toUpperCase()))].filter(Boolean).join(", ");

  return (
    <div className="w-full">
      {/* Header */}
      <section className="card mb-6 flex flex-wrap items-center gap-6 p-6 sm:p-7">
        {account.imageUrl ? (
          <img src={account.imageUrl} alt="" className="h-24 w-24 shrink-0 rounded-full object-cover ring-4 ring-white/[0.06]" />
        ) : (
          <span className="flex h-24 w-24 shrink-0 items-center justify-center rounded-full bg-brand text-3xl font-semibold uppercase text-snow ring-4 ring-white/[0.06]" aria-hidden>
            {initials}
          </span>
        )}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-semibold tracking-tight text-white">{name}</h1>
            <span className="rounded-full bg-emerald-400/15 px-3 py-1 text-xs font-medium text-emerald-300 ring-1 ring-inset ring-emerald-300/30">
              {profile.jobTitle || (activeRole === "owner" ? "Owner" : "Staff")}
            </span>
          </div>
          <p className="mt-1 text-sm text-muted">{account.email}</p>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-muted">
            Member since {formatDate(account.createdAt)} ({ago(account.createdAt, today)})
            <span className="flex items-center gap-1.5 font-medium text-emerald-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden /> Active
            </span>
          </p>
        </div>
      </section>

      <BusinessTabs
        label="Profile sections"
        active={tab}
        tabs={PROFILE_TABS.map((t) => ({ key: t, label: TABS[t], href: t === "personal" ? "/profile" : `/profile?tab=${t}` }))}
      >
        {tab === "personal" ? (
          <div className="grid items-start gap-6 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              <PersonalInfoCard
                email={account.email}
                initial={{ firstName: account.firstName, lastName: account.lastName, phone: profile.phone ?? "", jobTitle: profile.jobTitle ?? "", language: profile.language }}
              />
              <section className="card p-6 sm:p-7" aria-labelledby="account-title">
                <div className="flex items-center justify-between border-b border-line pb-4">
                  <h2 id="account-title" className="text-xl font-medium text-white">Account information</h2>
                  <Link href="/profile?tab=security" className="text-sm text-brand-secondary hover:underline">Manage</Link>
                </div>
                <dl className="mt-5 grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2">
                  <Item label="Account ID"><span className="font-mono text-sm">VU-{account.vendorUserId}</span></Item>
                  <Item label="Signs in with">{signIn || "—"}</Item>
                  <Item label="Two-step login">
                    {account.twoFactor ? (
                      <span className="inline-flex items-center gap-1.5 text-emerald-300"><ShieldCheck size={16} aria-hidden /> On</span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-amber-200"><ShieldOff size={16} aria-hidden /> Off</span>
                    )}
                  </Item>
                  <Item label="Last signed in">{account.lastSignInAt ? stamp(account.lastSignInAt) : "—"}</Item>
                  <Item label="Member since">{formatDate(account.createdAt)}</Item>
                  <Item label="Portal account">Separate from the EventMart customer app</Item>
                </dl>
              </section>
            </div>

            <div className="space-y-6 lg:col-span-5">
              <section className="card p-6 sm:p-7" aria-labelledby="biz-title">
                <div className="flex items-center justify-between border-b border-line pb-4">
                  <h2 id="biz-title" className="text-xl font-medium text-white">Your businesses</h2>
                  <Link href="/profile?tab=businesses" className="text-sm text-brand-secondary hover:underline">View all</Link>
                </div>
                <ul className="mt-4 space-y-4">
                  {businesses.slice(0, 5).map((b) => (
                    <li key={b.vendorId} className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-white">{b.name}</p>
                        <p className="text-sm text-muted">{[b.category, b.city].filter(Boolean).join(" · ") || "—"}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm capitalize text-fg">{b.role}</p>
                        <p className="text-xs text-muted">since {formatDate(b.since)}</p>
                      </div>
                    </li>
                  ))}
                  {businesses.length > 5 ? <li className="text-sm text-muted">+{businesses.length - 5} more</li> : null}
                </ul>
              </section>

              <section className="card p-6 sm:p-7" aria-labelledby="recent-title">
                <div className="flex items-center justify-between border-b border-line pb-4">
                  <h2 id="recent-title" className="text-xl font-medium text-white">Recent activity</h2>
                  <Link href="/profile?tab=activity" className="text-sm text-brand-secondary hover:underline">View all</Link>
                </div>
                {activity.length ? (
                  <ul className="mt-4 space-y-3">
                    {activity.slice(0, 4).map((a) => (
                      <li key={a.id} className="flex items-start gap-3 text-sm">
                        <Activity size={16} className="mt-0.5 shrink-0 text-muted" aria-hidden />
                        <span className="min-w-0">
                          <span className="block text-white">{humanize(a.action)}</span>
                          <span className="block text-xs text-muted">{[a.business, stamp(a.at)].filter(Boolean).join(" · ")}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-4 text-sm text-muted">Nothing yet.</p>
                )}
              </section>
            </div>
          </div>
        ) : tab === "businesses" ? (
          <section className="card overflow-hidden">
            <ul className="divide-y divide-line">
              {businesses.map((b) => (
                <li key={b.vendorId} className="flex flex-wrap items-center gap-4 px-6 py-4">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/[0.06]"><Store size={19} className="text-muted" aria-hidden /></span>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 font-medium text-white">
                      {b.name} <StatusBadge status={b.status} small />
                      {b.vendorId === activeVendorId ? <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[11px] text-muted ring-1 ring-line">Selected</span> : null}
                    </p>
                    <p className="text-sm text-muted">{[b.category, b.city].filter(Boolean).join(" · ")}</p>
                  </div>
                  <div className="text-right text-sm">
                    <p className="capitalize text-fg">{b.role}</p>
                    <p className="text-xs text-muted">since {formatDate(b.since)}</p>
                  </div>
                  <form action={openBusiness}>
                    <input type="hidden" name="vendorId" value={b.vendorId} />
                    <button type="submit" className="rounded-full border border-line px-4 py-2 text-sm text-fg hover:bg-white/10">Open</button>
                  </form>
                </li>
              ))}
            </ul>
          </section>
        ) : tab === "security" ? (
          <div className="space-y-4">
            <p className="flex items-start gap-2 rounded-2xl bg-white/[0.04] px-4 py-3 text-sm text-muted ring-1 ring-line">
              <KeyRound size={16} className="mt-0.5 shrink-0 text-sky-200" aria-hidden />
              Email, password, photo, two-step login and signed-in devices for your EventMart Business account. Changes here don’t affect the customer app.
            </p>
            {security ? (
              <UserProfile
                routing="hash"
                appearance={{ elements: { rootBox: "w-full!", cardBox: "w-full! max-w-none! rounded-3xl border border-line shadow-none!", scrollBox: "rounded-3xl" } }}
              />
            ) : (
              <div className="card p-10 text-center text-sm text-muted">Clerk account settings appear here.</div>
            )}
          </div>
        ) : (
          <section className="card overflow-hidden">
            {activity.length ? (
              <ol className="divide-y divide-line">
                {activity.map((a) => (
                  <li key={a.id} className="flex items-start gap-3 px-6 py-3.5 text-sm">
                    <CircleCheck size={16} className="mt-0.5 shrink-0 text-emerald-300" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block text-white">{humanize(a.action)}</span>
                      {a.business ? <span className="block text-xs text-muted">{a.business}</span> : null}
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted"><CalendarDays size={13} aria-hidden /> {stamp(a.at)}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="flex items-center justify-center gap-2 px-6 py-14 text-sm text-muted"><UserRound size={16} aria-hidden /> No activity yet.</p>
            )}
          </section>
        )}
      </BusinessTabs>
      <p className="mt-6 flex items-center gap-2 text-xs text-muted">
        <Mail size={13} aria-hidden /> Your phone and job title are only visible to your own team, never to customers.
      </p>
    </div>
  );
}
