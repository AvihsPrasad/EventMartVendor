"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, MapPin, Search, X } from "lucide-react";
import { CITIES, findCity, matchesCityQuery } from "@/lib/cities";
import { useGoBack } from "@/components/BackButton";
import { createBusiness, updateBusiness, type BusinessResult } from "@/app/business/actions";

type Category = { id: number; title: string };
export type BusinessFormValues = {
  name: string;
  categoryId: number | null;
  city: string;
  address: string;
  phone: string;
  email: string;
  description: string;
  serviceAreas: string[];
  dailyCapacity: number;
};

const field =
  "w-full rounded-xl border border-line bg-card-2 px-3.5 py-2.5 text-sm text-white placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-viz-line/50 disabled:opacity-60";
const SORTED = [...CITIES].sort((a, b) => a.name.localeCompare(b.name));

export function BusinessForm({
  mode,
  categories,
  initial,
  readOnly = false,
  defaultEmail = "",
  cancelTo,
}: {
  mode: "create" | "edit";
  categories: Category[];
  initial?: BusinessFormValues;
  readOnly?: boolean;
  defaultEmail?: string;
  /** Show a Cancel button that goes back (or to this page when there is no history). */
  cancelTo?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [start0] = useState<BusinessFormValues>(
    () =>
      initial ?? {
        name: "",
        categoryId: null,
        city: "",
        address: "",
        phone: "",
        email: defaultEmail,
        description: "",
        serviceAreas: [],
        dailyCapacity: 1,
      },
  );
  const [v, setV] = useState<BusinessFormValues>(start0);
  const [saved, setSaved] = useState(start0);
  const dirty = !readOnly && JSON.stringify(v) !== JSON.stringify(saved);
  const goBack = useGoBack(cancelTo ?? "/dashboard");

  // Closing or reloading the tab with unsaved edits asks first (the browser shows its own message).
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const [result, setResult] = useState<BusinessResult | null>(null);
  const [cityQuery, setCityQuery] = useState("");
  const set = <K extends keyof BusinessFormValues>(k: K, val: BusinessFormValues[K]) => setV((s) => ({ ...s, [k]: val }));

  const mainCity = findCity(v.city)?.name ?? "";
  const areas = useMemo(() => [...new Set([mainCity, ...v.serviceAreas].filter(Boolean))], [mainCity, v.serviceAreas]);
  const cityMatches = SORTED.filter((c) => matchesCityQuery(c, cityQuery)).slice(0, 60);
  const err = (k: string) => (result && !result.ok && result.field === k ? result.error : null);

  const toggleArea = (name: string) =>
    set("serviceAreas", v.serviceAreas.includes(name) ? v.serviceAreas.filter((a) => a !== name) : [...v.serviceAreas, name]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    setResult(null);
    start(async () => {
      const payload = {
        ...v,
        categoryId: v.categoryId ?? 0,
        serviceAreas: areas,
      };
      const r = mode === "create" ? await createBusiness(payload) : await updateBusiness(payload);
      setResult(r);
      if (r.ok) {
        setSaved(v);
        if (mode === "create") router.push("/dashboard?created=1");
        router.refresh();
      }
    });
  };

  return (
    <form onSubmit={submit} noValidate data-dirty={dirty ? "true" : undefined} className="space-y-6">
      <fieldset disabled={readOnly || pending} className="grid items-start gap-6 lg:grid-cols-12">
        <Section title="Basics" hint="How customers will see you in the EventMart app." className="lg:col-span-7 lg:self-stretch">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Business name" required error={err("name")}>
              <input
                value={v.name}
                onChange={(e) => set("name", e.target.value)}
                maxLength={80}
                placeholder="e.g. Sri Lakshmi Convention Hall"
                className={field}
                autoFocus={mode === "create"}
              />
            </Field>
            <Field label="Category" required error={err("categoryId")}>
              <select
                value={v.categoryId ?? ""}
                onChange={(e) => set("categoryId", e.target.value ? Number(e.target.value) : null)}
                className={field}
              >
                <option value="" disabled>
                  Choose what you offer
                </option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="About your business" error={err("description")} hint={`${v.description.length}/1000`}>
            <textarea
              value={v.description}
              onChange={(e) => set("description", e.target.value)}
              maxLength={1000}
              rows={5}
              placeholder="What you offer, experience, specialities…"
              className={field}
            />
          </Field>
        </Section>

        <Section
          title="Contact & bookings"
          hint="Phone and email are shown to customers who book you."
          className="lg:col-span-5 lg:self-stretch"
        >
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
            <Field label="Business phone" required error={err("phone")}>
              <div className="flex">
                <span className="flex items-center rounded-l-xl border border-r-0 border-line bg-white/[0.04] px-3 text-sm text-muted">+91</span>
                <input
                  value={v.phone}
                  onChange={(e) => set("phone", e.target.value)}
                  inputMode="tel"
                  maxLength={14}
                  placeholder="98765 43210"
                  className={`${field} rounded-l-none`}
                />
              </div>
            </Field>
            <Field label="Business email" required error={err("email")}>
              <input
                type="email"
                value={v.email}
                onChange={(e) => set("email", e.target.value)}
                maxLength={120}
                placeholder="you@business.in"
                className={field}
              />
            </Field>
            <Field label="Bookings per day" error={err("dailyCapacity")} hint="Not counting hall bookings">
              <input
                type="number"
                min={1}
                max={100}
                value={v.dailyCapacity}
                onChange={(e) => set("dailyCapacity", Math.max(1, Math.min(100, Number(e.target.value) || 1)))}
                className={`tabular ${field}`}
              />
            </Field>
          </div>
        </Section>

        <Section title="Location" hint="Your city decides where you appear. Add other cities you travel to." className="lg:col-span-12">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="City" required error={err("city")}>
              <select value={mainCity} onChange={(e) => set("city", e.target.value)} className={field}>
                <option value="" disabled>
                  Choose city
                </option>
                {SORTED.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}, {c.state}
                  </option>
                ))}
              </select>
            </Field>
            <div className="sm:col-span-2">
              <Field label="Full address" required error={err("address")}>
                <input
                  value={v.address}
                  onChange={(e) => set("address", e.target.value)}
                  maxLength={200}
                  placeholder="Building, street, area, pincode"
                  className={field}
                />
              </Field>
            </div>
          </div>

          <div>
            <div>
              <div className="mb-2 text-sm text-muted">Service areas <span className="text-xs">· customers in these cities can find you</span></div>
              <div className="mb-3 flex flex-wrap gap-2" aria-live="polite">
                {areas.length === 0 ? <span className="text-xs text-muted">Choose your city first.</span> : null}
                {areas.map((a) => (
                  <span
                    key={a}
                    className="flex items-center gap-1.5 rounded-full bg-white/[0.06] py-1 pl-3 pr-1.5 text-sm text-white ring-1 ring-line"
                  >
                    <MapPin size={13} className="text-brand-secondary" aria-hidden /> {a}
                    {a === mainCity ? (
                      <span className="pr-1.5 text-[10px] uppercase tracking-wide text-muted">Base</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => toggleArea(a)}
                        className="flex h-5 w-5 items-center justify-center rounded-full text-muted hover:bg-white/10 hover:text-white"
                        aria-label={`Remove ${a}`}
                      >
                        <X size={12} aria-hidden />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            </div>
            {!readOnly ? (
              <div>
                <div className="rounded-2xl ring-1 ring-line">
                  <div className="flex items-center gap-2 border-b border-line px-3">
                    <Search size={15} className="text-muted" aria-hidden />
                    <input
                      value={cityQuery}
                      onChange={(e) => setCityQuery(e.target.value)}
                      placeholder="Add more cities…"
                      aria-label="Search cities"
                      className="w-full bg-transparent py-2.5 text-sm text-white placeholder:text-muted focus:outline-none"
                    />
                  </div>
                  <ul className="grid max-h-52 gap-x-2 overflow-y-auto p-1.5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                    {cityMatches.map((c) => {
                      const on = areas.includes(c.name);
                      const base = c.name === mainCity;
                      return (
                        <li key={c.name}>
                          <button
                            type="button"
                            onClick={() => !base && toggleArea(c.name)}
                            disabled={base}
                            aria-pressed={on}
                            className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-sm text-fg hover:bg-white/5 disabled:opacity-60"
                          >
                            <span>
                              {c.name} <span className="text-muted">· {c.state}</span>
                            </span>
                            {on ? <Check size={15} className="text-emerald-300" aria-hidden /> : null}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>
            ) : null}
          </div>
        </Section>
      </fieldset>

      {result ? (
        <p
          role={result.ok ? "status" : "alert"}
          className={`rounded-xl px-4 py-3 text-sm ${result.ok ? "bg-emerald-400/15 text-emerald-200" : "bg-rose-500/15 text-rose-200"}`}
        >
          {result.ok ? result.message : result.error}
        </p>
      ) : null}

      {!readOnly ? (
        <div className="flex flex-wrap items-center justify-end gap-3">
          {mode === "create" ? (
            <p className="mr-auto text-xs text-muted">New businesses are reviewed by EventMart before they appear in the app.</p>
          ) : null}
          {cancelTo ? (
            <button
              type="button"
              onClick={goBack}
              disabled={pending}
              className="rounded-full border border-line px-6 py-2.5 text-sm text-fg hover:bg-white/10 disabled:opacity-50"
            >
              Cancel
            </button>
          ) : null}
          <button
            type="submit"
            disabled={pending}
            className="rounded-full bg-pill px-6 py-2.5 text-sm font-medium text-ink hover:bg-white disabled:opacity-50"
          >
            {pending ? "Saving…" : mode === "create" ? "Create business" : "Save changes"}
          </button>
        </div>
      ) : null}
    </form>
  );
}

function Section({ title, hint, className = "", children }: { title: string; hint?: string; className?: string; children: React.ReactNode }) {
  return (
    <section className={`card min-w-0 space-y-4 p-6 sm:p-7 ${className}`}>
      <div>
        <h2 className="text-lg font-medium text-white">{title}</h2>
        {hint ? <p className="mt-0.5 text-sm text-muted">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}

function Field({
  label,
  required,
  error,
  hint,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string | null;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-center justify-between text-sm text-muted">
        <span>
          {label}
          {required ? <span className="text-brand-secondary"> *</span> : null}
        </span>
        {hint ? <span className="text-xs">{hint}</span> : null}
      </span>
      {children}
      {error ? <span className="mt-1 block text-xs text-rose-300">{error}</span> : null}
    </label>
  );
}
