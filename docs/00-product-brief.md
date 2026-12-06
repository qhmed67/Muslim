# 00 — Product brief

> Owner of: what the product is, who it is for, scope, content inventory, open client questions.
> Not the owner of: tech (`01`), flows (`02`), visuals (`/DESIGN.md`), motion (`03`).

## 1. What we are building

A fast, Arabic-first (RTL) online store for **MUSLIM**, a premium hoodie brand — modest comfort
for everyday life. The client first asked for "a simple site: show the products, then take an
order". We keep that core, but make it memorable: a morphing UI, variant-aware product pages,
and a cash-on-delivery checkout. No paid services anywhere (zero budget).

## 2. Users and traffic

| User | Goal | Notes |
| --- | --- | --- |
| Individual buyer | Browse hoodies, pick size and color, order with cash on delivery | Arrives from social ads on a phone, often inside the social app's browser |
| Owner (Ahmed, developer) | Receive orders, confirm them, update content without redeploying | Telegram notifications + admin panel at `/admin` |

Design for 360px-wide mid-range Android on 4G first. Desktop is secondary.

## 3. Catalog

Hoodies only: one category, six products, each with size/color variants (the seed loads
52 variants). Stock is per variant, with sold-out variants visible but not selectable and
quantity capped at `min(stock, 10)`.

All prices, opening stock and photos are `TODO(client)`. Never invent them.

## 4. Key journeys

1. **Browse → order.** Home → catalog → product (pick size/color, see stock) → basket →
   COD checkout (contact → address → review) → confirmation with the order code.
2. **Pay on delivery.** Cash on delivery; there is no online payment step. The earlier
   deposit-ticket flow stays in the code but dormant.
3. **Staff.** A Telegram message per new order; the admin panel for everything else.
4. **Track.** `/track/<code>?t=<token>` public tracking page (planned — Phase 3).

## 5. Scope

### MVP (shipped or in progress)
- Catalog with a category, product pages, size/color variants with per-variant stock
  visibility and quantity caps.
- Basket and COD checkout wizard with server-side pricing, stock reservation and idempotency.
- Order confirmation; Telegram notification to the staff allowlist.
- Admin: orders, catalog, config (Phase 4).
- Arabic copy, SEO basics, Open Graph for sharing, privacy page.

### v1.1
- Payment-proof upload, staff confirm/reject, public tracking page (Phase 3 — for any
  non-COD payment needs).
- Telegram opt-in for customers to get status updates.
- PWA install + Web Push for staff.
- Meta Pixel `Lead` event on order submit (the client runs social ads).

### Later / optional
- Android TWA/APK wrapper (see `06`).

### Non-goals
Card payments or any payment gateway; WhatsApp Business API or unofficial WhatsApp libraries;
customer accounts/login; shipping-carrier integration.

## 6. Content inventory

| Content | Source | Status |
| --- | --- | --- |
| Brand mark + lockup | Owner supplied → `public/brand/` (`muslim-mark.png`, `muslim-lockup.png`) | received |
| Product photos | Client | `TODO(client)` — need real hoodie photos |
| Prices, sizes, opening stock per variant | Client | `TODO(client)` |
| About copy | Client | `TODO(client)` — draft from `DESIGN.md` §10 voice |

## 7. Open questions for the client (send as one message)

1. Final price per hoodie (and per size, if it differs); opening stock per variant.
2. Real product photos — originals, not social-media-compressed.
3. Delivery: which governorates, fees, pickup option?
4. Contact number / WhatsApp to show on the site and on the order confirmation.
5. Preferred domain name and social links.

## 8. Success measures

- Order form completion rate from mobile.
- Lighthouse mobile ≥ 90 performance, ≥ 95 accessibility on home and product pages.
- Zero secrets in the repo; zero paid services.
