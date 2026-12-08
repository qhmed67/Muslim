import { hasBackend, supabase } from '../../lib/supabase'
import { STATUS_LABELS, type AdminOrder, type OrderStatus } from './types'

const ORDER_COLUMNS = [
  'id',
  'code',
  'status',
  'customer_name',
  'phone',
  'governorate',
  'address',
  'city_area',
  'building_apartment',
  'landmark',
  'notes',
  'subtotal_piasters',
  'deposit_piasters',
  'delivery_fee_piasters',
  'delivery_fee_configured',
  'total_piasters',
  'payment_mode',
  'requires_manual_quote',
  'expires_at',
  'created_at',
  'updated_at',
  'order_items(id,product_name,variant,qty,unit_price_piasters,line_total_piasters)',
  'order_events(id,from_status,to_status,actor,note,at)',
  'payment_proofs(id,file_path,status,amount_claimed_piasters,sender_hint,created_at)',
].join(',')

export async function fetchAdminOrders(): Promise<AdminOrder[]> {
  if (!hasBackend()) throw new Error('Supabase is not configured')

  const { data, error } = await supabase
    .from('orders')
    .select(ORDER_COLUMNS)
    .order('created_at', { ascending: false })
    .limit(200)

  if (error) throw error
  return (data ?? []) as unknown as AdminOrder[]
}

export type TransitionResult = {
  ok?: boolean
  applied?: boolean
  status?: OrderStatus
  error?: string
  id?: string
}

export async function setOrderStatus(
  code: string,
  to: OrderStatus,
  note: string | null,
): Promise<TransitionResult> {
  if (!hasBackend()) throw new Error('Supabase is not configured')

  const { data, error } = await supabase.rpc('admin_set_order_status', {
    p_code: code,
    p_to: to,
    p_note: note,
  })

  if (error) throw error
  return (data ?? {}) as TransitionResult
}

export async function signProof(filePath: string): Promise<string> {
  if (!hasBackend()) throw new Error('Supabase is not configured')

  const { data, error } = await supabase.storage
    .from('payment-proofs')
    .createSignedUrl(filePath, 60 * 60)

  if (error || !data?.signedUrl) throw error ?? new Error('signed URL failed')
  return data.signedUrl
}

/**
 * Usernames log in through a deterministic admin address, so the owner never
 * has to type an email. A full email still works for anyone who prefers it.
 */
export function adminEmailFor(username: string): string {
  const value = username.trim().toLowerCase()
  return value.includes('@') ? value : `${value}@admin.muslim.app`
}

export function whatsappUrl(phone: string, text: string): string {
  const digits = phone.replace(/\D/g, '')
  const international = digits.startsWith('20') ? digits : `20${digits.replace(/^0/, '')}`
  return `https://wa.me/${international}?text=${encodeURIComponent(text)}`
}

const STATUS_NEXT_STEP: Record<OrderStatus, string> = {
  submitted: 'بنراجع الطلب وهنرد عليك في أقرب وقت.',
  quoted: 'تمت مراجعة الطلب. هنتواصل معاك بالتفاصيل.',
  awaiting_payment: 'هنكلمك لتأكيد طلبك والدفع عند الاستلام.',
  proof_uploaded: 'طلبك قيد المراجعة.',
  paid: 'تم تأكيد طلبك. طلبك داخل قائمة التجهيز.',
  in_production: 'طلبك بيتجهّز حالياً، وهنبلغك أول ما يخلص.',
  ready: 'طلبك جاهز. هنتواصل معاك لتنسيق التوصيل.',
  delivered: 'تم تسليم الطلب. شكراً لتعاملك مع MUSLIM.',
  cancelled: 'تم إلغاء الطلب. لو البناء ده مش مقصود، كلّمنا فوراً.',
  expired: 'حالة الطلب اتحدثت. تواصل معنا لو احتجت مساعدة.',
}

/**
 * A ready-to-send WhatsApp message for the customer. Keeping it in one place
 * means the admin button and any future automation always say the same thing.
 */
export function orderStatusMessage(
  order: Pick<
    AdminOrder,
    | 'code'
    | 'customer_name'
    | 'status'
    | 'payment_mode'
    | 'order_items'
    | 'subtotal_piasters'
    | 'deposit_piasters'
    | 'delivery_fee_piasters'
    | 'delivery_fee_configured'
    | 'total_piasters'
  >,
  status: OrderStatus = order.status,
): string {
  const money = (piasters: number) => `${(piasters / 100).toLocaleString('en-US')} ج.م`
  const items = (order.order_items ?? [])
    .map((item) => {
      const variant = [item.variant?.size, item.variant?.color].filter(Boolean).join(' · ')
      const lineTotal = item.line_total_piasters ?? item.unit_price_piasters * item.qty
      return `• ${item.qty}× ${item.product_name}${variant ? ` (${variant})` : ''} — ${money(lineTotal)}`
    })
    .join('\n')

  const nextStep =
    status === 'awaiting_payment' && order.payment_mode !== 'cod'
      ? 'محتاجين تأكيد العربون عشان نبدأ التجهيز.'
      : STATUS_NEXT_STEP[status]
  // The same three lines the customer sees on the ticket, in the same order, so the
  // message never quotes a different number from the page it refers to.
  const money2 = order.delivery_fee_configured
    ? [
        `السعر: ${money(order.subtotal_piasters)}`,
        `قيمة الشحن: ${money(order.delivery_fee_piasters)}`,
        `الإجمالي: ${money(order.total_piasters)}`,
      ]
    : [
        `السعر: ${money(order.subtotal_piasters)}`,
        'قيمة الشحن: سيتم التواصل معك بشأن مصاريف الشحن',
      ]

  return [
    `أهلاً ${order.customer_name}،`,
    '',
    `بخصوص طلبك *${order.code}* من MUSLIM:`,
    `الحالة الحالية: *${STATUS_LABELS[status]}*`,
    nextStep,
    ...money2,
    '',
    items ? `*تفاصيل الطلب*\n${items}` : '',
    '',
    'لو عندك أي استفسار، رد على الرسالة دي وهنساعدك.',
    '— MUSLIM',
  ]
    .join('\n')
    .trim()
}

