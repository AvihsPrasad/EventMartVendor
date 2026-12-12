# Architecture

## 1. System view

```mermaid
flowchart TB
  subgraph Client["Mobile client (../newEMApple)"]
    RN[Expo app] --> API["expo-router +api.ts routes"]
  end
  subgraph Vendor["Vendor web (this repo)"]
    UI[Next.js Server Components] --> SA[Server Actions]
    UI --> RQ[Server-only queries]
    CRON[Route Handlers: cron / webhooks]
  end
  Clerk[(Clerk: one instance)]
  DB[(Neon Postgres: one DB)]
  Push[Expo Push → FCM / APNs]
  Mail[Email provider — TBD]
  Store[Object storage — TBD]

  RN -- session token --> Clerk
  UI -- session cookie --> Clerk
  API --> DB
  SA --> DB
  RQ --> DB
  CRON --> DB
  SA --> Push
  API --> Push
  SA --> Mail
  SA -- signed upload URL --> Store
```

- **Shared:** DB, Clerk users, push tokens, notification log, domain rules (pricing, capacity, status transitions).
- **Separate:** codebases, deploys, DB roles (each app gets its own Postgres role with least privilege).
- The vendor app never calls the mobile app's API, and vice versa. They meet only at the DB.
  Cross-app effects (e.g. "vendor cancelled → customer push") are done by whichever app makes the change.

### Shared code (until a package exists)

Logic that must behave identically in both apps (status transitions, capacity check, pricing, push send)
is duplicated deliberately in phase 1 and listed in PENDING.md (D3). Each copy carries a header comment
naming its twin, so a change to one prompts a change to the other. Long term: an `eventmart-core` package
(TypeScript, no framework deps) consumed by both repos.

## 2. Next.js app layout (planned)

```
app/
  (auth)/sign-in/[[...sign-in]]/page.tsx
  (auth)/sign-up/[[...sign-up]]/page.tsx
  onboarding/                     # wizard for users with no vendor membership
  (vendor)/layout.tsx             # requireVendor(), sidebar shell, vendor switcher
    dashboard/page.tsx
    orders/page.tsx               # list with filters (searchParams)
    orders/[ref]/page.tsx         # detail + actions
    calendar/page.tsx
    packages/page.tsx, packages/[id]/page.tsx, packages/new/page.tsx
    storefront/page.tsx           # profile, gallery, policies, service areas
    enquiries/page.tsx
    reviews/page.tsx
    payments/page.tsx
    team/page.tsx                 # owner only
    settings/page.tsx             # booking mode, notification prefs
  admin/                          # platform admins only (separate guard)
    vendors/page.tsx, vendors/[id]/page.tsx, bookings/page.tsx
  api/
    cron/expire-requests/route.ts # protected by CRON_SECRET
    cron/auto-complete/route.ts
    webhooks/clerk/route.ts       # user.updated/deleted → users table (svix-verified)
middleware.ts                     # clerkMiddleware, protects all but sign-in/up
lib/
  server/db.ts                    # neon client, import "server-only"
  server/auth.ts                  # requireVendor, requireAdmin
  server/queries/*.ts             # read functions, all take vendorId
  server/actions/*.ts             # "use server" mutations
  server/audit.ts, server/push.ts, server/contact.ts (PII window)
  domain/*.ts                     # pure: status machine, pricing, dates (twins of client lib/)
  validation/*.ts                 # Zod schemas
components/ui/*                   # shadcn
components/*                      # app components
```

### Request flow

1. `middleware.ts` (Clerk) rejects unauthenticated requests before rendering.
2. `(vendor)/layout.tsx` calls `requireVendor()`. No membership → redirect `/onboarding`. Suspended → read-only banner.
3. Pages call `lib/server/queries/*` with `vendorId` from step 2. No client-side data fetching for protected data.
4. Forms post to Server Actions. Each action: `requireVendor()` → Zod parse → transaction → `audit_log` →
   `revalidatePath()` → notifications after commit.

### Active vendor

A user may belong to several vendors (an agency with two halls). The active vendor id is kept in an
**httpOnly cookie**, and `requireVendor()` re-checks membership on every request; the cookie is only a
preference, never the authority.

