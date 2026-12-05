import type { Product } from '../features/catalog/types'

export function productImage(_slug: string, _color?: string | null): string | null {
  return null
}

export function productGlyphColor(product: Product): string | undefined {
  return product.colors[0]
}
