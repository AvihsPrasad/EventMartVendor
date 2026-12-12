/** Reasons in the vendor's "Cancel booking" dialog. Stored on the booking as "<label>" or "<label>: <note>". */
export const CANCEL_REASONS = {
  unavailable: "Not available on this date",
  customer_request: "Customer asked to cancel",
  details_changed: "Event details changed",
  duplicate: "Duplicate or test booking",
  other: "Other",
} as const;

export type CancelReason = keyof typeof CANCEL_REASONS;
export const CANCEL_REASON_KEYS = Object.keys(CANCEL_REASONS) as [CancelReason, ...CancelReason[]];
