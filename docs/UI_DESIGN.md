# UI design

The vendor app is a **work tool**: dense, fast, scannable, desktop-first but fully usable on a phone
(vendors check orders on the go). It shares the brand with the mobile client so the system feels like one
product, but uses neutral surfaces so data, not decoration, carries the screen.

## Current look: "night console" (Nov 2026)

Implemented from a dark dashboard reference. Tokens live in `app/globals.css` `@theme`.

- Dark-only for now: page `ink #0A0F1E`, sidebar `rail #0F1628`, cards `card #131B30` (28px radius, hairline
  `line` border, top sheen via `.card`), raised controls `card-2 #1A2440`, text `fg #E8ECF6` / `muted #8C95AD`.
- Font: **Outfit** (geometric, matches the reference). The mobile app stays on Roboto.
- Pills (`--color-pill`: `#E6EAF5` in dark mode, brand `#A4243B` in light mode; text `text-ink`) are primary controls: buttons, sidebar active item, business switcher, current breadcrumb, tooltips. Business detail tabs use `#FCDFE5` (brand tint) for the sliding active pill.
- Sidebar: icon rail **68px** collapsed, **224px** expanded with labels. Toggle button at the bottom or **⌘B / Ctrl+B**;
  saved in the `em_sidebar` cookie (UI preference only) so the server renders the right width. Mobile: floating bottom bar.
- Top bar: breadcrumbs (`components/Breadcrumbs.tsx`, built from the URL: Dashboard › Businesses › <name> › Photos; on phones only the section and current page), bell (dot = bookings in the last 48 h), user, business switcher.
- Dashboard: Bookings value chart (striped monthly bars + running-total line, one ₹ axis, range pills
  1 year / 6 months / 3 months, hover/arrow-key tooltip, hidden data table), Next event card (burgundy→navy gradient),
  Recent bookings, By service (segmented bar).
- Chart colors were validated with the dataviz palette checker on `#131B30` (dark): bars `#5B8DEF`, line `#E5628A`;
  service mix uses `#3987E5 / #D95926 / #199E70 / #C98500` in that fixed order (hall, menu, service, other).
- Status pills: tinted fill + light text (`emerald` confirmed, `sky` completed, `rose` cancelled, `amber` requested).

## Brand tokens (same values as the client app)

| Token | Value | Use |
|---|---|---|
| `brand` | `#A4243B` | Primary buttons, active nav item, links, focus ring |
| `brand-secondary` | `#EFB8C8` | Accents, selected calendar day, chart secondary |
| `brand-tint` | `#FCDFE5` | Hover rows, selected chips, subtle highlights |
| `star` | as client `text-star` | Rating stars |
| neutrals | Tailwind `zinc` | Surfaces, borders, text |

