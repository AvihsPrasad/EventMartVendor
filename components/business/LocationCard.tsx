"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Crosshair, ExternalLink, LoaderCircle, MapPin } from "lucide-react";
import { updateLocation } from "@/app/(vendor)/business/actions";
import { useToast } from "@/components/toast/Toaster";

const input =
  "w-full rounded-xl border border-line bg-card-2 px-3.5 py-2.5 text-sm text-white tabular placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-viz-line/50 disabled:opacity-60";

/** Map pin for the business (vendors.location). Typed in, or taken from this device's location. */
export function LocationCard({ initial, readOnly }: { initial: { lat: number; lng: number } | null; readOnly: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [lat, setLat] = useState(initial ? String(initial.lat) : "");
  const [lng, setLng] = useState(initial ? String(initial.lng) : "");
  const [locating, setLocating] = useState(false);
  const [pending, start] = useTransition();

  const valid = lat.trim() !== "" && lng.trim() !== "" && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng));
  const mapsHref = valid ? `https://www.google.com/maps?q=${Number(lat)},${Number(lng)}` : null;

  const locate = () => {
    if (!navigator.geolocation) return toast({ tone: "error", title: "Location isn’t available in this browser" });
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
        setLocating(false);
      },
      () => {
        setLocating(false);
        toast({ tone: "error", title: "Couldn’t get your location", body: "Allow location access for this site, or type the coordinates." });
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  const save = (clear = false) =>
    start(async () => {
      const r = await updateLocation(clear ? { clear: true } : { lat: Number(lat), lng: Number(lng) });
      if (!r.ok) return void toast({ tone: "error", title: "Location not saved", body: r.error });
      if (clear) {
        setLat("");
        setLng("");
      }
      toast({ tone: "success", title: r.message });
      router.refresh();
    });

  return (
    <section className="card grid gap-x-8 gap-y-4 p-6 sm:p-7 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="lg:row-span-2">
        <h2 className="flex items-center gap-2 text-lg font-medium text-white"><MapPin size={18} aria-hidden /> Map location</h2>
        <p className="mt-0.5 text-sm text-muted">Where customers will find you on a map. Stand at your venue and tap “Use my current location”, or paste the coordinates from Google Maps.</p>
      </div>
      <fieldset disabled={readOnly || pending} className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm text-muted">
          Latitude
          <input value={lat} onChange={(e) => setLat(e.target.value)} inputMode="decimal" placeholder="15.139400" className={`mt-1.5 ${input}`} />
        </label>
        <label className="block text-sm text-muted">
          Longitude
          <input value={lng} onChange={(e) => setLng(e.target.value)} inputMode="decimal" placeholder="76.921400" className={`mt-1.5 ${input}`} />
        </label>
      </fieldset>
      <div className="flex flex-wrap items-center gap-3">
        {!readOnly ? (
          <button type="button" onClick={locate} disabled={locating || pending} className="inline-flex items-center gap-2 rounded-full border border-line bg-white/[0.04] px-4 py-2 text-sm text-fg hover:bg-white/10 disabled:opacity-50">
            {locating ? <LoaderCircle size={15} className="animate-spin" aria-hidden /> : <Crosshair size={15} aria-hidden />}
            {locating ? "Finding you…" : "Use my current location"}
          </button>
        ) : null}
        {mapsHref ? (
          <a href={mapsHref} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm text-brand-secondary hover:underline">
            Check on Google Maps <ExternalLink size={14} aria-hidden />
          </a>
        ) : null}
        {!readOnly ? (
          <div className="ml-auto flex gap-2">
            {initial ? (
              <button type="button" onClick={() => save(true)} disabled={pending} className="rounded-full px-4 py-2 text-sm text-muted hover:text-white disabled:opacity-50">
                Remove
              </button>
            ) : null}
            <button type="button" onClick={() => save()} disabled={!valid || pending} className="inline-flex items-center gap-2 rounded-full bg-pill px-5 py-2 text-sm font-medium text-ink hover:bg-white disabled:opacity-50">
              {pending ? <LoaderCircle size={15} className="animate-spin" aria-hidden /> : null}
              {pending ? "Saving…" : "Save location"}
            </button>
          </div>
        ) : null}
      </div>
    </section>
  );
}
