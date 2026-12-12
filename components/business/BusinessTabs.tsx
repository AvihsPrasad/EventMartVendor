"use client";

import { useLayoutEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { hasUnsavedChanges } from "@/components/BackButton";

export type BusinessTab = { key: string; label: string; href: string };

/**
 * Business details tabs. The active pill (#FCDFE5) slides to the clicked tab straight away, and the panel shows a
 * loader until the new tab's content arrives. Real links, so tabs still work without JS and open in a new tab.
 */
export function BusinessTabs({ tabs, active, label = "Business details sections", children }: { tabs: BusinessTab[]; active: string; label?: string; children: React.ReactNode }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [target, setTarget] = useState(active);
  const [shownActive, setShownActive] = useState(active);
  // The server's tab wins once it arrives (also covers back/forward navigation).
  if (active !== shownActive) {
    setShownActive(active);
    setTarget(active);
  }
  const current = pending ? target : active;

  const nav = useRef<HTMLDivElement>(null);
  const refs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null);

  useLayoutEffect(() => {
    const measure = () => {
      const el = refs.current[current];
      if (el) setPill({ left: el.offsetLeft, width: el.offsetWidth });
    };
    measure();
    refs.current[current]?.scrollIntoView({ block: "nearest", inline: "nearest" });
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [current]);

  const go = (e: React.MouseEvent<HTMLAnchorElement>, t: BusinessTab) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    if (t.key === current) return;
    if (hasUnsavedChanges() && !window.confirm("You have unsaved changes. Switch tabs and lose them?")) return;
    setTarget(t.key);
    start(() => router.push(t.href, { scroll: false }));
  };

  return (
    <>
      <div className="mb-6 flex items-center gap-3">
        <div ref={nav} role="tablist" aria-label={label} className="relative flex gap-1 overflow-x-auto rounded-full bg-white/[0.04] p-1 ring-1 ring-line">
          {pill ? (
            <span
              aria-hidden
              className="absolute bottom-1 top-1 rounded-full bg-[#FCDFE5] shadow-[0_4px_14px_-6px_rgba(229,98,138,0.6)] transition-[left,width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
              style={{ left: pill.left, width: pill.width }}
            />
          ) : null}
          {tabs.map((t) => {
            const on = t.key === current;
            return (
              <a
                key={t.key}
                ref={(el) => {
                  refs.current[t.key] = el;
                }}
                href={t.href}
                role="tab"
                aria-selected={on}
                aria-current={on ? "page" : undefined}
                onClick={(e) => go(e, t)}
                className={`relative z-10 whitespace-nowrap rounded-full px-4 py-1.5 text-sm transition-colors duration-300 ${
                  on ? "font-medium text-[#7A1F33]" : "text-muted hover:text-white"
                } ${!pill && on ? "bg-[#FCDFE5]" : ""}`}
              >
                {t.label}
              </a>
            );
          })}
        </div>
        {pending ? (
          <span role="status" className="flex items-center gap-2 text-sm text-muted">
            <LoaderCircle size={16} className="animate-spin" aria-hidden /> Loading…
          </span>
        ) : null}
      </div>

      <div className="relative" aria-busy={pending}>
        <div className={`transition-opacity duration-200 ${pending ? "pointer-events-none opacity-40" : "opacity-100"}`}>{children}</div>
        {pending ? (
          <div className="absolute inset-x-0 top-16 flex justify-center" aria-hidden>
            <span className="flex items-center gap-2 rounded-full bg-card px-4 py-2 text-sm text-fg shadow-[0_12px_32px_-12px_rgba(0,0,0,0.6)] ring-1 ring-line">
              <LoaderCircle size={16} className="animate-spin text-[#E5628A]" /> Loading {tabs.find((t) => t.key === target)?.label ?? ""}…
            </span>
          </div>
        ) : null}
      </div>
    </>
  );
}
