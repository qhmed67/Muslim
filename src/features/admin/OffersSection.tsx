import { useEffect, useState } from 'react'
import { formatMoney } from '../../lib/money'
import { ADMIN_INPUT_CLASS, FieldShell, GhostButton, Modal, Note, NumberField, Panel, SelectField, SwitchField, TextField } from './catalogUi'
import {
  offerState,
  useDeleteOffer,
  useOffers,
  useProductOptions,
  useSaveOffer,
  type OfferRow,
} from './offersApi'

/**
 * Offers: "buy this many, for this price", optionally until a date.
 *
 * Deliberately one row per offer with four things to fill in. The customer side reads
 * it at checkout, so an offer that is live here is the price the order is charged.
 */
/**
 * Live time left on an offer. Ticks once a minute; the server already refuses
 * expired offers, this is only what the owner sees.
 */
const TODAY = new Date().toISOString().slice(0, 10)

function Countdown({ endsAt }: { endsAt: string | null }) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!endsAt) return
    const timer = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [endsAt])

  if (!endsAt) return <span className="text-coal/45">بدون تاريخ</span>
  const left = new Date(endsAt).getTime() - now
  if (Number.isNaN(left)) return null
  if (left <= 0) return <span className="font-semibold text-red-700">انتهى العرض</span>

  const days = Math.floor(left / 86_400_000)
  const hours = Math.floor((left % 86_400_000) / 3_600_000)
  const minutes = Math.floor((left % 3_600_000) / 60_000)
  const parts = [
    days > 0 ? `${days} يوم` : '',
    hours > 0 ? `${hours} ساعة` : '',
    days === 0 ? `${minutes} دقيقة` : '',
  ].filter(Boolean)

  return <span className="font-mono text-[10px] text-coal/60">باقي {parts.join(' و ')}</span>
}

