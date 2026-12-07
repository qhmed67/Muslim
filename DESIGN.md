# MUSLIM — Design System

> Owner of: visual tokens, type, components, imagery, voice.
> Not the owner of: motion implementation choices (see `AGENTS.md`), data/flows, checkout
> or order contracts. The existing order ticket is frozen by `STABLE.md`.
> Repo map and ownership of every document: [`docs/README.md`](docs/README.md).

## 1. Overview

MUSLIM is a premium-inspired modest-wear storefront with the requested hoodie brand
direction and the tagline “Peace, Comfort, Style.” The site should feel considered,
warm, editorial and tactile—not like a generic template. The supplied logo sets a
restrained orange accent; cream, sand and olive carry most surfaces.

Visual motifs:

1. **Soft fabric** — warm cream canvas, tonal product surfaces, simple circles for
   swatches, and broad quiet spacing.
2. **Editorial image** — the supplied hoodie lifestyle image anchors the home hero;
   no extra product claims are inferred from it.
3. **Order receipt** — the legacy deposit ticket remains frozen and dormant for COD. The retail flow uses a separate order confirmation; do not change `Ticket.tsx` or `ticket.css` styling.

Tone: warm and confident, not corporate. Keep orange restrained and use dark ink for
primary actions. Preserve Arabic-first RTL and the established order-status workflow. The retail storefront displays hoodie names, colors, sizes and price placeholders from its variant-aware catalog. Placeholder prices and stock are not launch-ready; the server remains authoritative for prices, inventory and order totals.

## 2. Colors

| Role | Token | Value | Notes |
| --- | --- | --- | --- |
| Page background | `bone` | `#EFE8DC` | warm cream |
| Surface / card | `surface` | `#F8F4EC` | cream-white |
| Border / divider | `sand` | `#D8C9B0` | quiet separators |
| Text | `coal` | `#1A1A1A` | secondary `#514B3D` |
| Brand / dark section | `olive` | `#5B6341` | restrained, selected use |
| Accent fill | `brand-orange` | `#FB5B03` | use near-black text |
| Accent / earth | `rust` | `#A0522D` | decorative only; check contrast |
| Success | `green-600` | `#426342` | order statuses |
| Danger | `red-600` | `#A52D24` | errors |
| Focus ring | `brand-orange` | 2px + 3px offset | visible on every interactive element |

Product color swatches are **product data**, not UI colors—render them only inside
swatch components. Home discovery colors are illustrative links only, not catalog filters.

### Theme variable mapping

Defined in `src/styles/theme.css`:

| shadcn variable | Token |
| --- | --- |
| `--background` | `bone` |
| `--foreground` | `coal` |
| `--card` / `--popover` | `surface` |
| `--card-foreground` | `coal` |
| `--primary` / `--primary-foreground` | `coal` / `bone` |
| `--secondary` / `--secondary-foreground` | `olive` / white |
| `--muted` / `--muted-foreground` | `sand` / `#514B3D` |
| `--accent` | `#FBE2D3` |
| `--destructive` | `#A52D24` |
| `--border` / `--input` | `sand` |
| `--ring` | `brand-orange` |
| `--radius` | `18px` |

## 3. Typography

- **Display:** Georgia/serif for campaign headlines and product names; Readex Pro remains
  available for existing application UI.
- **Body/UI:** IBM Plex Sans Arabic 400/500/600.
- **Mono:** IBM Plex Mono 500 for order codes, ticket amounts and phone numbers.
- Fonts remain self-hosted through `@fontsource` packages.
- Body line-height ≥ 1.7; preserve comfortable Arabic line lengths.
- Avoid letter spacing and text transforms on Arabic.
- Numerals: Western digits for prices, quantities, phones; currency suffix `ج.م`.
- Phone numbers, order codes and URLs use `dir="ltr"` with bidi isolation.

## 4. Layout

