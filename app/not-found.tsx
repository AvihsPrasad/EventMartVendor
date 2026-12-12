import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-4 text-center">
      <p className="text-2xl font-semibold text-white">Not found</p>
      <p className="text-sm text-muted">This page or order doesn’t exist for your business.</p>
      <Link href="/dashboard" className="mt-2 rounded-full bg-pill px-5 py-2.5 text-sm font-medium text-ink hover:bg-white">
        Go to dashboard
      </Link>
    </div>
  );
}
