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

type VariantRow = { size: string; color: string; stock: number }

type ProductRow = {
  slug: string
  name_ar: string
  description_ar: string | null
  material: string | null
  retail_price_piasters: number | null
  weight_grams?: number | null
  colors: string[] | null
  sizes: string[] | null
  sort: number
  category: { slug: string; name_ar: string } | null
  images: unknown
  product_variants: VariantRow[] | null
}

const PRODUCT_COLUMNS =
  'slug,name_ar,description_ar,material,retail_price_piasters,weight_grams,colors,sizes,sort,category:categories(slug,name_ar),images,product_variants(size,color,stock)'

/** products.images jsonb: [{ url, alt }] — tolerate null rows and legacy { src } keys. */
function toImageRefs(value: unknown): ProductImageRef[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .map((item) => ({
      url: typeof item.url === 'string' ? item.url.trim() : typeof item.src === 'string' ? String(item.src).trim() : '',
      alt: typeof item.alt === 'string' && item.alt.trim() ? item.alt.trim() : undefined,
    }))
    .filter((image) => image.url.length > 0)
}

function toProduct(row: ProductRow): Product {
  const variants = row.product_variants ?? []
  return {
    slug: row.slug,
    name: row.name_ar,
    description: row.description_ar ?? undefined,
    category: row.category?.slug ?? 'uncategorized',
    material: row.material ?? '—',
    pricePiasters: row.retail_price_piasters ?? 0,
    weightGrams: row.weight_grams ?? undefined,
    sizes: row.sizes ?? [...new Set(variants.map((variant) => variant.size))],
    colors: row.colors ?? [...new Set(variants.map((variant) => variant.color))],
    variants,
    images: toImageRefs(row.images),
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

  const products = ((data ?? []) as unknown as ProductRow[]).map(toProduct)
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
  return toProduct(data as unknown as ProductRow)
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
