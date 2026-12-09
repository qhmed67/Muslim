import { useState } from 'react'
import { Link } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Money } from '../../components/Money'
import { copy } from '../../lib/copy'
import { trackLead, trackPurchase } from '../../lib/meta'
import { normalizePhone } from '../../lib/phone'
import { getUtm } from '../../lib/utm'
import { hasBackend, supabase } from '../../lib/supabase'
import { usePublicConfig } from '../config/api'
import { useBasket } from '../basket/context'
import { basketKey, itemSubtotal } from '../basket/types'
import { colorLabel } from '../catalog/colors'
import { Ticket } from '../orders/Ticket'
import type { RetailOrderResponse } from '../orders/types'
import { GOVERNORATES } from './governorates'
import { useDeliveryZones } from '../delivery/api'
import { bundleSavings, savingsTotal, useBundles } from '../offers/bundles'
import { applySingleOffers, useSingleOffers } from '../offers/singleOffers'
import { basketWeight, formatWeight, quoteDelivery } from '../delivery/types'
import { PAYMENT_MODE, PAYMENT_MODES } from './payment'
import { TurnstileWidget } from './TurnstileWidget'
import { GoogleSignIn } from './GoogleSignIn'
import { useCustomerSession } from './customerAuth'
import { useBasketPhotos } from '../../components/useBasketPhotos'

/**
 * Human message for a failed `create-order` call.
 *
 * `error.context` is a `Response` only for `FunctionsHttpError`. For relay,
 * fetch/timeout and non-HTTP failures it is some other object (or missing),
 * and calling `.clone()` on it threw "e.clone is not a function" on top of the
 * real error. Every read here is therefore guarded; a fetch failure gets an
 * Arabic message because the request may still have reached the function.
 */
function isFetchFailure(error: unknown): boolean {
  return (error as { name?: string } | null)?.name === 'FunctionsFetchError'
}

async function orderErrorMessage(error: unknown): Promise<string> {
  const candidate = (error as { context?: unknown } | null)?.context
  const response =
    candidate && typeof (candidate as Response).clone === 'function' && typeof (candidate as Response).json === 'function'
      ? (candidate as Response)
      : null
  if (response) {
    try {
      const body = (await response.clone().json()) as { message?: string; error?: string } | null
      if (body?.message) return body.message
      if (body?.error === 'server_error') return copy.error
    } catch {
      // Not JSON (relay HTML, empty body) — fall through to the SDK message.
    }
  }
  const message = error instanceof Error ? error.message : String(error)
  if (isFetchFailure(error)) return copy.networkError
  return message === 'backend-not-configured' ? copy.error : message
}

const contactSchema = z.object({
  name: z.string().trim().min(2, 'اكتب اسمك بالكامل').max(80, 'الاسم طويل'),
  phone: z.string().trim().refine((value) => normalizePhone(value) !== null, 'اكتب رقم موبايل مصري صحيح'),
  governorate: z.string().min(1, 'اختار المحافظة'),
  city_area: z.string().trim().min(1, 'اكتب المدينة أو المنطقة').max(100),
  street_address: z.string().trim().min(1, 'اكتب اسم الشارع').max(240),
  building_apartment: z.string().trim().min(1, 'اكتب رقم المبنى أو الشقة').max(100),
  landmark: z.string().trim().max(200).optional(),
  notes: z.string().trim().max(500).optional(),
  website: z.string().max(0).optional(),
})
type ContactValues = z.infer<typeof contactSchema>
type Contact = Omit<ContactValues, 'website'> & { phone: string }
const STEPS = ['المنتجات', 'بيانات التوصيل', 'المراجعة'] as const

function StepIndicator({ step }: { step: number }) {
  return <ol className="mb-8 flex items-center gap-2 text-xs" aria-label="خطوات الطلب">{STEPS.map((label, index) => { const n = index + 1; return <li key={label} className="flex flex-1 items-center gap-2"><span aria-current={step === n ? 'step' : undefined} className={`grid h-8 w-8 shrink-0 place-items-center border text-[11px] font-semibold ${step === n ? 'border-coal bg-coal text-bone' : step > n ? 'border-clay bg-clay text-white' : 'border-sand bg-white text-coal/45'}`}>{step > n ? '✓' : n}</span><span className={step === n ? 'font-semibold' : 'text-coal/50'}>{label}</span>{index < STEPS.length - 1 && <span className="h-px flex-1 bg-sand" />}</li> })}</ol>
}

