"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";

const select =
  "rounded-full border border-line bg-white/[0.04] py-2 pl-4 pr-9 text-sm text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-viz-line/50";

/** Search + sort + rating filters. They live in the URL, so a filtered view can be reloaded or shared. */
export function ReviewToolbar({ q, sort, rating }: { q: string; sort: string; rating: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const go = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete("page");
    router.push(`/reviews?${next.toString()}`);
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <form
        role="search"
        className="flex min-w-0 flex-1 items-center gap-2 rounded-full border border-line bg-white/[0.04] px-4 sm:max-w-xs"
        onSubmit={(e) => {
          e.preventDefault();
          go("q", String(new FormData(e.currentTarget).get("q") ?? "").trim());
        }}
      >
        <Search size={16} className="shrink-0 text-muted" aria-hidden />
        <input
          name="q"
          defaultValue={q}
          maxLength={60}
          placeholder="Search reviews"
          aria-label="Search reviews by words, name or booking ref"
          className="min-w-0 flex-1 bg-transparent py-2 text-sm text-white placeholder:text-muted focus:outline-none"
        />
      </form>
      <span className="hidden h-6 w-px bg-line sm:block" aria-hidden />
      <label className="sr-only" htmlFor="review-sort">Sort reviews</label>
      <select id="review-sort" value={sort} onChange={(e) => go("sort", e.target.value === "newest" ? "" : e.target.value)} className={select}>
        <option value="newest">Date posted: newest</option>
        <option value="oldest">Date posted: oldest</option>
        <option value="highest">Rating: highest</option>
        <option value="lowest">Rating: lowest</option>
      </select>
      <label className="sr-only" htmlFor="review-rating">Filter by rating</label>
      <select id="review-rating" value={rating} onChange={(e) => go("rating", e.target.value)} className={select}>
        <option value="">All ratings</option>
        {[5, 4, 3, 2, 1].map((n) => (
          <option key={n} value={n}>
            {n} star{n === 1 ? "" : "s"}
          </option>
        ))}
      </select>
    </div>
  );
}