export default function OffersSection() {
  const offers = useOffers()
  const products = useProductOptions()
  const saveOffer = useSaveOffer()
  const deleteOffer = useDeleteOffer()

  const [editing, setEditing] = useState<OfferRow | null>(null)
  const [creating, setCreating] = useState(false)
  const [productId, setProductId] = useState('')
  const [qty, setQty] = useState(2)
  const [priceEgp, setPriceEgp] = useState(0)
  const [endsAt, setEndsAt] = useState('')
  const [title, setTitle] = useState('')
  const [active, setActive] = useState(true)

  const productName = (id: string) => products.data?.find((p) => p.id === id)?.name_ar ?? 'منتج محذوف'

  function reset() {
    setEditing(null)
    setCreating(false)
    setProductId('')
    setQty(2)
    setPriceEgp(0)
    setEndsAt('')
    setTitle('')
    setActive(true)
  }

  function edit(offer: OfferRow) {
    setCreating(false)
    setEditing(offer)
    setProductId(offer.product_id)
    setQty(offer.qty)
    setPriceEgp(offer.price_piasters / 100)
    setEndsAt(offer.ends_at ? offer.ends_at.slice(0, 10) : '')
    setTitle(offer.title_ar)
    setActive(offer.active)
  }

  async function submit() {
    if (!productId) return
    await saveOffer.mutateAsync({
      id: editing?.id,
      product_id: productId,
      title_ar: title,
      qty,
      price_piasters: Math.round(priceEgp * 100),
      ends_at: endsAt ? new Date(`${endsAt}T23:59:59`).toISOString() : null,
      active,
    })
    reset()
  }

  const formOpen = creating || editing !== null
  const error = saveOffer.isError ? 'تعذّر حفظ العرض. تأكد إن السعر أقل من سعر المنتج.' : null

  return (
    <Panel
      title="العروض"
      actions={
        !formOpen ? (
          <GhostButton tone="primary" onClick={() => setCreating(true)}>
            عرض جديد
          </GhostButton>
        ) : (
          <GhostButton onClick={reset}>إلغاء</GhostButton>
        )
      }
    >
      <p className="mb-4 text-xs leading-6 text-coal/60">
        عرض = «اشتري كمية معينة من منتج بسعر معين». اكتب رقم العروض بالجنيه، وممكن تحدده بتاريخ
        انتهاء أو تسيبه مفتوح.
      </p>

      {formOpen && (
        <Modal title={editing ? 'تعديل العرض' : 'عرض جديد'} onClose={reset}>
          <div className="space-y-4">
          <SelectField label="المنتج" value={productId} onChange={setProductId}>
            <option value="">اختر منتج</option>
            {(products.data ?? []).map((product) => (
              <option key={product.id} value={product.id}>
                {product.name_ar}
              </option>
            ))}
          </SelectField>
          <div className="grid gap-4 sm:grid-cols-2">
            <NumberField label="اشترِ كام قطعة" value={qty} onChange={setQty} min={1} hint="1 أو أكتر" />
            <NumberField label="السعر الإجمالي (جنيه)" value={priceEgp} onChange={setPriceEgp} min={1} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="اسم العرض (اختياري)" value={title} onChange={setTitle} placeholder="مثال: عرض أسبوع" />
            <FieldShell label="ينتهي في (اختياري)" hint="سيبه فاضي لو العرض مفيهوش تاريخ">
              <input
                type="date"
                dir="ltr"
                min={TODAY}
                value={endsAt}
                onChange={(event) => setEndsAt(event.target.value)}
                className={ADMIN_INPUT_CLASS}
              />
            </FieldShell>
          </div>
          <SwitchField label="مفعّل" checked={active} onChange={setActive} hint="العرض بيظهر فوراً لما يكون مفعّل" />
          {error && <Note tone="error">{error}</Note>}
          <GhostButton
            tone="primary"
            onClick={() => void submit()}
            disabled={saveOffer.isPending || !productId || priceEgp <= 0}
          >
            {saveOffer.isPending ? 'بيحفظ…' : editing ? 'حفظ التعديل' : 'إضافة العرض'}
          </GhostButton>
          </div>
        </Modal>
      )}

      {offers.isPending && <p className="text-xs text-coal/50">بيحمّل…</p>}
      {offers.isError && <Note tone="error">تعذّر تحميل العروض.</Note>}

      {offers.data?.length === 0 && !formOpen && (
        <p className="text-xs text-coal/50">مفيش عروض لسه.</p>
      )}

      {offers.data && offers.data.length > 0 && (
        <ul className="divide-y divide-sand border border-sand">
          {offers.data.map((offer) => {
            const state = offerState(offer)
            return (
              <li key={offer.id} className="flex flex-wrap items-center gap-3 p-3 text-xs">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {offer.title_ar || productName(offer.product_id)}
                  </p>
                  <p className="mt-0.5 text-coal/60">
                    {offer.qty > 1 ? `${offer.qty} قطع بـ` : 'قطعة واحدة بـ'} {formatMoney(offer.price_piasters)}
                    {offer.ends_at ? ` · لحد ${new Date(offer.ends_at).toLocaleDateString('ar-EG')}` : ' · بدون تاريخ'}
                  </p>
                  <p className="mt-1">{<Countdown endsAt={offer.ends_at} />}</p>
                </div>
                <span
                  className={`border px-2 py-0.5 text-[10px] font-semibold ${
                    state.tone === 'ok'
                      ? 'border-green-600 bg-green-600 text-white'
                      : state.tone === 'off'
                        ? 'border-red-600 bg-red-600 text-white'
                        : 'border-sand text-coal/50'
                  }`}
                >
                  {state.label}
                </span>
                <GhostButton onClick={() => edit(offer)}>تعديل</GhostButton>
                <GhostButton
                  onClick={() => void deleteOffer.mutateAsync(offer.id)}
                  disabled={deleteOffer.isPending}
                >
                  حذف
                </GhostButton>
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}
