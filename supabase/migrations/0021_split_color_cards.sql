-- Per-product choice: one card per colour in listings, or a single card.
--
-- Multi-colour products expand into one card per colour by default. An
-- admin can turn this off for a product that should stay a single card
-- (first colour's photo/title, all colours as dots).

alter table public.products
  add column if not exists split_color_cards boolean not null default true;

comment on column public.products.split_color_cards is
  'When true (default), listings render one card per colour; false keeps a single multi-colour card.';
