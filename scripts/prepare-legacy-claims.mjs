// One-time migration helper (identity split, option A).
// Legacy vendor_members rows point at CUSTOMER accounts (EventMart Clerk app). For each, read that account's
// *verified* primary email from the customer Clerk app and store it as a pending claim. The owner then signs in
// to the vendor portal (EventMart Business Clerk app) with the same verified email and the membership links
// to their new vendor account (see claimPendingMemberships in lib/server/auth.ts).
//
// Usage: node --env-file=.env.local scripts/prepare-legacy-claims.mjs ../newEMApple/.env [--dry-run]
//   - DATABASE_URL comes from .env.local
//   - the customer app's CLERK_SECRET_KEY is read from the given file (never from this app's env)
import { readFileSync } from "fs";
import { createClerkClient } from "@clerk/backend";
import { neon } from "@neondatabase/serverless";

const [customerEnvPath, flag] = process.argv.slice(2);
if (!customerEnvPath) {
  console.error("Usage: prepare-legacy-claims.mjs <path to customer app .env> [--dry-run]");
  process.exit(1);
}
const line = readFileSync(customerEnvPath, "utf8").split("\n").find((l) => l.startsWith("CLERK_SECRET_KEY="));
const customerKey = line?.slice("CLERK_SECRET_KEY=".length).trim().replace(/^"|"$/g, "");
if (!customerKey) throw new Error("CLERK_SECRET_KEY not found in the customer env file");
if (customerKey === process.env.CLERK_SECRET_KEY) throw new Error("Customer and vendor Clerk keys are the same: check the env files");

const customerClerk = createClerkClient({ secretKey: customerKey });
const sql = neon(process.env.DATABASE_URL);
const dry = flag === "--dry-run";

const legacy = await sql`
  SELECT DISTINCT user_clerk_id FROM vendor_members
  WHERE vendor_user_id IS NULL AND user_clerk_id IS NOT NULL AND pending_email IS NULL`;
let total = 0;
for (const { user_clerk_id } of legacy) {
  const u = await customerClerk.users.getUser(user_clerk_id).catch(() => null);
  const primary = u?.emailAddresses.find((e) => e.id === u.primaryEmailAddressId);
  if (!primary || primary.verification?.status !== "verified") {
    console.log(`${user_clerk_id}: no verified primary email, skipped (needs a manual claim)`);
    continue;
  }
  const email = primary.emailAddress.toLowerCase();
  const masked = email.replace(/^(.).*(@.*)$/, "$1***$2");
  if (dry) {
    const [{ n }] = await sql`SELECT count(*)::int n FROM vendor_members WHERE user_clerk_id = ${user_clerk_id} AND vendor_user_id IS NULL`;
    console.log(`${masked}: would prepare ${n} membership claim(s)`);
    continue;
  }
  const rows = await sql`
    UPDATE vendor_members SET pending_email = ${email}
    WHERE user_clerk_id = ${user_clerk_id} AND vendor_user_id IS NULL RETURNING vendor_id`;
  total += rows.length;
  console.log(`${masked}: ${rows.length} membership claim(s) prepared`);
}
console.log(dry ? "Dry run, nothing written." : `Done. ${total} claim(s) prepared.`);
