import { useQuery } from '@tanstack/react-query'
import { hasBackend, supabase as supabaseClient } from '../../lib/supabase'
import { seedCategories, seedProducts } from './seed'
import type { Category, Product, ProductImageRef } from './types'

/**
 * The client is created on first use inside `lib/supabase`, so importing it here
 * costs nothing. It is a static import on purpose: a dynamic `import()` of that
 * module made the bundler emit two chunks that imported each other, and the
 * factory was still undefined when the first call ran.
 */
async function getClient() {
  return hasBackend() ? supabaseClient : null
}

type VariantRow = { size: string; color: string; stock: number; stock_status?: string | null }

type OfferRow = {
  product_id: string
  qty: number
  price_piasters: number
  ends_at: string | null
}

/**
 * Best live offer per product id: the cheapest per unit, the same rule the checkout
 * charges by, so the badge on the card and the price at checkout cannot disagree.
 */
async function loadOffers(
  supabase: NonNullable<Awaited<ReturnType<typeof getClient>>>,
): Promise<Map<string, OfferRow>> {
  const { data, error } = await supabase
    .from('product_offers')
    .select('product_id,qty,price_piasters,ends_at')
    .eq('active', true)

  // An offer is a bonus: if this query fails the shop still sells at list price.
  if (error) {
    if (import.meta.env.DEV) console.warn('[catalog] offers unavailable:', error.message)
    return new Map()
  }

  const now = Date.now()
  const best = new Map<string, OfferRow>()
  for (const offer of (data ?? []) as OfferRow[]) {
    if (offer.ends_at && new Date(offer.ends_at).getTime() <= now) continue
    const current = best.get(offer.product_id)
    const perUnit = offer.price_piasters / Math.max(1, offer.qty)
    const currentUnit = current ? current.price_piasters / Math.max(1, current.qty) : Number.POSITIVE_INFINITY
    if (!current || perUnit < currentUnit) best.set(offer.product_id, offer)
  }
  return best
}

/** The database keeps the status; older rows (or a stale cache) only have the count. */
function stockStatus(row: VariantRow): Product['variants'][number]['status'] {
  if (row.stock_status === 'available' || row.stock_status === 'limited' || row.stock_status === 'out') {
    return row.stock_status
  }
  return (row.stock ?? 0) <= 0 ? 'out' : (row.stock ?? 0) <= 3 ? 'limited' : 'available'
}

type ProductRow = {
  id: string
  slug: string
  name_ar: string
  description_ar: string | null
  material: string | null
  retail_price_piasters: number | null
  sale_price_piasters?: number | null
  sale_ends_at?: string | null
  free_shipping?: boolean | null
  weight_grams?: number | null
  colors: string[] | null
  sizes: string[] | null
  sort: number
  split_color_cards?: boolean | null
  category: { slug: string; name_ar: string } | null
  images: unknown
  product_variants: VariantRow[] | null
}

const PRODUCT_COLUMNS =
  'id,slug,name_ar,description_ar,material,retail_price_piasters,sale_price_piasters,sale_ends_at,free_shipping,weight_grams,colors,sizes,sort,split_color_cards,category:categories(slug,name_ar),images,product_variants(size,color,stock,stock_status)'

/** products.images jsonb: [{ url, alt }] — tolerate null rows and legacy { src } keys. */
function toImageRefs(value: unknown): ProductImageRef[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .map((item) => ({
      url: typeof item.url === 'string' ? item.url.trim() : typeof item.src === 'string' ? String(item.src).trim() : '',
      alt: typeof item.alt === 'string' && item.alt.trim() ? item.alt.trim() : undefined,
      color: typeof item.color === 'string' && item.color.trim() ? item.color.trim() : undefined,
    }))
    .filter((image) => image.url.length > 0)
}

