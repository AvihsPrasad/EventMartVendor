"use client";

import { useEffect, useRef } from "react";
import { LoaderCircle } from "lucide-react";
import { openBusiness } from "@/app/actions";

/**
 * Shown when /business/<id> is opened (link, bookmark, notification) for a business that isn't the active one:
 * switches to it through the server action (which re-checks membership), then lands on its details.
 */
export function OpenBusiness({ vendorId, name, tab }: { vendorId: number; name: string; tab: string }) {
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => form.current?.requestSubmit(), []);
  return (
    <form ref={form} action={openBusiness} className="flex min-h-[40vh] flex-col items-center justify-center gap-4 text-center">
      <input type="hidden" name="vendorId" value={vendorId} />
      <input type="hidden" name="tab" value={tab} />
      <LoaderCircle size={28} className="animate-spin text-muted" aria-hidden />
      <p className="text-sm text-muted" role="status">Opening {name}…</p>
      <noscript>
        <button type="submit" className="rounded-full bg-pill px-5 py-2 text-sm font-medium text-ink">Open {name}</button>
      </noscript>
    </form>
  );
}
