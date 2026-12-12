import Link from "next/link";
import type { OrderStatus } from "@/lib/server/queries";

const STATUS: Record<OrderStatus, { label: string; cls: string }> = {
  requested: { label: "Requested", cls: "bg-amber-400/15 text-amber-200 ring-amber-300/30" },
  confirmed: { label: "Confirmed", cls: "bg-emerald-400/15 text-emerald-300 ring-emerald-300/30" },
  completed: { label: "Completed", cls: "bg-sky-400/15 text-sky-200 ring-sky-300/25" },
  cancelled: { label: "Cancelled", cls: "bg-rose-500/15 text-rose-300 ring-rose-400/30" },
  declined: { label: "Declined", cls: "bg-transparent text-rose-300 ring-rose-400/40" },
  expired: { label: "Expired", cls: "bg-transparent text-muted ring-white/15" },
};

/** Status pill: always text + color. */
export function StatusChip({ status, past }: { status: OrderStatus; past?: boolean }) {
  // Until the 'completed' status exists (migration 020), a confirmed booking whose date has passed reads as Completed.
  const s = status === "confirmed" && past ? STATUS.completed : STATUS[status] ?? STATUS.confirmed;
  return (
    <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset ${s.cls}`}>
      {s.label}
    </span>
  );
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-[40px] sm:leading-[1.1]">{title}</h1>
        {subtitle ? <p className="mt-1.5 text-sm text-muted">{subtitle}</p> : null}
      </div>
      {children}
    </div>
  );
}

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`card ${className}`}>{children}</section>;
}

export function CardTitle({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <h2 className={`text-xl font-medium text-white ${className}`}>{children}</h2>;
}

/** Pill segmented control (links). */
export function Segmented({
  items,
  label,
}: {
  items: { href: string; label: string; active: boolean; count?: number }[];
  label: string;
}) {
  return (
    <nav className="flex gap-1 overflow-x-auto rounded-full bg-white/[0.04] p-1 ring-1 ring-line" aria-label={label}>
      {items.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          aria-current={i.active ? "page" : undefined}
          className={`whitespace-nowrap rounded-full px-4 py-1.5 text-sm transition-colors ${
            i.active ? "bg-card-2 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] ring-1 ring-white/10" : "text-muted hover:text-white"
          }`}
        >
          {i.label}
          {i.count !== undefined ? <span className="tabular ml-1.5 text-muted">{i.count}</span> : null}
        </Link>
      ))}
    </nav>
  );
}

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <p className="font-medium text-white">{title}</p>
      {body ? <p className="mt-1 max-w-sm text-sm text-muted">{body}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

/** Round avatar with initials (no customer photos in the vendor app). */
export function Initials({ name }: { name: string }) {
  const parts = name.replace(/\./g, "").split(/\s+/).filter(Boolean);
  const text = (parts[0]?.[0] ?? "C") + (parts[1]?.[0] ?? "");
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-card-2 text-sm font-medium uppercase text-brand-secondary ring-1 ring-white/10" aria-hidden>
      {text}
    </span>
  );
}
