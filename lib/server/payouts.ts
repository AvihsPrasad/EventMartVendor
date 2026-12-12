import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { sql } from "./db";
import { displayName } from "./calendar";

// ---------------------------------------------------------------------------------------------------------
// Account number encryption (AES-256-GCM). Format: v1.<iv b64>.<tag b64>.<ciphertext b64>

function key(): Buffer | null {
  const raw = process.env.PAYOUT_ENC_KEY;
  if (!raw) return null;
  const k = Buffer.from(raw, "base64");
  return k.length === 32 ? k : null;
}
export const payoutEncryptionReady = () => key() !== null;

export function encryptAccount(plain: string): string {
  const k = key();
  if (!k) throw new Error("PAYOUT_ENC_KEY missing or not 32 bytes");
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", k, iv);
  const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return `v1.${iv.toString("base64")}.${c.getAuthTag().toString("base64")}.${data.toString("base64")}`;
}

/** Only for settlement jobs / admin tooling. The vendor UI never shows the full number. */
export function decryptAccount(enc: string): string {
  const k = key();
  const [v, iv, tag, data] = enc.split(".");
  if (!k || v !== "v1") throw new Error("Cannot decrypt account number");
  const d = createDecipheriv("aes-256-gcm", k, Buffer.from(iv, "base64"));
  d.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([d.update(Buffer.from(data, "base64")), d.final()]).toString("utf8");
}

// ---------------------------------------------------------------------------------------------------------
// Payout accounts (never returns account_enc)

export type PayoutAccount = {
  id: number;
  kind: "bank" | "upi";
  holderName: string;
  bankName: string | null;
  ifsc: string | null;
  accountType: "savings" | "current" | null;
  last4: string | null;
  upiId: string | null;
  isPrimary: boolean;
  addedBy: string | null;
  createdAt: string;
};

export async function listPayoutAccounts(vendorId: number): Promise<PayoutAccount[]> {
  const rows = await sql`
    SELECT a.id, a.kind, a.holder_name, a.bank_name, a.ifsc, a.account_type, a.account_last4, a.upi_id, a.is_primary,
           to_char(a.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS created_at,
           nullif(trim(concat_ws(' ', u.firstname, u.lastname)), '') AS added_by
    FROM payout_accounts a LEFT JOIN vendor_users u ON u.id = a.created_by
    WHERE a.vendor_id = ${vendorId}
    ORDER BY a.is_primary DESC, a.created_at`;
  return rows.map((r) => ({
    id: Number(r.id),
    kind: r.kind,
    holderName: String(r.holder_name),
    bankName: r.bank_name ?? null,
    ifsc: r.ifsc ?? null,
    accountType: r.account_type ?? null,
    last4: r.account_last4 ?? null,
    upiId: r.upi_id ?? null,
    isPrimary: Boolean(r.is_primary),
    addedBy: r.added_by ?? null,
    createdAt: String(r.created_at),
  }));
}

// ---------------------------------------------------------------------------------------------------------
// Customer payments for this business (the payments ledger)

export const PAYMENT_VIEWS = ["app", "all", "refunds"] as const;
export type PaymentView = (typeof PAYMENT_VIEWS)[number];
export const PAYMENTS_PER_PAGE = 15;

export type PaymentRow = {
  id: number;
  ref: string;
  kind: string;
  method: string;
  status: string;
  amount: number;
  at: string;
  bookingRef: string;
  eventDate: string;
  customer: string;
  source: "app" | "vendor";
};

