"use client";

/* eslint-disable @next/next/no-img-element -- package photos come from our storage bucket */
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Eye, EyeOff, ImagePlus, LoaderCircle, Package as PackageIcon, Pencil, Plus, Trash2, Users, X } from "lucide-react";
import { deletePackage, movePackage, savePackage, setPackageActive } from "@/app/(vendor)/business/actions";
import { useToast } from "@/components/toast/Toaster";
import type { PackageRow } from "@/lib/server/business";
import { MIN_QTY_LABEL, PACKAGE_KINDS, PACKAGE_UNITS_BY_KIND, UNIT_LABEL, type PackageKind, type PackageUnit } from "@/lib/packages";
import { formatINR } from "@/lib/format";
import { PHOTO_ACCEPT, uploadPhoto } from "@/lib/upload";

type Draft = {
  id?: number;
  kind: PackageKind;
  title: string;
  descp: string;
  price: string;
  unit: PackageUnit;
  capacity: string;
  minQty: string;
  items: string;
  imageUrl: string | null;
};

const EMPTY: Draft = { kind: "service", title: "", descp: "", price: "", unit: "event", capacity: "", minQty: "1", items: "", imageUrl: null };
const toDraft = (p: PackageRow): Draft => ({
  id: p.id, kind: p.kind, title: p.title, descp: p.descp, price: String(p.price), unit: p.unit,
  capacity: p.capacity ? String(p.capacity) : "", minQty: String(p.minQty), items: p.items.join("\n"), imageUrl: p.imageUrl,
});

