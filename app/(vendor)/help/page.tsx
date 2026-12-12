import { requireVendor } from "@/lib/server/auth";
import { sql } from "@/lib/server/db";
import { PageHeader } from "@/components/ui";
import { HelpCenter, type SentMessage } from "@/components/help/HelpCenter";
import { FAQS, type Topic } from "@/lib/help";

export const metadata = { title: "Help" };

/** Help centre: contact options, searchable FAQs, quick links and the messages this person sent to support. */
export default async function HelpPage() {
  const { vendorUser, vendor } = await requireVendor();
  const sent = (await sql`
    SELECT r.id::text, r.topic, r.subject, r.status, r.reply, to_char(r.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day, trim(v.brandname) AS business
    FROM support_requests r LEFT JOIN vendors v ON v.v_id = r.vendor_id
    WHERE r.vendor_user_id = ${vendorUser.id}
    ORDER BY r.created_at DESC LIMIT 5`) as { id: string; topic: Topic; subject: string; status: "open" | "resolved"; reply: string | null; day: string; business: string | null }[];

  // Contact details are configuration, not code: unset means the channel isn't offered yet.
  const email = process.env.SUPPORT_EMAIL?.trim() || null;
  const phone = process.env.SUPPORT_PHONE?.trim() || null;

  return (
    <>
      <PageHeader title="Help" subtitle="Guides, answers and support for your business" />
      <HelpCenter faqs={FAQS} email={email} phone={phone} business={vendor.name} sent={sent satisfies SentMessage[]} />
    </>
  );
}
