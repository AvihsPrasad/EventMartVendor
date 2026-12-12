"use client";

import { useId, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  CalendarDays,
  ChevronDown,
  CreditCard,
  LifeBuoy,
  Link2,
  LoaderCircle,
  Mail,
  MessagesSquare,
  Package,
  Phone,
  Search,
  Star,
  Store,
  X,
} from "lucide-react";
import { useToast } from "@/components/toast/Toaster";
import { sendSupportMessage } from "@/app/(vendor)/help/actions";
import { TOPICS, type Faq, type Topic } from "@/lib/help";
import { formatDate } from "@/lib/format";

export type SentMessage = { id: string; topic: Topic; subject: string; status: "open" | "resolved"; reply: string | null; day: string; business: string | null };

const field =
  "w-full rounded-xl border border-line bg-card-2 px-3.5 py-2.5 text-sm text-white placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-viz-line/50";

const QUICK = [
  { href: "/business/new", label: "Add a business", icon: Store },
  { href: "/packages", label: "Manage packages", icon: Package },
  { href: "/calendar", label: "Block dates", icon: CalendarDays },
  { href: "/payments", label: "Payout accounts", icon: CreditCard },
  { href: "/reviews?filter=unreplied", label: "Reviews to reply to", icon: Star },
];

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

