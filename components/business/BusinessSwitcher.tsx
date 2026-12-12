"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, Plus, Search, Settings2, Store } from "lucide-react";
import { switchVendor } from "@/app/actions";
import { StatusBadge } from "./StatusBadge";

export type SwitcherBusiness = {
  vendorId: number;
  name: string;
  category: string | null;
  city: string | null;
  role: string;
  status: string;
};

/** Top-bar pill: lists the user's businesses (switch), plus "Business details" and "Create new business". */
export function BusinessSwitcher({ vendors, activeId }: { vendors: SwitcherBusiness[]; activeId: number }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const active = vendors.find((v) => v.vendorId === activeId);
  const list = vendors.filter((v) => !q.trim() || `${v.name} ${v.category ?? ""} ${v.city ?? ""}`.toLowerCase().includes(q.trim().toLowerCase()));

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="relative w-full sm:w-auto">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={`Business: ${active?.name ?? "none"}. Switch or manage businesses`}
        className="flex h-11 w-full items-center gap-2.5 rounded-full bg-pill pl-4 pr-3 text-sm font-medium text-ink shadow-[0_8px_24px_-12px_rgba(230,234,245,0.6)] [[data-theme=light]_&]:shadow-[0_8px_24px_-12px_rgba(164,36,59,0.6)] hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-viz-line sm:w-auto sm:max-w-[300px]"
      >
        <Store size={16} className="shrink-0" aria-hidden />
        <span className="truncate">{active?.name}</span>
        {active && active.status !== "alive" ? (
          <span className="h-2 w-2 shrink-0 rounded-full bg-amber-500" title="Not live in the app" aria-hidden />
        ) : null}
        <ChevronDown size={16} className={`ml-auto shrink-0 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>

      {open ? (
        <div className="absolute right-0 top-[calc(100%+8px)] z-40 w-[min(360px,calc(100vw-32px))] overflow-hidden rounded-3xl border border-line bg-card shadow-[0_24px_60px_-12px_rgba(0,0,0,0.8)]">
          <div className="flex items-center justify-between px-4 pb-2 pt-4">
            <span className="text-xs font-medium uppercase tracking-wide text-muted">Your businesses</span>
            <span className="tabular text-xs text-muted">{vendors.length}</span>
          </div>
          {vendors.length > 6 ? (
            <div className="mx-3 mb-2 flex items-center gap-2 rounded-full bg-white/[0.04] px-3 ring-1 ring-line">
              <Search size={14} className="text-muted" aria-hidden />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a business" aria-label="Find a business" autoFocus className="w-full bg-transparent py-2 text-sm text-white placeholder:text-muted focus:outline-none" />
            </div>
          ) : null}

          <ul className="max-h-[320px] overflow-y-auto px-2 pb-2">
            {list.map((v) => {
              const isActive = v.vendorId === activeId;
              return (
                <li key={v.vendorId}>
                  <form action={switchVendor}>
                    <input type="hidden" name="vendorId" value={v.vendorId} />
                    <button
                      type="submit"
                      aria-current={isActive ? "true" : undefined}
                      className={`flex w-full items-center gap-3 rounded-2xl px-2.5 py-2 text-left transition-colors ${isActive ? "bg-white/[0.06]" : "hover:bg-white/[0.04]"}`}
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-card-2 text-sm font-semibold uppercase text-brand-secondary ring-1 ring-white/10" aria-hidden>
                        {v.name.slice(0, 1)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium text-white">{v.name}</span>
                          {v.status !== "alive" ? <StatusBadge status={v.status} small /> : null}
                        </span>
                        <span className="block truncate text-xs text-muted">
                          {[v.category, v.city].filter(Boolean).join(" · ")}
                          {v.role === "staff" ? " · Staff" : ""}
                        </span>
                      </span>
                      {isActive ? <Check size={16} className="shrink-0 text-emerald-300" aria-label="Current business" /> : null}
                    </button>
                  </form>
                </li>
              );
            })}
            {list.length === 0 ? <li className="px-3 py-4 text-center text-sm text-muted">No business matches “{q}”.</li> : null}
          </ul>

          <div className="border-t border-line p-2">
            <Link href={`/business/${activeId}`} onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm text-fg hover:bg-white/[0.04]">
              <Settings2 size={16} className="text-muted" aria-hidden /> Business details
            </Link>
            <Link href="/business" onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm text-fg hover:bg-white/[0.04]">
              <Store size={16} className="text-muted" aria-hidden /> All businesses
            </Link>
            <Link href="/business/new" onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm text-fg hover:bg-white/[0.04]">
              <Plus size={16} className="text-brand-secondary" aria-hidden /> Create new business
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
