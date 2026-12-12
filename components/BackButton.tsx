"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

const LEAVE_MSG = "You have unsaved changes. Leave this page and lose them?";

/** True when a form on the page has edits that aren't saved yet (forms opt in with data-dirty="true"). */
export function hasUnsavedChanges() {
  return typeof document !== "undefined" && !!document.querySelector('form[data-dirty="true"]');
}

const NAV_KEY = "em:in-app-navs";

/** Mounted once in the root layout: counts page views in this tab, so Back knows whether there is a portal page to return to. */
export function NavTracker() {
  const path = usePathname();
  useEffect(() => {
    try {
      // Sign-in/up pages reset the count: Back should never return to them.
      const auth = /^\/(sign-in|sign-up)(\/|$)/.test(path);
      sessionStorage.setItem(NAV_KEY, auth ? "0" : String(Number(sessionStorage.getItem(NAV_KEY) ?? 0) + 1));
    } catch {}
  }, [path]);
  return null;
}

/**
 * Go back to wherever the user came from inside the portal; if they landed here directly
 * (new tab, bookmark, notification link), go to `fallback` instead. Asks first when a form has unsaved edits.
 */
export function useGoBack(fallback: string) {
  const router = useRouter();
  return () => {
    if (hasUnsavedChanges() && !window.confirm(LEAVE_MSG)) return;
    let views = 0;
    try {
      views = Number(sessionStorage.getItem(NAV_KEY) ?? 0);
    } catch {}
    if (views > 1 && window.history.length > 1) router.back();
    else router.push(fallback);
  };
}

/** Pill "← Back" control. A real link to `fallback`, so it still works before hydration and opens in a new tab. */
export function BackButton({ fallback, label = "Back", className = "" }: { fallback: string; label?: string; className?: string }) {
  const goBack = useGoBack(fallback);
  return (
    <Link
      href={fallback}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        goBack();
      }}
      className={`mb-5 inline-flex items-center gap-2 rounded-full border border-line bg-white/[0.04] px-4 py-2 text-sm text-fg hover:bg-white/10 ${className}`}
    >
      <ArrowLeft size={16} aria-hidden /> {label}
    </Link>
  );
}