export async function listPayments(
  vendorId: number,
  o: { view: PaymentView; q: string; sort: "newest" | "oldest" | "highest" | "lowest"; page: number },
): Promise<{ rows: PaymentRow[]; total: number }> {
  const like = o.q.trim() ? `%${o.q.trim().slice(0, 40).replace(/[\\%_]/g, (c) => `\\${c}`)}%` : null;
  const rows = await sql`
    SELECT p.id, p.gateway_ref, p.kind, p.method, p.status, p.amount,
           to_char(p.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD"T"HH24:MI') AS at,
           b.ref, to_char(b.event_date, 'YYYY-MM-DD') AS event_date, b.source, b.contact_name, u.firstname, u.lastname,
           count(*) OVER ()::int AS total
    FROM payments p
    JOIN bookings b ON b.id = p.booking_id
    LEFT JOIN users u ON u.clerk_id = b.user_clerk_id
    WHERE b.vendor_id = ${vendorId}
      AND (${o.view} = 'all' OR (${o.view} = 'app' AND b.source = 'app') OR (${o.view} = 'refunds' AND (p.kind = 'refund' OR p.status = 'refunded')))
      AND (${like}::text IS NULL OR b.ref ILIKE ${like} OR p.gateway_ref ILIKE ${like} OR u.firstname ILIKE ${like}
           OR u.lastname ILIKE ${like} OR b.contact_name ILIKE ${like} OR ('PAY-' || p.id) ILIKE ${like})
    ORDER BY
      CASE WHEN ${o.sort} = 'highest' THEN p.amount END DESC NULLS LAST,
      CASE WHEN ${o.sort} = 'lowest' THEN p.amount END ASC NULLS LAST,
      CASE WHEN ${o.sort} = 'oldest' THEN p.created_at END ASC NULLS LAST,
      p.created_at DESC, p.id DESC
    LIMIT ${PAYMENTS_PER_PAGE} OFFSET ${(Math.max(1, o.page) - 1) * PAYMENTS_PER_PAGE}`;
  return {
    total: rows[0]?.total ?? 0,
    rows: rows.map((r) => ({
      id: Number(r.id),
      ref: r.gateway_ref ? String(r.gateway_ref) : `PAY-${r.id}`,
      kind: String(r.kind),
      method: String(r.method),
      status: String(r.status),
      amount: Number(r.amount),
      at: String(r.at),
      bookingRef: String(r.ref),
      eventDate: String(r.event_date),
      customer: displayName(r),
      source: r.source === "vendor" ? "vendor" : "app",
    })),
  };
}

export type PaymentSummary = {
  receivedThisMonth: number;
  receivedAllTime: number;
  refunded: number;
  dueFromCustomers: number;
  appPayments: number;
};

/** Money in/out for this business. Amounts in rupees. "Due" = balance still to be paid on confirmed upcoming bookings. */
export async function paymentSummary(vendorId: number, today: string): Promise<PaymentSummary> {
  const [r] = await sql`
    SELECT
      coalesce(sum(p.amount) FILTER (WHERE p.kind <> 'refund' AND p.status = 'succeeded'
        AND date_trunc('month', p.created_at AT TIME ZONE 'Asia/Kolkata') = date_trunc('month', ${today}::date)), 0)::bigint AS month,
      coalesce(sum(p.amount) FILTER (WHERE p.kind <> 'refund' AND p.status = 'succeeded'), 0)::bigint AS gross,
      coalesce(sum(p.amount) FILTER (WHERE p.kind = 'refund' AND p.status IN ('succeeded', 'refunded')), 0)::bigint AS refunded,
      count(*) FILTER (WHERE b.source = 'app')::int AS app_count
    FROM payments p JOIN bookings b ON b.id = p.booking_id
    WHERE b.vendor_id = ${vendorId}`;
  const [d] = await sql`
    SELECT coalesce(sum(greatest(total - amount_paid, 0)), 0)::bigint AS due
    FROM bookings WHERE vendor_id = ${vendorId} AND status = 'confirmed' AND event_date >= ${today}::date`;
  return {
    receivedThisMonth: Number(r.month),
    receivedAllTime: Number(r.gross) - Number(r.refunded),
    refunded: Number(r.refunded),
    dueFromCustomers: Number(d.due),
    appPayments: Number(r.app_count),
  };
}