Define them as CSS variables in `app/globals.css` and map shadcn's `--primary` to `brand`, so all shadcn
components pick up the brand. Dark mode: phase 2 (tokens are variables, so it's a palette swap).

Font: **Roboto** via `next/font/google` (same family as the mobile app), with tabular numbers for money and dates
(`font-variant-numeric: tabular-nums`).

## Layout

```
┌───────────────┬──────────────────────────────────────────────┐
│ EM EventMart  │  Orders                    [search] [🔔] [👤]│
│ Vendor        ├──────────────────────────────────────────────┤
│               │  [Upcoming] [Requests 2] [Completed] [Cancel]│
│ ▸ Dashboard   │  ┌────────────────────────────────────────┐  │
│ ▸ Orders   3  │  │ Date     Ref     Customer  Guests Total │  │
│ ▸ Calendar    │  │ 12 Dec   EM-8F2  Priya S.  250  ₹1.8L   │  │
│ ▸ Packages    │  │ …                                      │  │
│ ▸ Storefront  │  └────────────────────────────────────────┘  │
│ ▸ Enquiries   │                                              │
│ ▸ Reviews     │                                              │
│ ▸ Payments    │                                              │
│ ─────────     │                                              │
│ ▸ Team        │                                              │
│ ▸ Settings    │                                              │
│ [Vendor ▾]    │                                              │
└───────────────┴──────────────────────────────────────────────┘
```

- Sidebar 248 px on ≥1024 px, collapsible to icons; below 768 px it becomes a sheet behind a hamburger,
  and the 4 most-used items (Dashboard, Orders, Calendar, Enquiries) show as a bottom bar (mirrors the
  client app's floating tab bar).
- Content max width 1280 px, 24 px gutter (16 px on phones).
- Vendor switcher at the sidebar bottom (only when the user belongs to more than one vendor).
- Logo: the same "EM" monogram (rose ring on burgundy) as the app icon.

## Screens (key content)

| Screen | Content |
|---|---|
| Dashboard | KPI cards (upcoming bookings, this month's revenue, pending requests, rating), "Today" list, next 7 days timeline, alerts (unanswered enquiries, profile incomplete) |
| Orders | Tabs by status with counts, date range, search by ref/customer, table → card list on mobile |
| Order detail | Header (ref, status chip, event date), line items + totals, payments ledger, customer block (name/phone per PII rules, call/WhatsApp buttons), notes, timeline (from audit_log), action bar: Mark completed / Cancel / Accept / Decline |
| Calendar | Month grid; each day shows bookings used/capacity; click day → side panel (bookings, block toggle, note) |
| Packages | Sortable list (drag to reorder), visibility toggle, edit drawer with live price preview as the customer sees it |
| Storefront | Form sections + a phone-frame preview of the mobile vendor page |
| Enquiries / Reviews | Two-pane inbox (list + detail) |
| Payments | Ledger table, payout statements, totals |

## Components and patterns

- shadcn/ui: Button, Input, Select, Dialog, Sheet, Tabs, Table, Badge, Tooltip, DropdownMenu, Calendar, Sonner (toasts).
- **Status chip** colors (same meaning as client `StatusChip`):
  `requested` amber · `confirmed` green · `completed` zinc · `cancelled` red · `declined` red outline · `expired` zinc outline.
  Always text + color, never color alone.
- **Destructive actions** (cancel booking, remove member, delete package) use a confirm dialog that states the
  consequence ("The customer is refunded ₹45,000 and notified"), and a required reason where the workflow says so.
- **Loading**: the brand wedding-rings loader, ported from the client's `RingsLoader` to an SVG/CSS component,
  for full-page and button-busy states; skeleton rows for tables. Use `loading.tsx` per route segment.
- **Empty states**: illustration-free, one sentence + one action ("No bookings yet. Share your storefront link").
- **Errors**: `error.tsx` per segment with retry; form errors inline under fields; toasts only for success/background events.
- Money: `₹1,80,000` (Indian grouping, via the shared `formatINR`); compact `₹1.8L` only in KPI cards and charts.
- Dates: `12 Dec 2026` in tables, `Sat, 12 Dec` in calendars; event dates never time-zone shifted.

## Accessibility

WCAG 2.1 AA: brand on white is 7.6:1 (fine for text); never put text on `brand-secondary` below 18 px bold.
Every action is keyboard-reachable; tables have proper headers; dialogs trap focus (Radix does this);
visible focus ring in `brand`. Targets ≥ 40 px on touch layouts.

## Light and dark theme (added 21 Nov 2026)

Both web apps (vendor portal, admin console) support **Light / Dark / System**, chosen with the sun/moon button in the
top bar (also on the sign-in pages) and remembered in the `em_theme` cookie. Dark stays the default.

- Components are written once, for dark. Light mode is done in `app/globals.css` by switching tokens on
  `<html data-theme="light">`: surfaces (`ink`, `card`, `card-2`, `rail`, `line`, `fg`, `muted`, `pill`), the chart
  colors (light steps, validated on white), and `--color-white`, which becomes the dark ink, so `text-white` and
  `bg-white/[x]` overlays turn into dark text and soft dark tints. Pale tints used as text (`rose/amber/emerald/sky`
  100–300) are re-stepped darker.
- `text-snow` is always white: use it for text on a solid colored fill (rose-500 buttons, notification badges, the
  highlighted bar / today chip). `.theme-dark` keeps a subtree dark (burgundy brand cards, the sign-in brand panel).
- Charts take colors from CSS variables (`var(--color-viz-…)`, `var(--color-card)`), never hex.
- `lib/theme.ts` holds the cookie name and the tiny boot script that sets `data-theme` before first paint (no flash).
  It and `components/ThemeToggle.tsx` are twins of the admin app's copies.

## Back navigation

- Pages reached from somewhere else (New business, order details) start with `<BackButton fallback="…" />`
  (`components/BackButton.tsx`). It returns to the previous portal page, or to `fallback` when the page was opened
  directly (new tab, bookmark, notification). Top-level sidebar pages don't get one.
- Forms that can lose work set `data-dirty="true"` while they have unsaved edits; Back and Cancel then ask before leaving,
  and closing the tab shows the browser's warning. `BusinessForm` does this; pass `cancelTo` to show its Cancel button.
- Onboarding has no portal page behind it, so its back control is "Back to sign in" (signs out).

## Status banners

The review / live banners at the top of every page (`app/(vendor)/layout.tsx`) have a × (`components/DismissibleBanner.tsx`).
Closing one stores its key (`<business id>:<status>:<last admin action>`) in the `em_banners_closed` cookie, so it stays
hidden on every page and after reload, and shows again only when that business's status or the admin decision changes.
