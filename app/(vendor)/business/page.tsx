/* eslint-disable @next/next/no-img-element -- cover photos come from our storage bucket */
import Link from "next/link";
import { ChevronRight, ImageIcon, Package, Plus, Store } from "lucide-react";
import { PageHeader } from "@/components/ui";
import { StatusBadge } from "@/components/business/StatusBadge";
import { ReviewLine } from "@/components/business/ReviewStatus";
import { openBusiness } from "@/app/actions";
import { requireVendor } from "@/lib/server/auth";
import { listMyBusinesses } from "@/lib/server/business";

export const metadata = { title: "Your businesses" };

/** Business landing: every business this account belongs to, with its review status. Pick one to see its details. */
export default async function BusinessListPage() {
  const { vendorUser, vendorId } = await requireVendor();
  const list = await listMyBusinesses(vendorUser.id);
  const inReview = list.filter((b) => b.status === "pending").length;
  const live = list.filter((b) => b.status === "alive").length;

  return (
    <div className="w-full">
      <PageHeader
        title="Your businesses"
        subtitle={`${list.length} business${list.length === 1 ? "" : "es"} · ${live} live${inReview ? ` · ${inReview} waiting for review` : ""}. Choose one to see and edit its details.`}
      >
        <Link href="/business/new" className="flex items-center gap-1.5 rounded-full bg-pill px-4 py-2 text-sm font-medium text-ink hover:bg-white">
          <Plus size={16} aria-hidden /> New business
        </Link>
      </PageHeader>

      <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {list.map((b) => (
          <li key={b.id}>
            <form action={openBusiness} className="h-full">
              <input type="hidden" name="vendorId" value={b.id} />
              <button
                type="submit"
                aria-label={`Open ${b.name}`}
                className="card group flex h-full w-full flex-col overflow-hidden text-left transition hover:ring-1 hover:ring-viz-line/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-viz-line"
              >
                <div className="relative aspect-[16/7] w-full bg-white/[0.04]">
                  {b.cover ? (
                    <img src={b.cover} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full items-center justify-center text-muted">
                      <Store size={30} aria-hidden />
                    </div>
                  )}
                  <span className="absolute right-3 top-3">
                    <StatusBadge status={b.status} />
                  </span>
                  {b.id === vendorId ? (
                    <span className="absolute left-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-medium text-snow">Selected</span>
                  ) : null}
                </div>

                <div className="flex flex-1 flex-col gap-3 p-5">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="truncate text-lg font-medium text-white">{b.name || `Business ${b.id}`}</h2>
                      <ChevronRight size={18} className="ml-auto shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-white" aria-hidden />
                    </div>
                    <p className="text-sm text-muted">
                      {[b.category, b.city].filter(Boolean).join(" · ") || "No category yet"} · {b.role === "owner" ? "Owner" : "Staff"}
                    </p>
                  </div>

                  <ReviewLine review={b} />

                  <div className="mt-auto flex gap-4 border-t border-line pt-3 text-xs text-muted">
                    <span className="flex items-center gap-1.5">
                      <Package size={14} aria-hidden /> <span className="tabular">{b.packages}</span> package{b.packages === 1 ? "" : "s"}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <ImageIcon size={14} aria-hidden /> <span className="tabular">{b.photos}</span> photo{b.photos === 1 ? "" : "s"}
                    </span>
                    <span className="ml-auto">ID {b.id}</span>
                  </div>
                </div>
              </button>
            </form>
          </li>
        ))}

        <li>
          <Link
            href="/business/new"
            className="flex h-full min-h-[260px] flex-col items-center justify-center gap-3 rounded-3xl border border-dashed border-line p-6 text-center text-muted hover:border-viz-line/50 hover:text-white"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/[0.06]">
              <Plus size={22} aria-hidden />
            </span>
            <span className="text-sm font-medium">Add another business</span>
            <span className="max-w-[16rem] text-xs">New businesses are reviewed by EventMart before customers can see them.</span>
          </Link>
        </li>
      </ul>
    </div>
  );
}
