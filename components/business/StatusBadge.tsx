const MAP: Record<string, { label: string; cls: string }> = {
  alive: { label: "Live", cls: "bg-emerald-400/15 text-emerald-300 ring-emerald-300/30" },
  pending: { label: "In review", cls: "bg-amber-400/15 text-amber-200 ring-amber-300/30" },
  inactive: { label: "Inactive", cls: "bg-white/[0.06] text-muted ring-white/15" },
  suspended: { label: "Suspended", cls: "bg-rose-500/15 text-rose-300 ring-rose-400/30" },
};

/** Business visibility in the mobile app: always text + color. */
export function StatusBadge({ status, small = false }: { status: string; small?: boolean }) {
  const s = MAP[status] ?? MAP.inactive;
  return (
    <span className={`inline-flex items-center rounded-full font-medium ring-1 ring-inset ${small ? "px-2 py-0.5 text-[10px]" : "px-3 py-1 text-xs"} ${s.cls}`}>
      {s.label}
    </span>
  );
}