export function HelpCenter({ faqs, email, phone, business, sent }: { faqs: Faq[]; email: string | null; phone: string | null; business: string; sent: SentMessage[] }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<number | null>(null);
  const [writing, setWriting] = useState(false);

  const shown = useMemo(() => {
    const words = norm(q).split(" ").filter(Boolean);
    return faqs
      .map((f, i) => ({ f, i }))
      .filter(({ f }) => {
        const hay = norm(`${f.q} ${f.a} ${f.tags ?? ""}`);
        return words.every((w) => hay.includes(w));
      });
  }, [faqs, q]);

  return (
    <div className="space-y-5">
      {/* How can we help + search */}
      <section className="card flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-7">
        <div className="flex items-start gap-3">
          <LifeBuoy size={26} className="mt-0.5 shrink-0 text-viz-line" aria-hidden />
          <div>
            <h2 className="text-xl font-medium text-white">How can we help?</h2>
            <p className="mt-1 text-sm text-muted">Search the answers below or reach the EventMart support team.</p>
          </div>
        </div>
        <label className="relative block w-full sm:max-w-sm">
          <span className="sr-only">Search help</span>
          <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setOpen(null);
            }}
            placeholder="Search e.g. payout, calendar, review"
            className={`${field} rounded-full pl-10`}
          />
        </label>
      </section>

      {/* Contact options */}
      <div className="grid gap-5 md:grid-cols-3">
        <ContactCard icon={MessagesSquare} title="Message support" body="Send us a message from here — we reply within one working day, in your notifications.">
          <button type="button" onClick={() => setWriting(true)} className="inline-flex items-center gap-1.5 rounded-full bg-pill px-5 py-2 text-sm font-medium text-ink hover:bg-white">
            Send message <ArrowUpRight size={15} aria-hidden />
          </button>
        </ContactCard>
        <ContactCard icon={Mail} title="Email support" body={email ? "Send us the details and we'll reply within one working day." : "Email support isn't set up yet. Use Send message for now."}>
          {email ? (
            <a href={`mailto:${email}`} className="font-medium text-white underline-offset-4 hover:underline">
              {email}
            </a>
          ) : null}
        </ContactCard>
        <ContactCard icon={Phone} title="Phone support" body={phone ? "Talk to the support team, Mon–Sat, 10 am – 6 pm." : "Phone support isn't set up yet. Use Send message for now."}>
          {phone ? (
            <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className="font-medium text-white underline-offset-4 hover:underline">
              {phone}
            </a>
          ) : null}
        </ContactCard>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-3">
        {/* FAQs */}
        <section className="card p-6 sm:p-7 lg:col-span-2" aria-labelledby="faq-title">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="faq-title" className="text-xl font-medium text-white">Frequently asked questions</h2>
            {q ? <span className="text-sm text-muted" role="status">{shown.length} of {faqs.length}</span> : null}
          </div>
          {shown.length ? (
            <ul className="mt-5 space-y-2.5">
              {shown.map(({ f, i }) => (
                <FaqItem key={i} faq={f} open={open === i} onToggle={() => setOpen(open === i ? null : i)} />
              ))}
            </ul>
          ) : (
            <div className="mt-5 rounded-2xl bg-white/[0.03] px-6 py-10 text-center">
              <p className="font-medium text-white">No answers match “{q}”</p>
              <p className="mt-1 text-sm text-muted">Try another word, or ask us directly.</p>
              <button type="button" onClick={() => setWriting(true)} className="mt-4 rounded-full border border-line px-5 py-2 text-sm text-fg hover:bg-white/10">
                Send a message
              </button>
            </div>
          )}
        </section>

        <div className="space-y-5">
          {/* Quick links */}
          <section className="card p-6 sm:p-7" aria-labelledby="quick-title">
            <Link2 size={24} className="text-viz-line" aria-hidden />
            <h2 id="quick-title" className="mt-3 text-xl font-medium text-white">Quick links</h2>
            <ul className="mt-4 space-y-1">
              {QUICK.map(({ href, label, icon: Icon }) => (
                <li key={href}>
                  <Link href={href} className="group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-fg hover:bg-white/[0.05]">
                    <Icon size={17} className="text-muted group-hover:text-white" aria-hidden />
                    <span className="flex-1">{label}</span>
                    <ArrowUpRight size={15} className="text-muted opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          {/* Messages sent */}
          <section className="card p-6 sm:p-7" aria-labelledby="sent-title">
            <h2 id="sent-title" className="text-xl font-medium text-white">Your messages</h2>
            {sent.length ? (
              <ul className="mt-4 divide-y divide-line">
                {sent.map((m) => (
                  <li key={m.id} id={`msg-${m.id}`} className="scroll-mt-24 py-3 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-white" title={m.subject}>{m.subject}</p>
                        <p className="mt-0.5 truncate text-xs text-muted">
                          {formatDate(m.day)} · {TOPICS[m.topic]}{m.business ? ` · ${m.business}` : ""}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
                          m.status === "resolved"
                            ? "bg-emerald-400/15 text-emerald-300 ring-emerald-300/30"
                            : m.reply
                              ? "bg-sky-400/15 text-sky-200 ring-sky-300/25"
                              : "bg-amber-400/15 text-amber-200 ring-amber-300/30"
                        }`}
                      >
                        {m.status === "resolved" ? "Resolved" : m.reply ? "Replied" : "Open"}
                      </span>
                    </div>
                    {m.reply ? (
                      <div className="mt-2 rounded-xl bg-white/[0.04] px-3 py-2">
                        <p className="text-xs font-medium text-muted">EventMart support</p>
                        <p className="mt-0.5 whitespace-pre-wrap text-sm text-fg">{m.reply}</p>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-muted">Messages you send to support show here with their status.</p>
            )}
          </section>
        </div>
      </div>

      {writing ? <MessageDialog business={business} onClose={() => setWriting(false)} /> : null}
    </div>
  );
}

function ContactCard({ icon: Icon, title, body, children }: { icon: typeof Mail; title: string; body: string; children?: React.ReactNode }) {
  return (
    <section className="card flex flex-col p-6">
      <Icon size={24} className="text-viz-line" aria-hidden />
      <h2 className="mt-4 text-lg font-medium text-white">{title}</h2>
      {children ? <div className="mt-2">{children}</div> : null}
      <p className="mt-2 text-sm text-muted">{body}</p>
    </section>
  );
}

function FaqItem({ faq, open, onToggle }: { faq: Faq; open: boolean; onToggle: () => void }) {
  const id = useId();
  return (
    <li className={`rounded-2xl transition-colors ${open ? "bg-white/[0.05]" : "bg-white/[0.03] hover:bg-white/[0.05]"}`}>
      <h3>
        <button type="button" aria-expanded={open} aria-controls={id} onClick={onToggle} className="flex w-full items-center gap-4 px-5 py-4 text-left text-[15px] text-white">
          <span className="flex-1">{faq.q}</span>
          <ChevronDown size={18} className={`shrink-0 text-muted transition-transform duration-200 ${open ? "rotate-180" : ""}`} aria-hidden />
        </button>
      </h3>
      <div id={id} role="region" hidden={!open} className="px-5 pb-5 text-sm leading-relaxed text-muted">
        <p>{faq.a}</p>
        {faq.link ? (
          <Link href={faq.link.href} className="mt-3 inline-flex items-center gap-1 font-medium text-white underline-offset-4 hover:underline">
            {faq.link.label} <ArrowUpRight size={14} aria-hidden />
          </Link>
        ) : null}
      </div>
    </li>
  );
}

function MessageDialog({ business, onClose }: { business: string; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [v, setV] = useState<{ topic: Topic | ""; subject: string; message: string }>({ topic: "", subject: "", message: "" });
  const [error, setError] = useState<{ text: string; field?: string } | null>(null);
  const [pending, start] = useTransition();
  const dirty = !!(v.topic || v.subject || v.message);
  const err = (f: string) => (error?.field === f ? <span className="mt-1 block text-xs text-rose-300">{error.text}</span> : null);

  const close = () => {
    if (pending) return;
    if (dirty && !window.confirm("Discard this message?")) return;
    onClose();
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    start(async () => {
      const r = await sendSupportMessage(v);
      if (!r.ok) return setError({ text: r.error, field: r.field });
      toast({ tone: "success", title: r.message });
      onClose();
      router.refresh();
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 backdrop-blur-sm sm:items-center"
      onMouseDown={(e) => e.target === e.currentTarget && close()}
      onKeyDown={(e) => e.key === "Escape" && close()}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="msg-title"
        onSubmit={submit}
        noValidate
        data-dirty={dirty ? "true" : undefined}
        className="card w-full max-w-lg space-y-4 p-6 sm:p-7"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="msg-title" className="text-xl font-medium text-white">Message support</h2>
            <p className="mt-1 text-sm text-muted">About {business}. We reply in your notifications.</p>
          </div>
          <button type="button" onClick={close} aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-white/10 hover:text-white">
            <X size={18} aria-hidden />
          </button>
        </div>

        <label className="block">
          <span className="mb-1.5 block text-xs text-muted">Topic *</span>
          <select value={v.topic} onChange={(e) => setV({ ...v, topic: e.target.value as Topic })} className={field} autoFocus>
            <option value="" disabled>Choose a topic</option>
            {Object.entries(TOPICS).map(([k, l]) => (
              <option key={k} value={k}>{l}</option>
            ))}
          </select>
          {err("topic")}
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs text-muted">Subject *</span>
          <input value={v.subject} onChange={(e) => setV({ ...v, subject: e.target.value })} maxLength={120} placeholder="e.g. My business is still pending" className={field} />
          {err("subject")}
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs text-muted">Message *</span>
          <textarea value={v.message} onChange={(e) => setV({ ...v, message: e.target.value })} maxLength={3000} rows={5} placeholder="What happened, and what did you expect? Include an order number if it's about an order." className={`${field} resize-y`} />
          <span className="mt-1 flex justify-between text-xs text-muted">
            {err("message") ?? <span>Don’t include bank or card numbers.</span>}
            <span className="tabular">{v.message.length}/3000</span>
          </span>
        </label>

        {error && !error.field ? <p role="alert" className="rounded-xl bg-rose-500/15 px-4 py-3 text-sm text-rose-200">{error.text}</p> : null}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={close} disabled={pending} className="rounded-full border border-line px-5 py-2.5 text-sm text-fg hover:bg-white/10">
            Cancel
          </button>
          <button
            type="submit"
            disabled={pending || !v.topic || v.subject.trim().length < 3 || v.message.trim().length < 10}
            className="inline-flex items-center gap-2 rounded-full bg-pill px-6 py-2.5 text-sm font-medium text-ink hover:bg-white disabled:opacity-50"
          >
            {pending ? <LoaderCircle size={15} className="animate-spin" aria-hidden /> : null}
            Send message
          </button>
        </div>
      </form>
    </div>
  );
}
