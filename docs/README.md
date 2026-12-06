# MUSLIM docs — index and ownership

Read this first. It tells you what each file is, who owns which topic, and what wins
when two files disagree.

## Files

| File | Owns | Read when |
| --- | --- | --- |
| `AGENTS.md` (repo root) | How the 10 core skills combine; motion conflict rules; project guardrails | every session (auto-loaded) |
| `DESIGN.md` (repo root) | Colors, type, spacing, components, imagery, Arabic voice | any UI work |
| `README.md` (repo root) | Front door: what this is, live URL, quickstart, docs map | first contact with the repo |
| `PRODUCT.md` (repo root) | The product record the `impeccable` skill reads (machine-readable schema); derived from `docs/00`, which owns product facts | design tasks via `impeccable` |
| `STABLE.md` (repo root) | Known-good snapshot, restore runbook, owner-approved frozen list, Telegram bot ops | after a breakage; before touching the ticket, checkout, bot or admin auth |
| `docs/00-product-brief.md` | What the product is, users, catalog, features, scope, open client questions | start of the project, copy/content work |
| `docs/01-architecture.md` | Stack, repo layout, data model, RLS, Edge Functions, env vars, deploy | any backend/data/infra work |
| `docs/02-order-and-payment-flow.md` | Order state machine, Telegram + WhatsApp flows, payment ticket, proof upload, anti-spam/fraud | order, payment, notification work |
| `docs/03-ui-motion-plan.md` | Screen-by-screen map: which component/skill owns which motion; perf and a11y budgets | any motion/animation/page-structure work |
| `docs/04-delivery-plan.md` | Phases, checklists, acceptance criteria, testing, decisions log | picking the next task |
| `docs/05-tips-and-risks.md` | Risks, honest caveats, free-tier limits, workflow tips | before architecture decisions; before launch |
| `docs/06-admin-and-app.md` | Admin panel, PWA, optional Android shell, force-update | admin / app work |
| `docs/99-kickoff-prompt.md` | The prompt the owner pastes to start the agent | humans only |

## Single-owner rule

Every topic has exactly one owner file (table above). To change something, change it in
the owner file only; other files link to it. If you find the same fact in two places,
delete one and link. This table is the single ownership statement — other files link
here, never copy the split into them.

## Precedence when files disagree

1. The user's latest explicit instruction.
2. For **skill usage and motion ownership**: `AGENTS.md`.
3. For **visuals** (color, type, components, copy tone): `DESIGN.md`.
4. For **data, flows, infrastructure, scope**: `docs/01`, `docs/02`, `docs/00`.
5. `docs/05` is advice; it never overrides the above. If advice and a decision conflict,
   record the decision in `docs/04` → Decisions log.

## Where things live in the repo

```
public/brand/      logos (supplied by the owner; see list below)
public/products/   product photos
.opencode/skills/  the 10 core skills (do not edit)
src/styles/        globals.css, theme.css (tokens → shadcn vars), morph.css (copied), motion.css (token bridge)
src/components/morph/  morph-ui components, copied unchanged
supabase/          migrations, functions, seed, seed_admin.sql
tests/e2e/         Playwright specs
```

### Brand assets in `public/brand/` (referenced by the app)

| File name | What it is |
| --- | --- |
| `muslim-mark.png` | Brand mark, used by `src/components/BrandLogo.tsx` |
| `muslim-lockup.png` | Horizontal lockup, used by `src/components/editorial/EditorialFooter.tsx` |

If a file is missing, create the component with a clearly marked placeholder
(`TODO(asset)`) and continue — do not block on assets.

## Conventions

- Docs are written in English for the agent; **UI copy is Arabic** (samples in `DESIGN.md` §10).
- Placeholders that need a client answer: `TODO(client)`. Placeholders that need a file: `TODO(asset)`.
- Tick boxes in `docs/04` as work completes; log non-obvious decisions there.
