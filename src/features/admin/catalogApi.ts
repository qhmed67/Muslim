import { driveFileId } from '../../lib/driveUrl'
import { hasBackend, supabase } from '../../lib/supabase'
import type {
  AdminCategory,
  AdminProduct,
  CategoryInput,
  DeleteCategoryResult,
  ProductInput,
  ProductImage,
  SortRow,
  VariantRow,
} from './types'

/**
 * Typed CRUD for the catalog: public.categories, public.products and
 * public.product_variants. Column names match the migrations exactly
 * (0001_catalog.sql + 0004_muslim_retail_cod.sql) — nothing here invents a field.
 *
 * Admin writes need BOTH a table grant and an RLS policy; 0008 +
 * 0009_admin_catalog_writes.sql provide them (is_admin()).
 *
 * The owner rule "a product must belong to a category" is enforced in three places:
 * the product form requires a category, 0011 adds a CHECK (category_id IS NOT NULL)
 * for everything written from now on, and deleting a non-empty category is refused
 * (ON DELETE RESTRICT in 0009, pre-checked by admin_delete_category so the UI can
 * explain the count in Arabic and offer reassignment).
 */

const CATEGORY_COLUMNS =
  'id,slug,name_ar,sort,active,products(count)'

const PRODUCT_COLUMNS = [
  'id',
  'category_id',
  'slug',
  'name_ar',
  'description_ar',
  'material',
  'min_qty',
  'sizes',
  'handle_types',
  'colors',
  'images',
  'retail_price_piasters',
  'sale_price_piasters',
  'sale_ends_at',
  'free_shipping',
  'weight_grams',
  'active',
  'sort',
  'split_color_cards',
  'updated_at',
  'category:categories(slug,name_ar)',
  'product_variants(id,size,color,stock,stock_status)',
].join(',')

function client() {
  if (!hasBackend()) throw new Error('Supabase is not configured')
  return supabase
}

export function fail(context: string, error: { message?: string; code?: string; details?: string } | null) {
  if (!error) return
  const suffix = error.message ? ` (${error.message})` : ''
  throw new Error(`${context}${suffix}`)
}

function textList(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value
    .map((item) => (typeof item === 'string' ? item.trim() : typeof item === 'number' ? String(item) : ''))
    .filter(Boolean)
}

/** products.images jsonb: [{ url, alt }] — see DriveUploadField / docs/01. */
function imageList(value: unknown): ProductImage[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .map((item) => ({
      url: typeof item.url === 'string' ? item.url : typeof item.src === 'string' ? item.src : '',
      alt: typeof item.alt === 'string' ? item.alt : '',
      ...(typeof item.color === 'string' && item.color.trim() ? { color: item.color.trim() } : {}),
    }))
    .filter((image) => image.url.length > 0)
}

function nullableText(value: string | null | undefined): string | null {
  const trimmed = value?.trim()
  return trimmed ? trimmed : null
}

/* ------------------------------------------------------------------ categories */

export async function listCategories(): Promise<AdminCategory[]> {
  const { data, error } = await client()
    .from('categories')
    .select(CATEGORY_COLUMNS)
    .order('sort', { ascending: true })

  fail('تعذّر قراءة الفئات', error)
  return ((data ?? []) as unknown as Record<string, unknown>[]).map((row) =>
    mapCategory(row),
  )
}

function mapCategory(row: Record<string, unknown>): AdminCategory {
  const counts = row.products as { count?: number }[] | null | undefined
  return {
    id: String(row.id),
    slug: String(row.slug),
    name_ar: String(row.name_ar ?? ''),
    sort: Number(row.sort ?? 0),
    active: Boolean(row.active),
    product_count: Number(counts?.[0]?.count ?? row.products_count ?? 0),
  }
}

export async function createCategory(input: CategoryInput): Promise<AdminCategory> {
  const { data, error } = await client()
    .from('categories')
    .insert({
      slug: input.slug,
      name_ar: input.name_ar,
      sort: input.sort,
      active: input.active,
    })
    .select('id,slug,name_ar,sort,active')
    .single()

  fail('تعذّر إضافة الفئة', error)
  return { ...(data as unknown as Omit<AdminCategory, 'product_count'>), product_count: 0 }
}

export async function updateCategory(id: string, input: CategoryInput): Promise<AdminCategory> {
  const { data, error } = await client()
    .from('categories')
    .update({ slug: input.slug, name_ar: input.name_ar, sort: input.sort, active: input.active })
    .eq('id', id)
    .select('id,slug,name_ar,sort,active')
    .single()

  fail('تعذّر حفظ الفئة', error)
  return { ...(data as unknown as Omit<AdminCategory, 'product_count'>), product_count: 0 }
}

