import Link from "next/link";
import { Ban, CircleCheck, CircleDashed, FileCheck2, RotateCcw, XCircle } from "lucide-react";
import { ReviewCard } from "./ReviewStatus";
import type { BusinessDetails, ReviewEvent, ReviewInfo } from "@/lib/server/business";
import { formatDate } from "@/lib/format";

const EVENT: Record<string, { label: string; icon: typeof CircleCheck; tone: string }> = {
  "business.approve": { label: "Approved by EventMart", icon: CircleCheck, tone: "text-emerald-300" },
  "business.reactivate": { label: "Reactivated by EventMart", icon: RotateCcw, tone: "text-emerald-300" },
  "business.reject": { label: "Not approved", icon: XCircle, tone: "text-rose-300" },
  "business.suspend": { label: "Suspended", icon: Ban, tone: "text-rose-300" },
};

/** Status tab: review state + steps, the decision history, and what makes the listing complete. */
export function StatusTab({ business, review, history, packages }: { business: BusinessDetails; review: ReviewInfo; history: ReviewEvent[]; packages: number }) {
  const base = `/business/${business.id}`;
  const checks = [
    { done: business.description.trim().length >= 40, label: "Description of at least 40 characters", href: base },
    { done: !!business.cover, label: "Cover photo", href: `${base}?tab=photos` },
    { done: business.gallery.length >= 3, label: "At least 3 gallery photos", href: `${base}?tab=photos` },
    { done: packages > 0, label: "At least one package customers can book", href: `${base}?tab=packages` },
    { done: business.highlights.length > 0, label: "Highlights", href: `${base}?tab=details` },
    { done: business.policies.length > 0, label: "Booking policies", href: `${base}?tab=details` },
    { done: !!business.location, label: "Map location", href: base },
  ];
  const done = checks.filter((c) => c.done).length;

  return (
    <div className="space-y-6">
      <ReviewCard review={review} />

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section className="card p-6 sm:p-7" aria-labelledby="history-title">
          <h2 id="history-title" className="text-lg font-medium text-white">Review history</h2>
          <ol className="mt-4 space-y-4">
            {history.map((h, i) => {
              const e = EVENT[h.action] ?? { label: h.action, icon: CircleDashed, tone: "text-muted" };
              return (
                <li key={i} className="flex gap-3">
                  <e.icon size={18} className={`mt-0.5 shrink-0 ${e.tone}`} aria-hidden />
                  <div className="text-sm">
                    <p className="font-medium text-white">{e.label}</p>
                    <p className="text-xs text-muted">{formatDate(h.on)}</p>
                    {h.reason ? <p className="mt-1 text-fg">“{h.reason}”</p> : null}
                  </div>
                </li>
              );
            })}
            <li className="flex gap-3">
              <FileCheck2 size={18} className="mt-0.5 shrink-0 text-sky-200" aria-hidden />
              <div className="text-sm">
                <p className="font-medium text-white">Submitted for review</p>
                <p className="text-xs text-muted">{formatDate(review.submittedOn)}</p>
              </div>
            </li>
          </ol>
        </section>

        <section className="card p-6 sm:p-7" aria-labelledby="checklist-title">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="checklist-title" className="text-lg font-medium text-white">Listing checklist</h2>
            <span className="tabular text-sm text-muted">
              {done}/{checks.length} done
            </span>
          </div>
          <p className="mt-0.5 text-sm text-muted">Complete listings are reviewed faster and get more bookings.</p>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/[0.08]" role="img" aria-label={`${done} of ${checks.length} done`}>
            <div className="h-full rounded-full bg-emerald-400" style={{ width: `${(done / checks.length) * 100}%` }} />
          </div>
          <ul className="mt-4 space-y-2">
            {checks.map((c) => (
              <li key={c.label}>
                <Link href={c.href} className="flex items-center gap-3 rounded-xl px-2 py-1.5 text-sm hover:bg-white/[0.04]">
                  {c.done ? <CircleCheck size={17} className="shrink-0 text-emerald-300" aria-hidden /> : <CircleDashed size={17} className="shrink-0 text-muted" aria-hidden />}
                  <span className={c.done ? "text-fg" : "text-white"}>{c.label}</span>
                  <span className="sr-only">{c.done ? "(done)" : "(to do)"}</span>
                  {!c.done ? <span className="ml-auto text-xs text-brand-secondary">Add</span> : null}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
