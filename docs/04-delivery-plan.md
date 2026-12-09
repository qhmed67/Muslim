# 04 — Delivery plan

> Owner of: phases, task checklists, acceptance criteria, test commands, **Decisions log**.
> Tick boxes as work completes. One phase per working session; commit per task.

**How to work (free models):** keep each session to one phase or less. Load only the docs and
skills the current task needs. After every task: `build` + `lint` + typecheck, plus a Playwright
check when UI changed. If a task needs paid anything, stop and propose a free option.

## Phase 0 — Foundation and assets

- [x] Verify environment: Node LTS (v24.22), git, `.opencode/skills/` has 10 core skill folders (morph-ui installed via degit). Playwright + Firecrawl MCPs respond.
- [x] React version gate (`01` §2). Result: React 19.3.1 stable (`latest`); exports `ViewTransition` + `addTransitionType`. Recorded as D7.
- [x] Scaffold Vite + React + TS; Tailwind v4; oxlint; Prettier; path alias `@/*`.
- [x] Add `src/styles/{globals,theme,morph,motion}.css`; copy `morph.css` unchanged (628 lines); write `theme.css` from `/DESIGN.md` §2 mapping.
- [x] Self-hosted fonts via `@fontsource`: Readex Pro 600/700, IBM Plex Sans Arabic 400/500/600, IBM Plex Mono 500.
- [x] `<html lang="ar" dir="rtl">`, base typography, focus ring, reduced-motion base.
- [x] **Brand assets:** final mark and horizontal lockup supplied and wired in (`muslim-mark.png`, `muslim-lockup.png` via `BrandLogo`); palettes extracted from the supplied images via k-means, recorded in `DESIGN.md` §12 and D10 (some tokens remain eye-sampled).
- [x] Playwright config: mobile RTL, reduced-motion, desktop projects; smoke test passes in all 3.
- [x] CI workflow: lint, typecheck, build, e2e on PR.
- [x] Check current free-tier limits + Vercel commercial clause; recorded as D8/D9.

**Done when:** `npm run build` passes, smoke test passes in 3 projects, `DESIGN.md` is `status: final`.

## Phase 1 — Catalog and static pages

- [x] Supabase project connected; migrations `0001`–`0008` all applied remotely; seed loaded: 6 hoodies, 52 variants, 1 category, 4 `app_config` rows.
- [x] `lib/` helpers: money (piasters ↔ "١٢٠ ج.م" Western digits), phone normalizer, Arabic copy (`copy.ts`).
- [x] Layout: nav, footer.
- [x] Local hoodie catalog and product selection: six products, size/color variants, variant stock visibility, and quantity limits (`0004_muslim_retail_cod.sql` applied remotely). Prices, opening stock, and photos need owner confirmation (`TODO(client)`).
- [~] Home (static), portfolio, about/contact, privacy page — scaffolded; some copy and social/contact configuration remain `TODO(client)`.
- [~] SEO: per-route titles, `robots.txt`, `sitemap.xml` done; descriptions/canonical/JSON-LD/OG images/static shells pending.
- [ ] Image pipeline: build script producing 480/960/1600 webp with `srcset` — not started.

**Done when:** Lighthouse mobile ≥ 90 perf on home/product, all pages render RTL at 360px, no console errors.

## Phase 2 — Order flow (no payment yet)

- [x] Basket (`muslim:basket:v2`, `BasketProvider`, `/basket`): persists product/size/color variants, caps quantity at `min(stock, 10)`, and displays catalog prices; the server recomputes totals and validates stock.
- [x] Migrations: orders, items, events, rate_limits, config; RLS with no anon access. Applied to `qgsjcnhakpwbpdevovsa`; all order tables answer `200 []`, and the full seed is loaded (6 hoodies, 52 variants, 1 category, 4 `app_config` rows).
- [x] Local `create-order` implementation (+ `_shared`): zod validation, Turnstile, rate limit, server-side pricing, variant-stock reservation, and idempotency for COD. Deployed and active on the live project.
- [x] Guest COD checkout (3 steps) with Egyptian phone normalization, delivery address validation, pending-fee disclosure, and a separate order confirmation. The frozen deposit ticket remains dormant for COD; the COD checkout is deployed.
- [x] Telegram: bot, webhook secret, `notify`, staff allowlist, new-order message. The bot exists, the webhook is registered with a secret, and both functions (`create-order`, `telegram-webhook`) are deployed and active. **Deployed 2026-10-29:** `/start` asks for the team password (`TELEGRAM_ACCESS_PASSWORD`) and only then adds the account to `telegram_staff`; wrong attempts are limited to 5 per 10 minutes. The order card now carries Cairo-formatted time, the address, and a WhatsApp + admin-console button pair. `verify_jwt = false` because Telegram sends no JWT; the secret header is the auth.
- [x] `wa.me` button (`02` §4); Meta Pixel `Lead` hook behind a config flag.
- [x] Playwright: variant selection and stock cap, sold-out selection, COD confirmation, stock rejection, idempotent retry, RTL rendering, and overflow checks. Tests use isolated placeholder backend settings and stubs; they do not contact Supabase.
- [x] Turnstile widget and secret. The widget is live with `VITE_TURNSTILE_SITE_KEY` in Vercel production and `TURNSTILE_SECRET` in Supabase function secrets; hostnames are `muslim-store.vercel.app`, `localhost` and `127.0.0.1`. A bogus token now gets `403 turnstile_failed`. Turnstile only guards the Edge path: `0016` revokes anon/authenticated execute on `create_cod_order`, which was callable through PostgREST.

