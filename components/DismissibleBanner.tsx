"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { BANNER_COOKIE, parseClosedBanners } from "@/lib/ui-prefs";

/**
 * Status banner with a close (×) button. Closing remembers the banner's key in a cookie, so it stays hidden on every
 * page and after reload; a new status (or a new admin decision) has a new key and shows again.
 */
export function DismissibleBanner({ bannerKey, className, children }: { bannerKey: string; className: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(true);
  if (!open) return null;
  const close = () => {
    const raw = document.cookie.split("; ").find((c) => c.startsWith(`${BANNER_COOKIE}=`))?.slice(BANNER_COOKIE.length + 1);
    const keys = [...parseClosedBanners(raw).filter((k) => k !== bannerKey), bannerKey].slice(-30);
    document.cookie = `${BANNER_COOKIE}=${encodeURIComponent(keys.join(","))}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
    setOpen(false);
  };
  return (
    <div role="status" className={`relative pr-12 ${className}`}>
      {children}
      <button
        type="button"
        onClick={close}
        aria-label="Dismiss this message"
        title="Dismiss"
        className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full text-current opacity-70 hover:bg-black/10 hover:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-viz-line"
      >
        <X size={16} aria-hidden />
      </button>
    </div>
  );
}
