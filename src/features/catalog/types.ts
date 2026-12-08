export type ProductVariant = {
  size: string
  color: string
  stock: number
}

/** One entry of products.images jsonb: [{ url, alt }] — admin uploads via Google Drive. */
export type ProductImageRef = { url: string; alt?: string }

export type Product = {
  slug: string
  name: string
  description?: string
  category: string
  material: string
  pricePiasters: number
  /** Shipping weight in grams; undefined when the admin has not set it. */
  weightGrams?: number
  sizes: string[]
  colors: string[]
  variants: ProductVariant[]
  /** Uploaded photos, admin order first; empty when the brand lookbook fallback applies. */
  images: ProductImageRef[]
  sort: number
}

export type Category = {
  slug: string
  name: string
  sort: number
}