/**
 * Delete a category. The SECURITY DEFINER function refuses when products still
 * point at it (and reports how many), unless a target category is supplied, in
 * which case the products move first — never orphans.
 */
export async function deleteCategory(id: string, moveTo?: string | null): Promise<DeleteCategoryResult> {
  const { data: category } = await client().from('categories').select('name_ar').eq('id', id).maybeSingle()
  const guarded = await localCategoryGuard(id, moveTo)
  const result = guarded === 'missing-function' ? await fallbackDeleteCategory(id, moveTo) : guarded

  // Best-effort: trash the category's Drive folder only when it is empty
  // (products moved elsewhere keep their files where they are).
  if (result.ok && typeof category?.name_ar === 'string' && category.name_ar.trim()) {
    try {
      const drive = await import('./drive')
      if (drive.getDriveToken()) {
        const folderId = await drive.findDriveFolderPath(['MUSLIM', category.name_ar.trim()])
        if (folderId) await drive.trashDriveFolderIfEmpty(folderId)
      }
    } catch {
      // Cleanup only; the category is already gone from the database.
    }
  }
  return result
}

/** How many products a category holds — used by the fallback delete path. */
async function countProducts(categoryId: string): Promise<number> {
  const { count, error } = await client()
    .from('products')
    .select('id', { count: 'exact', head: true })
    .eq('category_id', categoryId)

  fail('تعذّر قراءة منتجات الفئة', error)
  return count ?? 0
}

async function localCategoryGuard(
  id: string,
  moveTo?: string | null,
): Promise<DeleteCategoryResult | 'missing-function'> {
  const { data, error } = await client().rpc('admin_delete_category', {
    p_category_id: id,
    p_move_to: moveTo ?? null,
  })

  if (error) {
    // PGRST202: function not deployed (migration 0009 outstanding).
    if (/PGRST202|admin_delete_category/.test(error.message)) return 'missing-function'
    fail('تعذّر حذف الفئة', error)
  }

  const result = (data ?? {}) as { ok?: boolean; moved?: number; error?: string; product_count?: number }
  if (result.ok) return { ok: true, moved: Number(result.moved ?? 0) }
  return {
    ok: false,
    error: result.error === 'category_not_empty' ? 'category_not_empty' : (result.error ?? 'unknown'),
    productCount: Number(result.product_count ?? 0),
  }
}

async function fallbackDeleteCategory(id: string, moveTo?: string | null): Promise<DeleteCategoryResult> {
  const used = await countProducts(id)
  if (used > 0) {
    if (!moveTo || moveTo === id) {
      return { ok: false, error: 'category_not_empty', productCount: used }
    }
    const { error } = await client().from('products').update({ category_id: moveTo }).eq('category_id', id)
    fail('تعذّر نقل منتجات الفئة', error)
  }

  const { error } = await client().from('categories').delete().eq('id', id)
  if (error && /foreign key|23503/i.test(error.message)) {
    return { ok: false, error: 'category_not_empty', productCount: used }
  }
  fail('تعذّر حذف الفئة', error)
  return { ok: true, moved: 0 }
}

/** Move products between categories (reassignment without deleting). */
export async function reassignProducts(fromId: string, toId: string): Promise<number> {
  const { data, error } = await client()
    .from('products')
    .update({ category_id: toId })
    .eq('category_id', fromId)
    .select('id')

  fail('تعذّر نقل المنتجات', error)
  return (data ?? []).length
}

/** New order = the id list; `sort` is rewritten to the position (1..n). */
export async function reorderCategories(rows: SortRow[]): Promise<void> {
  await applyOrder('categories', rows)
}

/* --------------------------------------------------------------------- products */

export async function listProducts(categoryId?: string | null): Promise<AdminProduct[]> {
  let query = client().from('products').select(PRODUCT_COLUMNS).order('sort', { ascending: true })
  if (categoryId) query = query.eq('category_id', categoryId)

  const { data, error } = await query
  fail('تعذّر قراءة المنتجات', error)
  return ((data ?? []) as unknown as Record<string, unknown>[]).map(mapProduct)
}