**Done when:** a test order from a phone appears in Telegram within seconds and in the DB with correct server-computed totals.

## Phase 3 — Payment and tracking

- [x] Legacy deposit/payment config and ticket remain available for compatibility but dormant for COD. COD checkout does not request or display deposit details; `Ticket.tsx` and `ticket.css` remain unchanged.
- [ ] `get-upload-url`, `attach-proof`, client compression + EXIF strip + sha256.
- [ ] Telegram photo message + confirm/reject/next-status buttons; edit-in-place; idempotent callbacks.
- [ ] `track-order` + tracking page; polling while visible.
- [ ] pg_cron expiry; storage cleanup job.
- [ ] Optional Telegram customer opt-in.
- [ ] Tests: upload failure/retry, rejected → re-upload, expired order, duplicate proof flag.

**Done when:** full cycle submitted → proof → confirmed → delivered works end to end with real Telegram.

## Phase 4 — Admin

- [x] Supabase Auth (email+password), `admins` table, `is_admin()`, route guard, code-split `/admin`. Username login maps to `<username>@admin.muslim.app`; full emails also work. Temporary bootstrap login `admin`/`admin` via `supabase/seed_admin.sql` — `TODO(owner)` replace before launch (Supabase enforces a 6+ character password).
- [~] Orders: list, filters, detail, signed proof viewer, COD address/variant/fee display, and compatible status actions. Notification retry still pending; local COD admin changes are not deployed.
- [x] Delivery pricing editor (`Admin → التوصيل`): zone CRUD, governorate grouping, per-kg surcharge, free-over threshold, a single fallback zone, and a live price preview that runs the same `quoteDelivery` as checkout.
- [x] Customer accounts: header avatar menu (Google photo or initials, orders, profile, sign out) and `/account` with the order history and a five-step status line per order.
- [ ] Catalog CRUD with client-side image resize to 3 widths; price tiers editor.
- [ ] Portfolio manager with the `approved` toggle.
- [ ] Config editor (payment methods, deposit %, WhatsApp number, expiry hours, manual-quote flag).
- [ ] Staff handover doc (Arabic, one page, screenshots).

**Done when:** a non-developer can add a product, edit a price, and handle an order without touching code.

## Phase 5 — Motion and polish

Apply in the order from `AGENTS.md`: `impeccable` critique → `make-interfaces-feel-better`
→ `morph-ui` → `transitions-polish` → GSAP last. Work through the map in `03` §2 row by row.

- [ ] `motion.css` token bridge (transitions.dev → `--vt-*` → GSAP reads).
- [ ] Route transition, nav popover, basket sheet, number flips.
- [ ] Product card → product morph; list/grid animations.
- [ ] Wizard step-wizard with RTL check; summary → ticket morph.
- [ ] Ticket print timeline (G), stamp, copy feedback.
- [ ] Hero entrance and "roll to bag" story (G), with mobile fallbacks.
- [ ] Perf pass against budgets in `03` §4; reduced-motion pass; 4× CPU throttle pass.
- [ ] Run `impeccable` audit; fix findings.

**Done when:** budgets met, reduced-motion verified, no layout shift from motion, owner approves the feel on a real phone.

## Phase 6 — Customizer, PWA, optional app

- [ ] Bag customizer (SVG templates per product, logo placement preview, saved as `print_spec`).
- [ ] PWA: manifest, icons, service worker with update prompt, offline shell. Verify `vite-plugin-pwa` docs.
- [ ] Web Push for staff (optional) — see `06`.
- [ ] Optional TWA/APK and `app_versions` force-update — see `06`.

## Phase 7 — Launch

