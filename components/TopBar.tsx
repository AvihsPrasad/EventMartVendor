"use client";

import { Suspense } from "react";
import { UserButton } from "@clerk/nextjs";
import { Monogram } from "./Brand";
import { Breadcrumbs } from "./Breadcrumbs";
import { NotificationBell, type BellItem } from "./NotificationBell";
import { useToast } from "./toast/Toaster";
import { toneFor } from "@/lib/notification-tones";
import { ThemeToggle } from "./ThemeToggle";
import type { ThemePref } from "@/lib/theme";
import { BusinessSwitcher, type SwitcherBusiness } from "./business/BusinessSwitcher";

type Vendor = SwitcherBusiness;

export function TopBar({
  userName,
  vendors,
  activeId,
  role,
  theme,
}: {
  userName: string;
  vendors: Vendor[];
  activeId: number;
  role: string;
  theme: ThemePref;
}) {
  const toast = useToast();
  // New notifications while the portal is open pop up as toasts (max 3 at once, then a summary).
  const onNew = (items: BellItem[]) => {
    for (const n of items.slice(-3)) {
      toast({ tone: toneFor(n.kind), title: n.title, body: [n.context, n.body].filter(Boolean).join(" · "), href: `/notifications/${n.id}` });
    }
    if (items.length > 3) toast({ tone: "info", title: `${items.length - 3} more notification${items.length - 3 === 1 ? "" : "s"}`, body: "Open the bell to see them all." });
  };
  return (
    <header className="flex flex-wrap items-center gap-3 px-4 pt-5 lg:px-8 lg:pt-6">
      <div className="lg:hidden">
        <Monogram size={38} />
      </div>

      <Suspense fallback={<div className="order-last h-11 w-full rounded-full border border-line bg-white/[0.04] sm:order-none sm:w-auto sm:flex-1 lg:max-w-[640px]" />}>
        <Breadcrumbs businesses={vendors} />
      </Suspense>

      <div className="ml-auto flex items-center gap-2.5">
        <ThemeToggle initial={theme} className="h-11 w-11 rounded-full border border-line bg-white/[0.04] text-fg hover:bg-white/10" />
        <NotificationBell onNew={onNew} pollMs={30_000} />

        <div className="flex items-center gap-2.5 rounded-full border border-line bg-white/[0.04] py-1 pl-1 pr-4">
          <UserButton appearance={{ elements: { avatarBox: { width: 36, height: 36 } } }} />
          <div className="hidden leading-tight sm:block">
            <div className="max-w-[140px] truncate text-sm font-medium text-white">{userName}</div>
            <div className="text-xs capitalize text-muted">{role}</div>
          </div>
        </div>
      </div>

      {/* Business switcher: the reference's light pill button, opens a menu (switch / details / create) */}
      <div className="flex w-full justify-end sm:w-auto">
        <BusinessSwitcher vendors={vendors} activeId={activeId} />
      </div>
    </header>
  );
}
