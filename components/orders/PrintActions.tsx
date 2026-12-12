"use client";

import { useEffect } from "react";
import { ArrowLeft, Printer } from "lucide-react";

/** Screen-only toolbar for the printable acknowledgement. `auto` opens the print dialog once the page has rendered. */
export function PrintActions({ backHref, auto }: { backHref: string; auto: boolean }) {
  useEffect(() => {
    if (!auto) return;
    const t = setTimeout(() => window.print(), 400);
    return () => clearTimeout(t);
  }, [auto]);
  return (
    <div className="mx-auto mb-5 flex max-w-[210mm] items-center justify-between gap-3 print:hidden">
      <a href={backHref} className="inline-flex items-center gap-2 rounded-full border border-[#d0d5dd] bg-[#ffffff] px-4 py-2 text-sm text-[#344054] hover:bg-[#f2f4f7]">
        <ArrowLeft size={16} aria-hidden /> Back to order
      </a>
      <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-full bg-[#2563eb] px-5 py-2 text-sm font-medium text-[#ffffff] hover:bg-[#1d4ed8]">
        <Printer size={16} aria-hidden /> Print / Save as PDF
      </button>
    </div>
  );
}
