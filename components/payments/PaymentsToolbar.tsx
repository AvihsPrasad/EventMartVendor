"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";

/** Search + sort for payment history; both live in the URL. */
export function PaymentsToolbar({ q, sort }: { q: string; sort: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const go = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete("page");
    router.push(`/payments?${next.toString()}`, { scroll: false });
  };
  return (
    <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
      <form
        role="search"
        className="flex w-full min-w-0 items-center gap-2 rounded-full border border-line bg-white/[0.04] px-4 sm:w-72"
        onSubmit={(e) => {
          e.preventDefault();
          go("q", String(new FormData(e.currentTarget).get("q") ?? "").trim());
        }}
      >
        <Search size={16} className="shrink-0 text-muted" aria-hidden />
        <input name="q" defaultValue={q} maxLength={40} placeholder="Payment ID, booking ref, customer" aria-label="Search payments" className="min-w-0 flex-1 bg-transparent py-2 text-sm text-white placeholder:text-muted focus:outline-none" />
      </form>
      <label className="sr-only" htmlFor="pay-sort">Sort payments</label>
      <select
        id="pay-sort"
        value={sort}
        onChange={(e) => go("sort", e.target.value === "newest" ? "" : e.target.value)}
        className="w-full rounded-full border border-line bg-white/[0.04] py-2 pl-4 pr-9 text-sm text-fg sm:w-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-viz-line/50"
      >
        <option value="newest">Payment date: newest</option>
        <option value="oldest">Payment date: oldest</option>
        <option value="highest">Amount: highest</option>
        <option value="lowest">Amount: lowest</option>
      </select>
    </div>
  );
}
