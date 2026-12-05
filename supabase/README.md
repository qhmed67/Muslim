# Local MUSLIM catalog seed

The seed contains six replaceable hoodie placeholders. Prices are round EGP examples, not approved retail prices; sizes, colors, and per-variant opening stock of 10 are placeholders requiring client confirmation. No remote database was seeded.

Telegram includes an admin link only when `PUBLIC_APP_URL` is set to the approved HTTPS storefront origin; no domain is assumed.

Apply the additive migrations to a local Supabase database first, then run:

```sh
npx supabase db reset
```

`db reset` applies local migrations and `supabase/seed.sql`. To run only the seed against an already-migrated local database:

```sh
npx supabase db execute --file supabase/seed.sql
```

Replace all `TODO(client)` price, size, color, and stock values with confirmed details before launch. Replace the generated hoodie glyph with owner-supplied hoodie photos when available.
