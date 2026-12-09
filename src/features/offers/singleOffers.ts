import { useQuery } from '@tanstack/react-query'
import { hasBackend, supabase } from '../../lib/supabase'

/**
 * Single-product offers ("buy 3 of this hoodie for 900").
 *
 * The database owns the price (create_cod_order groups by product across
 * sizes/colours). This module reads the same offers so the basket and
 * checkout can preview the same saving before the order exists.
 */

export type SingleOffer = {
  slug: string
  qty: number
  pricePiasters: number
  endsAt: string | null
  /** Effective unit price (sale while it runs, else retail). */
  unitPiasters: number
}

type OfferRow = {
  qty: number
  price_piasters: number
  ends_at: string | null
  active: boolean
  products: {
    slug: string
    retail_price_piasters: number | null
    sale_price_piasters: number | null
    sale_ends_at: string | null
  } | null
}

function effectiveUnit(product: OfferRow['products'], now: number): number | null {
  if (!product || product.retail_price_piasters === null) return null
  if (
    product.sale_price_piasters !== null &&
    (!product.sale_ends_at || new Date(product.sale_ends_at).getTime() > now)
  ) {
    return product.sale_price_piasters
  }
  return product.retail_price_piasters
}

export async function fetchSingleOffers(now = Date.now()): Promise<SingleOffer[]> {
  if (!hasBackend()) return []
  const { data, error } = await supabase
    .from('product_offers')
    .select('qty,price_piasters,ends_at,active,products(slug,retail_price_piasters,sale_price_piasters,sale_ends_at)')
    .eq('active', true)

  if (error) throw error
  const offers: SingleOffer[] = []
  for (const row of (data ?? []) as unknown as OfferRow[]) {
    const unit = effectiveUnit(row.products, now)
    if (!row.products || unit === null || unit <= 0) continue
    offers.push({
      slug: row.products.slug,
      qty: row.qty,
      pricePiasters: row.price_piasters,
      endsAt: row.ends_at,
      unitPiasters: unit,
    })
  }
  return offers
}

export function useSingleOffers() {
  return useQuery({ queryKey: ['single-offers'], queryFn: () => fetchSingleOffers(), staleTime: 5 * 60_000 })
}

type PricedItem = { slug: string; qty: number; pricePiasters: number }

/**
 * Applies grouped single-product offers to basket lines, mirroring
 * create_cod_order: complete groups across sizes/colours of one product are
 * charged at the offer price, leftovers at the line price. Returns the
 * adjusted items (for bundle pricing on charged units) and the saving
 * against the basket's own line prices.
 */
export function applySingleOffers<T extends PricedItem>(
  items: T[],
  offers: SingleOffer[],
  now = Date.now(),
): { items: T[]; savings: number } {
  const bySlug = new Map<string, T[]>()
  for (const item of items) {
    const list = bySlug.get(item.slug) ?? []
    list.push(item)
    bySlug.set(item.slug, list)
  }

  const adjusted: T[] = []
  let savings = 0

  for (const [slug, lines] of bySlug) {
    const totalQty = lines.reduce((sum, line) => sum + line.qty, 0)
    const originalSubtotal = lines.reduce((sum, line) => sum + line.pricePiasters * line.qty, 0)

    let best: SingleOffer | null = null
    let bestSaving = 0
    for (const offer of offers) {
      if (offer.slug !== slug || offer.qty <= 0 || offer.qty > totalQty) continue
      if (offer.endsAt && new Date(offer.endsAt).getTime() <= now) continue
      const groups = Math.floor(totalQty / offer.qty)
      const saving = groups * (offer.qty * offer.unitPiasters - offer.pricePiasters)
      if (saving > bestSaving) {
        bestSaving = saving
        best = offer
      }
    }

    if (!best) {
      adjusted.push(...lines)
      continue
    }

    const groups = Math.floor(totalQty / best.qty)
    let groupedRemaining = groups * best.qty
    const groupedTotal = groups * best.pricePiasters
    let allocated = 0
    let adjustedSubtotal = 0

    for (const line of lines) {
      let lineTotal = line.pricePiasters * line.qty
      if (groupedRemaining > 0) {
        const groupedQty = Math.min(line.qty, groupedRemaining)
        const groupedAmount =
          groupedQty === groupedRemaining
            ? groupedTotal - allocated
            : Math.floor((best.pricePiasters * groupedQty) / best.qty)
        allocated += groupedAmount
        groupedRemaining -= groupedQty
        lineTotal = (line.qty - groupedQty) * line.pricePiasters + groupedAmount
      }
      adjustedSubtotal += lineTotal
      adjusted.push({
        ...line,
        pricePiasters: line.qty > 0 ? Math.floor(lineTotal / line.qty) : line.pricePiasters,
      })
    }

    savings += Math.max(0, originalSubtotal - adjustedSubtotal)
  }

  return { items: adjusted, savings }
}
