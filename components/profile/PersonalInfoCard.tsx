"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Pencil } from "lucide-react";
import { useToast } from "@/components/toast/Toaster";
import { updatePersonal } from "@/app/(vendor)/profile/actions";
import { LANGUAGES } from "@/lib/profile";

export type PersonalValues = { firstName: string; lastName: string; phone: string; jobTitle: string; language: string };

const field =
  "w-full rounded-xl border border-line bg-card-2 px-3.5 py-2.5 text-sm text-white placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-viz-line/50";

function Item({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`mt-1 truncate text-[15px] ${muted ? "text-muted" : "text-white"}`} title={value}>
        {value}
      </dd>
    </div>
  );
}

/** "Personal information" card: read view (reference layout) with a pencil that switches to an inline form. */
export function PersonalInfoCard({ initial, email }: { initial: PersonalValues; email: string }) {
  const router = useRouter();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [v, setV] = useState(initial);
  const [error, setError] = useState<{ text: string; field?: string } | null>(null);
  const [pending, start] = useTransition();
  const set = <K extends keyof PersonalValues>(k: K, val: string) => setV((s) => ({ ...s, [k]: val }));
  const err = (f: string) => (error?.field === f ? <span className="mt-1 block text-xs text-rose-300">{error.text}</span> : null);
  const dirty = JSON.stringify(v) !== JSON.stringify(initial);

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    start(async () => {
      const r = await updatePersonal(v);
      if (!r.ok) return setError({ text: r.error, field: r.field });
      toast({ tone: "success", title: r.message });
      setEditing(false);
      router.refresh();
    });
  };

  return (
    <section className="card p-6 sm:p-7" aria-labelledby="personal-title">
      <div className="flex items-center justify-between border-b border-line pb-4">
        <h2 id="personal-title" className="text-xl font-medium text-white">Personal information</h2>
        {!editing ? (
          <button type="button" onClick={() => setEditing(true)} aria-label="Edit personal information" title="Edit" className="flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-white/10 hover:text-white">
            <Pencil size={17} aria-hidden />
          </button>
        ) : null}
      </div>

      {!editing ? (
        <dl className="mt-5 grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2">
          <Item label="First name" value={initial.firstName || "—"} muted={!initial.firstName} />
          <Item label="Last name" value={initial.lastName || "—"} muted={!initial.lastName} />
          <Item label="Mobile number" value={initial.phone ? `+91 ${initial.phone.slice(0, 5)} ${initial.phone.slice(5)}` : "Not added"} muted={!initial.phone} />
          <Item label="Job title" value={initial.jobTitle || "Not added"} muted={!initial.jobTitle} />
          <Item label="Email" value={email || "—"} />
          <Item label="Preferred language" value={LANGUAGES[initial.language] ?? "English"} />
        </dl>
      ) : (
        <form onSubmit={save} noValidate data-dirty={dirty ? "true" : undefined} className="mt-5 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-xs text-muted">First name *</span>
              <input value={v.firstName} onChange={(e) => set("firstName", e.target.value)} maxLength={50} className={field} autoFocus />
              {err("firstName")}
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs text-muted">Last name</span>
              <input value={v.lastName} onChange={(e) => set("lastName", e.target.value)} maxLength={50} className={field} />
              {err("lastName")}
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs text-muted">Mobile number</span>
              <div className="flex">
                <span className="flex items-center rounded-l-xl border border-r-0 border-line bg-white/[0.04] px-3 text-sm text-muted">+91</span>
                <input value={v.phone} onChange={(e) => set("phone", e.target.value)} inputMode="tel" maxLength={14} placeholder="98765 43210" className={`${field} rounded-l-none`} />
              </div>
              {err("phone")}
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs text-muted">Job title</span>
              <input value={v.jobTitle} onChange={(e) => set("jobTitle", e.target.value)} maxLength={60} placeholder="e.g. Owner, Manager" className={field} />
              {err("jobTitle")}
            </label>
            <div>
              <span className="mb-1.5 block text-xs text-muted">Email</span>
              <p className="rounded-xl border border-line bg-white/[0.03] px-3.5 py-2.5 text-sm text-muted">{email}</p>
              <span className="mt-1 block text-xs text-muted">Change it in the Security tab.</span>
            </div>
            <label className="block">
              <span className="mb-1.5 block text-xs text-muted">Preferred language</span>
              <select value={v.language} onChange={(e) => set("language", e.target.value)} className={field}>
                {Object.entries(LANGUAGES).map(([k, l]) => (
                  <option key={k} value={k}>{l}</option>
                ))}
              </select>
              <span className="mt-1 block text-xs text-muted">For emails and messages from EventMart.</span>
            </label>
          </div>
          {error && !error.field ? <p role="alert" className="rounded-xl bg-rose-500/15 px-4 py-3 text-sm text-rose-200">{error.text}</p> : null}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => { setEditing(false); setV(initial); setError(null); }} disabled={pending} className="rounded-full border border-line px-5 py-2.5 text-sm text-fg hover:bg-white/10">
              Cancel
            </button>
            <button type="submit" disabled={pending || !dirty || !v.firstName.trim()} className="inline-flex items-center gap-2 rounded-full bg-pill px-6 py-2.5 text-sm font-medium text-ink hover:bg-white disabled:opacity-50">
              {pending ? <LoaderCircle size={15} className="animate-spin" aria-hidden /> : null}
              Save changes
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
