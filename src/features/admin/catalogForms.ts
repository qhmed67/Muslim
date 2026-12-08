import { z } from 'zod'

/**
 * Validation for the admin catalog forms. Schema columns come straight from
 * supabase/migrations/0001_catalog.sql and 0004_muslim_retail_cod.sql; the price is
 * entered in EGP and stored in integer piasters (qurush), never a float.
 *
 * No `z.coerce`: the fields below are fed numbers by the numeric inputs, so input and
 * output types stay identical and react-hook-form can type the resolver.
 */

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

const sortValue = z
  .number({ error: 'اكتب رقم ترتيب صحيح' })
  .int('رقم الترتيب عدد صحيح')
  .min(0, 'رقم الترتيب ما يقلش عن صفر')
  .max(9999, 'رقم الترتيب كبير جداً')

export const categorySchema = z.object({
  name_ar: z
    .string()
    .trim()
    .min(2, 'اكتب اسم الفئة بالعربي (حرفين على الأقل)')
    .max(60, 'اسم الفئة طويل'),
  slug: z
    .string()
    .trim()
    .min(2, 'اكتب رابط مختصر بالإنجليزي')
    .max(60, 'الرابط المختصر طويل')
    .regex(SLUG_PATTERN, 'حروف إنجليزية صغيرة وأرقام وشرطات فقط، مثل: hoodies'),
  sort: sortValue,
  active: z.boolean(),
})

export type CategoryValues = z.infer<typeof categorySchema>

/**
 * Scalar columns only. sizes / colors / handle_types / images are edited by the tag
 * inputs and the Drive field, so they live in component state and are validated in
 * ProductForm (`normalizeTags` + the min-one checks) rather than through
 * react-hook-form — no phantom "expected array" errors for fields the form never
 * owns.
 */
export const productSchema = z.object({
  category_id: z.string().min(1, 'اختار الفئة — كل منتج لازم يكون في فئة'),
  name_ar: z
    .string()
    .trim()
    .min(2, 'اكتب اسم المنتج (حرفين على الأقل)')
    .max(120, 'اسم المنتج طويل'),
  slug: z
    .string()
    .trim()
    .min(2, 'اكتب رابط مختصر بالإنجليزي')
    .max(80, 'الرابط المختصر طويل')
    .regex(SLUG_PATTERN, 'حروف إنجليزية صغيرة وأرقام وشرطات فقط، مثل: everyday-hoodie'),
  description_ar: z.string().trim().max(2000, 'الوصف طويل'),
  material: z.string().trim().max(80, 'المادة طويلة'),
  min_qty: z
    .number({ error: 'اكتب أقل كمية كرقم' })
    .int('أقل كمية عدد صحيح')
    .min(1, 'أقل كمية 1 على الأقل')
    .max(9999, 'أقل كمية كبيرة جداً'),
  priceEgp: z
    .number({ error: 'اكتب السعر بالجنيه' })
    .positive('اكتب السعر بالجنيه')
    .max(1000000, 'السعر كبير جداً'),
  weightGrams: z
    .number({ error: 'اكتب الوزن بالجرام كرقم' })
    .int('الوزن عدد صحيح بالجرام')
    .min(0, 'الوزن اختياري — سيبه صفر لو مش معروف')
    .max(100000, 'الوزن كبير جداً'),
  active: z.boolean(),
  sort: sortValue,
})

export type ProductValues = z.infer<typeof productSchema>

export type StockCell = { size: string; color: string; stock: number }

export const stockKey = (size: string, color: string) => `${size}\u0000${color}`

/** Sizes are short (products.sizes is matched against product_variants.size, max 16). */
export const SIZE_MAX = 16
export const COLOR_MAX = 40

/** Sizes/colors/handle types: trimmed, de-duplicated (case-insensitive), capped. */
export function normalizeTags(values: string[], maxLength = 40, max = 24): string[] {
  const seen = new Set<string>()
  const tags: string[] = []
  for (const value of values) {
    const tag = value.trim()
    const key = tag.toLocaleLowerCase('en')
    if (!tag || tag.length > maxLength || seen.has(key)) continue
    seen.add(key)
    tags.push(tag)
    if (tags.length >= max) break
  }
  return tags
}

/**
 * The variant grid is always sizes × colors (product_variants is unique on
 * product_id, size, color); pairs that already exist keep their stock.
 */
export function buildVariantGrid(sizes: string[], colors: string[], existing: StockCell[] = []): StockCell[] {
  const previous = new Map(existing.map((cell) => [stockKey(cell.size, cell.color), cell.stock]))
  const cells: StockCell[] = []
  for (const size of sizes) {
    for (const color of colors) {
      cells.push({ size, color, stock: previous.get(stockKey(size, color)) ?? 0 })
    }
  }
  return cells
}

/**
 * Slug from a name: the Latin/ASCII part is kept and normalized. An Arabic-only name
 * yields nothing usable, and the field's validation error tells the admin to type it.
 */
export function slugify(value: string): string {
  const parts = value
    .trim()
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
  return parts.join('-').slice(0, 80)
}