- [ ] Real content and prices from the client; remove every `TODO(client)` and `TODO(asset)` (grep).
- [ ] Replace the temporary `admin`/`admin` login created by `supabase/seed_admin.sql` (see Phase 4).
- [ ] Brand-permission flags set on all portfolio items.
- [ ] Production env vars (the Telegram webhook is already registered and Turnstile production keys were added on 2026-12-09; see Phase 2).
- [ ] Keep-alive and backup workflows running; restore test of a backup.
- [x] Security pass: RLS review (anon cannot read orders/proofs), secrets scan, CORS, headers. Checked 2026-12-09 against `qgsjcnhakpwbpdevovsa`: order tables deny anon at the grant level, forged JWTs are rejected, the webhook requires its secret, CORS is pinned to the storefront origin, headers are live, and no secret is in the tracked tree or history. Found and revoked anon/authenticated execute on `create_cod_order` (`0016`), verified with `has_function_privilege` and a PostgREST probe returning `401`.
- [ ] In-app-browser test (Facebook/Instagram on Android and iOS): forms, upload, copy, share, wa.me.
- [ ] 5 real test orders by the client's staff; fix friction.
- [ ] Handover: credentials checklist (owner controls accounts), how to rotate the bot token, how to export data.

## Testing commands

Fill these in during Phase 0 once `package.json` exists, then keep them accurate:

```
npm run dev        # local
npm run build      # production build
npm run lint
npm run typecheck
npm run test:e2e   # Playwright, all three projects
```

## Decisions log

