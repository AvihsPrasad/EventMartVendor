# EventMart vendor portal: API reference

Everything the vendor portal exposes over HTTP: two route handlers (the notification bell) and the **server actions**
its pages call for every change. Server actions are POST requests that Next.js wires up from the UI; they aren't a
public REST API (you call them from components, not with curl), but they are this app's write API, so their inputs,
rules and results are listed here. Keep this file in step when one changes.

Related: [customer app API](../../newEMApple/docs/API.md) · [admin console API](../../EventMartAdmin/docs/API.md).

## Conventions

| | |
|---|---|
| **Base URL** | Dev: `http://localhost:3000` |
| **Auth** | Clerk session cookie from the **EventMart Business** Clerk app (vendor accounts, not customer accounts). `proxy.ts` sends signed-out requests to `/sign-in`; every action then calls `requireVendor()`, which resolves the vendor user, checks membership and picks the **active business** (cookie `em_vendor`). The business id is never taken from the request. |
| **Roles** | `owner` or `staff` per business (`vendor_members`). Owner-only actions say so. |
| **Action results** | Actions return `{ ok: true, message, … }` or `{ ok: false, error, field? }`; they don't throw for user errors. Show `message` / `error` as-is. |
| **Audit** | Every change writes an `audit_log` row (actor = vendor user id, `actor_type 'vendor_user'`). |
| **Dates & money** | `YYYY-MM-DD` dates (India time), times `HH:MM`, rupees as numbers. |

## Index

