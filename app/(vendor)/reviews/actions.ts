"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireVendor } from "@/lib/server/auth";
import { auditQuery } from "@/lib/server/audit";
import { sql } from "@/lib/server/db";
import { pushToCustomer } from "@/lib/server/notify";

// Public replies to customer reviews. Owner and staff may reply (docs/WORKFLOW.md: staff handle review replies).
// One reply per review; editing replaces it. Every change is audited. The customer gets a push on the first reply.

export type ReplyResult = { ok: true; message: string } | { ok: false; error: string };

const Reply = z
  .object({
    id: z.number().int().positive(),
    reply: z.string().trim().min(2, "Write a reply (at least 2 characters)").max(1000, "Keep the reply under 1000 characters"),
  })
  .strict();

export async function saveReply(input: unknown): Promise<ReplyResult> {
  const { vendorId, actorId, vendor } = await requireVendor();
  const p = Reply.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Check the reply" };
  const { id, reply } = p.data;

  const [before] = await sql`
    SELECT vendor_reply, user_clerk_id, rating FROM reviews WHERE id = ${id} AND vendor_id = ${vendorId} AND status = 'published'`;
  if (!before) return { ok: false, error: "This review isn’t available any more." };
  if (before.vendor_reply === reply) return { ok: true, message: "Reply saved" };

  await sql.transaction([
    sql`UPDATE reviews SET vendor_reply = ${reply}, vendor_replied_at = now(), vendor_replied_by = ${Number(actorId)}
        WHERE id = ${id} AND vendor_id = ${vendorId}`,
    auditQuery({
      actor: actorId,
      vendorId,
      action: before.vendor_reply ? "review.reply_edit" : "review.reply",
      entity: "review",
      entityId: id,
      before: before.vendor_reply ? { reply: before.vendor_reply } : undefined,
      after: { reply },
    }),
  ]);

  if (!before.vendor_reply) {
    await pushToCustomer(String(before.user_clerk_id), {
      category: "bookings",
      key: `review-${id}-replied`,
      title: `${vendor.name} replied to your review`,
      body: reply.length > 120 ? `${reply.slice(0, 117)}…` : reply,
    });
  }
  revalidatePath("/reviews");
  return { ok: true, message: before.vendor_reply ? "Reply updated" : "Reply posted. Customers can see it in the app." };
}

export async function deleteReply(input: unknown): Promise<ReplyResult> {
  const { vendorId, actorId } = await requireVendor();
  const p = z.object({ id: z.number().int().positive() }).strict().safeParse(input);
  if (!p.success) return { ok: false, error: "Unknown review" };
  const [before] = await sql`SELECT vendor_reply FROM reviews WHERE id = ${p.data.id} AND vendor_id = ${vendorId}`;
  if (!before?.vendor_reply) return { ok: true, message: "Reply removed" };
  await sql.transaction([
    sql`UPDATE reviews SET vendor_reply = NULL, vendor_replied_at = NULL, vendor_replied_by = NULL WHERE id = ${p.data.id} AND vendor_id = ${vendorId}`,
    auditQuery({ actor: actorId, vendorId, action: "review.reply_delete", entity: "review", entityId: p.data.id, before: { reply: before.vendor_reply } }),
  ]);
  revalidatePath("/reviews");
  return { ok: true, message: "Reply removed" };
}
