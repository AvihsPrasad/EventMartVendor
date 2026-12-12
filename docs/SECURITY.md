# Security

The vendor app sees other people's data (customers' names, phones, event addresses, payments) and can
change money-bearing records. The main risks are one vendor reading another's data, vendors over-collecting
customer PII, and forged or replayed mutations.

## V1. Authentication

- **Separate Clerk application "EventMart Business"** for vendors (not the customer app's). Customer sessions/tokens are
  not valid here and vice versa; a person may reuse an email/password, but the accounts are independent. Vendor app
  settings: 15+ character passwords, Client Trust (new-device email code), email verification. See ARCHITECTURE "Identity".
- Membership claims only match a **verified** primary email; every claim/release is audited.
- Clerk via `@clerk/nextjs` (vendor app keys only in this repo's env). `clerkMiddleware()` in `middleware.ts` protects
  every route except `/sign-in`, `/sign-up`, `/api/webhooks/*` (own signature check) and `/api/cron/*` (own secret).
- Server code gets the user with `auth()`; client-supplied user ids are never trusted.
- Turn on in Clerk for vendor accounts: email verification, MFA available (required for owners in phase 2),
  session lifetime ≤ 7 days with inactivity timeout, bot protection on sign-up.
- Sign-out revokes the session server-side (Clerk default).

## V2. Authorization and tenant isolation (most important)

- **Single gate:** `requireVendor(opts?)` in `lib/server/auth.ts`:
  1. `auth()` → `userId` or redirect/401.
  2. Read the active-vendor cookie (a preference only).
  3. `SELECT role FROM vendor_members WHERE user_clerk_id = ${userId} AND vendor_id = ${cookieVendor}`;
     if none, fall back to the user's first membership; if none at all, redirect `/onboarding`.
  4. If `opts.role === 'owner'` and role isn't owner → 403.
  5. If the vendor is `suspended` → allow reads, deny mutations.
- Every query and mutation includes `WHERE vendor_id = ${vendorId}` with the id from step 3. Detail pages look
  up by `(ref, vendor_id)`, never by `ref` alone, so guessing another vendor's ref returns 404 (not 403).
- Admin routes use `requireAdmin()` (allowlist `ADMIN_CLERK_IDS`, phase 2: DB table + MFA required). Every
  admin action is audited with `actor_clerk_id`.
- Defense in depth (phase 2): Postgres Row-Level Security on vendor-scoped tables using
  `SET LOCAL app.vendor_id` inside each transaction.
- Test: an automated cross-tenant suite (vendor A tries every read/action on vendor B's ids) must pass before release.

## V3. Customer PII

| Field | Vendor sees it when |
|---|---|
| Customer first name + last initial | Always on their bookings/enquiries |
| Full name, phone (`contact_phone` snapshot) | Booking is `confirmed`, from booking time until **30 days after `event_date`** |
| Event address | Same window as phone |
| Email | **Never.** Not selected by the vendor app (enforced by column grant, see V6) |
| Customer's other bookings, wishlist, searches | Never |

- All PII goes through `bookingContact(booking)` in `lib/server/contact.ts`, which applies the window.
  Pages don't select these columns directly.
- Phone numbers render masked by default (`98••••4321`) with a "Show" click that writes an `audit_log` row
  (`action='contact.view'`), which deters scraping and gives a trail.
- No CSV/export of customer contacts. Exports (phase 2) include ref/date/amount only.
- India DPDP Act 2023: purpose limitation (contact only for fulfilling the booking), privacy notice in vendor
  terms, deletion: when a customer deletes their account, snapshots are anonymised after legal retention.

## V4. Mutations (Server Actions)

- Each action: `requireVendor()` → **Zod** parse (strict objects, length limits, enums for status/reasons,
  integer rupees with min/max) → DB transaction → audit → revalidate.
- Next.js Server Actions check `Origin` against the host (CSRF). Keep `serverActions.allowedOrigins` unset
  (same-origin only). Never expose a mutation as a GET route handler.
- State transitions are guarded in SQL (`AND status = ${from}`) so replays and races are no-ops.
- Idempotency: refunds keyed by `(booking_id, kind='refund')` unique, so a double click can't refund twice.
- Rate limits are **DB- or KV-backed** (serverless memory doesn't persist; same lesson as the client app):
  e.g. 60 mutations/min per user, 10 invites/hour per vendor, 5 contact reveals/min.

## V5. Input, output and uploads

- React escapes output by default. Never use `dangerouslySetInnerHTML` (descriptions/policies are plain text,
  rendered with line breaks).
- Uploads: browser uploads directly to object storage with a **short-lived signed URL** that the server issues
  after checking: membership, MIME in {jpeg, png, webp}, size ≤ 5 MB, count ≤ 20 per vendor gallery. The server
  re-validates the stored object (type by magic bytes) before saving its URL. Strip EXIF (GPS) on processing.
  Object keys are random (`vendors/<vendorId>/<uuid>.webp`), never user file names.
- URLs stored in the DB must be from our storage host (allowlist) so a vendor can't inject tracking images.

## V6. Database

- `DATABASE_URL` for this app uses role `em_vendor_app`: `SELECT/INSERT/UPDATE` only on the tables it needs,
  no `DELETE` on bookings/payments/audit_log, no DDL, column-level grant on `users` excluding `email`.
  The owner role is used only by migrations.
- Tagged-template queries only; no string-built SQL; `LIMIT` on every list query; pagination caps (≤ 100).
- `audit_log` is append-only (no UPDATE/DELETE grant for app roles).
- Neon: IP allow-list for the owner role if possible; point-in-time restore enabled; a branch per preview deploy
  with **anonymised** data (no real customer PII in previews).

## V7. Secrets and config

- Server-only: `CLERK_SECRET_KEY`, `CLERK_WEBHOOK_SECRET`, `DATABASE_URL`, `CRON_SECRET`, `EXPO_ACCESS_TOKEN`,
  storage and email keys. Only `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` may be `NEXT_PUBLIC_`.
- `lib/server/*` starts with `import "server-only"` so an accidental client import fails the build.
- `.env*` git-ignored; `.env.example` holds names only. Secrets live in the host's env settings.
- A `scripts/security-check.sh` (port of the client's) runs before commits: forbidden `NEXT_PUBLIC_` names,
  `dangerouslySetInnerHTML`, `sql(`, raw `console.log` of request bodies, committed key files, `npm audit --audit-level=high`.

## V8. Transport and headers

Set in `next.config.ts` `headers()`:
- `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`
- `Content-Security-Policy` with nonces (Clerk + storage + Sentry hosts only), `frame-ancestors 'none'`
- `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`,
  `Permissions-Policy: camera=(), microphone=(), geolocation=()`
- Domain: TBD. **Not** `eventmart.com` (parked, not ours).

## V9. Webhooks and cron

- Clerk webhooks verified with svix signature + timestamp tolerance; handlers idempotent by event id.
- Cron routes require `Authorization: Bearer ${CRON_SECRET}` (constant-time compare) and are idempotent.

## V10. Logging and monitoring

- Log action names, ids and outcomes, never phone numbers, addresses, tokens or request bodies.
- Alert on: spikes in 403/404 on detail routes (tenant probing), contact reveals per user, failed logins (Clerk).

## Release checklist

- [ ] Cross-tenant test suite passes
- [ ] `requireVendor` used in every `(vendor)` layout, page, and action (grep check in security script)
- [ ] App DB role has least-privilege grants; `users.email` not readable
- [ ] Security headers verified on the deployed URL
- [ ] No secrets in `NEXT_PUBLIC_*`; `npm audit` clean at high
- [ ] Preview DB branches are anonymised
- [ ] Admin allowlist reviewed; admin MFA on

## V11. Payout accounts

- Owner only (`role === 'owner'` in every action; staff get a lock notice, the page never queries the table for them).
- Bank account numbers: AES-256-GCM with `PAYOUT_ENC_KEY` (32 random bytes, base64, server-only env). Stored as
  `v1.<iv>.<tag>.<ciphertext>` in `payout_accounts.account_enc`; only `account_last4` is readable. The vendor UI
  never decrypts; `decryptAccount()` exists for the future settlement job / admin tooling only.
- **Back up `PAYOUT_ENC_KEY`** (password manager / hosting secrets). Losing it makes saved account numbers
  unreadable; rotating it needs a re-encrypt script. Set the same key everywhere that must read numbers.
- Confirm-number field blocks paste; IFSC / UPI / 9–18 digit formats validated client and server side.
- Every add / edit / primary change / remove: audit row (masked) + notification to the other owners.

