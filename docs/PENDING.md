# Pending: decisions and roadmap

## Open decisions

| # | Decision | Options | Recommendation |
|---|---|---|---|
| D1 | Booking acceptance | Instant only / per-vendor request mode | Ship instant first (matches the app), add request mode in phase 2 |
| D2 | Who owns DB migrations | Client repo `scripts/migrate.js` / this repo / separate `eventmart-db` repo | Keep in client repo for now (one runner, one history); move to `eventmart-db` once both apps are live |
| D3 | Shared domain code (status machine, pricing, push) | Duplicate with twin comments / npm workspace package | Duplicate in phase 1, extract `eventmart-core` in phase 2 |
| D4 | Hosting + domain | Vercel / Render / self-host; domain TBD | Vercel; pick a domain we own (not eventmart.com) |
| D5 | Object storage for photos | **Decided 26 Nov 2026: Neon object storage**, bucket `eventmartvendor` (public read), uploads through `app/api/uploads` | Done |
| D6 | Email provider | Resend / SES / Postmark | Decide jointly with client E-items |
| D7 | Team model | Our `vendor_members` table / Clerk Organizations | Our table (doesn't affect mobile customers) |
| D8 | Commission + payouts | Flat % / per category; manual / gateway split | Needs business input before M6 |
| D9 | What happens to the old `eventMart-buss-web` (Vite) folder | Archive / delete / reuse pieces | Archive; nothing to reuse beyond ideas |

## Roadmap

**Help & support** (26 Nov 2026)
- [x] `/help` page: contact cards, searchable FAQs, quick links, "Send message" → `support_requests` + admin bell
- [x] Admin app `/support` inbox: open / resolved / all, search, reply (vendor bell + Help page), resolve, reopen
      (migration 030). Reply and resolve need the admin role
- [ ] End-to-end test of send → reply → vendor sees it (needs a throwaway admin + test vendor; not run yet)
- [ ] Set `SUPPORT_EMAIL` / `SUPPORT_PHONE` once there's a real support address and number
- [ ] Walkthrough video for Quick links (reference design had one; none exists yet)

**M0: Foundation**
- [x] Scaffold Next.js 16.4.5 (TS strict, ESLint, Tailwind v4), Roboto, brand tokens, rings loader (shadcn not added yet)
- [x] Clerk `proxy.ts` (Next 16 name for middleware) + sign-in/up pages (brand styled)
- [x] `lib/server/db.ts`, `requireVendor` (cookie = preference, membership re-checked)
- [ ] `requireAdmin`, audit helper
- [x] Migration 018 (vendor_members, 12 owners backfilled)
- [ ] Migrations 024 (audit_log), 027 (DB roles; `.env.local` currently uses the owner role)
- [x] `.env.example`, security headers
- [ ] `scripts/security-check.sh`

**M1: Orders (read)**
- [x] Shell layout, vendor switcher, dashboard KPIs, mobile bottom bar
- [x] Orders list (tabs, search) + detail (no actions)
- [ ] PII window helper (needs migration 021)
- [ ] Customer names show "Customer" when the `users` row has no first/last name (fill from Clerk via webhook)
- [ ] Migration 021 + mobile app writes the contact/address snapshot

**M2: Orders (act) + calendar**
- [ ] Status migration (requested/completed/…, cancel fields); update mobile app status handling
- [x] Vendor cancel with reason + refund row + customer push (21 Nov 2026: `orders/actions.ts`, migration 024 `cancelled_by`/`cancel_reason`)
- [ ] Mark completed; auto-complete cron
- [x] Calendar (Teams-style Day / Week / Month): app + vendor bookings, all-day lane + hourly grid, now-line
- [x] Vendor (walk-in / phone) bookings from the calendar, same availability + capacity rules as the app (migration 019)
- [x] Per-day available/unavailable switch with note, date-range blocking (≤ 3 months), daily capacity (owner only)
- [x] `audit_log` (migration 020) written for bookings, availability and capacity changes
- [ ] Edit / cancel a vendor booking; drag to reschedule
- [ ] Rate limit vendor mutations (DB-backed)

**M3: Storefront**
- [x] Packages CRUD + reorder + visibility (26 Nov 2026: Business details → Packages; `packages.is_active`, migration 025)
- [x] Profile, policies, highlights, service areas, map location, cover + gallery uploads (26 Nov 2026: Business details tabs)

**Identity split (option A)**
- [x] Separate "EventMart Business" Clerk app; `vendor_users` + migration 021; legacy owner claims prepared (12)
- [x] Branded sign-in/up ("EventMart Business"), note that it's separate from the app account
- [ ] Owner signs up on the portal with the same email (15+ char password) → 12 businesses re-link (user testing)
- [ ] Clerk `user.deleted` / `user.updated` webhook → disable `vendor_users` + release memberships (needs a public URL)
- [ ] Rotate the vendor Clerk secret key (it was shared in chat) before any non-dev use
- [ ] Mobile app: "Are you a vendor? Go to EventMart Business" link once the portal has a URL

**M4: Onboarding + admin**
- [x] No-business notice + create-business form (`/onboarding`); extra businesses at `/business/new`; edit at `/business`
      (owner only, staff read-only). New businesses start `pending` (hidden in the app) with an "in review" banner
- [x] Business switcher menu: all of the user's businesses (search when > 6, status, role), Business details, Create new business
- [ ] Admin approve / reject / suspend screens. Stopgap: `node --env-file=.env.local scripts/set-business-status.mjs --pending`
      then `… <id> alive`
- [ ] Notify the owner (email) when a business is approved
- [x] Business photos / gallery / policies / highlights (26 Nov 2026)
- [ ] Team invites, roles

**M5: Inbox**
- [ ] Enquiries inbox + replies (mobile app shows replies)
- [x] Reviews page + public reply (migration 026, 26 Nov 2026). Customer API returns the reply
- [ ] Mobile: list written reviews with the business reply (app only shows the rating badge today)
- [ ] Vendor notifications bell (026); email alerts (needs D6)

**M6: Money**
- [x] Payments page: payout accounts (bank/UPI, encrypted, migration 027) + payment history (26 Nov 2026)
- [ ] Payout statements / automatic settlements (needs D8 + gateway); verify bank accounts (penny drop)
- [ ] Real payment gateway (joint with client)

**Phase 2**
- [ ] Request mode (D1) with 24 h expiry
- [ ] RLS, owner MFA required, contact reveal limits
- [ ] Analytics (views → bookings funnel), CSV export (no PII), dark mode, web push

## Client-repo changes this project needs

Tracked here so they aren't forgotten in `../newEMApple`:
- Hide non-`active` vendors everywhere (verify each query)
- Write `contact_name`, `contact_phone`, `event_address` on booking
- Handle new statuses (`requested`, `declined`, `expired`, `completed`) in booking screens and notifications
- Show vendor replies on reviews and enquiries
- "Write a review" unlocks on `completed`
