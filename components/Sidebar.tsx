"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { SignOutButton } from "@clerk/nextjs";
import {
  CalendarDays,
  CreditCard,
  LayoutGrid,
  LifeBuoy,
  LogOut,
  MessageSquare,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  ReceiptText,
  Star,
  Store,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { Monogram } from "./Brand";
import { SIDEBAR_COOKIE } from "@/lib/ui-prefs";

type NavItem = { href: string; label: string; icon: LucideIcon; ready?: boolean; mobile?: boolean };

export const NAV: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutGrid, ready: true, mobile: true },
  { href: "/orders", label: "Orders", icon: ReceiptText, ready: true, mobile: true },
  { href: "/calendar", label: "Calendar", icon: CalendarDays, ready: true, mobile: true },
  { href: "/packages", label: "Packages", icon: Package, ready: true },
  { href: "/business", label: "Business", icon: Store, ready: true },
  { href: "/enquiries", label: "Enquiries", icon: MessageSquare, mobile: true },
  { href: "/reviews", label: "Reviews", icon: Star, ready: true },
  { href: "/payments", label: "Payments", icon: CreditCard, ready: true },
  { href: "/profile", label: "Profile", icon: UserRound, ready: true },
];


/**
 * Desktop: slim icon rail (68px) that expands to 224px with labels. Toggle button or ⌘B / Ctrl+B.
 * Mobile: bottom bar.
 */
