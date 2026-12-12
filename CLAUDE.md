# EventMart Vendor — project guide

Vendor-facing web app of the EventMart system. Vendors manage their business profile, packages,
availability and the orders customers place in the mobile client app (`../newEMApple`).
Both apps share **one Neon database** (one system), but use **separate Clerk applications**: customers sign in to
"EventMart", vendors to "EventMart Business". Same email/password may be used on both; they are different accounts.

| File | Read it when |
|---|---|
| [docs/WORKFLOW.md](docs/WORKFLOW.md) | Anything touching onboarding, order status, cancellations, availability |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Adding routes, server actions, DB queries or tables |
| [docs/API.md](docs/API.md) | Every route handler and server action, with inputs and examples. Update it when one changes |
| [docs/UI_DESIGN.md](docs/UI_DESIGN.md) | Any UI work |
| [docs/SECURITY.md](docs/SECURITY.md) | Auth, data access, customer PII, uploads, env vars, before any release |
| [docs/PENDING.md](docs/PENDING.md) | Open decisions and roadmap. Update it when something finishes |
| `../newEMApple/docs/ARCHITECTURE.md` | Shared DB schema and the client app's API (source of truth for the schema today) |

## Stack (planned)

- Next.js **16.4.5** (App Router, Turbopack), React 19.3, TypeScript `strict`. Next 16 differs from older docs:
  read `node_modules/next/dist/docs/` first. Middleware is `proxy.ts`; `params`/`searchParams` are Promises
  (use the global `PageProps<"/route">` types; run `npx next typegen`). `cacheComponents` is **off** (all pages are per-vendor).
- Clerk Core 3 (`@clerk/nextjs` 7.9): `<SignedIn>/<SignedOut>` are removed, use `<Show when="signed-in">`.
- Server Components by default; mutations via **Server Actions**; Route Handlers only for webhooks/cron
- Auth: `@clerk/nextjs` with the **EventMart Business** Clerk app (not the mobile app's), `clerkMiddleware` protects everything except `/sign-in`, `/sign-up`
- DB: `@neondatabase/serverless`, tagged-template queries only, **server-only** modules (`import "server-only"`)
- Validation: Zod on every action/handler input
- UI: Tailwind CSS + shadcn/ui (Radix), lucide icons, TanStack Table for lists, Recharts for charts
- Hosting: Vercel (or any Node host); preview deploys per branch

## Hard rules

- **Vendor accounts are a separate Clerk app ("EventMart Business")** from the customer app. Vendor identities live in
  `vendor_users`; never use or compare customer `users.clerk_id` in vendor code.
- **Every data access goes through `requireVendor()`** (`lib/server/auth.ts`). It resolves the vendor account
  (`vendor_users`), checks `vendor_members` and returns `{ vendorUser, actorId, vendorId, role }`. Every query filters on
  that `vendorId`; audit rows use `actorId` with `actor_type 'vendor_user'`.
  Never take `vendorId` from the URL, form or body as the authority.
- Role checks for owner-only actions (payout details, team, delete package) use `requireVendor({ role: "owner" })`.
- SQL: Neon tagged templates only (`` sql`... ${v}` ``). No string-built SQL, no `sql(someString)`.
- Validate all input with Zod; return typed errors, never raw DB/Clerk errors.
- Customer PII: only via the `bookingContact()` helper, which enforces the visibility window (SECURITY.md).
  Never select `users.email` for vendors.
- Write an `audit_log` row for every vendor mutation (status changes, prices, availability, team).
- Schema changes: **not in this repo yet**. They go in `../newEMApple/scripts/migrate.js` as a new numbered step
  until the shared migrations decision in PENDING.md is made. This app's DB role must not run DDL.
- Prices/money: integer rupees in DB, format with the shared `formatINR`; dates as `YYYY-MM-DD` strings (no `new Date("YYYY-MM-DD")`).
- Secrets are server-only. Only `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` may be public.
- Don't use `eventmart.com` anywhere (parked domain, not ours).
- Commit when asked; **always ask before pushing**.

## Commands (once scaffolded)

```bash
npm install
npm run dev          # http://localhost:3000
npm run lint
npx tsc --noEmit
npm run build
```
