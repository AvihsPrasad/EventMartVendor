"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight, Lock, Plus, Smartphone, Store } from "lucide-react";
import type { CalBooking, CalendarData } from "@/lib/server/calendar";
import {
  addDays,
  addMonths,
  dayNum,
  dowShort,
  formatTime,
  minutesOf,
  monthName,
  rangeLabel,
  weekdayMon,
} from "@/lib/dates";
import { formatINR } from "@/lib/format";
import { setDailyCapacity, setDayAvailability, setRangeAvailability, type ActionResult } from "@/app/(vendor)/calendar/actions";
import { NewBookingDialog, type DialogSeed } from "./NewBookingDialog";
import { useToast } from "@/components/toast/Toaster";

export type CalView = "day" | "week" | "month";

export const SOURCE_COLOR = { app: "#5B8DEF", vendor: "#E5628A" } as const;
const START_H = 6;
const END_H = 24;
const HOUR_PX = 52;

const href = (view: CalView, date: string) => `/calendar?view=${view}&date=${date}`;

function istMinutes(): number {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date());
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0) % 24;
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return h * 60 + m;
}
const subscribeMinute = (cb: () => void) => {
  const t = setInterval(cb, 30_000);
  return () => clearInterval(t);
};

export function CalendarView({
  view,
  anchor,
  today,
  days,
  data,
  isOwner,
}: {
  view: CalView;
  anchor: string;
  today: string;
  days: string[];
  data: CalendarData;
  isOwner: boolean;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const selected = picked && days.includes(picked) ? picked : days.includes(today) ? today : view === "month" ? `${anchor.slice(0, 7)}-01` : days[0];
  const [seed, setSeed] = useState<DialogSeed | null>(null);
  const toast = useToast();

  const byDay = useMemo(() => {
    const m = new Map<string, CalBooking[]>();
    for (const b of data.bookings) m.set(b.date, [...(m.get(b.date) ?? []), b]);
    return m;
  }, [data.bookings]);
  const blocked = useMemo(() => new Map(data.blocked.map((d) => [d.date, d.note])), [data.blocked]);

  const notify = (r: ActionResult) =>
    toast(r.ok ? { tone: "success", title: "Done", body: r.message } : { tone: "error", title: "Couldn’t do that", body: r.error });

  const openNew = (date: string, start: string | null = null) => {
    if (date < today) return notify({ ok: false, error: "That date is in the past." });
    if (blocked.has(date)) return notify({ ok: false, error: "That date is marked unavailable. Make it available first." });
    const end = start ? `${String(Math.min(23, Number(start.slice(0, 2)) + 2)).padStart(2, "0")}:${start.slice(3)}` : null;
    setSeed({ date, start, end: end && start && end > start ? end : start ? "23:30" : null });
  };

  const step = (dir: 1 | -1) =>
    view === "month" ? addMonths(anchor, dir) : addDays(anchor, dir * (view === "week" ? 7 : 1));

  return (
    <div>
      {/* Title row */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/[0.05] ring-1 ring-line">
            <CalendarDays size={20} className="text-brand-secondary" aria-hidden />
          </span>
          <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-[40px]">Calendar</h1>
        </div>
        <button
          type="button"
          onClick={() => openNew(selected >= today ? selected : today)}
          className="flex h-11 items-center gap-2 rounded-full bg-pill px-5 text-sm font-medium text-ink shadow-[0_8px_24px_-12px_rgba(230,234,245,0.6)] hover:bg-white"
        >
          <Plus size={18} aria-hidden /> New booking
        </button>
      </div>

      {/* Toolbar (Teams-style) */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Link href={href(view, today)} className="rounded-full border border-line bg-white/[0.04] px-4 py-2 text-sm text-fg hover:bg-white/10">
          Today
        </Link>
        <Link href={href(view, step(-1))} className="flex h-9 w-9 items-center justify-center rounded-full text-fg hover:bg-white/10" aria-label="Previous">
          <ChevronLeft size={20} aria-hidden />
        </Link>
        <Link href={href(view, step(1))} className="flex h-9 w-9 items-center justify-center rounded-full text-fg hover:bg-white/10" aria-label="Next">
          <ChevronRight size={20} aria-hidden />
        </Link>
        <h2 className="ml-1 text-lg font-medium text-white" aria-live="polite">{rangeLabel(view, anchor)}</h2>

        <div className="ml-auto flex flex-wrap items-center gap-3">
          <Legend />
          <nav className="flex gap-1 rounded-full bg-white/[0.04] p-1 ring-1 ring-line" aria-label="Calendar view">
            {(["day", "week", "month"] as CalView[]).map((v) => (
              <Link
                key={v}
                href={href(v, view === "month" && v !== "month" ? selected : anchor)}
                aria-current={v === view ? "page" : undefined}
                className={`rounded-full px-4 py-1.5 text-sm capitalize ${v === view ? "bg-card-2 text-white ring-1 ring-white/10" : "text-muted hover:text-white"}`}
              >
                {v}
              </Link>
            ))}
          </nav>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_320px] [&>*]:min-w-0">
        <section className="card overflow-hidden">
          {view === "month" ? (
            <MonthGrid
              days={days}
              anchor={anchor}
              today={today}
              selected={selected}
              byDay={byDay}
              blocked={blocked}
              onSelect={setPicked}
            />
          ) : (
            <TimeGrid
              days={days}
              today={today}
              selected={selected}
              byDay={byDay}
              blocked={blocked}
              capacity={data.capacity}
              onSelect={setPicked}
              onSlot={openNew}
            />
          )}
        </section>

        <DayPanel
          key={selected}
          date={selected}
          today={today}
          bookings={byDay.get(selected) ?? []}
          blockedNote={blocked.has(selected) ? blocked.get(selected) ?? "" : null}
          capacity={data.capacity}
          isOwner={isOwner}
          onNew={() => openNew(selected)}
          notify={notify}
        />
      </div>

      <NewBookingDialog
        seed={seed}
        packages={data.packages}
        onClose={() => setSeed(null)}
        onDone={(r) => {
          notify(r);
          if (r.ok) setSeed(null);
        }}
      />
    </div>
  );
}

function Legend() {
  return (
    <div className="hidden items-center gap-4 text-xs text-muted md:flex">
      <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: SOURCE_COLOR.app }} aria-hidden /> App booking</span>
      <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: SOURCE_COLOR.vendor }} aria-hidden /> Your booking</span>
      <span className="flex items-center gap-1.5"><span className="stripes h-2.5 w-2.5 rounded-sm ring-1 ring-white/20" aria-hidden /> Unavailable</span>
    </div>
  );
}

