"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireVendor } from "@/lib/server/auth";
import { auditQuery } from "@/lib/server/audit";
import { sql } from "@/lib/server/db";
import { notifyAdmins } from "@/lib/server/notify";
import { TOPICS, type Topic } from "@/lib/help";

export type SupportResult = { ok: true; message: string } | { ok: false; error: string; field?: string };

const Input = z
  .object({
    topic: z.enum(Object.keys(TOPICS) as [Topic, ...Topic[]], { message: "Choose a topic" }),
    subject: z.string().trim().min(3, "Add a short subject").max(120, "Keep the subject under 120 characters"),
    message: z.string().trim().min(10, "Tell us a bit more (at least 10 characters)").max(3000, "Keep the message under 3000 characters"),
  })
  .strict();

const PER_DAY = 10;

/** Help page "Send message": saved as a support request about the active business; every active admin is notified. */
export async function sendSupportMessage(input: unknown): Promise<SupportResult> {
  const ctx = await requireVendor();
  const p = Input.safeParse(input);
  if (!p.success) {
    const i = p.error.issues[0];
    return { ok: false, error: i?.message ?? "Check the message", field: i?.path.join(".") };
  }
  const { topic, subject, message } = p.data;
  const userId = ctx.vendorUser.id;

  const [{ n }] = await sql`SELECT count(*)::int AS n FROM support_requests WHERE vendor_user_id = ${userId} AND created_at > now() - interval '1 day'`;
  if (n >= PER_DAY) return { ok: false, error: "You've sent a lot of messages today. We'll get back to you on the ones already sent." };

  const [row] = await sql`
    INSERT INTO support_requests (vendor_id, vendor_user_id, topic, subject, message)
    VALUES (${ctx.vendorId}, ${userId}, ${topic}, ${subject}, ${message})
    RETURNING id`;
  await auditQuery({ actor: ctx.actorId, vendorId: ctx.vendorId, action: "support.send", entity: "support_request", entityId: Number(row.id), after: { topic, subject } });

  await notifyAdmins({
    kind: "support.request",
    title: `Support: ${subject}`,
    body: `${ctx.vendor.name} · ${TOPICS[topic]} — ${message.slice(0, 240)}${message.length > 240 ? "…" : ""}`,
    link: `/support?status=open#req-${row.id}`,
    key: `support-${row.id}`,
  });

  revalidatePath("/help");
  return { ok: true, message: "Message sent. We'll reply within one working day." };
}
