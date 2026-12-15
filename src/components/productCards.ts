import { colorLabel } from '../features/catalog/colors'
import type { Product } from '../features/catalog/types'

/**
 * One card per colour for multi-colour products, so a hoodie in three
 * colours is three cards (name + colour), each opening the product page
 * with that colour selected. Orphaned colour keys (deleted palette
 * entries) never become cards.
 */
export function expandProductColors(
  products: Product[],
): Array<{ product: Product; color?: string }> {
  return products.flatMap((product) => {
    if (product.splitColorCards === false) return [{ product }]
    const known = product.colors.filter((entry) => colorLabel(entry) !== entry)
    if (known.length <= 1) return [{ product, color: known[0] }]
    return known.map((color) => ({ product, color }))
  })
}
