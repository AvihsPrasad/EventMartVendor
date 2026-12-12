import { Star } from "lucide-react";

/** Star row with partial fill (e.g. 4.3). The number is always shown next to it or announced, never stars alone. */
export function Stars({ value, size = 16, label }: { value: number; size?: number; label?: string }) {
  return (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={label ?? `${value} out of 5 stars`}>
      {[0, 1, 2, 3, 4].map((i) => {
        const fill = Math.max(0, Math.min(1, value - i));
        return (
          <span key={i} className="relative inline-block" style={{ width: size, height: size }}>
            <Star size={size} className="absolute inset-0 text-white/15" fill="currentColor" strokeWidth={0} aria-hidden />
            {fill > 0 ? (
              <span className="absolute inset-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
                <Star size={size} className="text-amber-400" fill="currentColor" strokeWidth={0} aria-hidden />
              </span>
            ) : null}
          </span>
        );
      })}
    </span>
  );
}
