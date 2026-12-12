"use client";

export default function VendorError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-center">
      <p className="font-medium text-white">Something went wrong loading this page.</p>
      <button type="button" onClick={reset} className="rounded-full bg-pill px-5 py-2.5 text-sm font-medium text-ink hover:bg-white">
        Try again
      </button>
    </div>
  );
}
