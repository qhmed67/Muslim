import { toDriveImageUrl } from '../lib/driveUrl'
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

/**
 * The photo to show for a real product: an uploaded image (products.images,
 * first slot) always wins over the launch-lookbook fallback. Drive URLs are
 * rewritten through toDriveImageUrl so legacy `uc?export=view` rows still
 * render. Returns null when there is no image at all (glyph fallback).
 */
export function productImageFor(product: Product, color?: string | null): string | null {
  const matching = color
    ? product.images?.find((image) => image.url && image.color === color)?.url
    : undefined
  const uploaded = matching ?? product.images?.find((image) => image.url)?.url
  if (uploaded) return toDriveImageUrl(uploaded)
  return productImage(product.slug, color)
}

/** Alt text for the winning image: the admin's stored alt, else the product name. */
export function productImageAlt(product: Product): string {
  const withAlt = product.images?.find((image) => image.alt?.trim())
  return withAlt?.alt?.trim() || product.name
}

export function productGlyphColor(product: Product): string | undefined {
  return product.colors[0]
}
