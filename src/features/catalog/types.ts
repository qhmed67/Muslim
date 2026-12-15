export type StockStatus = 'available' | 'limited' | 'out'

export type ProductVariant = {
  size: string
  color: string
  /** How many the checkout may still sell. Not shown to customers. */
  stock: number
  /** What the customer actually sees instead of the number. */
  status: StockStatus
}

/** One entry of products.images jsonb: [{ url, alt, color? }] — admin uploads via Google Drive. */
export type ProductImageRef = { url: string; alt?: string; color?: string }

export type Product = {
  slug: string
  name: string
  description?: string
  category: string
  material: string
  pricePiasters: number
  /** Sale price while the sale runs; undefined when there is none. */
  salePricePiasters?: number
  /** This product ships free, so it adds no delivery fee. */
  freeShipping?: boolean
  /** Best live "buy N for this price" offer. */
  offer?: { qty: number; pricePiasters: number; endsAt?: string }
  /** Shipping weight in grams; undefined when the admin has not set it. */
  weightGrams?: number
  sizes: string[]
  colors: string[]
  variants: ProductVariant[]
  /** Uploaded photos, admin order first; empty when the brand lookbook fallback applies. */
  images: ProductImageRef[]
  /** One card per colour in listings; false keeps a single multi-colour card. */
  splitColorCards?: boolean
  sort: number
}

export type Category = {
  slug: string
  name: string
  sort: number
}