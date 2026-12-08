import { useMemo, useState } from 'react'
import { Countdown } from '../../components/Countdown'
import { formatMoney } from '../../lib/money'
import { GhostButton, Note, NumberField, Panel, SwitchField, TextField } from './catalogUi'
import {
  isLive,
  useBundles,
  useDeleteOffer,
  useOffers,
  useProductOptions,
  useSaveOffer,
  type BundleRow,
  type OfferRow,
} from './offersApi'

type Editing = { kind: 'offer'; row: OfferRow } | { kind: 'bundle'; row: BundleRow } | null

/**
 * Offers. Two shapes:
 *   - one product, buy N for a price;
 *   - two products together (a combo) for a price.
 * Both can end at a real time, which counts down rather than showing a frozen string.
 */
export default function OffersSection() {
  const offers = useOffers()
  const bundles = useBundles()
  const products = useProductOptions()
  const saveOffer = useSaveOffer()
  const deleteOffer = useDeleteOffer()

  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Editing>(null)
  const [picked, setPicked] = useState<string[]>([])
  const [qty, setQty] = useState(2)
  const [priceEgp, setPriceEgp] = useState('')
  const [endsAt, setEndsAt] = useState('')
  const [title, setTitle] = useState('')
  const [active, setActive] = useState(true)

  const productName = (id: string) => products.data?.find((p) => p.id === id)?.name_ar ?? 'منتج'
  const isCombo = picked.length > 1

  const missing = !picked.length
    ? 'اختار منتج واحد على الأقل'
    : Number(priceEgp) <= 0
      ? 'اكتب سعر العرض'
      : null

  function reset() {
    setOpen(false)
    setEditing(null)
    setPicked([])
    setQty(2)
    setPriceEgp('')
    setEndsAt('')
    setTitle('')
    setActive(true)
  }

  function startEdit(kind: 'offer', row: OfferRow): void
  function startEdit(kind: 'bundle', row: BundleRow): void
  function startEdit(kind: 'offer' | 'bundle', row: OfferRow | BundleRow) {
    setOpen(true)
    if (kind === 'offer') {
      const offer = row as OfferRow
      setEditing({ kind, row: offer })
      setPicked([offer.product_id])
      setQty(offer.qty)
      setPriceEgp(String(offer.price_piasters / 100))
      setEndsAt(offer.ends_at ? offer.ends_at.slice(0, 10) : '')
      setTitle(offer.title_ar)
      setActive(offer.active)
    } else {
      const bundle = row as BundleRow
      setEditing({ kind, row: bundle })
      setPicked(bundle.product_ids)
      setQty(1)
      setPriceEgp(String(bundle.price_piasters / 100))
      setEndsAt(bundle.ends_at ? bundle.ends_at.slice(0, 10) : '')
      setTitle(bundle.title_ar)
      setActive(bundle.active)
    }
  }

  function toggleProduct(id: string) {
    setPicked((current) =>
      current.includes(id) ? current.filter((x) => x !== id) : current.length >= 2 ? [current[1], id] : [...current, id],
    )
  }

  async function submit() {
    if (missing) return
    await saveOffer.mutateAsync({
      draft: {
        productIds: picked,
        title_ar: title,
        qty,
        price_piasters: Math.round(Number(priceEgp) * 100),
        // Local end of day, so "ينتهي 20/5" does not expire at midnight UTC — 3am Cairo.
        ends_at: endsAt ? new Date(endsAt + 'T23:59:59').toISOString() : null,
        active,
      },
      editingId: editing?.row.id,
    })
    reset()
  }

  const rows = useMemo(
    () => [
      ...(bundles.data ?? []).map((row) => ({ kind: 'bundle' as const, id: row.id, row })),
      ...(offers.data ?? []).map((row) => ({ kind: 'offer' as const, id: row.id, row })),
    ],
    [bundles.data, offers.data],
  )

  const error = saveOffer.isError ? 'تعذّر حفظ العرض. راجع السعر والمنتجات وحاول تاني.' : null
  const loading = offers.isPending || bundles.isPending

  return (
    <Panel
      title="العروض"
      actions={
        !open ? (
          <GhostButton
            tone="primary"
            onClick={() => {
              reset()
              setOpen(true)
            }}
          >
            عرض جديد
          </GhostButton>
        ) : (
          <GhostButton onClick={reset}>إلغاء</GhostButton>
        )
      }
    >
      <p className="mb-4 text-xs leading-6 text-coal/60">
        اختار منتج واحد لعرض «اشتري كمية بسعر»، أو منتجين مع بعض لعرض كومبو. الكمية والسعر
        بيتطبقوا في الحساب لوحدهم.
      </p>

      {open && (
        <div className="mb-5 space-y-4 border border-sand bg-bone/40 p-4">
          <fieldset>
            <legend className="mb-2 text-[11px] font-semibold text-coal/70">
              المنتجات {isCombo ? '(كومبو من منتجين)' : '(منتج واحد أو اتنين)'}
            </legend>
            <div className="flex flex-wrap gap-2">
              {(products.data ?? []).map((product) => {
                const on = picked.includes(product.id)
                return (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => toggleProduct(product.id)}
                    aria-pressed={on}
                    className={`min-h-9 border px-3 text-xs transition-colors ${
                      on ? 'border-coal bg-coal text-bone' : 'border-sand bg-white text-coal/70 hover:border-coal/40'
                    }`}
                  >
                    {product.name_ar}
                  </button>
                )
              })}
            </div>
            {products.data?.length === 0 && (
              <p className="mt-2 text-xs text-coal/50">مفيش منتجات نشطة تضيفها.</p>
            )}
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            {!isCombo && (
              <NumberField label="اشترِ كام قطعة" value={qty} onChange={setQty} min={1} hint="1 أو أكتر" />
            )}
            <NumberField
              label={isCombo ? 'سعر الكومبو (جنيه)' : 'السعر الإجمالي (جنيه)'}
              value={Number(priceEgp)}
              onChange={(value) => setPriceEgp(String(value))}
              min={1}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="اسم العرض (اختياري)" value={title} onChange={setTitle} placeholder="عرض أسبوع" />
            <TextField
              label="ينتهي في (اختياري)"
              value={endsAt}
              onChange={setEndsAt}
              hint="سيبه فاضي لو العرض مفتوح"
              ltr
            />
          </div>

          <SwitchField label="مفعّل" checked={active} onChange={setActive} hint="العرض بيظهر فوراً لما يكون مفعّل" />

          {error && <Note tone="error">{error}</Note>}

          {missing && <p className="text-[11px] text-coal/50">{missing}</p>}
          <GhostButton tone="primary" onClick={() => void submit()} disabled={saveOffer.isPending || Boolean(missing)}>
            {saveOffer.isPending ? 'بيحفظ…' : editing ? 'حفظ التعديل' : 'إضافة العرض'}
          </GhostButton>
        </div>
      )}

      {loading && <p className="text-xs text-coal/50">بيحمّل…</p>}
      {!loading && rows.length === 0 && !open && <p className="text-xs text-coal/50">مفيش عروض لسه.</p>}

      {rows.length > 0 && (
        <ul className="divide-y divide-sand border border-sand">
          {rows.map(({ kind, id, row }) => {
            const live = isLive(row.ends_at, row.active)
            const label =
              kind === 'bundle'
                ? (row as BundleRow).product_ids.map(productName).join(' + ')
                : productName((row as OfferRow).product_id)
            const detail =
              kind === 'bundle'
                ? `كومبو بـ ${formatMoney(row.price_piasters)}`
                : `${(row as OfferRow).qty} قطع بـ ${formatMoney(row.price_piasters)}`
            return (
              <li key={id} className="flex flex-wrap items-center gap-3 p-3 text-xs">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{row.title_ar || label}</p>
                  <p className="mt-0.5 text-coal/60">{detail}</p>
                  {row.ends_at && (
                    <p className="mt-1 text-[11px] font-semibold text-olive">
                      <Countdown endsAt={row.ends_at} />
                    </p>
                  )}
                  {!row.ends_at && <p className="mt-1 text-[11px] text-coal/40">بدون تاريخ انتهاء</p>}
                </div>
                <span
                  className={`border px-2 py-0.5 text-[10px] font-semibold ${
                    !row.active
                      ? 'border-red-600 bg-red-600 text-white'
                      : live
                        ? 'border-green-600 bg-green-600 text-white'
                        : 'border-sand text-coal/50'
                  }`}
                >
                  {!row.active ? 'موقوف' : live ? 'نشط' : 'منتهي'}
                </span>
                <GhostButton
                  onClick={() => (kind === 'bundle' ? startEdit('bundle', row as BundleRow) : startEdit('offer', row as OfferRow))}
                >
                  تعديل
                </GhostButton>
                <GhostButton
                  onClick={() => void deleteOffer.mutateAsync({ kind, id })}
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
