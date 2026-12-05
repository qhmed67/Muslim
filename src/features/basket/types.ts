export type BasketItem = {
  slug: string
  name: string
  size: string
  color: string
  stock: number
  pricePiasters: number
  qty: number
}

export function basketKey(item: Pick<BasketItem, 'slug' | 'size' | 'color'>): string {
  return `${item.slug}::${item.size}::${item.color}`
}

export function itemSubtotal(item: BasketItem): number {
  return item.pricePiasters * item.qty
}
