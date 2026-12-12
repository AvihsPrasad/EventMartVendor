import type { ToastTone } from "@/components/toast/Toaster";

/** Toast colour for a notification kind (see notifications.kind values written by the three apps). */
const TONE: Record<string, ToastTone> = {
  "booking.new": "success",
  "review.new": "success",
  "business.approve": "success",
  "business.reactivate": "success",
  "team.access_granted": "success",
  "calendar.daily_digest": "info",
  "support.reply": "info",
  "support.resolved": "success",
  "business.submitted": "info",
  "booking.added_by_team": "info",
  "calendar.day_full": "warning",
  "booking.cancelled_by_customer": "error",
  "booking.cancelled_by_vendor": "error",
  "business.reject": "error",
  "business.suspend": "error",
};
export const toneFor = (kind: string): ToastTone => TONE[kind] ?? "info";
