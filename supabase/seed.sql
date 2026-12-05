-- MUSLIM local placeholder catalog. Safe to run only after 0001 and 0004 migrations.
-- TODO(client): placeholder prices are EGP 650 (Everyday), 850 (Heavyweight),
-- 750 (Oversized), 800 (Zip), 700 (Cropped), and 600 (Essential).
-- TODO(client): confirm all available sizes and colors, and replace each variant's
-- placeholder opening stock (10) with the actual count before launch.
-- All product images are code-drawn hoodie placeholders until owner-supplied hoodie photos exist.
begin;

insert into public.categories (slug, name_ar, sort, active)
values ('hoodies', 'هوديز', 1, true)
on conflict (slug) do update set name_ar = excluded.name_ar, sort = excluded.sort, active = true;

insert into public.products (
  category_id, slug, name_ar, description_ar, material, min_qty,
  sizes, handle_types, colors, images, retail_price_piasters, active, sort
)
select c.id, product.slug, product.name_ar, 'اختار المقاس واللون المناسبين.', null, 1,
       '["S","M","L","XL"]'::jsonb, '[]'::jsonb,
       to_jsonb(product.colors),
       jsonb_build_array(jsonb_build_object('placeholder', 'hoodie-glyph', 'alt', 'رسم توضيحي لهودي')),
       product.price_piasters, true, product.sort
from public.categories c
cross join (values
  ('everyday-hoodie', 'The Everyday Hoodie', array['sand','black']::text[], 65000, 10),
  ('heavyweight-pullover', 'Heavyweight Pullover', array['olive','black']::text[], 85000, 20),
  ('oversized-hoodie', 'Oversized Hoodie', array['rust','off-white']::text[], 75000, 30),
  ('zip-hoodie', 'Zip Hoodie', array['black','olive']::text[], 80000, 40),
  ('cropped-hoodie', 'Cropped Hoodie', array['sand','orange']::text[], 70000, 50),
  ('essential-hoodie', 'Essential Hoodie', array['off-white','black','rust']::text[], 60000, 60)
) as product(slug, name_ar, colors, price_piasters, sort)
where c.slug = 'hoodies'
on conflict (slug) do nothing;

insert into public.product_variants (product_id, size, color, stock)
select p.id, size.value, color.value, 10
from public.products p
cross join lateral jsonb_array_elements_text(p.sizes) size(value)
cross join lateral jsonb_array_elements_text(p.colors) color(value)
where p.slug in (
  'everyday-hoodie', 'heavyweight-pullover', 'oversized-hoodie',
  'zip-hoodie', 'cropped-hoodie', 'essential-hoodie'
)
on conflict (product_id, size, color) do nothing;

insert into public.app_config (key, value, is_public)
values ('payment_mode', '"cod"'::jsonb, true)
on conflict (key) do nothing;

commit;
