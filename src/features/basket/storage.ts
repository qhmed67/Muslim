import type { BasketItem } from './types'

const KEY = 'muslim:basket:v2'

function isBasketItem(value: unknown): value is BasketItem {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Record<string, unknown>
  return (
    typeof item.slug === 'string' &&
    typeof item.name === 'string' &&
    typeof item.color === 'string' &&
    typeof item.size === 'string' &&
    typeof item.stock === 'number' &&
    typeof item.pricePiasters === 'number' &&
    typeof item.qty === 'number'
  )
}

/** Reads and sanitises the persisted basket. Never throws. */
export function readBasket(): BasketItem[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter(isBasketItem)
      .map((item) => ({ ...item, qty: Math.min(10, item.stock, Math.max(1, Math.round(item.qty))) }))
  } catch {
    return []
  }
}

export function writeBasket(items: BasketItem[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(items))
  } catch {
    // Storage can be unavailable (private mode/quota); the in-memory basket still works.
  }
}
