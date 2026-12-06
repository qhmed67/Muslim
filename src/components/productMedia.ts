import type { Product } from '../features/catalog/types'

// Hanger shots from the launch lookbook. Catalog colors are the garment palette,
// so a product renders whichever photo matches the color it is shown in.
const HOODIE_PHOTOS: Record<string, string> = {
  'off-white': '/products/hoodie-cream.jpg',
  sand: '/products/hoodie-cream.jpg',
  rust: '/products/hoodie-burgundy.jpg',
  olive: '/products/hoodie-forest.jpg',
  black: '/products/hoodie-black.jpg',
  orange: '/products/hoodie-charcoal.jpg',
}

export function productImage(_slug: string, color?: string | null): string | null {
  return HOODIE_PHOTOS[color ?? ''] ?? null
}

export function productGlyphColor(product: Product): string | undefined {
  return product.colors[0]
}
