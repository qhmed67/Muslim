import { useQuery } from '@tanstack/react-query'
import { hasBackend, supabase } from '../../lib/supabase'
import type { OrderStatus } from '../orders/types'

/**
 * What a customer can see about his own orders.
 *
 * RLS does the filtering (`orders_customer_read` in 0013), so this query never has to
 * pass a user id — a missing policy would return nothing rather than someone else's
 * data. `order_events` is deliberately not readable here: its notes are internal.
 */

export type CustomerOrderItem = {
  id: string
  product_name: string
  variant: { size?: string | null; color?: string | null; weight_grams?: string | null } | null
  qty: number
  unit_price_piasters: number
  line_total_piasters: number | null
}

export type CustomerOrder = {
  id: string
  code: string
  status: OrderStatus
  customer_name: string
  phone: string
  governorate: string
  city_area: string | null
  address: string | null
  building_apartment: string | null
  landmark: string | null
  notes: string | null
  subtotal_piasters: number
  deposit_piasters: number
  delivery_fee_piasters: number
  delivery_fee_configured: boolean
  delivery_weight_grams: number | null
  delivery_weight_incomplete: boolean
  total_piasters: number
  payment_mode: string
  expires_at: string | null
  created_at: string
  updated_at: string
  order_items: CustomerOrderItem[] | null
}

const ORDER_COLUMNS = [
  'id',
  'code',
  'status',
  'customer_name',
  'phone',
  'governorate',
  'city_area',
  'address',
  'building_apartment',
  'landmark',
  'notes',
  'subtotal_piasters',
  'deposit_piasters',
  'delivery_fee_piasters',
  'delivery_fee_configured',
  'delivery_weight_grams',
  'delivery_weight_incomplete',
  'total_piasters',
  'payment_mode',
  'expires_at',
  'created_at',
  'updated_at',
  'order_items(id,product_name,variant,qty,unit_price_piasters,line_total_piasters)',
].join(',')

export async function fetchMyOrders(): Promise<CustomerOrder[]> {
  if (!hasBackend()) return []
  const { data, error } = await supabase
    .from('orders')
    .select(ORDER_COLUMNS)
    .order('created_at', { ascending: false })
    .limit(100)

  if (error) throw error
  return (data ?? []) as unknown as CustomerOrder[]
}

export function useMyOrders(enabled: boolean) {
  return useQuery({
    queryKey: ['my-orders'],
    queryFn: fetchMyOrders,
    enabled,
    staleTime: 30_000,
    // The customer watches this page while his order moves; a slow poll is enough.
    refetchInterval: enabled ? 60_000 : false,
  })
}

/* --------------------------------------------------------------- timeline */

export type TimelineStep = {
  key: string
  label: string
  /** Reached already. */
  done: boolean
  /** The step the order is sitting on right now. */
  current: boolean
}

/**
 * The customer-facing journey. The database has ten statuses; a customer cares about
 * five of them, so several map onto one step. `cancelled` and `expired` are terminal
 * and handled separately — they are not a position on this line.
 */
const JOURNEY: { key: string; label: string; statuses: OrderStatus[] }[] = [
  { key: 'received', label: 'تم استلام الطلب', statuses: ['submitted', 'quoted'] },
  { key: 'confirmed', label: 'تم تأكيد الطلب', statuses: ['awaiting_payment', 'proof_uploaded', 'paid'] },
  { key: 'preparing', label: 'جاري التجهيز', statuses: ['in_production'] },
  { key: 'shipping', label: 'مع شركة التوصيل', statuses: ['ready'] },
  { key: 'delivered', label: 'تم التسليم', statuses: ['delivered'] },
]

/**
 * The database turned the read down (missing policy, missing column, missing table)
 * rather than the network dropping it. PostgREST answers a policy refusal with 403
 * surface; Postgres codes 42501 / 42P01 / 42703 all arrive in the same shape.
 */
export function failedByPolicy(error: unknown): boolean {
  const text = (error instanceof Error ? error.message : String(error ?? '')).toLowerCase()
  return (
    text.includes('permission denied') ||
    text.includes('row-level security') ||
    text.includes('insufficient_privilege') ||
    text.includes('does not exist') ||
    text.includes('schema cache')
  )
}

export function isTerminal(status: OrderStatus): boolean {
  return status === 'cancelled' || status === 'expired'
}

/** Where the order sits on the five-step line, or null when it is off the line. */
export function timelineFor(status: OrderStatus): TimelineStep[] | null {
  if (isTerminal(status)) return null
  const index = JOURNEY.findIndex((step) => step.statuses.includes(status))
  if (index === -1) return null
  return JOURNEY.map((step, position) => ({
    key: step.key,
    label: step.label,
    done: position < index,
    current: position === index,
  }))
}

/** One-line explanation of what is happening, in the customer's words. */
export const CUSTOMER_STATUS_NOTE: Record<OrderStatus, string> = {
  submitted: 'وصلنا طلبك، وبنجهّز التأكيد.',
  quoted: 'راجعنا الطلب، وهنكلمك بالتفاصيل.',
  awaiting_payment: 'محتاجين تأكيد الطلب منك عشان نبدأ.',
  proof_uploaded: 'إيصالك عندنا وبيراجَع.',
  paid: 'تم تأكيد طلبك ودخل قائمة التجهيز.',
  in_production: 'طلبك بيتجهّز دلوقتي.',
  ready: 'طلبك جاهز ومستني شركة التوصيل.',
  delivered: 'تم تسليم طلبك. شكراً ليك.',
  cancelled: 'الطلب ده ملغي. لو مش مقصود كلمنا.',
  expired: 'الطلب ده انتهت صلاحيته. اعمل طلب جديد أو كلمنا.',
}

/** Short label for the badge on a list row. */
export const CUSTOMER_STATUS_LABEL: Record<OrderStatus, string> = {
  submitted: 'تم الاستلام',
  quoted: 'تمت المراجعة',
  awaiting_payment: 'بانتظار التأكيد',
  proof_uploaded: 'قيد المراجعة',
  paid: 'تم التأكيد',
  in_production: 'جاري التجهيز',
  ready: 'مع التوصيل',
  delivered: 'تم التسليم',
  cancelled: 'ملغي',
  expired: 'منتهي',
}