| Kind | Name / path | What it does |
|---|---|---|
| GET | [`/api/notifications`](#get-apinotifications) | My bell: latest 30 notifications + unread count |
| POST | [`/api/notifications`](#post-apinotifications) | Mark all my notifications read |
| GET | [`/notifications/<id>`](#get-notificationsid) | Open one notification (mark read, switch business, redirect) |
| Action | [`switchVendor`](#switchvendorformdata) | Change the active business |
| Action | [`openBusiness`](#openbusinessformdata) | Open one business from the Business list |
| Action | [`createBusiness`](#createbusinessinput) | Create a business (starts in review) |
| Action | [`updateBusiness`](#updatebusinessinput) | Edit the active business (owner) |
| Action | [`createVendorBooking`](#createvendorbookinginput) | Add a walk-in / phone booking |
| Action | [`cancelBooking`](#cancelbookinginput) | Cancel a confirmed booking with a reason (refund recorded) |
| Action | [`setDayAvailability`](#setdayavailabilityinput) | Open or block one date |
| Action | [`setRangeAvailability`](#setrangeavailabilityinput) | Open or block up to 92 days |
| Action | [`setDailyCapacity`](#setdailycapacityinput) | Max non-hall bookings per day (owner) |
| POST | [`/api/uploads`](#post-apiuploads) | Upload a photo: gallery, cover or package (owner) |
| Action | [`updateDetails`](#updatedetailsinput) | Highlights and policies (owner) |
| Action | [`updateLocation`](#updatelocationinput) | Map location (owner) |
| Action | [`removePhoto` / `movePhoto` / `setCover` / `removeCover`](#gallery-and-cover) | Manage the gallery and cover (owner) |
| Action | [`savePackage`](#savepackageinput) | Add or edit a package (owner) |
| Action | [`setPackageActive` / `movePackage` / `deletePackage`](#hide-reorder-delete-packages) | Hide/show, reorder, delete packages (owner) |

Page URLs and their query parameters are listed [at the end](#page-urls).

---

## Notification bell

### GET /api/notifications

The signed-in vendor user's latest 30 notifications across all their businesses, plus the unread count. The bell
calls it every 30 seconds and when the tab regains focus; anything new also pops up as a toast.

```bash
curl http://localhost:3000/api/notifications -H "Cookie: __session=…"
```
```json
{
  "unread": 2,
  "items": [
    { "id": "184", "kind": "booking.new", "title": "New booking from Asha R.",
      "body": "12 Dec 2026 · ₹2,10,000 · ref EM9X2K4P", "read": false,
      "at": "2026-11-21T09:30:02.000Z", "context": "Agustya Convention Hall" }
  ]
}
```
`context` is the business the notification is about. Customer names are always "First L." (privacy rule).
`401 { "error": "Signed out" }` without a vendor session.

Notification `kind` values the vendor portal receives:

| kind | Sent when |
|---|---|
| `booking.new` | A customer booked in the app |
| `booking.cancelled_by_customer` | A customer cancelled |
| `booking.cancelled_by_vendor` | Someone on the team cancelled (sent to the rest of the team) |
| `booking.added_by_team` | A teammate added a walk-in booking |
| `calendar.day_full` | A date reached its daily booking limit |
| `calendar.daily_digest` | Events today / tomorrow (once a day, when the portal is opened) |
| `review.new` | A customer reviewed the business |
| `business.submitted` | A new business was created (in review) |
| `business.approve` / `business.reject` / `business.suspend` / `business.reactivate` | EventMart decided on the business (reject / suspend include the reason) |
| `team.access_granted` | You were linked to a business as owner or staff |

### POST /api/notifications

Marks all of my notifications read.

Body: `{ "action": "read_all" }`

```json
{ "ok": true }
```
`400 { "error": "Unsupported" }` for any other body.

### GET /notifications/\<id\>

Opens one notification: marks it read, switches the active business to the one it is about (only if I'm a member),
then redirects (`307`) to its link, e.g. `/orders/EM9X2K4P`. Unknown ids, or ids that aren't mine, redirect to
`/dashboard`.

---

## Server actions

Call them from client components, e.g. `const res = await createVendorBooking({...}); if (!res.ok) show(res.error);`

### switchVendor(formData)

`app/actions.ts`. Makes another business active. Form field `vendorId`. Ignored unless I'm a member. Sets the
`em_vendor` cookie and redirects to `/dashboard`.

```tsx
<form action={switchVendor}><input type="hidden" name="vendorId" value="12" /><button>Switch</button></form>
```

### openBusiness(formData)

`app/actions.ts`. Used by the cards on `/business`. Fields `vendorId` and optional `tab`
(`photos` · `details` · `packages`). Members only (otherwise back to `/business`). Makes the business active
(every edit on the details page is scoped to the active business) and redirects to `/business/<vendorId>`.
Opening `/business/<id>` directly for a business that isn't active submits this automatically.

```tsx
<form action={openBusiness}><input type="hidden" name="vendorId" value="12" /><button>Open</button></form>
```

### createBusiness(input)

`app/business/actions.ts`. Creates a business I own, with status `pending` (hidden from customers until EventMart
approves it), then makes it active. Up to 25 owned businesses.

| Field | Rule |
|---|---|
| `name` | 2–80 characters |
| `categoryId` | an existing category |
| `city` | a city from the shared list (`lib/cities.ts`) |
| `address` | 8–200 characters |
| `phone` | 10-digit Indian mobile (`+91`, spaces, dashes allowed) |
| `email` | valid email |
| `description` | ≤ 1000 characters (may be empty) |
| `serviceAreas` | ≤ 20 city names (the home city is always added) |
| `dailyCapacity` | 1–100 |

```ts
await createBusiness({
  name: "Agustya Convention Hall", categoryId: 1, city: "Ballari", address: "Cantonment, Ballari 583104",
  phone: "98765 43210", email: "hello@agustya.in", description: "AC hall for 800 guests",
  serviceAreas: ["Hosapete"], dailyCapacity: 1,
});
// → { ok: true, vendorId: 31, message: "Agustya Convention Hall created" }
// → { ok: false, error: "Enter a 10-digit Indian mobile number", field: "phone" }
```
Notifies: me ("is in review") and admins ("New business to review").

### updateBusiness(input)

Same fields and rules as `createBusiness`, applied to the active business. **Owner only.** Service areas are replaced.
If a live business changes its name, phone or category, admins are told so they can re-check it.

```ts
await updateBusiness({ ...sameFieldsAsCreate, name: "Agustya Grand" });
// → { ok: true, vendorId: 31, message: "Business details saved" }
// → { ok: false, error: "Only the business owner can change these details." }
```

### createVendorBooking(input)

`app/(vendor)/calendar/actions.ts`. A booking I took myself (walk-in or phone). Same availability and capacity rules
as app bookings: the date must be open, a hall can be booked once per day, and non-hall bookings stop at the daily
limit.

| Field | Rule |
|---|---|
| `customerName` | 1–80 characters |
| `phone` | optional 10-digit Indian mobile |
| `date` | today up to 2 years ahead |
| `start`, `end` | `HH:MM` or both `null`; end after start |
| `guests` | 1–5000 or `null` |
| `lines` | 1–20 items `{ packageId \| null, title, qty, unitPrice }` (`packageId: null` = custom item); at most one hall |
| `amountReceived` | ≤ total |
| `method` | `cash` · `upi` · `card` · `netbanking` · `bank_transfer` · `other` |
| `notes` | optional, ≤ 500 |

```ts
await createVendorBooking({
  customerName: "Ravi Kumar", phone: "9876500000", date: "2026-12-12", start: "10:00", end: "14:00", guests: 80,
  lines: [{ packageId: 433, title: "Photo package", qty: 1, unitPrice: 25000 }],
  amountReceived: 10000, method: "upi", notes: "Pay rest on the day",
});
// → { ok: true, message: "Booking EMYSMY8H created", ref: "EMYSMY8H" }
// → { ok: false, error: "You’re fully booked that day (daily capacity reached). …" }
```
Notifies: the rest of the team; "fully booked" if this filled the day.

### cancelBooking(input)

`app/(vendor)/orders/actions.ts`. Cancels a confirmed booking dated today or later (owner or staff). In one statement:
status → `cancelled`, `cancelled_by = 'vendor'`, the reason saved, a full refund row in `payments` (at most one per
booking, so a double click can't refund twice) and an audit row.

| Field | Rule |
|---|---|
| `ref` | booking ref of the active business |
| `reason` | `unavailable` · `customer_request` · `details_changed` · `duplicate` · `other` (labels in `lib/cancel-reasons.ts`) |
| `note` | optional, ≤ 300; required (≥ 5 chars) when `reason` is `other` |

```ts
await cancelBooking({ ref: "EM9X2K4P", reason: "unavailable", note: "Our hall is closed for renovation that week." });
// → { ok: true, message: "Booking EM9X2K4P cancelled. ₹52,500 refund recorded." }
// → { ok: false, error: "Past bookings can’t be cancelled." }
```
Notifies: the customer (push + in-app feed, with the reason and refund) for app bookings, the rest of the team, and
admins.

### setDayAvailability(input)

Opens or blocks one future date for new bookings (app and vendor). Existing bookings are kept.

`{ date: "YYYY-MM-DD", available: boolean, note?: string (≤120) }`

```ts
await setDayAvailability({ date: "2026-12-25", available: false, note: "Family function" });
// → { ok: true, message: "Date marked unavailable" }
```

### setRangeAvailability(input)

Opens or blocks a range of up to 92 days (past days in the range are skipped).

`{ from: "YYYY-MM-DD", to: "YYYY-MM-DD", available: boolean, note?: string (≤120) }`

```ts
await setRangeAvailability({ from: "2026-12-20", to: "2026-12-31", available: false, note: "Renovation" });
// → { ok: true, message: "12 days marked unavailable" }
```

### setDailyCapacity(input)

**Owner only.** Maximum non-hall bookings per day (halls are limited per hall). `{ capacity: 1–100 }`

```ts
await setDailyCapacity({ capacity: 3 });
// → { ok: true, message: "Daily capacity set to 3" }
```

---

## Business details (profile, photos, highlights & policies, packages)

All owner-only, audited, and applied to the active business. Code: `app/(vendor)/business/actions.ts`,
`app/api/uploads/route.ts`, `lib/server/storage.ts`.

### POST /api/uploads

Multipart form: `file` (JPEG / PNG / WebP, ≤ 5 MB, checked by its real bytes) and `purpose`:

| purpose | Effect |
|---|---|
| `gallery` | Stored and appended to the gallery (max 20 photos) |
| `cover` | Stored and set as the cover; the old cover file is deleted if nothing else uses it |
| `package` | Stored only; send the URL in `savePackage({ imageUrl })` |

```ts
const body = new FormData(); body.set("file", file); body.set("purpose", "gallery");
const res = await fetch("/api/uploads", { method: "POST", body });   // 201 { url }
```
Errors: `400` no file / bad purpose, `403` staff, `409` gallery full, `413` over 5 MB, `415` not an image,
`503` storage keys missing. Files are stored at `vendors/<businessId>/<uuid>.<ext>` in the public bucket and never
overwritten (cached for a year). Only URLs under the business's own folder can be saved.

### updateDetails(input)

`{ highlights: string[] (≤ 12, 3–120 chars each), policies: string[] (≤ 12, 3–240 chars each) }` → `{ ok, message }`

### updateLocation(input)

`{ lat, lng }` (must be inside India) or `{ clear: true }`. Stored as `vendors.location = { lat, lng }`.

### Gallery and cover

| Action | Input | Effect |
|---|---|---|
| `removePhoto` | `{ url }` | Removes it from the gallery; deletes the file if nothing else uses it |
| `movePhoto` | `{ url, direction: "up" \| "down" }` | Reorders (fails cleanly if the gallery changed meanwhile) |
| `setCover` | `{ url }` | Uses a gallery photo as the cover |
| `removeCover` | — | Clears the cover |

### savePackage(input)

Creates (no `id`) or edits (`id`) a package. Rules match the customer app's pricing (`newEMApple/lib/pricing.ts`).

| Field | Rule |
|---|---|
| `kind` | `hall` · `menu` · `service` · `rental` |
| `title` | 2–80 chars, unique per business and kind |
| `descp` | ≤ 300 chars |
| `price` | whole rupees, 0–1,00,00,000 |
| `unit` | hall: `event` · menu: `plate`/`person` · service: `event`/`person`/`day`/`item` · rental: `item`/`day`/`event` |
| `capacity` | halls only, 1–5000 guests (required) |
| `minQty` | minimum plates / guests / items / days (ignored for `event`) |
| `items` | ≤ 15 "what's included" lines |
| `imageUrl` | `null` or a URL from `/api/uploads` |

```ts
await savePackage({ kind: "hall", title: "Main hall", descp: "AC hall with stage", price: 120000, unit: "event",
  capacity: 800, minQty: 1, items: ["Stage", "AC", "2 green rooms"], imageUrl: null });
// → { ok: true, message: "Main hall added", id: 434 }
// → { ok: false, error: "You already have a hall called “Main hall”.", field: "title" }
```

### Hide, reorder, delete packages

| Action | Input | Effect |
|---|---|---|
| `setPackageActive` | `{ id, active }` | Hidden packages disappear from the customer app and can't be booked; bookings are untouched |
| `movePackage` | `{ id, direction }` | Moves it within its kind (the order customers see) |
| `deletePackage` | `{ id }` | Only for packages that were never booked; booked ones must be hidden instead |

## Reviews

`app/(vendor)/reviews/actions.ts`. Owner **and staff** may reply. One public reply per review; editing replaces it.
Only `published` reviews of the active business. Every change writes an audit row
(`review.reply`, `review.reply_edit`, `review.reply_delete`).

| Action | Input | Notes |
|---|---|---|
| `saveReply` | `{ id, reply }` (2–1000 chars) | First reply pushes the customer: "<business> replied to your review" |
| `deleteReply` | `{ id }` | Removes the reply; the customer app stops showing it |

```ts
const r = await saveReply({ id: 41, reply: "Thank you! Hope to host you again." });
// { ok: true, message: "Reply posted. Customers can see it in the app." }
```

The customer API returns the reply as `reply` / `replied_at` on `GET /(api)/reviews?vendor=<id>`.

## Payments

`app/(vendor)/payments/actions.ts`. Payout accounts are **owner only** (staff see payment history but never bank
details). Max 5 per business, exactly one `is_primary` once any exist. Full account numbers are AES-256-GCM
encrypted with `PAYOUT_ENC_KEY` before storage and never returned to the browser; audit rows and notifications
carry only `••last4` / a masked UPI id. Every change notifies the other owners (`payout.changed`).

| Action | Input | Notes |
|---|---|---|
| `addPayoutAccount` | `{ kind: "bank", holderName, ifsc, bankName?, accountNumber, confirmNumber, accountType: "savings"\|"current", makePrimary? }` or `{ kind: "upi", holderName, upiId, makePrimary? }` | First account becomes primary. `23505` → "already saved" |
| `updatePayoutAccount` | `{ id, holderName, bankName?, accountType? }` | Names only; a different number/UPI is a new account |
| `setPrimaryPayoutAccount` | `{ id }` | |
| `removePayoutAccount` | `{ id }` | Removing the primary promotes the oldest remaining one |

```ts
await addPayoutAccount({ kind: "upi", holderName: "Ravi Kumar", upiId: "ravikumar@okhdfcbank" });
// { ok: true, message: "Account added and set as primary" }
```

## Profile

`app/(vendor)/profile/actions.ts` → `updatePersonal({ firstName, lastName, phone, jobTitle, language })`. The signed-in
person's own account (any role). Name is saved to Clerk (EventMart Business) and `vendor_users`; phone (10-digit
Indian mobile), job title and language (`en kn hi te ta mr`) to `vendor_users` (migration 028). Audited as
`profile.update`. Email, password, photo, two-step login and sessions are Clerk's `<UserProfile>` on the Security tab.

## Help

`app/(vendor)/help/actions.ts` → `sendSupportMessage({ topic, subject, message })`. Any role. `topic` =
`account · listing · bookings · payments · technical · other`; subject 3–120 chars, message 10–3000. Saved to
`support_requests` (migration 029) against the active business, audited as `support.send`, and every active admin gets a
bell notification (`support.request`, link `/support?status=open#req-<id>` in the admin app). Limit 10 messages per
person per day. Admins answer in the admin app's `/support`; the reply shows under "Your messages" on `/help`
(status Open → Replied → Resolved) and in the sender's bell.

```ts
await sendSupportMessage({ topic: "listing", subject: "My business is still pending", message: "Submitted on Monday, still in review." });
// { ok: true, message: "Message sent. We'll reply within one working day." }
```

## Page URLs

| URL | Query parameters |
|---|---|
| `/dashboard` | `created=1` (just created a business), `denied=1` (role not allowed) |
| `/orders` | `tab` = `upcoming` · `past` · `cancelled` · `all`; `q` = ref or customer name |
| `/orders/<ref>` | Order detail; cancel button for confirmed future bookings |
| `/print/orders/<ref>` | Printable A4 order acknowledgement (business details, items, payments, balance, policies). No portal chrome; `print=1` opens the print dialog. Same PII rules as the order page; not a tax invoice |
| `/calendar` | `view` = `day` · `week` · `month`; `date` = `YYYY-MM-DD` |
| `/business` | List of my businesses with review status (In review / Approved / Not approved / Suspended) |
| `/business/<id>` | One business: review status + `tab` = `profile` (default) · `photos` · `details` · `packages`. 404 unless I'm a member |
| `/business/new` | Create another business |
| `/profile` | My account. `tab` = `personal` (default) · `businesses` · `security` · `activity`. `/settings` redirects here |
| `/payments` | Summary, payout methods (owner), payment history. `view` = `app` (default) · `all` · `refunds`; `q` = payment id, booking ref or customer; `sort` = `newest` · `oldest` · `highest` · `lowest`; `page` |
| `/reviews` | Reviews of the active business. `filter` = `all` · `unreplied` · `replied`; `rating` = 1–5; `sort` = `newest` · `oldest` · `highest` · `lowest`; `q` = words, reviewer name or booking ref; `page` |
| `/help` | Help centre: contact cards (email/phone from `SUPPORT_EMAIL` / `SUPPORT_PHONE`), searchable FAQs, quick links, my last 5 support messages |
| `/packages` | Redirects to `/business/<active id>?tab=packages` |
| `/onboarding` | Shown when the signed-in user has no business yet |
| `/sign-in`, `/sign-up` | Clerk forms (EventMart Business) |

## Cross-app effects

The vendor portal writes to the shared database, and some actions reach other apps directly:
- **Customer push** (cancelBooking): Expo Push API with the customer's tokens from `push_tokens`, deduped through
  `notification_log`.
- **Admin bell** (createBusiness, updateBusiness, cancelBooking): rows in `notifications` for active admins.