function mapProduct(row: Record<string, unknown>): AdminProduct {
  const category = row.category as { slug?: string; name_ar?: string } | null
  return {
    id: String(row.id),
    category_id: String(row.category_id ?? ''),
    category: category ? { slug: String(category.slug ?? ''), name_ar: String(category.name_ar ?? '') } : null,
    slug: String(row.slug ?? ''),
    name_ar: String(row.name_ar ?? ''),
    description_ar: typeof row.description_ar === 'string' ? row.description_ar : '',
    material: typeof row.material === 'string' ? row.material : '',
    min_qty: Number(row.min_qty ?? 1),
    sizes: textList(row.sizes),
    handle_types: textList(row.handle_types),
    colors: textList(row.colors),
    images: imageList(row.images),
    retail_price_piasters:
      row.retail_price_piasters === null || row.retail_price_piasters === undefined
        ? null
        : Number(row.retail_price_piasters),
    sale_price_piasters:
      row.sale_price_piasters === null || row.sale_price_piasters === undefined
        ? null
        : Number(row.sale_price_piasters),
    sale_ends_at: typeof row.sale_ends_at === 'string' ? row.sale_ends_at : null,
    free_shipping: Boolean(row.free_shipping),
    weight_grams:
      row.weight_grams === null || row.weight_grams === undefined
        ? null
        : Number(row.weight_grams),
    active: Boolean(row.active),
    sort: Number(row.sort ?? 0),
    split_color_cards: row.split_color_cards !== false,
    updated_at: String(row.updated_at ?? ''),
    product_variants: Array.isArray(row.product_variants)
      ? (row.product_variants as VariantRow[])
      : [],
  }
}

function productPayload(input: ProductInput) {
  return {
    category_id: input.category_id,
    slug: input.slug,
    name_ar: input.name_ar,
    description_ar: nullableText(input.description_ar),
    material: nullableText(input.material),
    min_qty: input.min_qty,
    sizes: input.sizes,
    handle_types: input.handle_types,
    colors: input.colors,
    images: input.images,
    retail_price_piasters: input.retail_price_piasters,
    sale_price_piasters: input.sale_price_piasters,
    sale_ends_at: input.sale_ends_at,
    free_shipping: input.free_shipping,
    weight_grams: input.weight_grams ?? null,
    active: input.active,
    sort: input.sort,
    split_color_cards: input.split_color_cards ?? true,
  }
}

/**
 * Insert or update the product row, then reconcile product_variants so the
 * size × color grid and the database agree. Variant rows are part of saving a
 * product, so the call is atomic from the caller's point of view.
 */
export async function saveProduct(input: ProductInput, id?: string): Promise<string> {
  const db = client()
  const payload = productPayload(input)

  const request = id ? db.from('products').update(payload).eq('id', id) : db.from('products').insert(payload)
  const { data, error } = await request.select('id').single()
  fail(id ? 'تعذّر حفظ المنتج' : 'تعذّر إضافة المنتج', error)

  const productId = String((data as { id?: string } | null)?.id ?? id ?? '')
  if (!productId) throw new Error('تعذّر تحديد المنتج بعد الحفظ')

  await syncVariants(productId, input.variants)
  return productId
}

export const createProduct = (input: ProductInput) => saveProduct(input)

export const updateProduct = (id: string, input: ProductInput) => saveProduct(input, id)

/** Trash Drive files no other product still references. Best-effort only. */
async function trashUnsharedDriveFiles(productId: string, images: unknown): Promise<void> {
  const ownIds = [
    ...new Set(
      imageList(images)
        .map((image) => driveFileId(image.url))
        .filter((fileId): fileId is string => Boolean(fileId)),
    ),
  ]
  if (ownIds.length === 0) return

  const { data: others } = await client().from('products').select('id,images').neq('id', productId)
  const shared = new Set(
    ((others ?? []) as Array<{ images?: unknown }>).flatMap((row) =>
      imageList(row.images)
        .map((image) => driveFileId(image.url))
        .filter((fileId): fileId is string => Boolean(fileId)),
    ),
  )

  const drive = await import('./drive')
  for (const fileId of ownIds) {
    if (!shared.has(fileId)) await drive.trashDriveFile(fileId)
  }
}

export async function deleteProduct(id: string): Promise<void> {
  const db = client()
  const { data: existing } = await db
    .from('products')
    .select('name_ar,category_id,images')
    .eq('id', id)
    .maybeSingle()

  // Variants disappear with the product (FK on delete cascade).
  const { error } = await db.from('products').delete().eq('id', id)
  fail('تعذّر حذف المنتج', error)

  // Best-effort Drive cleanup after the row is gone: trash this product's
  // photos (unless another product shares one), then its folder if empty.
  // Skipped silently when the admin has not signed in to Drive this session.
  try {
    const drive = await import('./drive')
    if (!drive.getDriveToken() || !existing) return
    await trashUnsharedDriveFiles(id, existing.images)

    const productName = typeof existing.name_ar === 'string' ? existing.name_ar.trim() : ''
    const categoryId = typeof existing.category_id === 'string' ? existing.category_id : null
    if (productName && categoryId) {
      const { data: category } = await db
        .from('categories')
        .select('name_ar')
        .eq('id', categoryId)
        .maybeSingle()
      const categoryName = typeof category?.name_ar === 'string' ? category.name_ar.trim() : ''
      if (categoryName) {
        const folderId = await drive.findDriveFolderPath(['MUSLIM', categoryName, productName])
        if (folderId) await drive.trashDriveFolderIfEmpty(folderId)
      }
    }
  } catch {
    // Cleanup only; the product is already gone from the database.
  }
}

