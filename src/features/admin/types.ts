import { CUSTOMER_STATUS_LABEL } from '../account/api'
import type { OrderStatus } from '../orders/types'

export type { OrderStatus }

// One vocabulary for an order's status, shared by the account page, the admin and the
// WhatsApp message the owner sends. Re-exported rather than redefined: two copies of
// this map is how the WhatsApp message drifted from what the customer sees.
export const STATUS_LABELS: Record<OrderStatus, string> = CUSTOMER_STATUS_LABEL

export type StatusAction = { to: OrderStatus; label: string }

export const NEXT_ACTIONS: Partial<Record<OrderStatus, StatusAction[]>> = {
  submitted: [
    { to: 'awaiting_payment', label: 'تأكيد الطلب' },
    { to: 'quoted', label: 'تسعير يدوي' },
    { to: 'cancelled', label: 'إلغاء' },
  ],
  quoted: [
    { to: 'awaiting_payment', label: 'بانتظار التأكيد' },
    { to: 'cancelled', label: 'إلغاء' },
  ],
  awaiting_payment: [
    { to: 'in_production', label: 'بدء التجهيز' },
    { to: 'proof_uploaded', label: 'مراجعة قديمة' },
    { to: 'expired', label: 'إنهاء الطلب القديم' },
    { to: 'cancelled', label: 'إلغاء' },
  ],
  proof_uploaded: [
    { to: 'paid', label: 'تأكيد الطلب' },
    { to: 'awaiting_payment', label: 'إعادة للمراجعة' },
    { to: 'cancelled', label: 'إلغاء' },
  ],
  paid: [
    { to: 'in_production', label: 'بدء التجهيز' },
    { to: 'cancelled', label: 'إلغاء' },
  ],
  in_production: [
    { to: 'ready', label: 'جاهز' },
    { to: 'cancelled', label: 'إلغاء' },
  ],
  ready: [{ to: 'delivered', label: 'تم التسليم' }],
}

export const STATUS_STYLES: Record<OrderStatus, string> = {
  submitted: 'bg-coal/10 text-coal',
  quoted: 'bg-amber-100 text-amber-800',
  awaiting_payment: 'bg-orange-100 text-orange-800',
  proof_uploaded: 'bg-sky-100 text-sky-800',
  paid: 'bg-emerald-100 text-emerald-800',
  in_production: 'bg-indigo-100 text-indigo-800',
  ready: 'bg-teal-100 text-teal-800',
  delivered: 'bg-coal/10 text-coal/70',
  cancelled: 'bg-rose-100 text-rose-800',
  expired: 'bg-coal/10 text-coal/50',
}

export type AdminOrderItem = {
  id: string
  product_name: string
  weight_grams?: number | null
  variant: { color?: string | null; size?: string | null } | null
  qty: number
  unit_price_piasters: number
  line_total_piasters: number | null
}

export type AdminOrderEvent = {
  id: number
  from_status: OrderStatus | null
  to_status: OrderStatus
  actor: string
  note: string | null
  at: string
}

export type AdminProof = {
  id: string
  file_path: string
  status: 'pending' | 'accepted' | 'rejected'
  amount_claimed_piasters: number | null
  sender_hint: string | null
  created_at: string
}

export type AdminOrder = {
  id: string
  code: string
  status: OrderStatus
  customer_name: string
  phone: string
  governorate: string
  address: string | null
  city_area: string | null
  building_apartment: string | null
  landmark: string | null
  notes: string | null
  subtotal_piasters: number
  deposit_piasters: number
  delivery_fee_piasters: number
  delivery_fee_configured: boolean
  total_piasters: number
  payment_mode: string
  requires_manual_quote: boolean
  expires_at: string | null
  created_at: string
  updated_at: string
  order_items: AdminOrderItem[] | null
  order_events: AdminOrderEvent[] | null
  payment_proofs: AdminProof[] | null
}

/* ------------------------------------------------------------------ catalog */
/* The admin catalog screens (categories + products). Column names match
   0001_catalog.sql and 0004_muslim_retail_cod.sql exactly. */

/** One entry of products.images jsonb: [{ url, alt, color? }] — color ties the photo to a colour. */
export type ProductImage = { url: string; alt: string; color?: string }

export type VariantRow = {
  id?: string
  size: string
  color: string
  stock: number
  stock_status?: 'available' | 'limited' | 'out' | null
}

export type AdminCategory = {
  id: string
  slug: string
  name_ar: string
  sort: number
  active: boolean
  /** Products currently in the category — the guard for deleting it. */
  product_count: number
}

export type AdminProduct = {
  id: string
  category_id: string
  category: { slug: string; name_ar: string } | null
  slug: string
  name_ar: string
  description_ar: string
  material: string
  min_qty: number
  sizes: string[]
  handle_types: string[]
  colors: string[]
  images: ProductImage[]
  split_color_cards: boolean
  retail_price_piasters: number | null
  /** Sale price while it runs; null means no sale. Must stay below retail. */
  sale_price_piasters: number | null
  /** When the sale stops. Null = until the owner clears it. */
  sale_ends_at: string | null
  /** This product rides free: no fee and no weight in an order. */
  free_shipping: boolean
  /** Shipping weight in grams; null when not set yet. */
  weight_grams: number | null
  active: boolean
  sort: number
  updated_at: string
  product_variants: VariantRow[]
}

export type CategoryInput = Pick<AdminCategory, 'slug' | 'name_ar' | 'sort' | 'active'>

export type ProductInput = {
  category_id: string
  slug: string
  name_ar: string
  description_ar: string
  material: string
  min_qty: number
  sizes: string[]
  handle_types?: string[]
  colors: string[]
  images: ProductImage[]
  split_color_cards?: boolean
  retail_price_piasters: number
  sale_price_piasters?: number | null
  sale_ends_at?: string | null
  free_shipping: boolean
  weight_grams?: number | null
  active: boolean
  sort: number
  variants: VariantRow[]
}

export type DeleteCategoryResult =
  | { ok: true; moved: number }
  | {
      ok: false
      error: 'category_not_empty' | 'target_missing' | 'forbidden' | 'unknown' | string
      productCount: number
    }

/** A row whose `sort` is being rewritten to `next`. */
export type SortRow = { id: string; sort: number; next: number }