## 3. Data model

### Existing tables the vendor app uses

| Table | Vendor app use |
|---|---|
| `vendors` (`v_id`, brandname, cat_id, city, status, rating*, review_count*, highlights, policies, gallery, daily_capacity, clerk_id) | Storefront, settings. *rating fields are trigger-maintained, read-only |
| `packages` (vendor_id, kind, title, price, unit, capacity, min_qty, items, image_url, sort_order) | Packages CRUD |
| `bookings` (ref, user_clerk_id, vendor_id, event_date, guests, lines, total, pay_option, amount_paid, status, hall_package_id, notes, cancelled_at, event_id) | Orders |
| `payments` (booking_id, kind, amount, method, status, gateway, gateway_ref) | Ledger, refunds |
| `vendor_availability` (vendor_id, day, status, note) | Calendar blocks |
| `vendor_service_areas` (vendor_id, city) | Where the vendor appears in city filters |
| `reviews`, `enquiries` | Inbox, replies |
| `users` (clerk_id, firstname, lastname) | Customer name on orders (never email) |
| `push_tokens`, `notification_log` | Customer push after vendor actions |

### Schema changes (steps in the client repo's `scripts/migrate.js`)

Applied (step ids are final):

| Step | Change | Why |
|---|---|---|
| `018_vendor_members` | `vendor_members(vendor_id, user_clerk_id, role owner/staff, created_at, PK)` + 12 owners backfilled from `vendors.clerk_id` | Authority for `requireVendor` |
| `019_vendor_bookings` | `bookings`: `source` ('app' / 'vendor'), `created_by_clerk_id`, `contact_name`, `contact_phone`, `start_time`, `end_time` (both or neither, end > start); `user_clerk_id` nullable (required when source = 'app'); payment method also allows `cash`, `bank_transfer`, `other` (bookings + payments) | Walk-in / phone bookings from the vendor calendar, with optional times |
| `020_audit_log` | `audit_log(id, actor_id, vendor_id, action, entity, entity_id, before, after, created_at)` + index (vendor_id, created_at desc) | Accountability for every vendor mutation |
| `021_vendor_users` | `vendor_users(id, clerk_id UNIQUE, email, firstname, lastname, status active/disabled)`; `vendor_members`: surrogate `id`, `vendor_user_id` → vendor_users, `pending_email` (claim), `user_clerk_id` nullable (legacy); `bookings.created_by_vendor_user_id` (replaces `created_by_clerk_id`); `audit_log.actor_type` (vendor_user / customer / admin / system / legacy) | Separate vendor identities (decision below) |

### Identity: two Clerk applications (decided Nov 2026)

- **EventMart** (customers, mobile app) → `users.clerk_id`. **EventMart Business** (vendor portal) → `vendor_users.clerk_id`.
  Same email/password may exist in both; they are independent accounts (password, sessions, MFA, deletion).
- The two id spaces are never compared or joined. Vendor tables reference `vendor_users.id`, never `users`.
- `requireVendor()` → `getVendorUser()` upserts `vendor_users` from the signed-in Clerk user, then claims memberships whose
  `pending_email` equals the account's **verified** primary email (audited as `membership.claim`). Used for the legacy
  owner migration (`scripts/prepare-legacy-claims.mjs`) and later for team invites.
- Deleted Clerk account (stopgap until the `user.deleted` webhook): when a new account signs in with the same verified email,
  older rows whose Clerk user returns 404 are disabled and their memberships re-claimed (audited `vendor_user.release`).
- `vendors.clerk_id` is retired (new businesses leave it NULL); ownership lives only in `vendor_members`.

Planned (numbers assigned when applied):

| Change | Why |
|---|---|
| `vendor_invites(id, vendor_id, email, role, token_hash, invited_by, expires_at, accepted_at)` | Team invites (store only a hash of the token) |
| `bookings`: status CHECK `requested, confirmed, completed, cancelled, declined, expired`; `cancelled_by`, `cancel_reason`, `completed_at`, `decided_at`, `expires_at` | Vendor lifecycle |
| `bookings`: `event_address jsonb`; mobile app fills `contact_name` / `contact_phone` at booking time | Vendors need where/who for app bookings (PII window, SECURITY.md V3) |
| `vendors`: `status CHECK ('pending','active','suspended','rejected')`, `booking_mode`, `review_note` | Onboarding + request mode |
| `reviews`: `vendor_reply`, `vendor_replied_at` | Public reply |
| `payouts(...)` | Payout statements (read-only for vendors) |
| `vendor_notifications(...)` | In-app bell for vendors |
| DB roles `em_client_app`, `em_vendor_app` with least-privilege grants | Least privilege |