function toProduct(row: ProductRow, offer?: OfferRow): Product {
  const variants = (row.product_variants ?? []).map((variant) => ({
    size: variant.size,
    color: variant.color,
    stock: variant.stock,
    status: stockStatus(variant),
  }))
  const saleLive =
    row.sale_price_piasters != null && (!row.sale_ends_at || new Date(row.sale_ends_at) > new Date())
  return {
    slug: row.slug,
    name: row.name_ar,
    description: row.description_ar ?? undefined,
    category: row.category?.slug ?? 'uncategorized',
    material: row.material ?? '—',
    pricePiasters: row.retail_price_piasters ?? 0,
    salePricePiasters: saleLive ? (row.sale_price_piasters ?? undefined) : undefined,
    freeShipping: row.free_shipping ?? false,
    offer: offer
      ? { qty: offer.qty, pricePiasters: offer.price_piasters, endsAt: offer.ends_at ?? undefined }
      : undefined,
    weightGrams: row.weight_grams ?? undefined,
    sizes: row.sizes ?? [...new Set(variants.map((variant) => variant.size))],
    colors: row.colors ?? [...new Set(variants.map((variant) => variant.color))],
    variants,
    images: toImageRefs(row.images),
    splitColorCards: row.split_color_cards !== false,
    sort: row.sort,
  }
}

async function loadProducts(): Promise<Product[]> {
  const supabase = await getClient()
  if (!supabase) {
    if (import.meta.env.DEV) return seedProducts
    throw new Error('Supabase is not configured')
  }

  const { data, error } = await supabase
    .from('products')
    .select(PRODUCT_COLUMNS)
    .eq('active', true)
    .order('sort')

  if (error) {
    // Migrations may not be applied yet in local/dev; keep the UI usable with seed data.
    if (import.meta.env.DEV) {
      console.warn('[catalog] falling back to seed data:', error.message)
      return seedProducts
    }
    throw error
  }

  const offers = await loadOffers(supabase)
  const products = ((data ?? []) as unknown as ProductRow[]).map((row) => toProduct(row, offers.get(row.id)))
  if (import.meta.env.DEV && products.length === 0) {
    console.warn('[catalog] remote catalog is empty; using seed data')
    return seedProducts
  }
  return products
}

async function loadProduct(slug: string): Promise<Product | null> {
  const supabase = await getClient()
  if (!supabase) {
    if (import.meta.env.DEV) return seedProducts.find((p) => p.slug === slug) ?? null
    throw new Error('Supabase is not configured')
  }

  const { data, error } = await supabase
    .from('products')
    .select(PRODUCT_COLUMNS)
    .eq('active', true)
    .eq('slug', slug)
    .maybeSingle()

  if (error) {
    if (import.meta.env.DEV) {
      console.warn('[catalog] falling back to seed data:', error.message)
      return seedProducts.find((p) => p.slug === slug) ?? null
    }
    throw error
  }

  if (!data) {
    if (import.meta.env.DEV) return seedProducts.find((p) => p.slug === slug) ?? null
    return null
  }
  const row = data as unknown as ProductRow
  const offers = await loadOffers(supabase)
  return toProduct(row, offers.get(row.id))
}

async function loadCategories(): Promise<Category[]> {
  const supabase = await getClient()
  if (!supabase) {
    if (import.meta.env.DEV) return seedCategories
    throw new Error('Supabase is not configured')
  }

  const { data, error } = await supabase
    .from('categories')
    .select('slug,name_ar,sort')
    .eq('active', true)
    .order('sort')

  if (error) {
    if (import.meta.env.DEV) {
      console.warn('[catalog] falling back to seed categories:', error.message)
      return seedCategories
    }
    throw error
  }

  const categories = ((data ?? []) as { slug: string; name_ar: string; sort: number }[]).map(
    (c) => ({ slug: c.slug, name: c.name_ar, sort: c.sort }),
  )
  if (import.meta.env.DEV && categories.length === 0) return seedCategories
  return categories
}

export function useProducts() {
  return useQuery({ queryKey: ['products'], queryFn: loadProducts })
}

export function useProduct(slug: string) {
  return useQuery({
    queryKey: ['product', slug],
    queryFn: () => loadProduct(slug),
    enabled: Boolean(slug),
  })
}

export function useCategories() {
  return useQuery({ queryKey: ['categories'], queryFn: loadCategories })
}

export function backendConfigured(): boolean {
  return Boolean(
    import.meta.env.VITE_SUPABASE_URL &&
      (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY),
  )
}
