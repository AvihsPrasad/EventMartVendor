"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, LoaderCircle, Plus, Sparkles, ScrollText, X } from "lucide-react";
import { updateDetails } from "@/app/(vendor)/business/actions";
import { useToast } from "@/components/toast/Toaster";

const MAX = 12;

/** Highlights (short selling points) and policies (booking rules), shown on the business page in the app. */
export function DetailsEditor({ highlights, policies, readOnly }: { highlights: string[]; policies: string[]; readOnly: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [h, setH] = useState(highlights);
  const [p, setP] = useState(policies);
  const [pending, start] = useTransition();
  const dirty = JSON.stringify([h, p]) !== JSON.stringify([highlights, policies]);

  const save = () =>
    start(async () => {
      const r = await updateDetails({
        highlights: h.map((s) => s.trim()).filter(Boolean),
        policies: p.map((s) => s.trim()).filter(Boolean),
      });
      if (!r.ok) return void toast({ tone: "error", title: "Not saved", body: r.error });
      toast({
        tone: "success",
        title: r.message,
        body: "Customers see them on your page in the app.",
      });
      router.refresh();
    });

  return (
    <div className="space-y-6">
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <ListEditor
          icon={<Sparkles size={18} aria-hidden />}
          title="Highlights"
          hint="Short selling points, e.g. “Parking for 200 cars” or “Same-day photo previews”."
          placeholder="Add a highlight"
          max={120}
          values={h}
          onChange={setH}
          readOnly={readOnly || pending}
        />
        <ListEditor
          icon={<ScrollText size={18} aria-hidden />}
          title="Policies"
          hint="Booking rules customers should know: advance, cancellation, timings, what’s extra."
          placeholder="Add a policy"
          max={240}
          values={p}
          onChange={setP}
          readOnly={readOnly || pending}
        />
      </div>
      {!readOnly ? (
        <div className="flex items-center justify-end gap-3">
          {dirty ? <span className="text-xs text-muted">Unsaved changes</span> : null}
          <button
            type="button"
            onClick={save}
            disabled={!dirty || pending}
            className="inline-flex items-center gap-2 rounded-full bg-pill px-6 py-2.5 text-sm font-medium text-ink hover:bg-white disabled:opacity-50"
          >
            {pending ? <LoaderCircle size={15} className="animate-spin" aria-hidden /> : null}
            {pending ? "Saving…" : "Save changes"}
          </button>
        </div>
      ) : null}
    </div>
  );
}

function ListEditor({
  icon,
  title,
  hint,
  placeholder,
  max,
  values,
  onChange,
  readOnly,
}: {
  icon: React.ReactNode;
  title: string;
  hint: string;
  placeholder: string;
  max: number;
  values: string[];
  onChange: (v: string[]) => void;
  readOnly: boolean;
}) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const t = draft.trim();
    if (t.length < 3 || values.length >= MAX) return;
    onChange([...values, t.slice(0, max)]);
    setDraft("");
  };
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= values.length) return;
    const next = [...values];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };

  return (
    <section className="card space-y-4 p-6 sm:p-7">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-medium text-white">
            {icon} {title}
          </h2>
          <p className="mt-0.5 text-sm text-muted">{hint}</p>
        </div>
        <span className="tabular shrink-0 text-xs text-muted">
          {values.length}/{MAX}
        </span>
      </div>

      {values.length ? (
        <ol className="space-y-2">
          {values.map((v, i) => (
            <li key={i} className="flex items-start gap-2 rounded-xl bg-white/[0.03] p-2 ring-1 ring-line">
              <span className="tabular mt-2 w-6 shrink-0 text-center text-xs text-muted">{i + 1}</span>
              <textarea
                value={v}
                onChange={(e) => onChange(values.map((x, k) => (k === i ? e.target.value.slice(0, max) : x)))}
                rows={v.length > 70 ? 2 : 1}
                disabled={readOnly}
                aria-label={`${title} ${i + 1}`}
                className="min-w-0 flex-1 resize-none rounded-lg bg-transparent px-2 py-1.5 text-sm text-white focus:bg-card-2 focus:outline-none focus:ring-2 focus:ring-viz-line/50 disabled:opacity-80"
              />
              {!readOnly ? (
                <span className="flex shrink-0 items-center">
                  <IconBtn label="Move up" onClick={() => move(i, -1)} disabled={i === 0}>
                    <ArrowUp size={15} />
                  </IconBtn>
                  <IconBtn label="Move down" onClick={() => move(i, 1)} disabled={i === values.length - 1}>
                    <ArrowDown size={15} />
                  </IconBtn>
                  <IconBtn label={`Remove ${title.toLowerCase()} ${i + 1}`} onClick={() => onChange(values.filter((_, k) => k !== i))}>
                    <X size={15} />
                  </IconBtn>
                </span>
              ) : null}
            </li>
          ))}
        </ol>
      ) : (
        <p className="rounded-xl border border-dashed border-line px-4 py-5 text-center text-sm text-muted">None yet.</p>
      )}

      {!readOnly && values.length < MAX ? (
        <div className="flex gap-2">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value.slice(0, max))}
            onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), add())}
            placeholder={placeholder}
            aria-label={placeholder}
            className="min-w-0 flex-1 rounded-xl border border-line bg-card-2 px-3.5 py-2.5 text-sm text-white placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-viz-line/50"
          />
          <button
            type="button"
            onClick={add}
            disabled={draft.trim().length < 3}
            className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white/[0.04] px-4 text-sm text-fg hover:bg-white/10 disabled:opacity-50"
          >
            <Plus size={15} aria-hidden /> Add
          </button>
        </div>
      ) : null}
    </section>
  );
}

function IconBtn({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-white/10 hover:text-white disabled:opacity-30"
    >
      {children}
    </button>
  );
}
