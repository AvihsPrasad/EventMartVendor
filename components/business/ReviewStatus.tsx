import { Ban, CircleCheck, CircleDashed, Clock, FileCheck2, PauseCircle, Store, XCircle } from "lucide-react";
import type { ReviewInfo } from "@/lib/server/business";
import { formatDate } from "@/lib/format";

type Tone = "ok" | "wait" | "bad" | "off";
const TONE: Record<Tone, { box: string; icon: string; text: string }> = {
  ok: { box: "bg-emerald-400/10 ring-emerald-300/25", icon: "text-emerald-300", text: "text-emerald-100" },
  wait: { box: "bg-amber-400/10 ring-amber-300/25", icon: "text-amber-200", text: "text-amber-100" },
  bad: { box: "bg-rose-500/10 ring-rose-400/25", icon: "text-rose-300", text: "text-rose-100" },
  off: { box: "bg-white/[0.04] ring-line", icon: "text-muted", text: "text-fg" },
};

/** Plain-language review state, shared by the list cards and the details page. Text, not color alone. */
export function describeReview(r: ReviewInfo): { tone: Tone; title: string; body: string; reason: string | null } {
  const d = r.decision;
  switch (r.status) {
    case "pending":
      return {
        tone: "wait",
        title: "Waiting for EventMart review",
        body: `Submitted ${formatDate(r.submittedOn)}. Reviews usually take up to 48 hours. Customers can’t see it yet.`,
        reason: null,
      };
    case "alive":
      return {
        tone: "ok",
        title: d?.action === "business.reactivate" ? `Reactivated on ${formatDate(d.on)}` : d?.action === "business.approve" ? `Approved on ${formatDate(d.on)}` : "Approved",
        body: "Live in the EventMart app: customers can find and book it.",
        reason: null,
      };
    case "suspended":
      return {
        tone: "bad",
        title: d?.action === "business.suspend" ? `Suspended on ${formatDate(d.on)}` : "Suspended",
        body: "Customers can’t book it. Contact EventMart support to resolve this.",
        reason: d?.action === "business.suspend" ? d.reason : null,
      };
    default:
      return d?.action === "business.reject"
        ? { tone: "bad", title: `Not approved (${formatDate(d.on)})`, body: "Fix the details below and contact EventMart support for another review.", reason: d.reason }
        : { tone: "off", title: "Inactive", body: "Customers can’t find or book it. Contact EventMart support to reactivate it.", reason: null };
  }
}

const ICON = { ok: CircleCheck, wait: Clock, bad: XCircle, off: PauseCircle } as const;

/** One-line status for list cards. */
export function ReviewLine({ review }: { review: ReviewInfo }) {
  const s = describeReview(review);
  const Icon = ICON[s.tone];
  return (
    <p className={`flex items-start gap-2 text-sm ${TONE[s.tone].text}`}>
      <Icon size={16} className={`mt-0.5 shrink-0 ${TONE[s.tone].icon}`} aria-hidden />
      <span>
        {s.title}
        {s.reason ? <span className="block text-xs opacity-80">Reason: “{s.reason}”</span> : null}
      </span>
    </p>
  );
}

/** Full card for the details page: status, reason and the three review steps. */
export function ReviewCard({ review }: { review: ReviewInfo }) {
  const s = describeReview(review);
  const Icon = ICON[s.tone];
  const reviewed = review.status !== "pending";
  const live = review.status === "alive";
  const steps = [
    { label: "Submitted", sub: formatDate(review.submittedOn), state: "done" as const, icon: FileCheck2 },
    {
      label: "EventMart review",
      sub: reviewed ? (review.decision ? formatDate(review.decision.on) : "Done") : "In progress",
      state: reviewed ? ("done" as const) : ("current" as const),
      icon: reviewed ? CircleCheck : CircleDashed,
    },
    {
      label: "Live in the app",
      sub: live ? "Customers can book" : review.status === "pending" ? "After approval" : "Not visible",
      state: live ? ("done" as const) : review.status === "pending" ? ("todo" as const) : ("blocked" as const),
      icon: live ? Store : review.status === "pending" ? CircleDashed : Ban,
    },
  ];
  return (
    <section aria-label="Review status" className={`mb-6 grid gap-5 rounded-3xl p-5 ring-1 sm:p-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center ${TONE[s.tone].box}`}>
      <div className="flex gap-3">
        <Icon size={22} className={`mt-0.5 shrink-0 ${TONE[s.tone].icon}`} aria-hidden />
        <div>
          <p className={`font-medium ${TONE[s.tone].text}`}>{s.title}</p>
          {s.reason ? <p className={`mt-1 text-sm ${TONE[s.tone].text}`}><span className="opacity-75">Reason from EventMart: </span>“{s.reason}”</p> : null}
          <p className="mt-0.5 text-sm text-muted">{s.body}</p>
        </div>
      </div>
      <ol className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
        {steps.map((st, i) => (
          <li key={st.label} className="flex items-center gap-2">
            {i > 0 ? <span className="hidden h-px w-6 bg-line sm:block" aria-hidden /> : null}
            <span
              className={`flex items-center gap-2 rounded-2xl px-3 py-2 ring-1 ${
                st.state === "done" ? "bg-white/[0.06] ring-line" : st.state === "current" ? "bg-amber-400/10 ring-amber-300/30" : "ring-line/60 opacity-70"
              }`}
            >
              <st.icon size={16} className={st.state === "done" ? "text-emerald-300" : st.state === "current" ? "text-amber-200" : st.state === "blocked" ? "text-rose-300" : "text-muted"} aria-hidden />
              <span className="leading-tight">
                <span className="block text-xs font-medium text-white">{st.label}</span>
                <span className="block text-[11px] text-muted">{st.sub}</span>
              </span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