/** Insert missing variants, fix changed stock, drop variants outside the grid. */
async function syncVariants(productId: string, variants: VariantRow[]): Promise<void> {
  const db = client()
  const { data, error } = await db
    .from('product_variants')
    .select('id,size,color,stock,stock_status')
    .eq('product_id', productId)

  fail('تعذّر قراءة المخزون', error)
  const existing = (data ?? []) as VariantRow[]
  const keyOf = (row: { size: string; color: string }) => `${row.size} ${row.color}`
  const wanted = new Map(variants.map((row) => [keyOf(row), row]))
  const current = new Map(existing.map((row) => [keyOf(row), row]))

  const toInsert = variants.filter((row) => !current.has(keyOf(row)))
  const toUpdate = variants.filter((row) => {
    const found = current.get(keyOf(row))
    return found ? (found.stock_status ?? null) !== (row.stock_status ?? null) : false
  })
  const toDelete = existing.filter((row) => !wanted.has(keyOf(row)))

  const writes: PromiseLike<{ error: { message?: string } | null }>[] = []

  if (toInsert.length > 0) {
    writes.push(
      db
        .from('product_variants')
        .insert(
          toInsert.map((row) => ({
            product_id: productId,
            size: row.size,
            color: row.color,
            // The insert trigger derives the status from the count, so the count
            // must already mean the chosen status (0 out, 3 limited, 10 available).
            stock: row.stock_status === 'out' ? 0 : row.stock_status === 'limited' ? 3 : 10,
            stock_status: row.stock_status ?? 'available',
          })),
        ),
    )
  }
  for (const row of toUpdate) {
    writes.push(
      // The trigger keeps `stock` consistent with the status, so send only the status.
      db
        .from('product_variants')
        .update({ stock_status: row.stock_status ?? 'available' })
        .eq('product_id', productId)
        .eq('size', row.size)
        .eq('color', row.color),
    )
  }
  if (toDelete.length > 0) {
    writes.push(db.from('product_variants').delete().in('id', toDelete.map((row) => row.id)))
  }

  const settled = await Promise.all(writes)
  for (const result of settled) {
    fail('تعذّر حفظ المخزون', result.error ?? null)
  }
}

export async function reorderProducts(rows: SortRow[]): Promise<void> {
  await applyOrder('products', rows)
}

/** One write per row whose position actually changed; the rest stay untouched. */
async function applyOrder(table: 'categories' | 'products', rows: SortRow[]): Promise<void> {
  const db = client()
  const changed = rows.filter((row) => row.sort !== row.next)
  const settled = await Promise.all(
    changed.map((row) => db.from(table).update({ sort: row.next }).eq('id', row.id)),
  )
  for (const result of settled) {
    fail(`تعذّر ترتيب ${table === 'categories' ? 'الفئات' : 'المنتجات'}`, result.error ?? null)
  }
}

/* ---------------------------------------------------------------- error message */

/** Turn a Supabase/Postgres error into something an Arabic-speaking admin reads. */
export function catalogError(error: unknown): string {
  // PostgREST returns plain objects ({ message, code, details }), not Errors.
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null && 'message' in error
        ? String((error as { message?: unknown }).message ?? '')
        : String(error ?? '')
  const value = message.toLowerCase()

  if (value.includes('duplicate key') || value.includes('23505')) {
    return value.includes('slug')
      ? 'الرابط المختصر مستخدم بالفعل. اختار غيره.'
      : 'فيه سجل بنفس القيمة. راجع الحقول.'
  }
  if (value.includes('foreign key') || value.includes('23503')) {
    return 'الفئة دي لسه مرتبطة بمنتجات. انقل المنتجات لفئة تانية الأول.'
  }
  if (value.includes('row-level security') || value.includes('insufficient privilege') || value.includes('403')) {
    return 'الحساب ده مفيش فيه صلاحية يعدّل الكتالوج. تأكد إن migration 0009 متطبقة.'
  }
  if (value.includes('not configured')) return 'الموقع مش متظبط على قاعدة البيانات.'
  if (value.includes('fetch') || value.includes('networkerror')) return 'حصل خطأ في الاتصال. جرّب تاني.'
  return message || 'حصل خطأ غير متوقع.'
}

/* --------------------------------------------------------------------- money */

export const piastersToEgp = (piasters: number | null): number => (piasters === null ? 0 : piasters / 100)

export const egpToPiasters = (egp: number): number => Math.round(egp * 100)