/**
 * What the customer sees after the order is created.
 *
 * This is the Fox-Plast ticket, reused rather than rebuilt: it already carries
 * the order code, the lines, the amount due now, and the transfer accounts from
 * `app_config`. The accompanying copy is the part that matters — the price is
 * payable by InstaPay or a wallet, and the customer sends the receipt.
 */
function OrderConfirmation({ order, address }: { order: RetailOrderResponse; address: Contact }) {
  const publicConfig = usePublicConfig()
  const whatsapp = publicConfig.data?.whatsappNumber
  const helpUrl = whatsapp ? `https://wa.me/${whatsapp}` : null

  const ticketItems = order.items.map((item) => ({
    name: item.name,
    color: item.color,
    qty: item.qty,
    unitPricePiasters: item.unitPricePiasters,
    weightGrams: item.weightGrams,
  }))

  return (
    <section className="mx-auto max-w-[820px] px-4 py-10 sm:px-6 lg:py-14">
      <header className="mb-7 border-b border-sand pb-5">
        <p className="text-xs text-kraft-700">MUSLIM · تذكرة الطلب</p>
        <h1 className="mt-3 text-3xl font-semibold">تم استلام طلبك</h1>
        <p className="mt-2 text-sm text-coal/60">
          رقم الطلب <bdi dir="ltr" className="font-mono">{order.code}</bdi>
        </p>
      </header>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div>
          <div className="border border-coal bg-coal p-5 text-bone">
            <p className="text-sm">
              {order.deliveryFeeConfigured ? 'الإجمالي شامل الشحن' : 'السعر من غير الشحن'}
            </p>
            <p className="mt-2 text-2xl font-semibold">
              <Money
                piasters={
                  order.deliveryFeeConfigured
                    ? order.totalPiasters
                    : order.subtotalPiasters
                }
              />
            </p>
            <p className="mt-2 text-xs leading-6 text-bone/70">
              {order.deliveryFeeConfigured
                ? 'قيمة الشحن اتضافت على السعر. ابعتها لنا على واتساب، وهنراجع ونأكد عليك قريب، سواء بعتت أو مبعتش.'
                : 'مصاريف الشحن هتتأكد بالتواصل معاك. ابعتها لنا على واتساب، وهنراجع ونأكد عليك قريب.'}
            </p>
          </div>

          <div className="mt-5 border border-sand bg-white p-5">
            <h2 className="font-semibold">الخطوة الجاية</h2>
            <ol className="mt-3 space-y-2 text-sm leading-7">
              <li>١. ابعتهالنا على واتساب من خانة التذكرة، أو احتفظ بصورة منها.</li>
              <li>٢. هنراجع الطلب ونأكد عليك في أقرب وقت.</li>
              <li>٣. تقدر تتابع حالة الطلب في أي وقت من رقم الطلب.</li>
            </ol>
            <p className="mt-3 text-xs leading-6 text-coal/60">
              سواء بعتت أو مبعتش، هنكلمك عشان نأكد عليك.
            </p>
          </div>

          <div className="mt-5 border border-sand bg-white p-5">
            <h2 className="font-semibold">عنوان التوصيل</h2>
            <p className="mt-2 text-sm leading-7">
              {address.name} · {address.phone}<br />
              {address.governorate}، {address.city_area}، {address.street_address}،
              {' '}{address.building_apartment}
              {address.landmark ? `، ${address.landmark}` : ''}
            </p>
          </div>

          <Link
            to="/catalog"
            className="mt-6 inline-flex min-h-12 items-center bg-coal px-6 text-sm text-bone"
          >
            العودة للمتجر
          </Link>
        </div>

        <div className="order-first lg:order-none lg:sticky lg:top-6">
          <Ticket
            code={order.code}
            items={ticketItems}
            subtotalPiasters={order.subtotalPiasters}
            deliveryFeePiasters={order.deliveryFeePiasters}
            deliveryConfigured={order.deliveryFeeConfigured}
            paymentMethods={publicConfig.data?.paymentMethods ?? []}
            status={order.status}
            expiresAt={order.expiresAt}
            businessHours={publicConfig.data?.businessHours ?? null}
            helpUrl={helpUrl}
          />
          <p className="mt-6 text-center text-sm leading-7 text-coal/60">
            صلِّ على النبي عليه أفضل الصلاة والسلام
          </p>
        </div>
      </div>
    </section>
  )
}

