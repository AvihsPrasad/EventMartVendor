import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight, EyeOff, MessageSquareReply, MessagesSquare, TrendingUp } from "lucide-react";
import { Card, EmptyState, PageHeader, Segmented } from "@/components/ui";
import { Stars } from "@/components/reviews/Stars";
import { ReplyBox } from "@/components/reviews/ReplyBox";
import { ReviewToolbar } from "@/components/reviews/ReviewToolbar";
import {
  listReviews,
  REVIEW_FILTERS,
  REVIEW_SORTS,
  REVIEWS_PER_PAGE,
  reviewSummary,
  type ReviewFilter,
  type ReviewSort,
} from "@/lib/server/reviews";
import { formatDate, todayIST } from "@/lib/format";

const STAR_LABEL = ["Terrible", "Disappointing", "Okay", "Good", "Excellent"];
const FILTER_LABEL: Record<ReviewFilter, string> = { all: "All reviews", unreplied: "Needs reply", replied: "Replied" };
const AVATAR = [
  "bg-amber-400/20 text-amber-200",
  "bg-emerald-400/20 text-emerald-200",
  "bg-sky-400/20 text-sky-200",
  "bg-violet-400/20 text-violet-200",
  "bg-rose-400/20 text-rose-200",
];

/** "Today, 1:05 pm" / "Yesterday, …" / "12 Nov 2026, …" from an IST "YYYY-MM-DDTHH:MI" string. */
function when(stamp: string, today: string) {
  const [d, t = "00:00"] = stamp.split("T");
  const [h, m] = t.split(":").map(Number);
  const time = `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
  const [y, mo, da] = today.split("-").map(Number);
  const yesterday = new Date(Date.UTC(y, mo - 1, da - 1)).toISOString().slice(0, 10);
  return `${d === today ? "Today" : d === yesterday ? "Yesterday" : formatDate(d)}, ${time}`;
}

const nf = new Intl.NumberFormat("en-IN");

/** What customers said about a business in the app, with a public reply per review. Caller resolves the business. */
export async function ReviewsView({
  vendorId,
  vendor,
  sp,
}: {
  vendorId: number;
  vendor: { name: string; status: string };
  sp: Record<string, string | string[] | undefined>;
}) {
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const filter: ReviewFilter = REVIEW_FILTERS.includes(str("filter") as ReviewFilter) ? (str("filter") as ReviewFilter) : "all";
  const sort: ReviewSort = REVIEW_SORTS.includes(str("sort") as ReviewSort) ? (str("sort") as ReviewSort) : "newest";
  const rating = /^[1-5]$/.test(str("rating")) ? Number(str("rating")) : null;
  const q = str("q").slice(0, 60);
  const page = Math.max(1, Math.min(500, Number(str("page")) || 1));

  const [summary, { rows, total }] = await Promise.all([reviewSummary(vendorId), listReviews(vendorId, { filter, rating, sort, q, page })]);
  const today = todayIST();
  const pages = Math.max(1, Math.ceil(total / REVIEWS_PER_PAGE));
  const maxStar = Math.max(1, ...summary.stars);
  const replyRate = summary.total ? Math.round((summary.replied / summary.total) * 100) : 0;
  const isLive = vendor.status === "alive";

  const href = (over: Record<string, string | number | null>) => {
    const p = new URLSearchParams();
    const cur: Record<string, string | number | null> = { filter: filter === "all" ? null : filter, sort: sort === "newest" ? null : sort, rating, q: q || null, page: null, ...over };
    for (const [k, v] of Object.entries(cur)) if (v !== null && v !== "") p.set(k, String(v));
    const s = p.toString();
    return `/reviews${s ? `?${s}` : ""}`;
  };
  const filtered = Boolean(rating || q);

  return (
    <div className="w-full">
      <PageHeader title="Reviews" subtitle={`What customers say about ${vendor.name} in the EventMart app. Your replies are public.`} />

      <div className="grid items-start gap-6 lg:grid-cols-12">
        {/* Left: rating summary + replies */}
        <aside className="space-y-6 lg:sticky lg:top-6 lg:col-span-4">
          <Card className="p-6 sm:p-7">
            <div className="flex items-center justify-between border-b border-line pb-4">
              <h2 className="text-lg font-medium text-white">Ratings</h2>
              {filtered ? (
                <Link href={href({ rating: null, q: null })} className="text-sm text-brand-secondary hover:underline">
                  View all reviews
                </Link>
              ) : null}
            </div>

            <div className="flex items-center gap-4 py-5">
              <span className="tabular text-5xl font-semibold tracking-tight text-white">{summary.average !== null ? summary.average.toFixed(1) : "–"}</span>
              <div>
                <Stars value={summary.average ?? 0} size={22} label={summary.average !== null ? `Average ${summary.average} out of 5` : "No ratings yet"} />
                <p className="mt-1 text-sm text-muted">
                  <span className="tabular">{nf.format(summary.total)}</span> review{summary.total === 1 ? "" : "s"}
                </p>
              </div>
            </div>

            <ul className="space-y-3.5">
              {[5, 4, 3, 2, 1].map((n) => {
                const count = summary.stars[n - 1];
                const active = rating === n;
                return (
                  <li key={n}>
                    <Link
                      href={href({ rating: active ? null : n })}
                      aria-current={active ? "true" : undefined}
                      aria-label={`${n} stars, ${STAR_LABEL[n - 1]}: ${count} review${count === 1 ? "" : "s"}. ${active ? "Show all ratings" : "Show only these"}`}
                      className={`block rounded-lg px-1 py-0.5 hover:bg-white/[0.03] ${active ? "bg-white/[0.05]" : ""}`}
                    >
                      <span className="flex items-center justify-between text-sm">
                        <span className={active ? "font-medium text-white" : "text-fg"}>
                          {n} - {STAR_LABEL[n - 1]}
                        </span>
                        <span className="tabular text-fg">{nf.format(count)}</span>
                      </span>
                      <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
                        <span className="block h-full rounded-full bg-white/80" style={{ width: `${(count / maxStar) * 100}%` }} />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>

          <Card className="p-6 sm:p-7">
            <h2 className="border-b border-line pb-4 text-lg font-medium text-white">Your replies</h2>
            <dl className="mt-2 divide-y divide-line text-sm">
              <div className="flex items-center gap-3 py-3">
                <MessageSquareReply size={17} className="text-muted" aria-hidden />
                <dt className="text-muted">Reply rate</dt>
                <dd className="tabular ml-auto font-medium text-white">{summary.total ? `${replyRate}%` : "—"}</dd>
              </div>
              <div className="flex items-center gap-3 py-3">
                <MessagesSquare size={17} className="text-muted" aria-hidden />
                <dt className="text-muted">Waiting for a reply</dt>
                <dd className="ml-auto">
                  {summary.unreplied ? (
                    <Link href={href({ filter: "unreplied", rating: null, q: null })} className="tabular font-medium text-amber-200 hover:underline">
                      {summary.unreplied}
                    </Link>
                  ) : (
                    <span className="tabular font-medium text-white">0</span>
                  )}
                </dd>
              </div>
              <div className="flex items-center gap-3 py-3">
                <TrendingUp size={17} className="text-muted" aria-hidden />
                <dt className="text-muted">New in the last 30 days</dt>
                <dd className="tabular ml-auto font-medium text-white">{summary.last30}</dd>
              </div>
              {summary.hidden ? (
                <div className="flex items-center gap-3 py-3">
                  <EyeOff size={17} className="text-muted" aria-hidden />
                  <dt className="text-muted">Hidden by EventMart</dt>
                  <dd className="tabular ml-auto font-medium text-white">{summary.hidden}</dd>
                </div>
              ) : null}
            </dl>
            <p className="mt-3 text-xs text-muted">
              Thanking customers and answering criticism calmly helps others decide. Replies appear under the review in the app.
            </p>
          </Card>
        </aside>

        {/* Right: filters + list */}
        <section className="min-w-0 space-y-4 lg:col-span-8" aria-label="Reviews list">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Segmented
              label="Review filter"
              items={REVIEW_FILTERS.map((f) => ({
                href: href({ filter: f === "all" ? null : f }),
                label: FILTER_LABEL[f],
                active: f === filter,
                count: f === "all" ? summary.total + summary.hidden : f === "unreplied" ? summary.unreplied : summary.replied,
              }))}
            />
            <ReviewToolbar q={q} sort={sort} rating={rating ? String(rating) : ""} />
          </div>

          <Card className="overflow-hidden">
            {rows.length === 0 ? (
              <EmptyState
                title={
                  summary.total + summary.hidden === 0
                    ? "No reviews yet"
                    : filter === "unreplied" && !filtered
                      ? "You’ve replied to every review"
                      : "No reviews match these filters"
                }
                body={
                  summary.total + summary.hidden === 0
                    ? isLive
                      ? "Customers can review you in the app after their event. New reviews appear here."
                      : "Once EventMart approves your business and customers book you, their reviews appear here."
                    : undefined
                }
                action={
                  filtered ? (
                    <Link href={href({ rating: null, q: null })} className="rounded-full border border-line px-4 py-2 text-sm text-fg hover:bg-white/10">
                      Clear filters
                    </Link>
                  ) : undefined
                }
              />
            ) : (
              <ol className="divide-y divide-line">
                {rows.map((r) => (
                  <li key={r.id} className="px-6 py-6 sm:px-7">
                    <div className="flex items-start gap-3">
                      <span
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-base font-semibold uppercase ${AVATAR[r.reviewer.charCodeAt(0) % AVATAR.length]}`}
                        aria-hidden
                      >
                        {r.reviewer[0]}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="font-medium text-white">{r.reviewer}</span>
                          {r.booking ? (
                            <Link
                              href={`/orders/${r.booking.ref}`}
                              className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.05] px-2.5 py-0.5 text-xs text-muted ring-1 ring-line hover:text-white"
                            >
                              <CalendarDays size={12} aria-hidden /> Event {formatDate(r.booking.eventDate)} · {r.booking.ref}
                            </Link>
                          ) : null}
                          {r.status === "hidden" ? (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-2.5 py-0.5 text-xs text-muted ring-1 ring-line">
                              <EyeOff size={12} aria-hidden /> Hidden by EventMart
                            </span>
                          ) : null}
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                          <Stars value={r.rating} size={16} />
                          <span className="sr-only">{r.rating} out of 5.</span>
                          {r.title ? <span className="font-medium text-white">{r.title}</span> : null}
                        </div>
                        {r.body ? <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-fg">{r.body}</p> : null}
                        <p className="mt-3 text-xs text-muted">{when(r.createdAt, today)}</p>

                        <ReplyBox
                          reviewId={r.id}
                          reply={r.reply}
                          meta={r.repliedAt ? `${r.repliedBy ? `${r.repliedBy}, ` : ""}${when(r.repliedAt, today)}` : null}
                          canReply={r.status === "published"}
                          businessName={vendor.name}
                        />
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Card>

          {pages > 1 ? (
            <nav className="flex items-center justify-between text-sm" aria-label="Pages">
              <span className="text-muted">
                Showing <span className="tabular">{(page - 1) * REVIEWS_PER_PAGE + 1}</span>–
                <span className="tabular">{Math.min(page * REVIEWS_PER_PAGE, total)}</span> of <span className="tabular">{total}</span>
              </span>
              <span className="flex gap-2">
                {page > 1 ? (
                  <Link href={href({ page: page - 1 === 1 ? null : page - 1 })} className="inline-flex items-center gap-1 rounded-full border border-line px-4 py-2 text-fg hover:bg-white/10">
                    <ChevronLeft size={16} aria-hidden /> Previous
                  </Link>
                ) : null}
                {page < pages ? (
                  <Link href={href({ page: page + 1 })} className="inline-flex items-center gap-1 rounded-full border border-line px-4 py-2 text-fg hover:bg-white/10">
                    Next <ChevronRight size={16} aria-hidden />
                  </Link>
                ) : null}
              </span>
            </nav>
          ) : null}
        </section>
      </div>
    </div>
  );
}
