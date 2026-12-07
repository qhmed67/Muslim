import { useMemo } from 'react'
import { useProducts } from '../features/catalog/api'
import { productImageAlt, productImageFor } from './productMedia'

/**
 * Photo for each basket line, keyed by product slug.
 *
 * Basket items deliberately carry only what the order needs (slug, size,
 * colour, qty), so the picture is looked up from the catalog list the store
 * already has in cache — no extra request, and the colour the customer picked
 * is honoured by `productImageFor`.
 */
export type BasketPhoto = { src: string; alt: string }

export function useBasketPhotos(): (slug: string, color?: string | null) => BasketPhoto | null {
  const { data: products } = useProducts()
  return useMemo(() => {
    const bySlug = new Map((products ?? []).map((product) => [product.slug, product]))
    return (slug: string, color?: string | null) => {
      const product = bySlug.get(slug)
      if (!product) return null
      const src = productImageFor(product, color)
      return src ? { src, alt: productImageAlt(product) } : null
    }
  }, [products])
}