export default function CheckoutPage() {
  const { items, subtotalPiasters, setQty, remove, clear } = useBasket()
  // Ordering needs a verified identity, so the contact step is gated on Google.
  const { session: customer, ready: customerReady } = useCustomerSession()
  const orderPhoto = useBasketPhotos()
  const [step, setStep] = useState(1)
  const [contact, setContact] = useState<Contact | null>(null)
  const [order, setOrder] = useState<RetailOrderResponse | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null)
  const [turnstileKey, setTurnstileKey] = useState(0)
  const turnstileSiteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined
  const [idempotencyKey, setIdempotencyKey] = useState<string | null>(null)
  const zones = useDeliveryZones()
  const bundles = useBundles()
  const singleOffers = useSingleOffers()
  // The server groups single-product offers across sizes/colours first, then
  // prices bundles on the charged units, so this preview mirrors it.
  const appliedSingle = applySingleOffers(items, singleOffers.data ?? [])
  const singleSavingsPiasters = appliedSingle.savings
  const savings = bundleSavings(appliedSingle.items, bundles.data ?? [])
  const savingsPiasters = savingsTotal(savings)
  const payablePiasters = Math.max(0, subtotalPiasters - singleSavingsPiasters - savingsPiasters)
  // The delivery price is the zone's price for this governorate at this weight. The
  // same rules run server-side in create_cod_order, so this is a preview, not a promise.
  const weight = basketWeight(items)
  const quote = quoteDelivery(contact?.governorate ?? '', zones.data ?? [], {
    weightGrams: weight.weightGrams,
    weightIncomplete: weight.weightIncomplete,
    subtotalPiasters: payablePiasters,
  })
  const configuredFee = contact && quote.configured ? quote.feePiasters : null
  const fee = configuredFee ?? 0
  const totalPiasters = payablePiasters + fee

  const paymentMode = PAYMENT_MODE
  const form = useForm<ContactValues>({ resolver: zodResolver(contactSchema), defaultValues: { name: '', phone: '', governorate: '', city_area: '', street_address: '', building_apartment: '', landmark: '', notes: '', website: '' } })

  function onContact(values: ContactValues) {
    const phone = normalizePhone(values.phone)
    if (!phone) return
    setIdempotencyKey(crypto.randomUUID())
    const { website: _website, ...customer } = values
    setContact({ ...customer, phone })
    setStep(3)
  }

  async function submitOrder() {
    if (!contact || items.length === 0) return
    setSubmitting(true)
    setSubmitError(null)
    try {
      if (!hasBackend() || !idempotencyKey) throw new Error('backend-not-configured')
      const { data, error } = await supabase.functions.invoke('create-order', {
        body: {
          idempotency_key: idempotencyKey,
          customer: contact,
          items: items.map(({ slug, size, color, qty }) => ({ slug, size, color, qty })),
          turnstile_token: turnstileToken,
          utm: getUtm(),
        },
      })
      if (error) throw new Error(await orderErrorMessage(error))
      if (!data || typeof data.code !== 'string') throw new Error('bad-response')
      const confirmed = data as RetailOrderResponse
      setOrder(confirmed)
      trackLead()
      trackPurchase(confirmed.totalPiasters / 100, confirmed.items.reduce((sum, item) => sum + item.qty, 0), confirmed.code)
      setIdempotencyKey(null)
      clear()
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : String(error))
      if (turnstileSiteKey) { setTurnstileToken(null); setTurnstileKey((value) => value + 1) }
    } finally { setSubmitting(false) }
  }

  if (order && contact) return <OrderConfirmation order={order} address={contact} />
  if (items.length === 0) return <section className="mx-auto max-w-[1200px] px-4 py-16"><h1 className="text-3xl font-semibold">بيانات الطلب</h1><p className="mt-5 text-sm text-coal/60">السلة فاضية. اختار قطعة الأول.</p><Link to="/catalog" className="mt-6 inline-flex min-h-12 items-center bg-coal px-7 text-sm text-bone">تسوّق الملابس</Link></section>

  const field = (name: keyof Omit<ContactValues, 'website'>, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => <div key={name}><label htmlFor={name} className="mb-1 block text-sm font-semibold">{label}</label><input id={name} {...form.register(name)} {...props} className="h-12 w-full border border-sand bg-white px-3 text-base outline-none focus:border-coal sm:text-sm" aria-invalid={Boolean(form.formState.errors[name])}/>{form.formState.errors[name] && <p role="alert" className="mt-1 text-xs text-clay">{form.formState.errors[name]?.message}</p>}</div>

  return <section className="mx-auto max-w-[820px] px-4 py-10 sm:px-6 lg:py-14">
    <header className="mb-7"><p className="text-xs text-kraft-700">MUSLIM · {PAYMENT_MODES[PAYMENT_MODE].label}</p><h1 className="mt-3 text-3xl font-semibold">إتمام الطلب</h1></header><StepIndicator step={step}/>
    {step === 1 && <div><ul className="space-y-3">{items.map((item) => { const key = basketKey(item); return <li key={key} className="border border-sand bg-white p-5"><div className="flex justify-between gap-3">{orderPhoto(item.slug, item.color) && <img src={orderPhoto(item.slug, item.color)!.src} alt={orderPhoto(item.slug, item.color)!.alt} width={64} height={80} loading="lazy" decoding="async" className="h-20 w-16 shrink-0 border border-sand bg-bone object-contain"/>}<div className="min-w-0"><h2 className="font-semibold">{item.name}</h2><p className="mt-1 text-xs text-coal/60">مقاس {item.size} · {colorLabel(item.color)}{item.weightGrams ? ` · الوزن ${item.weightGrams * item.qty} جرام` : ''}</p></div><button type="button" onClick={() => remove(key)} className="text-xs underline">حذف</button></div><div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-sand pt-4"><div className="flex items-center"><button type="button" onClick={() => setQty(key, item.qty - 1)} aria-label="تقليل الكمية" className="h-11 w-11 border border-sand">−</button><input aria-label={`كمية ${item.name} ${item.size}`} type="number" min={1} max={Math.min(10, item.stock)} value={item.qty} onChange={(event) => setQty(key, Number(event.target.value))} className="h-11 w-20 border-y border-sand text-center font-mono" dir="ltr"/><button type="button" onClick={() => setQty(key, item.qty + 1)} aria-label="زيادة الكمية" className="h-11 w-11 border border-sand">+</button></div><strong><Money piasters={itemSubtotal(item)}/></strong></div></li> })}</ul><div className="mt-5 border border-sand bg-white px-5 py-4"><p className="flex justify-between"><span>المنتجات</span><strong><Money piasters={subtotalPiasters}/></strong></p>{(savingsPiasters > 0 || singleSavingsPiasters > 0) && <>{savingsPiasters > 0 && <p className="mt-1 flex justify-between text-clay"><span>خصم عرض الطقم</span><strong>−<Money piasters={savingsPiasters}/></strong></p>}{singleSavingsPiasters > 0 && <p className="mt-1 flex justify-between text-clay"><span>خصم عرض المنتج</span><strong>−<Money piasters={singleSavingsPiasters}/></strong></p>}<p className="mt-1 flex justify-between border-t border-sand pt-2 font-semibold"><span>بعد الخصم</span><strong><Money piasters={payablePiasters}/></strong></p></>}</div><p className="mt-2 text-xs text-coal/60">رسوم التوصيل بتتحسب حسب المحافظة والوزن، وهتظهر في خطوة المراجعة.</p><button type="button" onClick={() => setStep(2)} className="mt-4 min-h-12 w-full bg-coal text-sm text-bone">التالي</button></div>}
    {step === 2 && !customerReady && <p className="text-sm text-coal/50">لحظة…</p>}
    {step === 2 && customerReady && !customer && <GoogleSignIn reason="بعدها بتكتب اسمك والمحافظة وتفاصيل التوصيل." />}
    {step === 2 && customer && <form onSubmit={form.handleSubmit(onContact)} noValidate className="space-y-4">{field('name','الاسم بالكامل',{autoComplete:'name'})}{field('phone','رقم الموبايل',{type:'tel',inputMode:'tel',autoComplete:'tel',placeholder:'+20 10xxxxxxxx',dir:'ltr'})}<div><label htmlFor="governorate" className="mb-1 block text-sm font-semibold">المحافظة</label><select id="governorate" {...form.register('governorate')} className="h-12 w-full border border-sand bg-white px-3"><option value="">اختار المحافظة</option>{GOVERNORATES.map((governorate) => <option key={governorate}>{governorate}</option>)}</select>{form.formState.errors.governorate && <p role="alert" className="text-xs text-clay">اختار المحافظة</p>}</div>{field('city_area','المدينة أو المنطقة',{autoComplete:'address-level2'})}{field('street_address','اسم الشارع',{autoComplete:'address-line1'})}{field('building_apartment','رقم المبنى والشقة',{autoComplete:'address-line2'})}{field('landmark','علامة مميزة (اختياري)')}<div><label htmlFor="notes" className="mb-1 block text-sm font-semibold">ملاحظات (اختياري)</label><textarea id="notes" {...form.register('notes')} rows={3} className="w-full border border-sand bg-white px-3 py-2"/></div><div className="hidden" aria-hidden="true"><label htmlFor="website">Website</label><input id="website" tabIndex={-1} autoComplete="off" {...form.register('website')}/></div><div className="flex gap-3"><button type="button" onClick={() => setStep(1)} className="min-h-12 border border-sand px-5">رجوع</button><button type="submit" className="min-h-12 flex-1 bg-coal text-bone">التالي</button></div></form>}
    {step === 3 && contact && <div><div className="border border-sand bg-white p-5 text-sm"><p className="font-semibold">{contact.name}</p><p dir="ltr" className="mt-1 text-start font-mono text-xs">{contact.phone}</p><p className="mt-2 leading-7">{contact.governorate}، {contact.city_area}، {contact.street_address}، {contact.building_apartment}{contact.landmark ? `، ${contact.landmark}` : ''}</p></div><div className="my-5 space-y-2">{items.map((item) => <div key={basketKey(item)} className="flex justify-between gap-4 border border-sand bg-white p-4"><div className="flex min-w-0 items-start gap-3">{orderPhoto(item.slug, item.color) && <img src={orderPhoto(item.slug, item.color)!.src} alt={orderPhoto(item.slug, item.color)!.alt} width={48} height={56} loading="lazy" decoding="async" className="h-14 w-12 shrink-0 border border-sand bg-bone object-contain"/>}<div className="min-w-0">{item.name}<p className="text-xs text-coal/60">{item.size} · {colorLabel(item.color)} · {item.qty} قطعة</p></div></div><Money piasters={itemSubtotal(item)}/></div>)}</div><div className="border border-sand bg-white p-5"><p className="flex justify-between"><span>المنتجات</span><Money piasters={subtotalPiasters}/></p>{savingsPiasters > 0 && <p className="mt-2 flex justify-between text-clay"><span>خصم عرض الطقم{savings.length === 1 ? ` · ${savings[0].bundle.title_ar}` : ''}</span><span>−<Money piasters={savingsPiasters}/></span></p>}{singleSavingsPiasters > 0 && <p className="mt-2 flex justify-between text-clay"><span>خصم عرض المنتج</span><span>−<Money piasters={singleSavingsPiasters}/></span></p>}<p className="mt-3 flex justify-between text-sm"><span>التوصيل{quote.configured && quote.zoneName ? ` · ${quote.zoneName}` : ''}{quote.configured && weight.weightGrams > 0 ? ` · ${formatWeight(weight.weightGrams)}` : ''}</span><span>{configuredFee === null ? 'سيتم التواصل معك بشأن مصاريف الشحن' : <Money piasters={fee}/>}</span></p><p className="mt-4 flex justify-between border-t border-sand pt-4 text-lg font-semibold"><span>المبلغ المتوقع عند الاستلام</span><Money piasters={totalPiasters}/></p><p className="mt-2 text-xs text-coal/60">{configuredFee === null ? 'الإجمالي لا يشمل مصاريف الشحن؛ سيتم التواصل معك بشأنها.' : quote.freeApplied ? 'التوصيل مجاني على الطلب ده.' : quote.billableKg > 0 ? 'التوصيل شامل الوزن الأساسي، وفيه زيادة وزن محسوبة.' : 'الإجمالي يشمل رسوم التوصيل.'}</p></div>{submitError && <div role="alert" className="mt-4 border border-clay/40 bg-white p-4 text-sm">{submitError === 'backend-not-configured' ? copy.error : submitError}</div>}<TurnstileWidget key={turnstileKey} siteKey={turnstileSiteKey} onToken={setTurnstileToken}/><div className="mt-3 flex flex-col-reverse gap-2 sm:flex-row sm:gap-3"><button type="button" onClick={() => setStep(2)} className="muslim-step-back min-h-12 border border-sand px-5">رجوع</button><button type="button" onClick={() => void submitOrder()} disabled={submitting || (Boolean(turnstileSiteKey) && !turnstileToken)} aria-busy={submitting} className={`muslim-order-submit min-h-12 flex-1 bg-coal text-sm font-semibold text-bone disabled:opacity-50${submitting ? ' is-busy' : ''}`}>{submitting ? 'بنرسل…' : paymentMode === 'cod' ? 'أكد طلب الدفع عند الاستلام' : 'أكد الطلب'}</button></div></div>}
  </section>
}
