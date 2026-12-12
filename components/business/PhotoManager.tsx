"use client";

/* eslint-disable @next/next/no-img-element -- photos come from our storage bucket at their final size */
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, ImagePlus, LoaderCircle, Star, Trash2, Upload } from "lucide-react";
import { movePhoto, removeCover, removePhoto, setCover } from "@/app/(vendor)/business/actions";
import { useToast } from "@/components/toast/Toaster";
import { PHOTO_ACCEPT, uploadPhoto } from "@/lib/upload";

const MAX_GALLERY = 20;

/** Cover photo (vendors.business_image) and gallery (vendors.gallery). Each change saves immediately. */
export function PhotoManager({
  cover,
  gallery,
  readOnly,
  enabled,
}: {
  cover: string | null;
  gallery: string[];
  readOnly: boolean;
  enabled: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const coverInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [busyUrl, setBusyUrl] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const canEdit = !readOnly && enabled;
  const busy = !!progress || pending;

  const run = (url: string | null, fn: () => Promise<{ ok: boolean; message?: string; error?: string }>) => {
    setBusyUrl(url);
    start(async () => {
      const r = await fn();
      setBusyUrl(null);
      if (!r.ok)
        return void toast({
          tone: "error",
          title: "Couldn’t do that",
          body: r.error,
        });
      if (r.message) toast({ tone: "success", title: r.message });
      router.refresh();
    });
  };

  const uploadCover = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setProgress("Uploading cover…");
    const r = await uploadPhoto(file, "cover");
    setProgress(null);
    if (!r.ok)
      return toast({
        tone: "error",
        title: "Cover not uploaded",
        body: r.error,
      });
    toast({ tone: "success", title: "Cover photo updated" });
    router.refresh();
  };

  const uploadGallery = async (files: FileList | null) => {
    const list = Array.from(files ?? []).slice(0, Math.max(0, MAX_GALLERY - gallery.length));
    if (!list.length) return;
    let done = 0;
    const failed: string[] = [];
    for (const f of list) {
      setProgress(`Uploading ${done + 1} of ${list.length}…`);
      const r = await uploadPhoto(f, "gallery");
      if (r.ok) done++;
      else failed.push(r.error);
    }
    setProgress(null);
    if (done)
      toast({
        tone: "success",
        title: `${done} photo${done === 1 ? "" : "s"} added`,
      });
    if (failed.length)
      toast({
        tone: "error",
        title: `${failed.length} photo${failed.length === 1 ? "" : "s"} not added`,
        body: failed[0],
      });
    if (files && files.length > list.length)
      toast({
        tone: "warning",
        title: `The gallery holds ${MAX_GALLERY} photos`,
        body: "Some photos were skipped.",
      });
    router.refresh();
  };

  return (
    <div className="space-y-6">
      {!enabled ? (
        <p role="status" className="rounded-2xl bg-amber-400/10 px-4 py-3 text-sm text-amber-100 ring-1 ring-amber-300/25">
          Photo uploads aren’t set up on this server yet (storage keys missing). You can still see the current photos.
        </p>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-5">
        <section className="card min-w-0 space-y-4 p-6 sm:p-7 lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-medium text-white">Cover photo</h2>
              <p className="mt-0.5 text-sm text-muted">The main photo on your listing and search results. Landscape works best (e.g. 1600 × 900).</p>
            </div>
            {canEdit ? (
              <div className="flex gap-2">
                {cover ? (
                  <button
                    type="button"
                    onClick={() => run(cover, () => removeCover())}
                    disabled={busy}
                    className="rounded-full px-4 py-2 text-sm text-muted hover:text-white disabled:opacity-50"
                  >
                    Remove
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => coverInput.current?.click()}
                  disabled={busy}
                  className="inline-flex items-center gap-2 rounded-full bg-pill px-4 py-2 text-sm font-medium text-ink hover:bg-white disabled:opacity-50"
                >
                  <Upload size={15} aria-hidden /> {cover ? "Replace" : "Upload cover"}
                </button>
                <input
                  ref={coverInput}
                  type="file"
                  accept={PHOTO_ACCEPT}
                  hidden
                  onChange={(e) => {
                    void uploadCover(e.target.files);
                    e.target.value = "";
                  }}
                />
              </div>
            ) : null}
          </div>
          <div className="relative aspect-[16/9] overflow-hidden rounded-2xl bg-white/[0.04] ring-1 ring-line">
            {cover ? (
              <img src={cover} alt="Cover photo" className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-sm text-muted">
                <ImagePlus size={28} aria-hidden /> No cover photo yet
              </div>
            )}
            {progress === "Uploading cover…" ? <Overlay text={progress} /> : null}
          </div>
        </section>

        <section className="card flex min-w-0 flex-col gap-4 p-6 sm:p-7 lg:col-span-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-medium text-white">
                Gallery{" "}
                <span className="tabular text-sm font-normal text-muted">
                  {gallery.length}/{MAX_GALLERY}
                </span>
              </h2>
              <p className="mt-0.5 text-sm text-muted">Shown in this order on your page. JPEG, PNG or WebP, up to 5 MB each.</p>
            </div>
            {canEdit && gallery.length < MAX_GALLERY ? (
              <>
                <button
                  type="button"
                  onClick={() => galleryInput.current?.click()}
                  disabled={busy}
                  className="inline-flex items-center gap-2 rounded-full bg-pill px-4 py-2 text-sm font-medium text-ink hover:bg-white disabled:opacity-50"
                >
                  {progress && progress !== "Uploading cover…" ? (
                    <LoaderCircle size={15} className="animate-spin" aria-hidden />
                  ) : (
                    <ImagePlus size={15} aria-hidden />
                  )}
                  {progress && progress !== "Uploading cover…" ? progress : "Add photos"}
                </button>
                <input
                  ref={galleryInput}
                  type="file"
                  accept={PHOTO_ACCEPT}
                  multiple
                  hidden
                  onChange={(e) => {
                    void uploadGallery(e.target.files);
                    e.target.value = "";
                  }}
                />
              </>
            ) : null}
          </div>

          {gallery.length ? (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {gallery.map((url, i) => (
                <li key={url} className="group relative aspect-[4/3] overflow-hidden rounded-2xl bg-white/[0.04] ring-1 ring-line">
                  <img src={url} alt={`Gallery photo ${i + 1}`} loading="lazy" className="h-full w-full object-cover" />
                  {url === cover ? (
                    <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[11px] text-snow">
                      <Star size={11} aria-hidden /> Cover
                    </span>
                  ) : null}
                  {busyUrl === url ? <Overlay /> : null}
                  {canEdit ? (
                    <div className="absolute inset-x-2 bottom-2 flex justify-between gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
                      <span className="flex gap-1">
                        <PhotoBtn label="Move earlier" disabled={i === 0 || busy} onClick={() => run(url, () => movePhoto({ url, direction: "up" }))}>
                          <ArrowLeft size={14} />
                        </PhotoBtn>
                        <PhotoBtn
                          label="Move later"
                          disabled={i === gallery.length - 1 || busy}
                          onClick={() => run(url, () => movePhoto({ url, direction: "down" }))}
                        >
                          <ArrowRight size={14} />
                        </PhotoBtn>
                      </span>
                      <span className="flex gap-1">
                        {url !== cover ? (
                          <PhotoBtn label="Use as cover" disabled={busy} onClick={() => run(url, () => setCover({ url }))}>
                            <Star size={14} />
                          </PhotoBtn>
                        ) : null}
                        <PhotoBtn
                          label="Remove photo"
                          disabled={busy}
                          onClick={() => confirm("Remove this photo from the gallery?") && run(url, () => removePhoto({ url }))}
                        >
                          <Trash2 size={14} />
                        </PhotoBtn>
                      </span>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-line px-4 py-10 text-center text-sm text-muted">
              No photos yet. Add a few of your venue, work or team.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}

function PhotoBtn({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="flex h-8 w-8 items-center justify-center rounded-full bg-black/65 text-snow backdrop-blur hover:bg-black/80 disabled:opacity-40"
    >
      {children}
    </button>
  );
}

function Overlay({ text }: { text?: string }) {
  return (
    <div className="absolute inset-0 flex items-center justify-center gap-2 bg-black/50 text-sm text-snow">
      <LoaderCircle size={18} className="animate-spin" aria-hidden /> {text}
    </div>
  );
}