- RTL root: `<html lang="ar" dir="rtl">`; use logical layout properties.
- Mobile-first, 360px baseline; breakpoints 640 / 1024 / 1280. Content max-width 1400px.
- Section rhythm varies; generous space on hero and collection surfaces.
- Keep primary actions within comfortable mobile thumb reach.
- Do not stack identical rounded cards in a grid for every section; vary with feature,
  product list, palette strip and the receipt.

## 5. Elevation & shape

- Radius scale: sm 8 · md 12 · lg 18 · xl 24 · pill.
- Shadows are soft, ink-tinted paper shadows; borders remain visible on form inputs.
- Images have a subtle inner outline; avoid double outlines on logo images.

## 6. Texture

Use texture sparingly. No animated grain, glassmorphism, gradient text, or decorative
blobs. Product and campaign photography should carry the material character.

## 7. Components

| Component | Spec |
| --- | --- |
| **Button – primary** | Near-black fill, cream text, pill radius, 48px min height on mobile, pressed scale. One per region. |
| **Button – secondary** | Transparent with ink border; readable hover and focus states. |
| **Button – ghost/link** | Text action with underline or color response on hover. |
| **Product card** | Warm neutral image surface, 18px radius, 4:5 image, existing name, price and swatches. Links to the existing product route. |
| **Chip** | Pill, sand fill; selected state uses olive with white text. |
| **Swatch** | 28px circle, visible selected ring, name in tooltip and `aria-label`. |
| **Input** | 48px height, surface fill, sand border, orange focus ring, visible label and inline error. |
| **Quantity stepper** | Existing min-quantity behavior and numeric keyboard; never alter its data contract. |
| **Step indicator** | Numbered dots; current step filled near-black. |
| **Variant selector** | Size/color choices reflect available inventory; quantity starts at one and respects the stock cap. |
| **Status pill** | Color plus icon/text, never color alone. |
| **Ticket (signature)** | Frozen by `STABLE.md`; do not restyle ticket implementation. |
| **Nav** | Supplied MUSLIM logo, links and basket count. Accessible collapsible mobile menu. |

## 8. Motion

Keep motion quick and restrained, with reduced-motion static alternatives. Motion mapping
and ownership are documented in `docs/03-ui-motion-plan.md` and `AGENTS.md`.

## 9. Imagery & logo

- The supplied hoodie lifestyle image anchors the home hero; optimized WebP variants are
  preferred and the original image is retained as fallback.
- Product pages use a code-drawn hoodie placeholder until owner-supplied product photos are available. Product material and fit claims remain omitted until verified.
- `public/brand/logo.png` is the untouched owner-supplied image. `muslim-lockup.png` and
  `muslim-mark.png` are transparent-padding crops of the same pixels for UI sizing. The
  logo is used in the header, footer and favicon.
- The order-ticket brand block is intentionally frozen. Do not change its existing mark
  or wordmark under the visual-only scope.
- Favicon assets: `public/favicon-192.png`, `public/favicon-512.png`.

## 10. Voice

Warm, direct, Egyptian-friendly Arabic that stays readable. The campaign headline and
tagline may use the supplied English brand copy; transactional and navigation copy remain
Arabic-first. Avoid unsupported product, delivery, return, payment or sustainability claims.

## 11. Do / Don't

**Do** keep the requested MUSLIM logo, cream/sand/olive palette, supplied campaign image,
RTL accessibility and real catalog/order facts.

**Don't** invent hoodie product details or delivery terms; change the frozen ticket appearance; or bypass server-owned prices, inventory, checkout validation, admin authorization or Telegram staff permissions.

## 12. Scope guardrails

The storefront now uses additive retail fields and variant stock for six placeholder hoodie records. Local seed prices and opening stock remain `TODO(client)` and are never applied remotely by this work. Delivery fees are not configured and must be confirmed with the customer before fulfillment. Replace hoodie glyphs with approved product photography and remove placeholder values before launch.
