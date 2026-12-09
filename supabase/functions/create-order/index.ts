import { createClient } from 'npm:@supabase/supabase-js@^2'
import { z } from 'npm:zod@^4'
import { corsHeaders } from '../_shared/cors.ts'
import { clientIp, json, randomOrderCode, randomToken, sha256Hex } from '../_shared/http.ts'
import { notifyNewOrder } from '../_shared/telegram.ts'

const admin = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  { auth: { persistSession: false } },
)

const itemSchema = z.object({
  slug: z.string().min(1).max(120),
  size: z.string().min(1).max(16),
  color: z.string().min(1).max(40),
  qty: z.number().int().min(1).max(10),
}).strict()

const bodySchema = z.object({
  idempotency_key: z.string().uuid(),
  customer: z.object({
    name: z.string().trim().min(2).max(80),
    phone: z.string().regex(/^01[0125][0-9]{8}$/),
    governorate: z.string().trim().min(1).max(80),
    city_area: z.string().trim().min(1).max(100),
    street_address: z.string().trim().min(1).max(240),
    building_apartment: z.string().trim().min(1).max(100),
    landmark: z.string().trim().max(200).optional(),
    notes: z.string().trim().max(500).optional(),
  }).strict(),
  items: z.array(itemSchema).min(1).max(20).superRefine((items, context) => {
    const variants = new Set<string>()
    items.forEach((item, index) => {
      const key = `${item.slug}\u0000${item.size}\u0000${item.color}`
      if (variants.has(key)) {
        context.addIssue({ code: 'custom', path: [index], message: 'duplicate_variant' })
      }
      variants.add(key)
    })
  }),
  turnstile_token: z.string().max(2048).nullable().optional(),
  utm: z.record(z.string(), z.string().max(120)).optional(),
  website: z.string().max(0).optional(),
}).strict()

type CreatedOrder = {
  ok: boolean
  created: boolean
  code: string
  token: string
  status: string
  subtotalPiasters: number
  deliveryFeePiasters: number
  deliveryFeeConfigured: boolean
  deliveryZoneName?: string | null
  deliveryWeightGrams?: number | null
  deliveryWeightIncomplete?: boolean
  totalPiasters: number
  paymentMode?: string
  depositPiasters?: number
  expiresAt?: string | null
  items: {
    name: string
    size: string
    color: string
    qty: number
    unitPricePiasters: number
    lineTotalPiasters: number
    weightGrams?: number | null
  }[]
}

/**
 * The signed-in customer, from the caller's Supabase access token.
 *
 * The function runs with the service-role key, so it cannot rely on RLS to know who
 * is calling. The order is stamped with this id, which is what lets the customer see
 * it on his account page. A missing or invalid token is not fatal — the order is
 * still created, it just belongs to nobody, exactly like the legacy guest orders.
 */
async function customerIdFromRequest(req: Request): Promise<string | null> {
  const header = req.headers.get('Authorization') ?? ''
  const token = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : ''
  if (!token) return null
  try {
    const { data, error } = await admin.auth.getUser(token)
    if (error || !data.user) return null
    return data.user.id
  } catch {
    return null
  }
}

async function verifyTurnstile(token: string | null | undefined, ip: string): Promise<boolean> {
  const secret = Deno.env.get('TURNSTILE_SECRET')
  if (!secret) return true
  if (!token) return false
  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret, response: token, remoteip: ip }),
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) return false
    const result = (await response.json()) as { success?: boolean }
    return result.success === true
  } catch {
    return false
  }
}

function fullAddress(customer: z.infer<typeof bodySchema>['customer']): string {
  return [customer.city_area, customer.street_address, customer.building_apartment, customer.landmark]
    .filter(Boolean)
    .join('، ')
}

