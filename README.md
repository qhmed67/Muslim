# MUSLIM

MUSLIM is an Arabic-first, RTL storefront designed around a premium hoodie brand. The site refreshes the brand presentation while retaining the existing catalog, basket, checkout, order notifications, and admin workflows.

> **Catalog note:** Six local hoodie entries use placeholder prices and opening stock. Confirm all prices, variant stock, and product photos before launch; see `supabase/README.md`.

## Stack

- React, TypeScript, and Vite
- Supabase for catalog and order data
- Existing Telegram and admin order workflows
- Playwright end-to-end tests

## Getting started

Use Node.js 24.22.2, then install dependencies and start the local development server:

```sh
npm install
npm run dev
```

Copy `.env.example` to `.env.local` and fill in the public Supabase settings when you want to test live backend functionality. Keep service-role keys, Telegram credentials, and other secrets in Supabase function secrets—never in browser-exposed environment variables or committed files.

## Checks

```sh
npm run typecheck
npm run lint
npm run build
npm run test:e2e
```

Playwright runs against local placeholder backend settings and stubs the catalog/order network boundaries. No real Supabase project is contacted.

## Project guidance

- [Product scope and catalog constraints](./PRODUCT.md)
- [Design direction](./DESIGN.md)
- [Agent and workflow guidance](./AGENTS.md)