export function Sidebar({ upcoming, initialExpanded }: { upcoming: number; initialExpanded: boolean }) {
  const path = usePathname();
  const [expanded, setExpanded] = useState(initialExpanded);

  const toggle = () =>
    setExpanded((e) => {
      const next = !e;
      document.cookie = `${SIDEBAR_COOKIE}=${next ? "1" : "0"}; path=/; max-age=31536000; samesite=lax`;
      return next;
    });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const ToggleIcon = expanded ? PanelLeftClose : PanelLeftOpen;

  return (
    <>
      <aside
        className={`sticky top-3 m-3 mr-0 hidden h-[calc(100vh-1.5rem)] shrink-0 flex-col rounded-[26px] border border-line bg-rail py-5 transition-[width] duration-200 ease-out motion-reduce:transition-none lg:flex ${
          expanded ? "w-[224px] px-3" : "w-[68px] items-center px-0"
        }`}
        aria-label="Sidebar"
      >
        <Link href="/dashboard" aria-label="EventMart Vendor home" className={`flex items-center gap-2.5 ${expanded ? "px-1.5" : ""}`}>
          <Monogram size={38} />
          {expanded ? (
            <span className="whitespace-nowrap text-base font-semibold text-white">
              Event<span className="text-brand-secondary">Mart</span>
            </span>
          ) : null}
        </Link>

        <nav className={`mt-8 flex flex-1 flex-col gap-1.5 ${expanded ? "" : "items-center"}`} aria-label="Main">
          {NAV.map((i) => (
            <RailLink
              key={i.href}
              item={i}
              expanded={expanded}
              active={path.startsWith(i.href)}
              badge={i.href === "/orders" ? upcoming : 0}
            />
          ))}
        </nav>

        <div className={`flex flex-col gap-1.5 ${expanded ? "" : "items-center"}`}>
          <RailLink item={{ href: "/help", label: "Help", icon: LifeBuoy, ready: true }} expanded={expanded} active={path.startsWith("/help")} badge={0} />
          <SignOutButton redirectUrl="/sign-in">
            <button type="button" className={`${itemCls(expanded)} text-muted hover:bg-white/5 hover:text-white`} aria-label="Sign out">
              <LogOut size={19} aria-hidden className="shrink-0" />
              {expanded ? <span>Sign out</span> : <Tip>Sign out</Tip>}
            </button>
          </SignOutButton>
          <div className="my-1 h-px w-full bg-line" />
          <button
            type="button"
            onClick={toggle}
            aria-expanded={expanded}
            aria-label={expanded ? "Collapse sidebar" : "Expand sidebar"}
            className={`${itemCls(expanded)} text-muted hover:bg-white/5 hover:text-white`}
          >
            <ToggleIcon size={19} aria-hidden className="shrink-0" />
            {expanded ? (
              <>
                <span className="flex-1 text-left">Collapse</span>
                <kbd className="rounded-md bg-white/[0.06] px-1.5 py-0.5 font-sans text-[10px] text-muted">⌘B</kbd>
              </>
            ) : (
              <Tip>Expand (⌘B)</Tip>
            )}
          </button>
        </div>
      </aside>

      {/* Mobile bottom bar */}
      <nav
        className="fixed inset-x-3 bottom-3 z-20 grid grid-cols-4 rounded-full border border-line bg-rail/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
        aria-label="Quick"
      >
        {NAV.filter((i) => i.mobile).map((i) => {
          const active = path.startsWith(i.href);
          const Icon = i.icon;
          return (
            <Link
              key={i.href}
              href={i.ready ? i.href : "#"}
              aria-disabled={!i.ready}
              aria-current={active ? "page" : undefined}
              className={`my-1.5 flex flex-col items-center gap-0.5 rounded-full py-1.5 text-[11px] ${
                active ? "bg-pill text-ink" : "text-muted"
              } ${i.ready ? "" : "pointer-events-none opacity-40"}`}
            >
              <Icon size={19} aria-hidden />
              {i.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}

const itemCls = (expanded: boolean) =>
  `group relative flex items-center rounded-xl text-sm transition-colors ${
    expanded ? "h-10 w-full gap-3 px-3" : "h-11 w-11 justify-center"
  }`;

function Tip({ children }: { children: React.ReactNode }) {
  return (
    <span className="pointer-events-none absolute left-[calc(100%+12px)] top-1/2 z-50 -translate-y-1/2 whitespace-nowrap rounded-lg bg-pill px-2.5 py-1 text-xs font-medium text-ink opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
      {children}
    </span>
  );
}

function RailLink({ item, expanded, active, badge }: { item: NavItem; expanded: boolean; active: boolean; badge: number }) {
  const Icon = item.icon;
  const label = (
    <>
      <Icon size={19} aria-hidden className="shrink-0" />
      {expanded ? <span className="flex-1 truncate">{item.label}</span> : null}
    </>
  );

  if (!item.ready) {
    return (
      <span className={`${itemCls(expanded)} cursor-not-allowed text-white/25`} role="link" aria-disabled aria-label={`${item.label} (coming soon)`} tabIndex={0}>
        {label}
        {expanded ? (
          <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] uppercase tracking-wide text-muted">Soon</span>
        ) : (
          <Tip>{item.label} · soon</Tip>
        )}
      </span>
    );
  }

  return (
    <Link
      href={item.href}
      aria-label={expanded ? undefined : item.label}
      aria-current={active ? "page" : undefined}
      className={`${itemCls(expanded)} ${
        active ? "bg-pill font-medium text-ink shadow-[0_8px_24px_-10px_rgba(230,234,245,0.35)] [[data-theme=light]_&]:shadow-[0_8px_24px_-10px_rgba(164,36,59,0.55)]" : "text-muted hover:bg-white/5 hover:text-white"
      }`}
    >
      {label}
      {badge ? (
        expanded ? (
          <span className={`tabular rounded-full px-2 py-0.5 text-[11px] font-semibold ${active ? "bg-ink text-fg" : "bg-viz-line text-snow"}`}>{badge}</span>
        ) : (
          <span className="tabular absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-viz-line px-1 text-[10px] font-semibold text-snow ring-2 ring-rail">
            {badge}
          </span>
        )
      ) : null}
      {expanded ? null : <Tip>{item.label}</Tip>}
    </Link>
  );
}
