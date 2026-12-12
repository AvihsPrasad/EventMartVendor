"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, CircleAlert, PartyPopper, TriangleAlert, X, type LucideIcon } from "lucide-react";

/**
 * In-app notification toasts (reference: rounded white card, coloured "drop" badge with a white icon on the left,
 * bold title + one line of text, close ×). Four tones; each always has an icon AND a title, never colour alone.
 *
 *   const toast = useToast();
 *   toast({ tone: "success", title: "Booking created", body: "EM9X2K4P · 12 Dec", href: "/orders/EM9X2K4P" });
 */

export type ToastTone = "success" | "info" | "warning" | "error";
export type ToastInput = { tone: ToastTone; title: string; body?: string | null; href?: string | null; duration?: number };
type Toast = ToastInput & { id: number };

const TONES: Record<ToastTone, { icon: LucideIcon; badge: string; label: string }> = {
  success: { icon: PartyPopper, badge: "bg-emerald-500", label: "Success" },
  info: { icon: Bell, badge: "bg-[#3f7fe6]", label: "Notice" },
  warning: { icon: TriangleAlert, badge: "bg-amber-500", label: "Warning" },
  error: { icon: CircleAlert, badge: "bg-rose-500", label: "Error" },
};

const MAX_VISIBLE = 4;
const DEFAULT_MS = 7000;

const ToastContext = createContext<(t: ToastInput) => void>(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => setToasts((ts) => ts.filter((t) => t.id !== id)), []);
  const push = useCallback((t: ToastInput) => {
    const id = nextId.current++;
    setToasts((ts) => [...ts, { ...t, id }].slice(-MAX_VISIBLE));
  }, []);

  return (
    <ToastContext.Provider value={push}>
      {children}
      {/* Top-right stack (full width on phones). Polite region for info/success, assertive for errors. */}
      <div className="pointer-events-none fixed inset-x-3 top-3 z-[70] flex flex-col items-end gap-3 sm:inset-x-auto sm:right-5 sm:top-20 sm:w-[440px] lg:top-24">
        {toasts.map((t) => (
          <ToastCard key={t.id} toast={t} onClose={() => dismiss(t.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastCard({ toast, onClose }: { toast: Toast; onClose: () => void }) {
  const { icon: Icon, badge, label } = TONES[toast.tone];
  const [shown, setShown] = useState(false);
  const [paused, setPaused] = useState(false);
  const left = useRef(toast.duration ?? DEFAULT_MS);
  const started = useRef(0);

  // Enter animation on the next frame.
  useEffect(() => {
    const f = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(f);
  }, []);

  // Auto-dismiss; hovering or focusing the toast pauses the timer.
  useEffect(() => {
    if (paused) return;
    started.current = Date.now();
    const timer = setTimeout(onClose, left.current);
    return () => {
      clearTimeout(timer);
      left.current -= Date.now() - started.current;
    };
  }, [paused, onClose]);

  const content = (
    <>
      <span className={`toast-drop flex h-[72px] w-[72px] shrink-0 items-center justify-center text-snow ${badge}`} aria-hidden>
        <Icon size={28} strokeWidth={1.9} />
      </span>
      <span className="min-w-0 flex-1 py-3 pr-2">
        <span className="sr-only">{label}: </span>
        <span className="block text-[15px] font-semibold leading-snug text-white">{toast.title}</span>
        {toast.body ? <span className="mt-0.5 line-clamp-2 block text-sm leading-snug text-fg/80">{toast.body}</span> : null}
      </span>
    </>
  );

  return (
    <div
      role={toast.tone === "error" ? "alert" : "status"}
      aria-live={toast.tone === "error" ? "assertive" : "polite"}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={`toast-card pointer-events-auto flex w-full items-center gap-4 rounded-[20px] border border-line bg-card pr-3 transition-all duration-300 ease-out motion-reduce:transition-none ${
        shown ? "translate-x-0 opacity-100" : "translate-x-6 opacity-0"
      }`}
    >
      {toast.href?.startsWith("/notifications/") ? (
        // Route handler (marks read, switches business, redirects): plain link, not client navigation.
        <a href={toast.href} onClick={onClose} className="flex min-w-0 flex-1 items-center gap-4 rounded-l-[20px] focus-visible:outline-none">
          {content}
        </a>
      ) : toast.href ? (
        <Link href={toast.href} onClick={onClose} className="flex min-w-0 flex-1 items-center gap-4 rounded-l-[20px] focus-visible:outline-none">
          {content}
        </Link>
      ) : (
        <span className="flex min-w-0 flex-1 items-center gap-4">{content}</span>
      )}
      <button type="button" onClick={onClose} aria-label="Dismiss notification" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted hover:bg-white/[0.06] hover:text-white">
        <X size={20} strokeWidth={2.2} aria-hidden />
      </button>
    </div>
  );
}