### Calendar rules (shared with the mobile app)

- A booking (app or vendor) is accepted only if the day has no `vendor_availability` row, and for non-hall bookings
  the day's confirmed non-hall count is below `vendors.daily_capacity`. Halls are limited per hall per day by
  `bookings_hall_date_key`. Both apps run this inside `pg_advisory_xact_lock(vendor_id, YYYYMMDD)`.
  Twins: client `app/(api)/bookings+api.ts` POST and vendor `app/(vendor)/calendar/actions.ts` `createVendorBooking`.
- Marking a day unavailable blocks new bookings only; existing bookings stay confirmed.
- Bookings with `start_time` render in the hourly grid; app bookings (no time) render in the "All day" lane.
- `scripts/send-reminders.js` only notifies `source = 'app'` bookings (vendor bookings have no app user).

The mobile app must be updated alongside: status filters (show `requested`/`declined`), writing the
contact/address snapshot, and hiding non-`active` vendors (it already filters on status, verify per query).

### Key queries (shape, not final)

```ts
// Always scoped: vendorId comes from requireVendor(), never from input.
const rows = await sql`
  SELECT b.ref, b.event_date, b.guests, b.total, b.status, b.created_at,
         u.firstname, u.lastname
  FROM bookings b JOIN users u ON u.clerk_id = b.user_clerk_id
  WHERE b.vendor_id = ${vendorId}
    AND b.event_date BETWEEN ${from} AND ${to}
    AND (${status}::text IS NULL OR b.status = ${status})
  ORDER BY b.event_date, b.created_at
  LIMIT ${limit} OFFSET ${offset}`;
```

Status changes use `sql.transaction` with a row lock and a guarded update
(`UPDATE … WHERE id = ${id} AND vendor_id = ${vendorId} AND status = ${expectedFrom} RETURNING …`) so a
concurrent customer cancel and vendor complete can't both win.

## 4. Integrations

| Concern | Choice | Notes |
|---|---|---|
| Auth | Clerk (`@clerk/nextjs`), **separate "EventMart Business" application** (see Identity) | Team membership is in our DB (`vendor_members`), not Clerk Organizations |
| Push to customers | Expo Push API, same as client `lib/server/push.ts` | Dedupe via `notification_log.key` (e.g. `vendor-cancel:<bookingId>`) |
| Vendor alerts | In-app (`vendor_notifications`) now; email when provider chosen; web push later | |
| Email | TBD (Resend / SES / Postmark) | Shared with client E-items |
| File uploads | TBD (Vercel Blob / S3 / Neon object storage / Cloudinary) | Signed direct upload from browser, server validates type/size, stores URL in `vendors.gallery` / `packages.image_url` |
| Cron | Vercel Cron → `/api/cron/*` with `Authorization: Bearer CRON_SECRET` | expire requests (hourly), auto-complete (daily), reminders |
| Payments | Mocked today (client checkout). Real gateway (Razorpay) + payouts is a joint client/vendor project | |
| Observability | Vercel logs + Sentry (no PII in events) | |

## 5. Environment variables

| Var | Public? | Use |
|---|---|---|
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | yes | Clerk client |
| `CLERK_SECRET_KEY` | **no** | Clerk server |
| `CLERK_WEBHOOK_SECRET` | **no** | Verify Clerk webhooks |
| `DATABASE_URL` | **no** | Neon, using the `em_vendor_app` role (not the owner role) |
| `CRON_SECRET` | **no** | Protect cron routes |
| `EXPO_ACCESS_TOKEN` | **no** | Only if Expo enhanced push security is on |
| `ADMIN_CLERK_IDS` | **no** | Comma list of platform admin user ids (phase 1; later a DB table) |
