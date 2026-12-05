export type ProductVariant = {
  size: string
  color: string
  stock: number
}

export type Product = {
  slug: string
  name: string
  description?: string
  category: string
  material: string
  pricePiasters: number
  sizes: string[]
  colors: string[]
  variants: ProductVariant[]
  sort: number
}

export type Category = {
  slug: string
  name: string
  sort: number
}
