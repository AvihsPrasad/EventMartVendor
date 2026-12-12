"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireVendor } from "@/lib/server/auth";
import { auditQuery } from "@/lib/server/audit";
import { sql } from "@/lib/server/db";
import { notifyVendor } from "@/lib/server/notify";
import { encryptAccount, payoutEncryptionReady } from "@/lib/server/payouts";
import { ACCOUNT_RE, IFSC_RE, UPI_RE, bankFromIfsc, maskUpi } from "@/lib/banks";

// Payout accounts: where EventMart sends this business's money. Owner only (staff never see bank details).
// The full account number is encrypted before it reaches the database and is never sent back to the browser.
// Audit rows and notifications carry only the last 4 digits / a masked UPI id.

export type PayoutResult = { ok: true; message: string } | { ok: false; error: string; field?: string };

const MAX_ACCOUNTS = 5;
const fail = (error: string, field?: string): PayoutResult => ({ ok: false, error, field });

async function owner() {
  const ctx = await requireVendor();
  return ctx.role === "owner" ? ctx : null;
}
const NOT_OWNER = "Only the business owner can manage payout accounts.";

const name = z.string().trim().min(2, "Enter the account holder’s name").max(100, "Keep the name under 100 characters");

const NewAccount = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("bank"),
      holderName: name,
      ifsc: z.string().trim().toUpperCase().regex(IFSC_RE, "Enter a valid IFSC code (e.g. SBIN0001234)"),
      bankName: z.string().trim().max(80).optional().default(""),
      accountNumber: z.string().trim().transform((s) => s.replace(/\s/g, "")).refine((s) => ACCOUNT_RE.test(s), "Account number must be 9–18 digits"),
      confirmNumber: z.string().trim().transform((s) => s.replace(/\s/g, "")),
      accountType: z.enum(["savings", "current"]),
      makePrimary: z.boolean().optional().default(false),
    })
    .strict()
    .refine((v) => v.accountNumber === v.confirmNumber, { message: "Account numbers don’t match", path: ["confirmNumber"] }),
  z
    .object({
      kind: z.literal("upi"),
      holderName: name,
      upiId: z.string().trim().regex(UPI_RE, "Enter a valid UPI ID (e.g. name@okhdfcbank)"),
      makePrimary: z.boolean().optional().default(false),
    })
    .strict(),
]);

export async function addPayoutAccount(input: unknown): Promise<PayoutResult> {
  const ctx = await owner();
  if (!ctx) return fail(NOT_OWNER);
  const p = NewAccount.safeParse(input);
  if (!p.success) {
    const i = p.error.issues[0];
    return fail(i?.message ?? "Check the details", i?.path.join("."));
  }
  const d = p.data;
  const [{ n }] = await sql`SELECT count(*)::int AS n FROM payout_accounts WHERE vendor_id = ${ctx.vendorId}`;
  if (n >= MAX_ACCOUNTS) return fail(`You can save up to ${MAX_ACCOUNTS} payout accounts. Remove one first.`);
  const primary = n === 0 || d.makePrimary;

  let label: string;
  let insert;
  if (d.kind === "bank") {
    if (!payoutEncryptionReady()) return fail("Bank accounts can’t be saved on this server yet (encryption key missing). UPI works.");
    const last4 = d.accountNumber.slice(-4);
    const bankName = d.bankName || bankFromIfsc(d.ifsc)?.name || null;
    label = `${bankName ?? d.ifsc} ••${last4}`;
    insert = sql`
      INSERT INTO payout_accounts (vendor_id, kind, holder_name, bank_name, ifsc, account_type, account_enc, account_last4, is_primary, created_by)
      VALUES (${ctx.vendorId}, 'bank', ${d.holderName}, ${bankName}, ${d.ifsc}, ${d.accountType}, ${encryptAccount(d.accountNumber)}, ${last4},
              ${primary}, ${Number(ctx.actorId)})
      RETURNING id`;
  } else {
    label = `UPI ${maskUpi(d.upiId)}`;
    insert = sql`
      INSERT INTO payout_accounts (vendor_id, kind, holder_name, upi_id, is_primary, created_by)
      VALUES (${ctx.vendorId}, 'upi', ${d.holderName}, ${d.upiId}, ${primary}, ${Number(ctx.actorId)})
      RETURNING id`;
  }

  try {
    await sql.transaction([
      ...(primary ? [sql`UPDATE payout_accounts SET is_primary = false, updated_at = now() WHERE vendor_id = ${ctx.vendorId} AND is_primary`] : []),
      insert,
      auditQuery({ actor: ctx.actorId, vendorId: ctx.vendorId, action: "payout.add", entity: "payout_account", after: { kind: d.kind, label, primary } }),
    ]);
  } catch (e) {
    if ((e as { code?: string }).code === "23505") return fail("This account is already saved.", d.kind === "bank" ? "accountNumber" : "upiId");
    throw e;
  }
  // Security alert: every owner hears about payout changes (except the one who made it).
  await notifyVendor(
    ctx.vendorId,
    { kind: "payout.changed", title: "Payout account added", body: `${label} was added${primary ? " as the primary account" : ""}.`, link: "/payments" },
    { ownersOnly: true, except: Number(ctx.actorId) },
  );
  revalidatePath("/payments");
  return { ok: true, message: primary ? "Account added and set as primary" : "Account added" };
}

