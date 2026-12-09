import { useState } from 'react'
import { formatMoney } from '../../lib/money'
import { Countdown } from './Countdown'
import {
  ADMIN_INPUT_CLASS,
  FieldShell,
  GhostButton,
  Modal,
  Note,
  NumberField,
  Panel,
  SwitchField,
  TextField,
} from './catalogUi'
import {
  useBundlesAdmin,
  useDeleteBundle,
  useProductOptions,
  useSaveBundle,
  type BundleRow,
} from './offersApi'

const TODAY = new Date().toISOString().slice(0, 10)

/**
 * Sets of products sold together for one price ("suit = hoodie + pants = 400").
 *
 * The database charges the bundle price in create_cod_order, so saving here
 * changes what the customer pays, not just what the page shows.
 */
export default function BundlesPanel() {
  const bundles = useBundlesAdmin()
  const products = useProductOptions()
  const save = useSaveBundle()
  const remove = useDeleteBundle()

  const [editing, setEditing] = useState<BundleRow | null>(null)
  const [creating, setCreating] = useState(false)
  const [title, setTitle] = useState('')
  const [priceEgp, setPriceEgp] = useState(0)
  const [endsAt, setEndsAt] = useState('')
  const [active, setActive] = useState(true)
  const [selected, setSelected] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)

  const options = products.data ?? []
  const optionOf = (id: string) => options.find((product) => product.id === id)
  const regularTotal = selected.reduce(
    (sum, id) => sum + (optionOf(id)?.retail_price_piasters ?? 0),
    0,
  )
  const pricePiasters = Math.round(priceEgp * 100)
  const formOpen = creating || editing !== null

  function reset() {
    setEditing(null)
    setCreating(false)
    setTitle('')
    setPriceEgp(0)
    setEndsAt('')
    setActive(true)
    setSelected([])
    setError(null)
  }

  function edit(bundle: BundleRow) {
    setCreating(false)
    setEditing(bundle)
    setTitle(bundle.title_ar)
    setPriceEgp(bundle.price_piasters / 100)
    setEndsAt(bundle.ends_at ? bundle.ends_at.slice(0, 10) : '')
    setActive(bundle.active)
    setSelected(bundle.product_ids)
    setError(null)
  }

  function toggle(productId: string) {
    setSelected((current) =>
      current.includes(productId)
        ? current.filter((id) => id !== productId)
        : [...current, productId],
    )
  }

  async function submit() {
    setError(null)
    if (selected.length < 2) {
      setError('اختار منتجين على الأقل عشان يبقى طقم.')
      return
    }
    if (pricePiasters <= 0) {
      setError('اكتب سعر الطقم.')
      return
    }
    if (regularTotal > 0 && pricePiasters >= regularTotal) {
      setError('سعر الطقم لازم يكون أقل من مجموع أسعار المنتجات، وإلا مفيش عرض.')
      return
    }

    try {
      await save.mutateAsync({
        id: editing?.id,
        title_ar: title.trim() || 'طقم',
        price_piasters: pricePiasters,
        ends_at: endsAt ? new Date(`${endsAt}T23:59:59`).toISOString() : null,
        active,
        product_ids: selected,
      })
      reset()
    } catch {
      setError('مش قادر أحفظ الطقم. جرّب تاني.')
    }
  }

  return (
    <Panel
      title="عروض الأطقم"
      actions={
        !formOpen ? (
          <GhostButton tone="primary" onClick={() => setCreating(true)} disabled={options.length < 2}>
            طقم جديد
          </GhostButton>
        ) : (
          <GhostButton onClick={reset}>إلغاء</GhostButton>
        )
      }
    >
      <p className="mb-4 text-xs leading-6 text-coal/60">
        اجمع منتجين أو أكتر في عرض واحد: العميل بيشتري الطقم بسعر واحد بدل مجموع أسعاره.
        السعر ده هو اللي بيتحسب في الطلب.
      </p>

      {bundles.isPending && <p className="text-xs text-coal/50">بيحمّل…</p>}
      {bundles.isError && <Note tone="error">تعذّر تحميل الأطقم.</Note>}
      {bundles.data?.length === 0 && !formOpen && <p className="text-xs text-coal/50">مفيش أطقم لسه.</p>}

      {bundles.data && bundles.data.length > 0 && (
        <ul className="divide-y divide-sand border border-sand">
          {bundles.data.map((bundle) => (
            <li key={bundle.id} className="flex flex-wrap items-center gap-3 p-3 text-xs">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{bundle.title_ar || 'طقم'}</p>
                <p className="mt-0.5 text-coal/60">
                  {bundle.product_ids.map((id) => optionOf(id)?.name_ar ?? 'منتج محذوف').join(' + ')}
                </p>
                <p className="mt-1 flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{formatMoney(bundle.price_piasters)}</span>
                  {bundle.ends_at && (
                    <span className="text-coal/45">
                      لحد {new Date(bundle.ends_at).toLocaleDateString('ar-EG')}
                    </span>
                  )}
                  <Countdown endsAt={bundle.ends_at} />
                </p>
              </div>
              <span
                className={`border px-2 py-0.5 text-[10px] font-semibold ${
                  bundle.active ? 'border-green-600 bg-green-600 text-white' : 'border-red-600 bg-red-600 text-white'
                }`}
              >
                {bundle.active ? 'مفعّل' : 'موقوف'}
              </span>
              <GhostButton onClick={() => edit(bundle)}>تعديل</GhostButton>
              <GhostButton onClick={() => void remove.mutateAsync(bundle.id)} disabled={remove.isPending}>
                حذف
              </GhostButton>
            </li>
          ))}
        </ul>
      )}

      {formOpen && (
        <Modal title={editing ? 'تعديل الطقم' : 'طقم جديد'} onClose={reset}>
          <div className="space-y-4">
            <TextField
              label="اسم الطقم (اختياري)"
              value={title}
              onChange={setTitle}
              placeholder="مثال: طقم الشتاء"
            />

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <p className="text-[11px] font-semibold">منتجات الطقم</p>
                <p className="text-[10px] text-coal/45">{selected.length} مختار</p>
              </div>
              <div className="grid max-h-64 grid-cols-1 gap-1 overflow-y-auto border border-sand bg-white p-2 sm:grid-cols-2">
                {options.map((product) => (
                  <label
                    key={product.id}
                    className={`flex cursor-pointer items-center gap-2 px-1.5 py-1.5 text-[11px] transition-colors hover:bg-bone ${
                      selected.includes(product.id) ? 'bg-coal/5 font-semibold' : ''
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={selected.includes(product.id)}
                      onChange={() => toggle(product.id)}
                      className="h-3.5 w-3.5 shrink-0 accent-[#1A1A1A]"
                    />
                    <span className="min-w-0 flex-1 truncate">{product.name_ar}</span>
                    <span className="shrink-0 text-coal/45">
                      {product.retail_price_piasters === null ? '—' : formatMoney(product.retail_price_piasters)}
                    </span>
                  </label>
                ))}
              </div>
              {regularTotal > 0 && (
                <p className="mt-1 text-[10px] text-coal/50">
                  مجموع أسعارهم: {formatMoney(regularTotal)}
                  {pricePiasters > 0 && pricePiasters < regularTotal
                    ? ` · العميل بيوفر ${formatMoney(regularTotal - pricePiasters)}`
                    : ''}
                </p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <NumberField label="سعر الطقم (جنيه)" value={priceEgp} onChange={setPriceEgp} min={1} />
              <FieldShell label="ينتهي في (اختياري)" hint="سيبه فاضي لو مفيش تاريخ">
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

            <SwitchField label="مفعّل" checked={active} onChange={setActive} hint="الطقم بيظهر فوراً لما يكون مفعّل" />
            {error && <Note tone="error">{error}</Note>}

            <GhostButton
              tone="primary"
              onClick={() => void submit()}
              disabled={save.isPending || selected.length < 2 || pricePiasters <= 0}
            >
              {save.isPending ? 'بيحفظ…' : editing ? 'حفظ التعديل' : 'إضافة الطقم'}
            </GhostButton>
          </div>
        </Modal>
      )}
    </Panel>
  )
}