/** What customers can book: halls, menus, services and rentals with prices. */
export function PackageManager({ packages, readOnly, uploadsEnabled }: { packages: PackageRow[]; readOnly: boolean; uploadsEnabled: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [editing, setEditing] = useState<Draft | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [pending, start] = useTransition();

  const act = (id: number, fn: () => Promise<{ ok: boolean; message?: string; error?: string }>) => {
    setBusyId(id);
    start(async () => {
      const r = await fn();
      setBusyId(null);
      if (!r.ok) return void toast({ tone: "error", title: "Couldn’t do that", body: r.error });
      if (r.message) toast({ tone: "success", title: r.message });
      router.refresh();
    });
  };

  const groups = PACKAGE_KINDS.map((k) => ({ ...k, list: packages.filter((p) => p.kind === k.value) })).filter((g) => g.list.length);
  const visible = packages.filter((p) => p.active).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {packages.length ? `${visible} of ${packages.length} package${packages.length === 1 ? "" : "s"} visible to customers. ` : ""}
          Customers pick from these when they book you in the app.
        </p>
        {!readOnly ? (
          <button type="button" onClick={() => setEditing({ ...EMPTY })} className="inline-flex items-center gap-2 rounded-full bg-pill px-5 py-2.5 text-sm font-medium text-ink hover:bg-white">
            <Plus size={16} aria-hidden /> Add package
          </button>
        ) : null}
      </div>

      {!packages.length ? (
        <div className="card flex flex-col items-center gap-2 px-6 py-14 text-center">
          <PackageIcon size={28} className="text-muted" aria-hidden />
          <p className="font-medium text-white">No packages yet</p>
          <p className="max-w-sm text-sm text-muted">Add what customers can book: a hall, a food menu, a photography package, rentals… Without packages, customers can’t book you in the app.</p>
        </div>
      ) : null}

      {groups.map((g) => (
        <section key={g.value} className="card overflow-hidden">
          <div className="border-b border-line px-6 py-4">
            <h2 className="text-lg font-medium text-white">{g.plural} <span className="tabular text-sm font-normal text-muted">{g.list.length}</span></h2>
            <p className="text-xs text-muted">{g.hint}</p>
          </div>
          <ul>
            {g.list.map((p, i) => (
              <li key={p.id} className={`flex flex-wrap items-center gap-4 border-b border-line px-6 py-4 last:border-0 ${p.active ? "" : "opacity-60"}`}>
                <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white/[0.05] ring-1 ring-line">
                  {p.imageUrl ? <img src={p.imageUrl} alt="" className="h-full w-full object-cover" /> : <PackageIcon size={20} className="text-muted" aria-hidden />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-white">
                    <span className="font-medium">{p.title}</span>
                    {!p.active ? <span className="rounded-full bg-white/[0.08] px-2 py-0.5 text-[11px] text-muted">Hidden</span> : null}
                    {p.bookings ? <span className="rounded-full bg-sky-400/15 px-2 py-0.5 text-[11px] text-sky-200">Booked {p.bookings}×</span> : null}
                  </p>
                  <p className="mt-0.5 text-sm text-muted">
                    <span className="tabular text-fg">{formatINR(p.price)}</span> {UNIT_LABEL[p.unit]}
                    {p.capacity ? <> · <Users size={12} className="inline" aria-hidden /> up to {p.capacity} guests</> : null}
                    {p.unit !== "event" && p.minQty > 1 ? ` · min ${p.minQty}` : ""}
                  </p>
                  {p.items.length ? <p className="mt-1 truncate text-xs text-muted">Includes: {p.items.join(" · ")}</p> : null}
                </div>
                {!readOnly ? (
                  <div className="flex items-center gap-1">
                    {busyId === p.id ? <LoaderCircle size={16} className="mr-1 animate-spin text-muted" aria-label="Saving" /> : null}
                    <RowBtn label="Move up" disabled={i === 0 || pending} onClick={() => act(p.id, () => movePackage({ id: p.id, direction: "up" }))}><ArrowUp size={15} /></RowBtn>
                    <RowBtn label="Move down" disabled={i === g.list.length - 1 || pending} onClick={() => act(p.id, () => movePackage({ id: p.id, direction: "down" }))}><ArrowDown size={15} /></RowBtn>
                    <RowBtn label={p.active ? "Hide from customers" : "Show to customers"} disabled={pending} onClick={() => act(p.id, () => setPackageActive({ id: p.id, active: !p.active }))}>
                      {p.active ? <EyeOff size={15} /> : <Eye size={15} />}
                    </RowBtn>
                    <RowBtn label="Edit" disabled={pending} onClick={() => setEditing(toDraft(p))}><Pencil size={15} /></RowBtn>
                    <RowBtn
                      label={p.bookings ? "Booked packages can’t be deleted: hide it instead" : "Delete"}
                      disabled={!!p.bookings || pending}
                      onClick={() => confirm(`Delete “${p.title}”? This can’t be undone.`) && act(p.id, () => deletePackage({ id: p.id }))}
                    >
                      <Trash2 size={15} />
                    </RowBtn>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ))}

      {editing ? (
        <PackageDialog
          draft={editing}
          uploadsEnabled={uploadsEnabled}
          onClose={() => setEditing(null)}
          onSaved={(msg) => {
            setEditing(null);
            toast({ tone: "success", title: msg });
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}

function RowBtn({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} title={label} className="flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-white/10 hover:text-white disabled:opacity-30">
      {children}
    </button>
  );
}

const input =
  "w-full rounded-xl border border-line bg-card-2 px-3.5 py-2.5 text-sm text-white placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-viz-line/50 disabled:opacity-60";

function PackageDialog({ draft, uploadsEnabled, onClose, onSaved }: { draft: Draft; uploadsEnabled: boolean; onClose: () => void; onSaved: (msg: string) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [d, setD] = useState(draft);
  const [error, setError] = useState<{ text: string; field?: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [pending, start] = useTransition();
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((s) => ({ ...s, [k]: v }));
  const units = PACKAGE_UNITS_BY_KIND[d.kind];
  const errFor = (f: string) => (error?.field === f ? <span className="mt-1 block text-xs text-rose-300">{error.text}</span> : null);

  // Open as a modal on mount (native <dialog>: focus trap + Esc).
  const attach = (el: HTMLDialogElement | null) => {
    ref.current = el;
    if (el && !el.open) el.showModal();
  };

  const changeKind = (kind: PackageKind) => setD((s) => ({ ...s, kind, unit: PACKAGE_UNITS_BY_KIND[kind].includes(s.unit) ? s.unit : PACKAGE_UNITS_BY_KIND[kind][0] }));

  const pickPhoto = async (files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    setUploading(true);
    const r = await uploadPhoto(f, "package");
    setUploading(false);
    if (!r.ok) return setError({ text: r.error, field: "imageUrl" });
    setError(null);
    set("imageUrl", r.url);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    start(async () => {
      const r = await savePackage({
        ...(d.id ? { id: d.id } : {}),
        kind: d.kind,
        title: d.title,
        descp: d.descp,
        price: Math.round(Number(d.price)),
        unit: d.unit,
        capacity: d.kind === "hall" ? Number(d.capacity) || null : null,
        minQty: d.unit === "event" ? 1 : Math.max(1, Math.round(Number(d.minQty) || 1)),
        items: d.items.split("\n").map((s) => s.trim()).filter(Boolean),
        imageUrl: d.imageUrl,
      });
      if (!r.ok) return setError({ text: r.error, field: r.field });
      ref.current?.close();
      onSaved(r.message);
    });
  };

  return (
    <dialog
      ref={attach}
      onClose={onClose}
      aria-labelledby="pkg-title"
      className="m-auto w-[min(620px,calc(100vw-24px))] rounded-[28px] border border-line bg-card p-0 text-fg shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-sm"
    >
      <form onSubmit={submit} className="max-h-[85vh] space-y-5 overflow-y-auto p-7">
        <div className="flex items-start justify-between gap-3">
          <h2 id="pkg-title" className="text-2xl font-semibold text-white">{d.id ? "Edit package" : "Add a package"}</h2>
          <button type="button" onClick={() => ref.current?.close()} aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-white/10 hover:text-white"><X size={18} /></button>
        </div>

        <fieldset disabled={pending} className="space-y-5">
          <div>
            <p className="mb-2 text-sm text-muted">What is it?</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {PACKAGE_KINDS.map((k) => (
                <label key={k.value} className={`cursor-pointer rounded-xl px-3 py-2.5 text-center text-sm ring-1 ${d.kind === k.value ? "bg-card-2 font-medium text-white ring-white/25" : "text-fg/80 ring-line hover:bg-white/[0.03]"}`}>
                  <input type="radio" name="kind" value={k.value} checked={d.kind === k.value} onChange={() => changeKind(k.value)} className="sr-only" />
                  {k.label}
                </label>
              ))}
            </div>
            <p className="mt-1.5 text-xs text-muted">{PACKAGE_KINDS.find((k) => k.value === d.kind)?.hint}</p>
          </div>

          <label className="block text-sm text-muted">
            Name <span className="text-brand-secondary">*</span>
            <input value={d.title} onChange={(e) => set("title", e.target.value.slice(0, 80))} placeholder={d.kind === "hall" ? "e.g. Main hall" : d.kind === "menu" ? "e.g. South Indian veg thali" : "e.g. Candid photography"} className={`mt-1.5 ${input}`} />
            {errFor("title")}
          </label>

          <label className="block text-sm text-muted">
            Description <span className="text-xs">({d.descp.length}/300)</span>
            <textarea value={d.descp} onChange={(e) => set("descp", e.target.value.slice(0, 300))} rows={2} className={`mt-1.5 ${input}`} />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm text-muted">
              Price (₹) <span className="text-brand-secondary">*</span>
              <input value={d.price} onChange={(e) => set("price", e.target.value.replace(/[^\d]/g, "").slice(0, 8))} inputMode="numeric" placeholder="25000" className={`mt-1.5 tabular ${input}`} />
              {errFor("price")}
            </label>
            <label className="block text-sm text-muted">
              Charged
              <select value={d.unit} onChange={(e) => set("unit", e.target.value as PackageUnit)} disabled={units.length === 1} className={`mt-1.5 ${input}`}>
                {units.map((u) => <option key={u} value={u}>{UNIT_LABEL[u]}</option>)}
              </select>
              {errFor("unit")}
            </label>
            {d.kind === "hall" ? (
              <label className="block text-sm text-muted">
                Seats up to (guests) <span className="text-brand-secondary">*</span>
                <input value={d.capacity} onChange={(e) => set("capacity", e.target.value.replace(/[^\d]/g, "").slice(0, 4))} inputMode="numeric" placeholder="500" className={`mt-1.5 tabular ${input}`} />
                {errFor("capacity")}
              </label>
            ) : null}
            {d.unit !== "event" ? (
              <label className="block text-sm text-muted">
                {MIN_QTY_LABEL[d.unit] ?? "Minimum"}
                <input value={d.minQty} onChange={(e) => set("minQty", e.target.value.replace(/[^\d]/g, "").slice(0, 4))} inputMode="numeric" className={`mt-1.5 tabular ${input}`} />
                {errFor("minQty")}
              </label>
            ) : null}
          </div>

          <label className="block text-sm text-muted">
            What’s included <span className="text-xs">(one per line, up to 15)</span>
            <textarea value={d.items} onChange={(e) => set("items", e.target.value)} rows={3} placeholder={"Stage decoration\nSound system\n2 changing rooms"} className={`mt-1.5 ${input}`} />
            {errFor("items")}
          </label>

          <div>
            <p className="mb-2 text-sm text-muted">Photo (optional)</p>
            <div className="flex items-center gap-3">
              <span className="flex h-20 w-28 items-center justify-center overflow-hidden rounded-xl bg-white/[0.04] ring-1 ring-line">
                {uploading ? <LoaderCircle size={18} className="animate-spin text-muted" aria-label="Uploading" /> : d.imageUrl ? <img src={d.imageUrl} alt="Package photo" className="h-full w-full object-cover" /> : <ImagePlus size={20} className="text-muted" aria-hidden />}
              </span>
              {uploadsEnabled ? (
                <>
                  <button type="button" onClick={() => file.current?.click()} disabled={uploading} className="rounded-full border border-line bg-white/[0.04] px-4 py-2 text-sm text-fg hover:bg-white/10 disabled:opacity-50">
                    {d.imageUrl ? "Replace" : "Upload"}
                  </button>
                  {d.imageUrl ? <button type="button" onClick={() => set("imageUrl", null)} className="text-sm text-muted hover:text-white">Remove</button> : null}
                  <input ref={file} type="file" accept={PHOTO_ACCEPT} hidden onChange={(e) => { void pickPhoto(e.target.files); e.target.value = ""; }} />
                </>
              ) : <span className="text-xs text-muted">Photo uploads aren’t set up yet.</span>}
            </div>
            {errFor("imageUrl")}
          </div>
        </fieldset>

        {error && !["title", "price", "unit", "capacity", "minQty", "items", "imageUrl"].includes(error.field ?? "") ? (
          <p role="alert" className="rounded-xl bg-rose-500/15 px-3 py-2 text-sm text-rose-200">{error.text}</p>
        ) : null}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => ref.current?.close()} className="rounded-full border border-line px-5 py-2.5 text-sm text-fg hover:bg-white/10">Cancel</button>
          <button type="submit" disabled={pending || uploading || !d.title.trim() || d.price === ""} className="inline-flex items-center gap-2 rounded-full bg-pill px-6 py-2.5 text-sm font-medium text-ink hover:bg-white disabled:opacity-50">
            {pending ? <LoaderCircle size={15} className="animate-spin" aria-hidden /> : null}
            {pending ? "Saving…" : d.id ? "Save package" : "Add package"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