| # | Date | Decision | Why |
| --- | --- | --- | --- |
| D1 | — | Vite SPA (not Next.js) | static host + Supabase; morph-ui works with plain React; Next only needed for SSR/OG |
| D2 | — | Staff notifications via Telegram bot; WhatsApp via `wa.me` click-to-chat | WhatsApp API costs money; unofficial libs risk a ban |
| D3 | — | Admin lives at `/admin` in the same app (lazy chunk); split to its own app only if needed | one deploy, shared types; owner's "backup React admin" plan stays possible |
| D4 | — | Vercel as requested, host-agnostic build | Hobby plan is non-commercial — see `05` risk R1; revisit before launch |
| D5 | — | PWA/TWA before any native app | automatic updates without a store or manual APK installs — see `06` |
| D6 | — | Money as integer piasters; server-side pricing | correctness and anti-tamper |
| D7 | 2026-10-27 | React 19.3.1 (stable `latest`) | `npm view react dist-tags` → latest 19.3.1; exports `ViewTransition` and `addTransitionType` (verified in the 19.3.1 package). Satisfies morph-ui's React 19.3+ gate. No canary pin needed. |
| D8 | 2026-10-27 | Hosting: Vercel Hobby is non-commercial (fair-use guidelines: Hobby = personal use only) | The site is commercial → cannot use Hobby. Zero-budget options: Cloudflare Pages or Netlify free (verify their commercial terms before committing). Build stays host-agnostic. Decide with owner before launch. |
| D9 | 2026-10-27 | Free-tier snapshot (re-verify in Phase 0 of later work) | Supabase Free: 500 MB DB, 1 GB storage, 5 GB egress, 50k MAU, paused after 1 week inactivity, 2 active projects, no daily backups. Cloudflare Turnstile: free, up to 20 widgets. Telegram Bot API: 1 msg/sec per chat, 20/min in groups. GitHub Actions minutes apply only to private repos. |
| D10 | 2026-10-27 | Brand extraction partial; palette recorded, status stays provisional | K-means (PIL median-cut, 12 colors) on the supplied logo and product-grid images. Extracted: greens `#6a8f2d`/`#498d5c`, teal `#16a0c8`, red `#a02a18`, kraft `#eeeadc`; navy `#012957`/`#082648`, teal `#075449`, kraft `#f8e2d2`. Some tokens remain eye-sampled. Full palette in `DESIGN.md` §12. |
| D11 | 2026-10-27 | Git convention: squash same-purpose commits, merge feature additions, never push unprompted; owner `qhmed67 <ahmedalmslm74@gmail.com>` is author and co-author | Keeps the commit list clean and attributable. Rule lives in `AGENTS.md` → "Git hygiene and authorship". Remote `https://github.com/qhmed67/muslim`, push only on explicit instruction. |
| D12 | 2026-10-27 | Supabase client: `@supabase/ssr` `createBrowserClient` (browser only), publishable key via `VITE_SUPABASE_PUBLISHABLE_KEY` with `VITE_SUPABASE_ANON_KEY` fallback | Vite SPA (D1) has no server components or cookies middleware, so the Next.js `createServerClient`/middleware parts of the guide do not apply. Publishable/anon keys are public by design; service-role stays in function secrets. `src/lib/supabase.ts` lazily creates one client. |
| D13 | 2026-10-27 | Basket persists in `localStorage` under `muslim:basket:v2`; items are keyed by `slug::color` and snapshot their price tiers | Matches `docs/02` §1. Snapshots keep the basket usable offline; the server recomputes the authoritative total at order time (D6). Schema version in the key allows a safe reset when the item shape changes. |
| D14 | 2026-10-27 | Branch per feature/phase; `main`/`master` is never pushed directly | The owner merges feature branches, so history stays reviewable and `main` stays deployable. Branch names: `feat/<phase>-<slug>`, `fix/<slug>`. Rule lives in `AGENTS.md` → "Git hygiene and authorship". |
| D15 | 2026-10-27 | Every status change goes through `apply_order_transition(p_code, p_to, p_actor, p_note)` | One row-locked SQL function validates the transition from `docs/02` §1, appends the `order_events` row, and returns `applied: false` when the target already equals the current status. Telegram double taps, two staff at once, and retries therefore cannot double-apply. Edge Functions have no other write path to `orders.status`. |
| D16 | 2026-10-27 | Deployed to Vercel (Hobby) at `https://muslim-store.vercel.app`. History now lives on `feat/storefront-order-flow`; the old `feat/phase-2-order-flow` ref was force-pushed to the same clean commit and is only waiting for the GitHub default-branch switch (the PAT lacks Administration permission). | The owner supplied the token and asked for a deploy now. Vercel builds from the linked GitHub branch, so `main`/`master` stays untouched. Hobby is non-commercial: revisit the plan (Cloudflare Pages is the zero-budget commercial option) before launch, as recorded in D4/D8. |
| D17 | 2026-10-27 | Server responses carry the raw color key; Arabic labels are a UI concern | `create-order` stores and returns `variant.color = "yellow"`. `Ticket` maps it through `colorLabel()` so the preview and the saved order share one path. Keeps the API locale-neutral. |
| D18 | 2026-10-28 | Branch names use the feature field, never a phase number | The owner asked for `frontend/*`, `backend/*`, `database/*`, `docs/*`, `fix/*`. Phase numbers made branches meaningless once the phase closed. |
| D19 | 2026-10-28 | `notifyNewOrder` reads recipients from the `telegram_staff` allowlist, with `TELEGRAM_STAFF_CHAT_ID` as fallback | `/start` is the only bootstrap path the owner needs; requiring a manual env var meant a registered bot still sent no new-order messages. |
| D20 | 2026-10-28 | `telegram-webhook` is deployed with `verify_jwt = false` | Telegram cannot send a Supabase JWT. The `x-telegram-bot-api-secret-token` header, checked against `TELEGRAM_WEBHOOK_SECRET`, is the authentication; `verify_jwt = true` was returning 401 and dropping `/start`. |
| D21 | 2026-10-29 | Telegram staff access is a shared team password, not self-registration | Anyone who found the bot could read customer PII because the first `/start` became an admin. A password keeps the zero-cost single-bot setup while closing the hole; attempts are rate limited in `rate_limits`. |
| D22 | 2026-10-29 | Retail hoodie checkout uses additive variant inventory and COD; delivery fees are unconfigured until the owner confirms them | Keep price and stock authoritative in the database transaction, preserve the legacy deposit ticket and status history, and do not apply migration `0004` or deploy without owner approval. |
| D23 | 2026-02-19 | Fox-Plast was a template, not this product. Package `name` is `muslim` and `version` is `dev` so `npm run dev` prints `muslim@dev dev`. Admin login domain is `@admin.muslim.app`, UTM key is `muslim:utm:v1`. Skill set trimmed to ten core skills. | The owner asked for the template identity to be removed. The npm banner is generated from `package.json` (`<name>@<version>`), not from Vite. Non-core skills (transitions-ui-generation, gsap-frameworks, gsap-utils, gsap-performance) were deleted because core skills are prioritised and extra skills only dilute the loading set. |
| D24 | 2026-12-08 | Delivery is priced by admin-defined **zones** (a group of governorates + base fee + optional per-started-kg surcharge + optional free-over threshold), not by a per-governorate table | The owner asked to group regions freely ("Alex + Cairo = 40, Sohag + Qena = 110, rest = 200") and to price by weight. A zone row is the smallest thing that expresses that without a 27-row edit every time a price changes. `quote_delivery` in the database is the source of truth; `src/features/delivery/types.ts` mirrors it so the customer sees the price before an order exists. An unpriced zone stays `configured: false` and the UI says the fee will be confirmed — it never charges a made-up zero. |
| D25 | 2026-12-08 | Orders carry `customer_id`; a customer reads only his own rows via `orders_customer_read` / `order_items_customer_read`. `order_events` stays closed to customers. | The account page needs order history, and the alternative — a public "my orders by phone" lookup — would leak other people's orders to anyone who guessed a number. RLS on the owner column is the cheap correct answer. `order_events.note` holds internal staff remarks, so the customer timeline is derived from `status` instead of exposing the audit log. |
| D26 | 2026-12-08 | Checkout requires a Google sign-in before the contact step | An order with no verified identity cannot appear on `/account`, which is exactly what the owner asked for ("so the user knows the orders he sent"). The admin email is explicitly excluded (`isAdminEmail`) so staff identity never attaches to a real order. |
