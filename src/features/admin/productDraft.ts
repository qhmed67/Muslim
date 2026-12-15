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
  images: ProductImage[]
  colorAvailability: Record<string, StockStatus>
  multiColor: boolean
  splitColorCards: boolean
  openColors: Record<string, boolean>
  freeShipping: boolean
}

const KEY = 'muslim:admin:product-draft:v1'
const RETURN_KEY = 'muslim:admin:drive-return:v1'
const MAX_AGE_MS = 2 * 60 * 60 * 1000

/** The newest draft, whatever product it belongs to. */
export function readProductDraft(): ProductDraft | null {
  try {
    const raw = sessionStorage.getItem(KEY)
    if (!raw) return null
    const draft = JSON.parse(raw) as ProductDraft
    if (!draft.savedAt || Date.now() - draft.savedAt > MAX_AGE_MS) {
      sessionStorage.removeItem(KEY)
      return null
    }
    return draft
  } catch {
    return null
  }
}

export function loadProductDraft(productId: string | null): ProductDraft | null {
  const draft = readProductDraft()
  return draft && draft.productId === productId ? draft : null
}

/** Set just before leaving for Google, so the form reopens on the way back. */
export function markDriveReturn(): void {
  try {
    sessionStorage.setItem(RETURN_KEY, '1')
  } catch {
    // Storage can be disabled; the draft still exists, the form just won't reopen.
  }
}

export function takeDriveReturn(): boolean {
  try {
    const value = sessionStorage.getItem(RETURN_KEY) === '1'
    sessionStorage.removeItem(RETURN_KEY)
    return value
  } catch {
    return false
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
