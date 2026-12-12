# Workflow

How vendors, customers and EventMart staff interact across the two apps.

## Actors

| Actor | App | Can do |
|---|---|---|
| Customer | Mobile client | Browse, wishlist, book, pay (mocked), cancel, review, enquire |
| Vendor owner | Vendor web | Everything for their business, incl. team, payouts, deleting packages |
| Vendor staff | Vendor web | Orders, calendar, enquiries, reviews replies. No team/payout/bank details |
| Platform admin | Vendor web `/admin` | Approve/suspend vendors, view any order for support, issue refunds |

Customers and vendors have separate accounts (two Clerk apps); one person may use the same email on both. Business roles live in our DB (`vendor_members`),
not in the account itself.

## 1. Vendor onboarding

```mermaid
flowchart LR
  A[Sign up / sign in<br/>Clerk] --> B{Member of a vendor?}
  B -- yes --> D[Dashboard]
  B -- no --> C[Onboarding wizard]
  C --> C1[Business basics<br/>name, category, city, phone]
  C1 --> C2[Service areas + address]
  C2 --> C3[Photos + description]
  C3 --> C4[First package + price]
  C4 --> E[Submitted<br/>vendors.status = pending]
  E --> F{Admin review}
  F -- approve --> G[active<br/>visible in mobile app]
  F -- reject --> C
```

- The wizard saves after every step (draft is a `pending` vendor row), so leaving midway is fine.
- `pending` and `suspended` vendors are **never** returned by the client app's `/vendors` queries.
- Existing vendors: the 12 vendors that already have `vendors.clerk_id` get an `owner` row in
  `vendor_members` via migration backfill. The other 10 (demo/seed) stay unclaimed until an admin assigns them.
- Claiming an existing listing (a real business finds itself in the app): **phase 2**, admin-verified.

## 2. Order (booking) lifecycle

### Phase 1: instant booking (matches the mobile app today)

The mobile app confirms immediately, with a capacity/blocked-date check inside the booking transaction.

```mermaid
stateDiagram-v2
  [*] --> confirmed: customer pays (mobile)
  confirmed --> cancelled: customer cancels (mobile)
  confirmed --> cancelled: vendor cancels with reason (web)
  confirmed --> completed: vendor marks done, after event date
  confirmed --> completed: auto, event date + 2 days
  completed --> [*]
  cancelled --> [*]
```

### Phase 2: request mode (per vendor setting `booking_mode = 'request'`)

For vendors who must check before committing (custom decor, large halls):

```mermaid
stateDiagram-v2
  [*] --> requested: customer submits (no charge or token hold)
  requested --> confirmed: vendor accepts
  requested --> declined: vendor declines with reason
  requested --> expired: no response in 24 h
  requested --> cancelled: customer withdraws
  confirmed --> cancelled
  confirmed --> completed
```

- A `requested` booking **holds** the capacity slot until it's decided or expires, so two requests can't oversell.
- Reminder to the vendor at 12 h; auto-expire job at 24 h (same cron that sends client reminders).

### Rules for every transition

| Transition | Who | Side effects |
|---|---|---|
| → cancelled (vendor) | owner/staff | Reason required (dropdown + text). Full refund row in `payments` (`kind='refund'`). Push to customer. Audit row. Counts toward vendor cancellation rate. |
| → cancelled (customer) | customer | Refund per vendor policy (phase 1: full). Vendor gets an in-app + email alert. |
| → completed | owner/staff, or system | Only on/after `event_date`. Unlocks "Write a review" for the customer. |
| → confirmed (request mode) | owner/staff | Capacity re-checked in the same transaction. Push to customer. |
| → declined / expired | vendor / system | Hold released. Push to customer with alternatives link. |

Status changes happen in **one transaction**: lock the booking row (`SELECT … FOR UPDATE`), check the
current status allows the transition, update, write `payments`/`audit_log`, then send notifications
after commit (non-fatal, deduped through `notification_log`).

## 3. Daily vendor workflows

| Workflow | Screens | Data |
|---|---|---|
| See what's coming | Dashboard: today, next 7 days, new since last visit | bookings |
| Work an order | Orders list (filters: status, date range, search ref/name) → order detail: lines, guests, notes, customer contact (if allowed), timeline | bookings, payments, audit_log |
| Manage availability | Calendar: month view with bookings per day, block/unblock days, per-day note, daily capacity | vendor_availability, vendors.daily_capacity |
| Pricing & packages | Packages: create/edit/reorder/hide, price, unit, min qty, capacity, items, image | packages |
| Storefront | Business profile, description, highlights, policies, gallery, service areas | vendors, vendor_service_areas |
| Customer conversations | Enquiries inbox: reply, mark closed; convert to booking (phase 2) | enquiries |
| Reputation | Reviews: read, one public reply per review, report abuse | reviews |
| Money | Payments: per booking ledger, refunds, payout statements (read-only) | payments, payouts |
| Team | Invite by email, set role, remove (owner only) | vendor_members, vendor_invites |

## 4. Notifications (who hears what)

| Event | Customer (mobile) | Vendor (web) |
|---|---|---|
| New booking | Push: "Booking confirmed" (exists today) | Email + in-app bell + optional web push |
| Customer cancels | Push (exists today) | Email + in-app |
| Vendor cancels | Push + email (reason, refund amount) | Audit only |
| Request accepted / declined / expired | Push | — |
| Request waiting 12 h | — | Email reminder |
| New enquiry / review | — | In-app + daily digest email |
| Marked completed | Push: "How was it? Leave a review" | — |

Customer push reuses the client repo's `push_tokens` + Expo Push flow (see client `docs/PUSH_NOTIFICATIONS.md`).
Email is not built yet in either app (client `docs/PENDING.md` E1–E15); vendor email shares that provider.

## 5. Admin workflows (minimal, phase 1)

- Vendor queue: pending vendors → review details → approve / reject with note.
- Suspend / reactivate a vendor (hides from app, keeps existing bookings visible to both sides).
- Look up any booking by ref for support; perform refunds/cancellations on a customer's behalf (audited).
