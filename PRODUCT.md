# Product

<!-- impeccable:product-schema 1 -->

> **Repo map:** this file is the product record the `impeccable` skill reads. The narrative
> product brief and open client questions live in [`docs/00-product-brief.md`](docs/00-product-brief.md)
> and own the topic; add new product facts there first. Ownership of every document:
> [`docs/README.md`](docs/README.md).

## Platform

web

## Users

Customers browsing and ordering through a mobile-first storefront; staff handling submitted orders through the existing Telegram and admin workflows.

## Product Purpose

MUSLIM is an Egypt-focused individual hoodie storefront. It uses a variant-aware catalog, guest basket and cash-on-delivery checkout, backed by Supabase inventory reservation and the existing Telegram/admin order-status workflows.

## Positioning

The requested brand promise is premium heavyweight hoodies for everyday wear, with the tagline “Peace, Comfort, Style.” These are brand direction and provided copy, not verified catalog attributes.

## Operating Context

The web app is an Arabic-first RTL React storefront backed by Supabase. Orders follow the existing basket and checkout flow; staff notifications use the existing Telegram integration.

## Capabilities and Constraints

Keep existing routes, Arabic RTL behavior, admin authentication and staff authorization, Turnstile, rate limits, idempotency, anti-abuse checks, and the shared order-status transition path. Products have size/color variants with server-authoritative stock and retail prices. Checkout is guest-only and COD; delivery fees remain unset until client confirmation. Do not invent material, fit, delivery, return, or payment-provider claims.

## Brand Commitments

Use the MUSLIM wordmark image and hoodie lifestyle image supplied by the owner. Requested visual tokens: cream `#EFE8DC`, sand `#D8C9B0`, olive `#5B6341`, near-black `#1A1A1A`, rust `#A0522D`, and logo-sampled orange as a restrained accent. Preserve Arabic-first RTL and the existing order-ticket treatment. Requested home copy includes “WEAR YOUR FAITH WITH PRIDE,” “Modest Comfort for Everyday Life,” and “Peace, Comfort, Style.”

## Evidence on Hand

- Owner-supplied MUSLIM logo: `public/brand/logo.png` (source image in Downloads).
- Owner-supplied hoodie lifestyle hero: `public/brand/hero.jpg` (source image in Downloads).
- Six requested hoodie names are represented by local placeholder records; placeholder EGP prices, size/color stock, and illustration media require client confirmation or replacement.
- Real product material, fit, and delivery fees have not been supplied.

## Product Principles

- Server owns prices, stock reservation, totals, and cancellation restocking; the browser displays current catalog data but cannot authoritatively set these values.
- Present only client-supplied product facts; label placeholder prices and stock for replacement before launch.
- Keep the Arabic-first RTL experience and existing staff workflows.
- Keep brand claims grounded in supplied copy and verified product data.

## Accessibility & Inclusion

Keep semantic, keyboard-operable controls, visible focus, reduced-motion behavior, readable contrast, and RTL layout support.
