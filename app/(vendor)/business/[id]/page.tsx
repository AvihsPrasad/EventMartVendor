import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { BackButton } from "@/components/BackButton";
import { OpenBusiness } from "@/components/business/OpenBusiness";
import { BusinessTabs } from "@/components/business/BusinessTabs";
import { StatusTab } from "@/components/business/StatusTab";
import { BusinessForm } from "@/components/business/BusinessForm";
import { DetailsEditor } from "@/components/business/DetailsEditor";
import { LocationCard } from "@/components/business/LocationCard";
import { PackageManager } from "@/components/business/PackageManager";
import { PhotoManager } from "@/components/business/PhotoManager";
import { StatusBadge } from "@/components/business/StatusBadge";
import { requireVendor } from "@/lib/server/auth";
import { getBusiness, getCategories, getReview, getReviewHistory, listPackages } from "@/lib/server/business";
import { storageConfigured } from "@/lib/server/storage";
import { formatDate } from "@/lib/format";

export const metadata = { title: "Business details" };

const TABS = { profile: "Profile", photos: "Photos", details: "Highlights & policies", packages: "Packages", status: "Status" } as const;
type Tab = keyof typeof TABS;

/**
 * One business: everything customers see in four tabs, plus its EventMart review Status tab. Owner edits; staff see it read-only.
 * The page only shows the *active* business (every edit action is scoped by requireVendor()), so opening another
 * business you belong to switches to it first.
 */
export default async function BusinessDetailsPage({ params, searchParams }: PageProps<"/business/[id]">) {
  const { vendorId, role, memberships } = await requireVendor();
  const [{ id: raw }, sp] = await Promise.all([params, searchParams]);
  const id = Number(raw);
  const tab: Tab = typeof sp.tab === "string" && sp.tab in TABS ? (sp.tab as Tab) : "profile";
  if (!Number.isInteger(id) || id <= 0) notFound();
  if (id !== vendorId) {
    const m = memberships.find((x) => x.vendorId === id);
    if (!m) notFound();
    return <OpenBusiness vendorId={id} name={m.name} tab={tab} />;
  }
  const [b, categories, packages, review, history] = await Promise.all([
    getBusiness(vendorId),
    getCategories(),
    tab === "packages" || tab === "status" ? listPackages(vendorId) : Promise.resolve(null),
    tab === "status" ? getReview(vendorId) : Promise.resolve(null),
    tab === "status" ? getReviewHistory(vendorId) : Promise.resolve([]),
  ]);
  if (!b) notFound();
  const readOnly = role !== "owner";

  return (
    <div className="w-full">
      <BackButton fallback="/business" label="All businesses" />
      <PageHeader title={b.name || "Business details"} subtitle={`Business ID ${b.id} · created ${formatDate(b.createdAt)} · you’re ${role === "owner" ? "the owner" : "staff"}`}>
        <StatusBadge status={b.status} />
      </PageHeader>

      <BusinessTabs
        active={tab}
        tabs={(Object.keys(TABS) as Tab[]).map((t) => ({ key: t, label: TABS[t], href: t === "profile" ? `/business/${b.id}` : `/business/${b.id}?tab=${t}` }))}
      >
      {readOnly && tab !== "status" ? (
        <p className="mb-5 rounded-2xl bg-white/[0.04] px-4 py-3 text-sm text-muted ring-1 ring-line">
          You’re staff on this business, so these details are read-only. Ask the owner to make changes.
        </p>
      ) : null}

      {tab === "profile" ? (
        <div className="space-y-6">
          <BusinessForm
            mode="edit"
            categories={categories}
            readOnly={readOnly}
            initial={{
              name: b.name,
              categoryId: b.categoryId,
              city: b.city,
              address: b.address,
              phone: b.phone,
              email: b.email,
              description: b.description,
              serviceAreas: b.serviceAreas,
              dailyCapacity: b.dailyCapacity,
            }}
          />
          <LocationCard initial={b.location} readOnly={readOnly} />
        </div>
      ) : tab === "photos" ? (
        <PhotoManager cover={b.cover} gallery={b.gallery} readOnly={readOnly} enabled={storageConfigured()} />
      ) : tab === "details" ? (
        <DetailsEditor highlights={b.highlights} policies={b.policies} readOnly={readOnly} />
      ) : tab === "status" ? (
        review ? <StatusTab business={b} review={review} history={history} packages={(packages ?? []).filter((p) => p.active).length} /> : null
      ) : (
        <PackageManager packages={packages ?? []} readOnly={readOnly} uploadsEnabled={storageConfigured()} />
      )}
      </BusinessTabs>
    </div>
  );
}
