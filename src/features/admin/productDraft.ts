import type { ProductValues } from './catalogForms'
import type { ProductImage } from './types'
import type { StockStatus } from '../catalog/types'

/**
 * Draft of the product form, kept in sessionStorage so a same-tab Google
 * redirect for the Drive photo can come back to exactly what the admin typed.
 *
 * Scoped to one product (or "new") and thrown away after two hours. It never
 * leaves this browser and is cleared once the product is saved.
 */

export type ProductDraft = {
  productId: string | null
  savedAt: number
  values: Partial<ProductValues>
  sizes: string[]
  colors: string[]
  handleTypes: string[]
  images: ProductImage[]
  stock: Record<string, StockStatus>
  saleEgp: number
  saleEndsAt: string
  freeShipping: boolean
}

const KEY = 'muslim:admin:product-draft:v1'
const MAX_AGE_MS = 2 * 60 * 60 * 1000

export function loadProductDraft(productId: string | null): ProductDraft | null {
  try {
    const raw = sessionStorage.getItem(KEY)
    if (!raw) return null
    const draft = JSON.parse(raw) as ProductDraft
    if (draft.productId !== productId) return null
    if (!draft.savedAt || Date.now() - draft.savedAt > MAX_AGE_MS) {
      sessionStorage.removeItem(KEY)
      return null
    }
    return draft
  } catch {
    return null
  }
}

export function saveProductDraft(draft: Omit<ProductDraft, 'savedAt'>): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ ...draft, savedAt: Date.now() }))
  } catch {
    // Storage can be disabled; the form still works, only the restore is lost.
  }
}

export function clearProductDraft(): void {
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    // Nothing to clean up.
  }
}
