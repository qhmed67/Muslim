# MUSLIM

MUSLIM is an Arabic-first, RTL storefront designed around a premium hoodie brand. The site refreshes the brand presentation while retaining the existing catalog, basket, checkout, order notifications, and admin workflows.

> **Catalog note:** The current product records are legacy catalog data, not a verified hoodie collection. Hoodie products, sizes, and stock details still need to be supplied before the catalog can be represented as hoodies.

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

Some checkout end-to-end tests require Supabase environment variables; see `.env.example` for the public client settings.

## Project guidance

- [Product scope and catalog constraints](./PRODUCT.md)
- [Design direction](./DESIGN.md)
- [Agent and workflow guidance](./AGENTS.md)