/** Teams-style event card. */
function EventCard({ b, timed = false, style }: { b: CalBooking; timed?: boolean; style?: React.CSSProperties }) {
  const color = b.status === "cancelled" ? "#6B7280" : SOURCE_COLOR[b.source];
  const when = b.start ? `${formatTime(b.start)} – ${formatTime(b.end)}` : "All day";
  return (
    <Link
      href={`/orders/${b.ref}`}
      title={`${b.title} · ${when} · ${b.items} · ${formatINR(b.total)}${b.status === "cancelled" ? " (cancelled)" : ""}`}
      className={`group block overflow-hidden rounded-lg border-l-[3px] px-2 py-1 text-xs leading-tight text-white transition-[filter] hover:brightness-125 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
        timed ? "absolute" : "mb-1"
      } ${b.status === "cancelled" ? "opacity-60" : ""}`}
      style={{ borderColor: color, background: `${color}33`, ...style }}
    >
      <div className={`flex items-center gap-1 truncate font-medium ${b.status === "cancelled" ? "line-through" : ""}`}>
        {b.source === "app" ? <Smartphone size={11} className="shrink-0 opacity-80" aria-label="From app" /> : <Store size={11} className="shrink-0 opacity-80" aria-label="Your booking" />}
        <span className="truncate">{b.title}</span>
      </div>
      {timed || b.items ? <div className="truncate text-[11px] text-white/70">{timed ? when : b.items}</div> : null}
    </Link>
  );
}