const Edit = z
  .object({
    id: z.number().int().positive(),
    holderName: name,
    bankName: z.string().trim().max(80).optional(),
    accountType: z.enum(["savings", "current"]).optional(),
  })
  .strict();

/** Edits the name fields only. A different account number / UPI id is a new account (add it, then remove this one). */
export async function updatePayoutAccount(input: unknown): Promise<PayoutResult> {
  const ctx = await owner();
  if (!ctx) return fail(NOT_OWNER);
  const p = Edit.safeParse(input);
  if (!p.success) return fail(p.error.issues[0]?.message ?? "Check the details", p.error.issues[0]?.path.join("."));
  const d = p.data;
  const [before] = await sql`SELECT kind, holder_name, bank_name, account_type FROM payout_accounts WHERE id = ${d.id} AND vendor_id = ${ctx.vendorId}`;
  if (!before) return fail("This account no longer exists.");
  const bankName = before.kind === "bank" ? (d.bankName ?? before.bank_name) || null : null;
  const accountType = before.kind === "bank" ? (d.accountType ?? before.account_type) : null;
  await sql.transaction([
    sql`UPDATE payout_accounts SET holder_name = ${d.holderName}, bank_name = ${bankName}, account_type = ${accountType}, updated_at = now()
        WHERE id = ${d.id} AND vendor_id = ${ctx.vendorId}`,
    auditQuery({
      actor: ctx.actorId,
      vendorId: ctx.vendorId,
      action: "payout.edit",
      entity: "payout_account",
      entityId: d.id,
      before: { holderName: before.holder_name, bankName: before.bank_name, accountType: before.account_type },
      after: { holderName: d.holderName, bankName, accountType },
    }),
  ]);
  revalidatePath("/payments");
  return { ok: true, message: "Account updated" };
}

export async function setPrimaryPayoutAccount(input: unknown): Promise<PayoutResult> {
  const ctx = await owner();
  if (!ctx) return fail(NOT_OWNER);
  const p = z.object({ id: z.number().int().positive() }).strict().safeParse(input);
  if (!p.success) return fail("Unknown account");
  const [row] = await sql`SELECT kind, bank_name, ifsc, account_last4, upi_id, is_primary FROM payout_accounts WHERE id = ${p.data.id} AND vendor_id = ${ctx.vendorId}`;
  if (!row) return fail("This account no longer exists.");
  if (row.is_primary) return { ok: true, message: "Already the primary account" };
  const label = row.kind === "bank" ? `${row.bank_name ?? row.ifsc} ••${row.account_last4}` : `UPI ${maskUpi(row.upi_id)}`;
  await sql.transaction([
    sql`UPDATE payout_accounts SET is_primary = false, updated_at = now() WHERE vendor_id = ${ctx.vendorId} AND is_primary`,
    sql`UPDATE payout_accounts SET is_primary = true, updated_at = now() WHERE id = ${p.data.id} AND vendor_id = ${ctx.vendorId}`,
    auditQuery({ actor: ctx.actorId, vendorId: ctx.vendorId, action: "payout.primary", entity: "payout_account", entityId: p.data.id, after: { label } }),
  ]);
  await notifyVendor(
    ctx.vendorId,
    { kind: "payout.changed", title: "Primary payout account changed", body: `Money now goes to ${label}.`, link: "/payments" },
    { ownersOnly: true, except: Number(ctx.actorId) },
  );
  revalidatePath("/payments");
  return { ok: true, message: `Money will now go to ${label}` };
}

export async function removePayoutAccount(input: unknown): Promise<PayoutResult> {
  const ctx = await owner();
  if (!ctx) return fail(NOT_OWNER);
  const p = z.object({ id: z.number().int().positive() }).strict().safeParse(input);
  if (!p.success) return fail("Unknown account");
  const [row] = await sql`SELECT kind, bank_name, ifsc, account_last4, upi_id, is_primary FROM payout_accounts WHERE id = ${p.data.id} AND vendor_id = ${ctx.vendorId}`;
  if (!row) return { ok: true, message: "Account removed" };
  const label = row.kind === "bank" ? `${row.bank_name ?? row.ifsc} ••${row.account_last4}` : `UPI ${maskUpi(row.upi_id)}`;
  await sql.transaction([
    sql`DELETE FROM payout_accounts WHERE id = ${p.data.id} AND vendor_id = ${ctx.vendorId}`,
    // Removing the primary promotes the oldest remaining account, so there's always somewhere to pay.
    ...(row.is_primary
      ? [sql`UPDATE payout_accounts SET is_primary = true, updated_at = now()
             WHERE id = (SELECT id FROM payout_accounts WHERE vendor_id = ${ctx.vendorId} ORDER BY created_at LIMIT 1)`]
      : []),
    auditQuery({ actor: ctx.actorId, vendorId: ctx.vendorId, action: "payout.remove", entity: "payout_account", entityId: p.data.id, before: { label, primary: row.is_primary } }),
  ]);
  await notifyVendor(
    ctx.vendorId,
    { kind: "payout.changed", title: "Payout account removed", body: `${label} was removed.`, link: "/payments" },
    { ownersOnly: true, except: Number(ctx.actorId) },
  );
  revalidatePath("/payments");
  return { ok: true, message: "Account removed" };
}
