# EventMart Vendor

The **vendor web app** of the EventMart system. Businesses that sell on EventMart (wedding halls,
photographers, makeup artists, caterers, decorators, DJs, …) use it to run their storefront and
manage the orders customers place in the mobile app.

```
            ┌──────────────────────┐                ┌───────────────────────┐
 Customers  │  EventMart (client)  │                │  EventMart Vendor     │  Vendors
 ─────────► │  Expo / React Native │                │  Next.js (this repo)  │ ◄────────
            │  ../newEMApple       │                │  ../EventMartVendor   │
            └──────────┬───────────┘                └───────────┬───────────┘
                       │  separate Clerk apps (customer / vendor)│
                       └──────────────┬─────────────────────────┘
                                      ▼
                         Neon Postgres (one shared DB)
```

Both apps together are **one system**: same database and booking records, but separate sign-in apps
(customers: "EventMart", vendors: "EventMart Business"; the same email may be used on both as two accounts).
A booking made in the mobile app shows up here; a vendor action here (cancel, block a date,
change a price) shows up in the mobile app.

## Status

Planning stage. No code yet. Read these first:

| Doc | What it covers |
|---|---|
| [CLAUDE.md](CLAUDE.md) | Working guide for this repo (stack, rules, commands) |
| [docs/WORKFLOW.md](docs/WORKFLOW.md) | Vendor onboarding, order lifecycle, daily vendor workflows |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | System design, routes, data model, DB changes, integrations |
| [docs/UI_DESIGN.md](docs/UI_DESIGN.md) | Look and feel, layout, components, tokens shared with the client app |
| [docs/SECURITY.md](docs/SECURITY.md) | Auth, tenant isolation, PII rules, secrets, release checklist |
| [docs/PENDING.md](docs/PENDING.md) | Open decisions and the build roadmap |
