"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { formatINR, formatINRCompact } from "@/lib/format";

type Point = { ym: string; value: number; count: number; cumulative: number };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthLabel = (ym: string) => MONTHS[Number(ym.slice(5, 7)) - 1];
const monthLong = (ym: string) => `${monthLabel(ym)} ${ym.slice(0, 4)}`;

// Theme tokens (validated pairs for dark and light in globals.css), so the chart follows the theme.
const BARS = "var(--color-viz-bars)";
const LINE = "var(--color-viz-line)";
const SURFACE = "var(--color-card)";
const H = 300;
const PAD = { top: 24, right: 56, bottom: 34, left: 56 };

function niceMax(v: number): number {
  if (v <= 0) return 10000;
  const mag = 10 ** Math.floor(Math.log10(v));
  const step = [1, 2, 2.5, 5, 10].find((s) => s * mag >= v / 1) ?? 10;
  return step * mag;
}

/**
 * Booked value per month (striped bars) + running total (line), one ₹ axis.
 * Hover / arrow keys show a crosshair + tooltip; a visually hidden table carries the same data.
 */
export function RevenueChart({ points }: { points: Point[] }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(760);
  const [hover, setHover] = useState<number | null>(null);

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const n = points.length;
  const plotW = w - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const yMax = niceMax(Math.max(...points.map((p) => p.cumulative), 0) * 1.1);
  const y = (v: number) => PAD.top + plotH - (v / yMax) * plotH;
  const band = plotW / n;
  const cx = (i: number) => PAD.left + band * i + band / 2;
  const barW = Math.min(band * 0.56, 64);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * yMax);
  const showEvery = band < 46 ? 2 : 1;
  const empty = points.every((p) => p.value === 0);
  const last = points[n - 1];

  const line = points.map((p, i) => `${i ? "L" : "M"}${cx(i)},${y(p.cumulative)}`).join(" ");
  const area = `${line} L${cx(n - 1)},${y(0)} L${cx(0)},${y(0)} Z`;

  // 4px rounded top, square at the baseline
  const barPath = (i: number, v: number) => {
    const x = cx(i) - barW / 2;
    const top = y(v);
    const h = y(0) - top;
    if (h <= 0) return "";
    const r = Math.min(4, h, barW / 2);
    return `M${x},${y(0)} V${top + r} Q${x},${top} ${x + r},${top} H${x + barW - r} Q${x + barW},${top} ${x + barW},${top + r} V${y(0)} Z`;
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") setHover((h) => Math.min(n - 1, (h ?? -1) + 1));
    else if (e.key === "ArrowLeft") setHover((h) => Math.max(0, (h ?? n) - 1));
    else if (e.key === "Escape") setHover(null);
    else return;
    e.preventDefault();
  };

  const tip = hover !== null ? points[hover] : null;
  const tipLeft = hover !== null ? Math.min(Math.max(cx(hover), 110), w - 110) : 0;

  return (
    <div>
      {/* Legend (always present for 2 series) */}
      <div className="mb-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted">
        <span className="flex items-center gap-2">
          <svg width="16" height="16" aria-hidden>
            <defs>
              <pattern id="lg-stripe" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="2.5" height="5" fill={BARS} />
              </pattern>
            </defs>
            <rect width="16" height="16" rx="4" fill={BARS} fillOpacity="0.25" />
            <rect width="16" height="16" rx="4" fill="url(#lg-stripe)" />
          </svg>
          Booked per month
        </span>
        <span className="flex items-center gap-2">
          <span className="h-0.5 w-5 rounded-full" style={{ background: LINE }} aria-hidden />
          Running total
        </span>
      </div>

      <div ref={wrap} className="relative w-full min-w-0 overflow-hidden" onMouseLeave={() => setHover(null)}>
        <svg
          width={w}
          height={H}
          role="img"
          aria-label={`Bookings value by month. ${empty ? "No bookings in this period." : `Running total ${formatINR(last.cumulative)}.`} Use arrow keys to read each month.`}
          tabIndex={0}
          onKeyDown={onKey}
          onBlur={() => setHover(null)}
          className="block rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-viz-line/60"
        >
          <defs>
            <pattern id="bar-stripe" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="4" height="8" fill={BARS} />
            </pattern>
            <linearGradient id="line-area" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor={LINE} stopOpacity="0.18" />
              <stop offset="1" stopColor={LINE} stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Recessive grid + y labels */}
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={w - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--color-line)" strokeDasharray={t ? "3 5" : undefined} />
              <text x={PAD.left - 12} y={y(t)} dy="0.32em" textAnchor="end" fontSize="12" fill="var(--color-muted)" className="tabular">
                {t ? formatINRCompact(t) : "₹0"}
              </text>
            </g>
          ))}

          {/* Bars: tinted base + diagonal texture, 2px surface gap via stroke */}
          {points.map((p, i) => {
            const d = barPath(i, p.value);
            if (!d) return null;
            const dim = hover !== null && hover !== i;
            return (
              <g key={p.ym} opacity={dim ? 0.45 : 1}>
                <path d={d} fill={BARS} fillOpacity="0.22" />
                <path d={d} fill="url(#bar-stripe)" stroke={SURFACE} strokeWidth="2" />
              </g>
            );
          })}

          {/* Running total line */}
          {!empty ? (
            <>
              <path d={area} fill="url(#line-area)" />
              <path d={line} fill="none" stroke={LINE} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            </>
          ) : null}

          {/* Crosshair */}
          {hover !== null ? (
            <line x1={cx(hover)} x2={cx(hover)} y1={PAD.top} y2={y(0)} stroke="rgba(255,255,255,0.28)" strokeDasharray="3 4" />
          ) : null}

          {/* Markers: 8px with 2px surface ring; only the hovered + last are drawn to keep it calm */}
          {!empty
            ? points.map((p, i) =>
                i === hover || i === n - 1 ? (
                  <circle key={p.ym} cx={cx(i)} cy={y(p.cumulative)} r={i === hover ? 6 : 5} fill={LINE} stroke={SURFACE} strokeWidth="2" />
                ) : null,
              )
            : null}

          {/* Direct label on the line end */}
          {!empty ? (
            <text x={cx(n - 1) + 10} y={y(last.cumulative)} dy="0.32em" fontSize="12" fontWeight="600" fill="var(--color-fg)" className="tabular">
              {formatINRCompact(last.cumulative)}
            </text>
          ) : null}

          {/* X labels */}
          {points.map((p, i) =>
            i % showEvery === (n - 1) % showEvery ? (
              <text key={p.ym} x={cx(i)} y={H - 10} textAnchor="middle" fontSize="12" fill={i === hover ? "var(--color-fg)" : "var(--color-muted)"}>
                {monthLabel(p.ym)}
              </text>
            ) : null,
          )}

          {/* Hit targets: full-height bands, larger than the marks */}
          {points.map((p, i) => (
            <rect
              key={p.ym}
              x={PAD.left + band * i}
              y={PAD.top}
              width={band}
              height={plotH}
              fill="transparent"
              onMouseEnter={() => setHover(i)}
              onMouseMove={() => setHover(i)}
            />
          ))}

          {empty ? (
            <text x={PAD.left + plotW / 2} y={PAD.top + plotH / 2} textAnchor="middle" fontSize="14" fill="var(--color-muted)">
              No bookings in this period yet
            </text>
          ) : null}
        </svg>

        {/* Tooltip: the reference's light callout */}
        {tip ? (
          <div
            className="pointer-events-none absolute z-10 w-[200px] -translate-x-1/2 rounded-2xl bg-pill px-4 py-3 text-ink shadow-[0_16px_40px_-12px_rgba(0,0,0,0.7)]"
            style={{ left: tipLeft, top: Math.max(0, y(tip.cumulative) - 118) }}
            role="status"
          >
            <div className="text-xs text-zinc-500">{monthLong(tip.ym)}</div>
            <div className="tabular mt-0.5 text-base font-semibold">{formatINR(tip.value)}</div>
            <div className="text-xs text-zinc-600">
              {tip.count} booking{tip.count === 1 ? "" : "s"} · total {formatINRCompact(tip.cumulative)}
            </div>
          </div>
        ) : null}
      </div>

      {/* Table view for screen readers */}
      <table className="sr-only">
        <caption>Bookings value by month</caption>
        <thead>
          <tr>
            <th scope="col">Month</th>
            <th scope="col">Booked</th>
            <th scope="col">Bookings</th>
            <th scope="col">Running total</th>
          </tr>
        </thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.ym}>
              <th scope="row">{monthLong(p.ym)}</th>
              <td>{formatINR(p.value)}</td>
              <td>{p.count}</td>
              <td>{formatINR(p.cumulative)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
