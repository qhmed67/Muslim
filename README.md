# MUSLIM

MUSLIM is an Arabic-first, RTL storefront designed around a premium hoodie brand. The site refreshes the brand presentation while retaining the existing catalog, basket, checkout, order notifications, and admin workflows.

**Live site:** https://muslim-store.vercel.app

This repository began as a clone of the Fox-Plast bag-factory template. Fox-Plast is the template only — not this product — and none of its branding, catalog, or claims are MUSLIM's.

> **Catalog note:** Six local hoodie entries use placeholder prices and opening stock. Confirm all prices, variant stock, and product photos before launch; see `supabase/README.md`.

## Stack

- React 19, TypeScript, and Vite
- Tailwind CSS v4
- Supabase for catalog and order data
- Existing Telegram and admin order workflows
- Playwright end-to-end tests

## Quickstart

Use Node.js 22 or newer (CI runs Node 22), then:

```sh
npm install       # install dependencies
npm run dev       # start the dev server
npm run typecheck # TypeScript check
npm run lint      # oxlint
npm run build     # production build
```

Copy `.env.example` to `.env.local` and fill in the public Supabase settings when you want to test live backend functionality. Keep service-role keys, Telegram credentials, and other secrets in Supabase function secrets—never in browser-exposed environment variables or committed files.

## End-to-end tests

```sh
npm run test:e2e
```

Playwright runs against local placeholder backend settings and stubs the catalog/order network boundaries. No real Supabase project is contacted.

## Documentation

Who owns which topic across the whole repo is stated once, in the docs map:
**[docs/README.md](docs/README.md)** — start there; it also says what wins when two files disagree.

| Document | Topic |
| --- | --- |
| [docs/00-product-brief.md](docs/00-product-brief.md) | What the product is, users, catalog, scope, open client questions |
| [docs/01-architecture.md](docs/01-architecture.md) | Stack, data model, RLS, Edge Functions, env vars, deploy |
| [docs/02-order-and-payment-flow.md](docs/02-order-and-payment-flow.md) | Order state machine, Telegram/WhatsApp flows, payment ticket |
| [docs/03-ui-motion-plan.md](docs/03-ui-motion-plan.md) | Screen-by-screen motion ownership, perf and a11y budgets |
| [docs/04-delivery-plan.md](docs/04-delivery-plan.md) | Phases, checklists, decisions log |
| [docs/05-tips-and-risks.md](docs/05-tips-and-risks.md) | Risks, free-tier limits, workflow tips |
| [docs/06-admin-and-app.md](docs/06-admin-and-app.md) | Admin panel, PWA, optional Android shell |
| [docs/99-kickoff-prompt.md](docs/99-kickoff-prompt.md) | Kickoff prompt (humans only) |

Root documents: [AGENTS.md](AGENTS.md) · [DESIGN.md](DESIGN.md) · [PRODUCT.md](PRODUCT.md) · [STABLE.md](STABLE.md) — each carries its own scope line; the docs map above owns the full split.
