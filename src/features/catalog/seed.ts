import type { Category, Product } from './types'

// TODO(client): confirm each placeholder price, size, color and per-variant stock before launch.
export const seedCategories: Category[] = [
  { slug: 'hoodies', name: 'هوديز', sort: 1 },
]

const sizes = ['S', 'M', 'L', 'XL']
const variants = (colors: string[]) =>
  colors.flatMap((color) => sizes.map((size) => ({ size, color, stock: 10, status: 'available' as const })))

export const seedProducts: Product[] = [
  { slug: 'everyday-hoodie', name: 'The Everyday Hoodie', category: 'hoodies', material: 'هودي', pricePiasters: 65000, weightGrams: 520, sizes, colors: ['sand', 'black'], variants: variants(['sand', 'black']), images: [], sort: 10 },
  { slug: 'heavyweight-pullover', name: 'Heavyweight Pullover', category: 'hoodies', material: 'هودي', pricePiasters: 85000, weightGrams: 700, sizes, colors: ['olive', 'black'], variants: variants(['olive', 'black']), images: [], sort: 20 },
  { slug: 'oversized-hoodie', name: 'Oversized Hoodie', category: 'hoodies', material: 'هودي', pricePiasters: 75000, weightGrams: 620, sizes, colors: ['rust', 'off-white'], variants: variants(['rust', 'off-white']), images: [], sort: 30 },
  { slug: 'zip-hoodie', name: 'Zip Hoodie', category: 'hoodies', material: 'هودي', pricePiasters: 80000, weightGrams: 640, sizes, colors: ['black', 'olive'], variants: variants(['black', 'olive']), images: [], sort: 40 },
  { slug: 'cropped-hoodie', name: 'Cropped Hoodie', category: 'hoodies', material: 'هودي', pricePiasters: 70000, weightGrams: 450, sizes, colors: ['sand', 'orange'], variants: variants(['sand', 'orange']), images: [], sort: 50 },
  { slug: 'essential-hoodie', name: 'Essential Hoodie', category: 'hoodies', material: 'هودي', pricePiasters: 60000, weightGrams: 480, sizes, colors: ['off-white', 'black', 'rust'], variants: variants(['off-white', 'black', 'rust']), images: [], sort: 60 },
]

export function findProduct(slug: string): Product | undefined {
  return seedProducts.find((product) => product.slug === slug)
}