/** Week / Day: day headers, all-day lane, hourly grid with timed bookings and a now-line. */
function TimeGrid({
  days,
  today,
  selected,
  byDay,
  blocked,
  capacity,
  onSelect,
  onSlot,
}: {
  days: string[];
  today: string;
  selected: string;
  byDay: Map<string, CalBooking[]>;
  blocked: Map<string, string | null>;
  capacity: number;
  onSelect: (d: string) => void;
  onSlot: (date: string, start: string) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const now = useSyncExternalStore(subscribeMinute, istMinutes, () => null);
  const hours = Array.from({ length: END_H - START_H }, (_, i) => START_H + i);
  const cols = `64px repeat(${days.length}, minmax(${days.length > 1 ? 96 : 200}px, 1fr))`;

  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = (8 - START_H) * HOUR_PX - 14; // keep the 8 AM label visible
  }, []);

  return (
    <div className="overflow-x-auto">
      <div style={{ minWidth: days.length > 1 ? 64 + 96 * days.length : undefined }}>
        {/* Day headers */}
        <div className="grid border-b border-line" style={{ gridTemplateColumns: cols }}>
          <div />
          {days.map((d) => {
            const list = byDay.get(d) ?? [];
            const used = list.filter((b) => b.status === "confirmed" && !b.isHall).length;
            const isToday = d === today;
            return (
              <button
                key={d}
                type="button"
                onClick={() => onSelect(d)}
                aria-pressed={d === selected}
                className={`flex flex-col items-start gap-0.5 border-l border-line px-3 py-3 text-left transition-colors hover:bg-white/[0.03] ${d === selected ? "bg-white/[0.04]" : ""}`}
              >
                <span className="flex items-center gap-2">
                  <span
                    className={`tabular flex h-8 min-w-8 items-center justify-center rounded-full text-lg font-semibold ${
                      isToday ? "bg-viz-line px-2 text-snow" : d < today ? "text-muted" : "text-white"
                    }`}
                  >
                    {dayNum(d)}
                  </span>
                  <span className={`text-sm ${isToday ? "text-white" : "text-muted"}`}>{dowShort(d)}</span>
                </span>
                <span className="text-[11px] text-muted">
                  {blocked.has(d) ? <span className="text-rose-300">Unavailable</span> : `${used}/${capacity} booked`}
                </span>
              </button>
            );
          })}
        </div>

        {/* All-day lane */}
        <div className="grid border-b border-line" style={{ gridTemplateColumns: cols }}>
          <div className="px-2 py-2 text-right text-[11px] text-muted">All day</div>
          {days.map((d) => (
            <div key={d} className={`min-h-[44px] border-l border-line p-1.5 ${blocked.has(d) ? "stripes" : ""}`}>
              {blocked.has(d) ? (
                <div className="mb-1 flex items-center gap-1 rounded-md bg-rose-500/15 px-2 py-1 text-[11px] text-rose-200">
                  <Lock size={11} aria-hidden /> <span className="truncate">{blocked.get(d) || "Unavailable"}</span>
                </div>
              ) : null}
              {(byDay.get(d) ?? []).filter((b) => !b.start).map((b) => (
                <EventCard key={b.id} b={b} />
              ))}
            </div>
          ))}
        </div>

        {/* Hourly grid */}
        <div ref={scroller} className="max-h-[560px] overflow-y-auto">
          <div className="relative grid" style={{ gridTemplateColumns: cols }}>
            <div>
              {hours.map((h) => (
                <div key={h} className="relative pr-2 text-right text-[11px] text-muted" style={{ height: HOUR_PX }}>
                  <span className="relative -top-2">{h === START_H ? "" : formatTime(`${String(h).padStart(2, "0")}:00`)}</span>
                </div>
              ))}
            </div>
            {days.map((d) => (
              <DayColumn key={d} date={d} today={today} bookings={byDay.get(d) ?? []} isBlocked={blocked.has(d)} now={d === today ? now : null} hours={hours} onSlot={onSlot} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function DayColumn({
  date,
  today,
  bookings,
  isBlocked,
  now,
  hours,
  onSlot,
}: {
  date: string;
  today: string;
  bookings: CalBooking[];
  isBlocked: boolean;
  now: number | null;
  hours: number[];
  onSlot: (date: string, start: string) => void;
}) {
  // Greedy lanes for overlapping timed bookings.
  const timed = bookings.filter((b) => b.start && b.end).sort((a, b) => a.start!.localeCompare(b.start!));
  const laneEnds: number[] = [];
  const placed = timed.map((b) => {
    const s = minutesOf(b.start!);
    const e = minutesOf(b.end!);
    let lane = laneEnds.findIndex((end) => end <= s);
    if (lane === -1) lane = laneEnds.push(e) - 1;
    else laneEnds[lane] = e;
    return { b, s, e, lane };
  });
  const lanes = Math.max(1, laneEnds.length);
  const past = date < today;

  return (
    <div className={`relative border-l border-line ${isBlocked ? "stripes" : ""} ${past ? "past-shade" : ""}`}>
      {hours.map((h) => (
        <button
          key={h}
          type="button"
          onClick={() => onSlot(date, `${String(h).padStart(2, "0")}:00`)}
          disabled={past || isBlocked}
          className="block w-full border-b border-line/60 transition-colors enabled:hover:bg-white/[0.04] disabled:cursor-default"
          style={{ height: HOUR_PX }}
          aria-label={past || isBlocked ? undefined : `New booking ${date} ${formatTime(`${String(h).padStart(2, "0")}:00`)}`}
          tabIndex={past || isBlocked ? -1 : 0}
        />
      ))}
      {placed.map(({ b, s, e, lane }) => {
        const top = ((Math.max(s, START_H * 60) - START_H * 60) / 60) * HOUR_PX;
        const height = Math.max(22, ((Math.min(e, END_H * 60) - Math.max(s, START_H * 60)) / 60) * HOUR_PX - 2);
        return (
          <EventCard
            key={b.id}
            b={b}
            timed
            style={{ top, height, left: `calc(${(lane / lanes) * 100}% + 3px)`, width: `calc(${100 / lanes}% - 6px)` }}
          />
        );
      })}
      {now !== null && now >= START_H * 60 ? (
        <div className="pointer-events-none absolute inset-x-0 z-10" style={{ top: ((now - START_H * 60) / 60) * HOUR_PX }} aria-hidden>
          <div className="relative h-0.5 bg-rose-500">
            <span className="absolute -left-1.5 -top-[5px] h-3 w-3 rounded-full bg-rose-500" />
          </div>
        </div>
      ) : null}
    </div>
  );
}

function MonthGrid({
  days,
  anchor,
  today,
  selected,
  byDay,
  blocked,
  onSelect,
}: {
  days: string[];
  anchor: string;
  today: string;
  selected: string;
  byDay: Map<string, CalBooking[]>;
  blocked: Map<string, string | null>;
  onSelect: (d: string) => void;
}) {
  const month = anchor.slice(0, 7);
  return (
    <div className="overflow-x-auto">
      <div className="min-w-[680px]">
        <div className="grid grid-cols-7 border-b border-line">
          {days.slice(0, 7).map((d) => (
            <div key={d} className="px-3 py-2.5 text-xs text-muted">{dowShort(d)}</div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {days.map((d, i) => {
            const list = byDay.get(d) ?? [];
            const inMonth = d.slice(0, 7) === month;
            const isToday = d === today;
            return (
              <div
                key={d}
                onClick={() => onSelect(d)}
                className={`group relative min-h-[118px] cursor-pointer border-line p-1.5 transition-colors hover:bg-white/[0.03] ${
                  i % 7 ? "border-l" : ""
                } ${i >= 7 ? "border-t" : ""} ${blocked.has(d) ? "stripes" : ""} ${d === selected ? "bg-white/[0.05] ring-1 ring-inset ring-white/15" : ""}`}
              >
                <div className="mb-1 flex items-center justify-between px-1">
                  <button
                    type="button"
                    onClick={() => onSelect(d)}
                    className={`tabular flex h-7 min-w-7 items-center justify-center rounded-full text-sm ${
                      isToday ? "bg-viz-line px-1.5 font-semibold text-snow" : inMonth ? "text-white" : "text-white/30"
                    }`}
                    aria-label={`${dayNum(d)} ${monthName(d)}${blocked.has(d) ? ", unavailable" : ""}, ${list.length} booking${list.length === 1 ? "" : "s"}`}
                  >
                    {dayNum(d) === 1 ? `${monthName(d).slice(0, 3)} 1` : dayNum(d)}
                  </button>
                  {blocked.has(d) ? <Lock size={12} className="text-rose-300" aria-hidden /> : null}
                </div>
                {list.slice(0, 3).map((b) => (
                  <EventCard key={b.id} b={b} />
                ))}
                {list.length > 3 ? (
                  <Link href={href("day", d)} className="block px-1 text-[11px] text-muted hover:text-white" onClick={(e) => e.stopPropagation()}>
                    +{list.length - 3} more
                  </Link>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** Selected day: availability switch, capacity, bookings, range blocking. */
function DayPanel({
  date,
  today,
  bookings,
  blockedNote,
  capacity,
  isOwner,
  onNew,
  notify,
}: {
  date: string;
  today: string;
  bookings: CalBooking[];
  blockedNote: string | null;
  capacity: number;
  isOwner: boolean;
  onNew: () => void;
  notify: (r: ActionResult) => void;
}) {
  const [pending, start] = useTransition();
  const isBlocked = blockedNote !== null;
  const [note, setNote] = useState(blockedNote ?? "");
  const [confirmOff, setConfirmOff] = useState(false);
  const past = date < today;
  const active = bookings.filter((b) => b.status === "confirmed");
  const used = active.filter((b) => !b.isHall).length;

  const run = (p: Promise<ActionResult>) => start(async () => notify(await p));
  const weekday = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][weekdayMon(date)];

  return (
    <aside className="space-y-5" aria-label="Selected day">
      <section className="card p-5">
        <div className="text-sm text-muted">{weekday}</div>
        <div className="text-2xl font-semibold text-white">
          {dayNum(date)} {monthName(date)}
        </div>

        {/* Availability switch */}
        <div className="mt-5 rounded-2xl bg-white/[0.04] p-4 ring-1 ring-line">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div id="avail-label" className="font-medium text-white">Available for bookings</div>
              <div className="text-xs text-muted">{isBlocked ? "Customers can’t book this date." : "Customers can book this date in the app."}</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={!isBlocked}
              aria-labelledby="avail-label"
              disabled={past || pending}
              onClick={() => (isBlocked ? run(setDayAvailability({ date, available: true })) : setConfirmOff((v) => !v))}
              className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-40 ${isBlocked ? "bg-white/15" : "bg-emerald-500"}`}
            >
              <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-[left] [[data-theme=light]_&]:bg-[#A4243B] ${isBlocked ? "left-1" : "left-6"}`} />
            </button>
          </div>
          {isBlocked && blockedNote ? <p className="mt-2 text-xs text-rose-200">Note: {blockedNote}</p> : null}
          {!isBlocked && confirmOff ? (
            <form
              className="mt-3 space-y-2"
              onSubmit={(e) => {
                e.preventDefault();
                run(setDayAvailability({ date, available: false, note }));
                setConfirmOff(false);
              }}
            >
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={120}
                placeholder="Reason (optional, only you see it)"
                aria-label="Reason"
                className="w-full rounded-xl border border-line bg-card-2 px-3 py-2 text-sm text-white placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-viz-line/50"
              />
              {active.length ? (
                <p className="text-xs text-amber-200">
                  {active.length} existing booking{active.length === 1 ? "" : "s"} on this day stay confirmed.
                </p>
              ) : null}
              <div className="flex gap-2">
                <button type="submit" disabled={pending} className="rounded-full bg-rose-500 px-4 py-2 text-sm font-medium text-snow hover:bg-rose-400">
                  Mark unavailable
                </button>
                <button type="button" onClick={() => setConfirmOff(false)} className="rounded-full px-4 py-2 text-sm text-muted hover:text-white">
                  Cancel
                </button>
              </div>
            </form>
          ) : null}
          {past ? <p className="mt-2 text-xs text-muted">Past dates can’t be changed.</p> : null}
        </div>

        <div className="mt-4 flex items-center justify-between text-sm">
          <span className="text-muted">Bookings (non-hall)</span>
          <span className="tabular font-medium text-white">
            {used} of {capacity}
          </span>
        </div>

        {/* Day bookings */}
        <div className="mt-4">
          {bookings.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-line px-4 py-5 text-center text-sm text-muted">No bookings on this day.</p>
          ) : (
            bookings.map((b) => <EventCard key={b.id} b={b} />)
          )}
        </div>

        <button
          type="button"
          onClick={onNew}
          disabled={past || isBlocked}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-full border border-line bg-white/[0.04] py-2.5 text-sm text-white hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Plus size={16} aria-hidden /> New booking on this day
        </button>
      </section>

      <RangeCard today={today} pending={pending} run={run} />

      <section className="card p-5">
        <h3 className="font-medium text-white">Daily capacity</h3>
        <p className="mt-1 text-xs text-muted">How many non-hall bookings you can take per day. Halls are limited per hall.</p>
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const v = Number(new FormData(e.currentTarget).get("capacity"));
            run(setDailyCapacity({ capacity: v }));
          }}
        >
          <input
            name="capacity"
            type="number"
            min={1}
            max={100}
            defaultValue={capacity}
            disabled={!isOwner}
            aria-label="Daily capacity"
            className="tabular w-24 rounded-xl border border-line bg-card-2 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-viz-line/50 disabled:opacity-50"
          />
          <button type="submit" disabled={!isOwner || pending} className="rounded-full bg-pill px-4 py-2 text-sm font-medium text-ink disabled:opacity-40">
            Save
          </button>
        </form>
        {!isOwner ? <p className="mt-2 text-xs text-muted">Only the owner can change this.</p> : null}
      </section>
    </aside>
  );
}

function RangeCard({ today, pending, run }: { today: string; pending: boolean; run: (p: Promise<ActionResult>) => void }) {
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(addDays(today, 2));
  const [note, setNote] = useState("");
  const input =
    "w-full rounded-xl border border-line bg-card-2 px-3 py-2 text-sm text-white [color-scheme:dark] focus:outline-none focus:ring-2 focus:ring-viz-line/50";
  return (
    <section className="card p-5">
      <h3 className="font-medium text-white">Block a date range</h3>
      <p className="mt-1 text-xs text-muted">Holidays, maintenance or private events. Up to 3 months.</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <label className="text-xs text-muted">
          From
          <input type="date" value={from} min={today} onChange={(e) => setFrom(e.target.value)} className={`mt-1 ${input}`} />
        </label>
        <label className="text-xs text-muted">
          To
          <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className={`mt-1 ${input}`} />
        </label>
      </div>
      <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} placeholder="Reason (optional)" aria-label="Reason for range" className={`mt-2 ${input} placeholder:text-muted`} />
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={() => run(setRangeAvailability({ from, to, note, available: false }))}
          className="flex-1 rounded-full bg-rose-500 py-2 text-sm font-medium text-snow hover:bg-rose-400 disabled:opacity-50"
        >
          Mark unavailable
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => run(setRangeAvailability({ from, to, available: true }))}
          className="flex-1 rounded-full border border-line py-2 text-sm text-white hover:bg-white/10 disabled:opacity-50"
        >
          Make available
        </button>
      </div>
    </section>
  );
}