Deno.serve(async (req) => {
  const cors = corsHeaders(req)
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, cors)

  const maxBodyBytes = 32_768
  const declaredLength = Number(req.headers.get('content-length') ?? '0')
  if (Number.isFinite(declaredLength) && declaredLength > maxBodyBytes) {
    return json({ error: 'body_too_large' }, 413, cors)
  }

  try {
    const rawBody = await req.text()
    if (new TextEncoder().encode(rawBody).byteLength > maxBodyBytes) {
      return json({ error: 'body_too_large' }, 413, cors)
    }
    let payload: unknown
    try { payload = JSON.parse(rawBody) } catch { return json({ error: 'invalid_input' }, 400, cors) }
    const parsed = bodySchema.safeParse(payload)
    if (!parsed.success) {
      return json({ error: 'invalid_input', fields: parsed.error.issues.map((issue) => issue.path.join('.')) }, 400, cors)
    }

    const body = parsed.data
    if (body.website) return json({ error: 'invalid_input' }, 400, cors)
    const ip = clientIp(req)
    if (!(await verifyTurnstile(body.turnstile_token, ip))) return json({ error: 'turnstile_failed' }, 403, cors)

    const salt = Deno.env.get('IP_HASH_SALT') ?? 'dev-salt'
    const ipHash = await sha256Hex(`${salt}:${ip}`)
    const windowStart = new Date(Math.floor(Date.now() / 3_600_000) * 3_600_000).toISOString()
    const { data: hits, error: rateError } = await admin.rpc('bump_rate_limit', {
      p_key: `create-order:${ipHash}`,
      p_window_start: windowStart,
    })
    if (rateError) {
      console.error('[create-order] rate limit failed')
      return json({ error: 'server_error' }, 500, cors)
    }
    if (typeof hits === 'number' && hits > 5) return json({ error: 'rate_limited' }, 429, cors)

    const customerId = await customerIdFromRequest(req)

    const { data, error } = await admin.rpc('create_cod_order', {
      p_code: `MS-${randomOrderCode()}`,
      p_public_token: randomToken(),
      p_idempotency_key: body.idempotency_key,
      p_customer: body.customer,
      p_items: body.items,
      p_utm: body.utm ?? {},
      p_ip_hash: ipHash,
      p_customer_id: customerId,
    })

    if (error) {
      if (error.message === 'insufficient_stock' || error.message === 'variant_unavailable') {
        let details: { name?: string; slug?: string; size?: string; color?: string; available?: number } = {}
        try { details = JSON.parse(error.details ?? '{}') } catch { /* database errors can omit structured details */ }
        return json({
          error: 'insufficient_stock',
          item: details.name ?? details.slug ?? 'المنتج',
          size: details.size,
          color: details.color,
          available: details.available ?? 0,
          message: `المتاح من ${details.name ?? details.slug ?? 'المنتج'} مقاس ${details.size ?? ''} لون ${details.color ?? ''}: ${details.available ?? 0}`,
        }, 409, cors)
      }
      if (error.message === 'price_unavailable') return json({ error: 'price_unavailable' }, 409, cors)
      if (error.message === 'duplicate_order') return json({ error: 'duplicate_order', message: 'لديك طلب مطابق حديثاً. هنتواصل معاك لتأكيده.' }, 409, cors)
      console.error('[create-order] atomic creation failed')
      return json({ error: 'server_error' }, 500, cors)
    }

    const order = data as CreatedOrder
    if (!order?.ok) return json({ error: 'server_error' }, 500, cors)

    if (order.created) {
      const deliveryAddress = fullAddress(body.customer)
      const notification = (async () => {
        const { data: staffRows } = await admin
          .from('telegram_staff')
          .select('telegram_user_id')
          .eq('active', true)
        const staffChats = (staffRows ?? [])
          .map((row) => row.telegram_user_id)
          .filter((id): id is number => typeof id === 'number')
          .map(String)

        await notifyNewOrder({
          code: order.code,
          name: body.customer.name,
          phone: body.customer.phone,
          governorate: body.customer.governorate,
          address: deliveryAddress,
          items: order.items.map((item) => ({
            name: item.name,
            size: item.size,
            color: item.color,
            qty: item.qty,
            lineTotalPiasters: item.lineTotalPiasters,
          })),
          subtotalPiasters: order.subtotalPiasters,
          deliveryFeePiasters: order.deliveryFeePiasters,
          deliveryFeeConfigured: order.deliveryFeeConfigured,
          deliveryZoneName: order.deliveryZoneName ?? null,
          deliveryWeightGrams: order.deliveryWeightGrams ?? null,
          deliveryWeightIncomplete: order.deliveryWeightIncomplete ?? false,
          totalPiasters: order.totalPiasters,
          createdAt: new Date().toISOString(),
        }, staffChats)
      })()

      // The order is committed already; never make the customer wait on Telegram.
      const edgeRuntime = (globalThis as {
        EdgeRuntime?: { waitUntil(promise: Promise<unknown>): void }
      }).EdgeRuntime
      if (edgeRuntime) edgeRuntime.waitUntil(notification)
      else await notification
    }

    return json(order, order.created ? 201 : 200, cors)
  } catch {
    console.error('[create-order] unhandled request failure')
    return json({ error: 'server_error' }, 500, cors)
  }
})
