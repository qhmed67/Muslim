import { useQuery } from '@tanstack/react-query'
import { hasBackend, supabase } from '../../lib/supabase'

/**
 * Multi-product offers: "suit = hoodie + pants for 400".
 *
 * The database owns the price (create_cod_order charges it). This module only
 * reads the catalog rows so the basket and checkout can show the same saving
 * before the order exists.
 */

export type BundleVariant = {
  size: string
  color: string
  stock: number
  stock_status: 'available' | 'limited' | 'out' | null
}

export type BundleProduct = {
  id: string
  slug: string
  name_ar: string
  retail_price_piasters: number | null
  colors: string[]
  sizes: string[]
  weight_grams: number | null
  images: Array<{ url: string; alt?: string }>
  variants: BundleVariant[]
}

type BundleProductRow = Omit<BundleProduct, 'variants' | 'sizes' | 'weight_grams'> & {
  sizes?: string[] | null
  weight_grams?: number | null
  product_variants?: Array<{
    size: string
    color: string
    stock: number
    stock_status?: string | null
  }> | null
}

export type BundleOffer = {
  id: string
  title_ar: string
  price_piasters: number
  ends_at: string | null
  active: boolean
  sort: number
  products: BundleProduct[]
}

type BundleRow = Omit<BundleOffer, 'products'> & {
  product_bundle_items: Array<{ product_id: string; products: BundleProductRow | null }> | null
}

export async function fetchBundles(): Promise<BundleOffer[]> {
  if (!hasBackend()) return []
  const { data, error } = await supabase
    .from('product_bundles')
    .select(
      'id,title_ar,price_piasters,ends_at,active,sort,product_bundle_items(product_id,products(id,slug,name_ar,retail_price_piasters,colors,sizes,weight_grams,images,product_variants(size,color,stock,stock_status)))',
    )
    .order('sort', { ascending: true })
    .order('created_at', { ascending: false })

  if (error) throw error
  return ((data ?? []) as unknown as BundleRow[]).map((row) => ({
    id: row.id,
    title_ar: row.title_ar,
    price_piasters: row.price_piasters,
    ends_at: row.ends_at,
    active: row.active,
    sort: row.sort,
    products: (row.product_bundle_items ?? [])
      .map((item) => item.products)
      .filter((product): product is BundleProductRow => product !== null)
      .map((product) => ({
        ...product,
        sizes: Array.isArray(product.sizes) ? product.sizes : [],
        weight_grams: product.weight_grams ?? null,
        variants: (product.product_variants ?? []).map((variant) => ({
          size: variant.size,
          color: variant.color,
          stock: Number(variant.stock ?? 0),
          stock_status:
            variant.stock_status === 'available' ||
            variant.stock_status === 'limited' ||
            variant.stock_status === 'out'
              ? variant.stock_status
              : null,
        })),
      })),
  }))
}

export function useBundles() {
  return useQuery({ queryKey: ['bundles'], queryFn: fetchBundles, staleTime: 5 * 60_000 })
}

export type BundleSaving = {
  bundle: BundleOffer
  /** Complete sets in the basket. */
  sets: number
  /** How much the bundle takes off the regular lines. */
  amount: number
}

type PricedItem = { slug: string; qty: number; pricePiasters: number }

/**
 * Same rule as create_cod_order: a bundle applies only when every member is in
 * the basket, for as many complete sets as the rarest member allows. A member's
 * regular price is its lowest unit price, so this can only under-state the
 * saving, never promise more than the server charges.
 */
export function bundleSavings(
  items: PricedItem[],
  bundles: BundleOffer[],
  now = Date.now(),
): BundleSaving[] {
  const savings: BundleSaving[] = []

  for (const bundle of bundles) {
    if (!bundle.active || bundle.products.length === 0) continue
    if (bundle.ends_at && new Date(bundle.ends_at).getTime() <= now) continue

    let sets = Number.POSITIVE_INFINITY
    let regular = 0

    for (const product of bundle.products) {
      const lines = items.filter((item) => item.slug === product.slug)
      const qty = lines.reduce((sum, item) => sum + item.qty, 0)
      if (qty === 0) {
        sets = 0
        break
      }
      sets = Math.min(sets, qty)
      regular += Math.min(...lines.map((line) => line.pricePiasters))
    }

    if (sets > 0 && Number.isFinite(sets) && regular > bundle.price_piasters) {
      savings.push({
        bundle,
        sets,
        amount: (regular - bundle.price_piasters) * sets,
      })
    }
  }

  return savings
}

export function savingsTotal(savings: BundleSaving[]): number {
  return savings.reduce((sum, saving) => sum + saving.amount, 0)
}
