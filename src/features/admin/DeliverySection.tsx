import { useMemo, useState } from 'react'
import { catalogError } from './catalogApi'
import { GOVERNORATES } from '../checkout/governorates'
import { quoteDelivery, type DeliveryZone } from '../delivery/types'
import { useAdminDeliveryZones, useZoneMutations, type ZoneInput } from '../delivery/api'
import { money } from './format'
import {
  ADMIN_INPUT_CLASS,
  FieldShell,
  GhostButton,
  Modal,
  Note,
  Panel,
  SectionEmpty,
  SwitchField,
  TextField,
} from './catalogUi'

/**
 * Delivery pricing, in the owner's words: a price for these governorates, and a price
 * for everything left. Nothing else is on this screen.
 *
 * A zone is a name, the governorates it covers, and one fee. The owner adds a zone for
 * Cairo and a zone for the Delta if those cost more, and leaves everything else to the
 * last zone — which takes every governorate no other zone claims. A governorate in two
 * zones is billed by the higher zone in this list, so the list order is the priority.
 *
 * A price of empty means "we will confirm the shipping with you": the customer sees
 * that wording at checkout and the order is recorded without a delivery fee. There is
 * no zero charge pretending to be a price.
 */

const EGP = (piasters: number | null): string => (piasters === null ? '' : String(piasters / 100))

function toPiasters(value: string): number | null {
  const cleaned = value.replace(/[^\d.]/g, '')
  if (!cleaned) return null
  const n = Number(cleaned)
  if (!Number.isFinite(n) || n < 0) return null
  return Math.round(n * 100)
}

/** Money field: the admin types pounds, the database stores piasters. */
function MoneyField({
  label,
  value,
  onChange,
  hint,
}: {
  label: string
  value: number | null
  onChange: (value: number | null) => void
  hint?: string
}) {
  return (
    <FieldShell label={label} hint={hint} ltr>
      <div className="flex items-center gap-2">
        <input
          type="number"
          inputMode="decimal"
          min={0}
          step="0.5"
          dir="ltr"
          value={EGP(value)}
          placeholder="اتركه فاضي = التواصل"
          onChange={(event) => onChange(toPiasters(event.target.value))}
          className={ADMIN_INPUT_CLASS}
        />
        <span className="shrink-0 text-[11px] text-coal/50">ج.م</span>
      </div>
    </FieldShell>
  )
}

/** The 27 governorates as a checkbox grid, with the ones already claimed marked. */
function GovernoratePicker({
  selected,
  onChange,
  claimedBy,
  isRest,
}: {
  selected: string[]
  onChange: (next: string[]) => void
  /** Governorate → name of the *other* zone that already holds it. */
  claimedBy: Map<string, string>
  /** The rest-of-Egypt zone: its members are derived, so they are shown read-only. */
  isRest: boolean
}) {
  function toggle(governorate: string) {
    onChange(
      selected.includes(governorate)
        ? selected.filter((item) => item !== governorate)
        : [...selected, governorate],
    )
  }

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <p className="text-[11px] font-semibold">
          {isRest ? 'المحافظات المتبقية' : 'المحافظات في المنطقة دي'}
        </p>
        <p className="text-[10px] text-coal/45">
          {isRest ? 'تلقائي' : `${selected.length} محافظة`}
        </p>
      </div>
      <div className="grid max-h-64 grid-cols-2 gap-1 overflow-y-auto border border-sand bg-white p-2 sm:grid-cols-3">
        {GOVERNORATES.map((governorate) => {
          const checked = selected.includes(governorate)
          const owner = claimedBy.get(governorate)
          return (
            <label
              key={governorate}
              className={`flex items-center gap-2 px-1.5 py-1.5 text-[11px] transition-colors ${
                isRest ? '' : 'cursor-pointer'
              } ${checked ? 'bg-coal/5 font-semibold' : isRest ? '' : 'hover:bg-bone'}`}
              title={owner ? `موجودة كمان في: ${owner}` : undefined}
            >
              <input
                type="checkbox"
                checked={checked}
                disabled={isRest}
                onChange={() => toggle(governorate)}
                className="h-3.5 w-3.5 shrink-0 accent-[#1A1A1A]"
              />
              <span className="min-w-0 truncate">{governorate}</span>
              {owner && !checked && <span className="shrink-0 text-[9px] text-amber-700">•</span>}
            </label>
          )
        })}
      </div>
      <p className="mt-1 text-[10px] leading-5 text-coal/45">
        {isRest
          ? 'كل محافظة مش موجودة في منطقة تانية، وهتتحدّث لوحدها لو عرفت منطقة جديدة.'
          : 'المحافظة اللي في أكتر من منطقة بتتحسب بالمنطقة الأعلى في القائمة. النقطة الصفراء معناها إن المحافظة موجودة في منطقة تانية كمان.'}
      </p>
    </div>
  )
}

/** The last zone in the list: every governorate no other zone claims. Only one. */
const REST_NAME = 'باقي المحافظات'

function isRestZone(zone: DeliveryZone): boolean {
  return zone.is_fallback
}

type Draft = {
  name_ar: string
  governorates: string[]
  base_fee_piasters: number | null
  is_rest: boolean
  active: boolean
}

function draftFrom(zone: DeliveryZone | null): Draft {
  if (!zone) {
    return { name_ar: '', governorates: [], base_fee_piasters: null, is_rest: false, active: true }
  }
  return {
    name_ar: zone.name_ar,
    governorates: [...zone.governorates],
    base_fee_piasters: zone.base_fee_piasters,
    is_rest: isRestZone(zone),
    active: zone.active,
  }
}

function ZoneForm({
  zone,
  zones,
  nextSort,
  onDone,
}: {
  zone: DeliveryZone | null
  zones: DeliveryZone[]
  nextSort: number
  onDone: (saved: boolean) => void
}) {
  const [draft, setDraft] = useState<Draft>(() => draftFrom(zone))
  const [error, setError] = useState<string | null>(null)
  const { create, update, remove } = useZoneMutations()
  const busy = create.isPending || update.isPending || remove.isPending

  // Governorates taken by another zone. The rest zone owns the leftovers, so it never
  // competes for a name and is skipped here.
  const claimedBy = useMemo(() => {
    const map = new Map<string, string>()
    for (const other of zones) {
      if (other.id === zone?.id || isRestZone(other)) continue
      for (const governorate of other.governorates) map.set(governorate, other.name_ar)
    }
    return map
  }, [zones, zone?.id])

  // What the rest zone would cover right now: shown so its price is not a blind bet.
  const restMembers = useMemo(
    () => GOVERNORATES.filter((governorate) => !claimedBy.has(governorate)),
    [claimedBy],
  )

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }))

  async function save() {
    setError(null)
    const name = draft.is_rest ? REST_NAME : draft.name_ar.trim()
    if (!name) {
      setError('اكتب اسم المنطقة.')
      return
    }
    if (!draft.is_rest && draft.governorates.length === 0) {
      setError('اختار محافظة واحدة على الأقل.')
      return
    }

    const input: ZoneInput = {
      name_ar: name,
      governorates: draft.is_rest ? [] : draft.governorates,
      base_fee_piasters: draft.base_fee_piasters,
      // Weight, free-delivery threshold and other knobs stay in the database with
      // untouched defaults; this screen asks for one price per governorate group.
      included_grams: zone?.included_grams ?? 1000,
      extra_per_kg_piasters: zone?.extra_per_kg_piasters ?? 0,
      free_over_piasters: zone?.free_over_piasters ?? null,
      is_fallback: draft.is_rest,
      active: draft.active,
      sort: zone?.sort ?? nextSort,
    }

    try {
      if (zone) await update.mutateAsync({ id: zone.id, input })
      else await create.mutateAsync(input)
      onDone(true)
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : ''
      setError(
        message.includes('delivery_zones_single_fallback')
          ? 'فيه منطقة واحدة بس لباقي المحافظات. شيل العلامة من التانية الأول.'
          : 'مش قادر أحفظ المنطقة. جرّب تاني.',
      )
    }
  }

  async function destroy() {
    if (!zone) return
    setError(null)
    try {
      await remove.mutateAsync(zone.id)
      onDone(true)
    } catch {
      setError('مش قادر أحذف المنطقة. جرّب تاني.')
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-sm font-bold">
          {zone ? `تعديل: ${zone.name_ar}` : draft.is_rest ? 'باقي المحافظات' : 'منطقة جديدة'}
        </h2>
        <button
          type="button"
          onClick={() => onDone(false)}
          className="text-[11px] text-coal/50 underline underline-offset-4 hover:text-coal"
        >
          إغلاق
        </button>
      </div>

      {!draft.is_rest && (
        <TextField
          label="اسم المنطقة"
          value={draft.name_ar}
          onChange={(value) => set('name_ar', value)}
          placeholder="مثال: القاهرة الكبرى"
        />
      )}

      <SwitchField
        label="باقي المحافظات"
        hint="المنطقة الأخيرة: بتاخد كل محافظة مش موجودة في منطقة تانية. واحدة بس في القائمة، وتقدر تقفلها وتوزّع المحافظات بنفسك."
        checked={draft.is_rest}
        onChange={(checked) => set('is_rest', checked)}
      />

      <GovernoratePicker
        selected={draft.is_rest ? restMembers : draft.governorates}
        onChange={(next) => set('governorates', next)}
        claimedBy={claimedBy}
        isRest={draft.is_rest}
      />

      <MoneyField
        label="مصاريف الشحن (ج.م)"
        value={draft.base_fee_piasters}
        onChange={(value) => set('base_fee_piasters', value)}
        hint="اتركه فاضي لو المصاريف هتتأكد بالتواصل مع العميل."
      />

      <SwitchField
        label="مفعّلة"
        hint="لو وقفتها، محافظاتها بترجع لباقي المحافظات."
        checked={draft.active}
        onChange={(checked) => set('active', checked)}
      />

      {error && <Note tone="error">{error}</Note>}

      <div className="flex flex-wrap gap-2 border-t border-sand pt-3">
        <GhostButton tone="primary" onClick={() => void save()} disabled={busy}>
          {busy ? 'بيحفظ…' : zone ? 'حفظ التعديلات' : 'إضافة المنطقة'}
        </GhostButton>
        {zone && (
          <GhostButton tone="danger" onClick={() => void destroy()} disabled={busy}>
            حذف
          </GhostButton>
        )}
      </div>
    </div>
  )
}

/** Runs the real quote so the owner can check a price before trusting it. */
function QuotePreview({ zones }: { zones: DeliveryZone[] }) {
  const [governorate, setGovernorate] = useState<string>(GOVERNORATES[0])
  const quote = quoteDelivery(governorate, zones)

  return (
    <Panel title="جرّب السعر">
      <FieldShell label="المحافظة">
        <select
          value={governorate}
          onChange={(event) => setGovernorate(event.target.value)}
          className={`${ADMIN_INPUT_CLASS} pe-2`}
        >
          {GOVERNORATES.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </FieldShell>
      <div className="mt-3 border border-sand bg-bone/50 p-4 text-xs leading-6">
        {quote.configured ? (
          <p>
            التوصيل <b>{money(quote.feePiasters)}</b> — {quote.zoneName}.
          </p>
        ) : (
          <p className="text-coal/70">
            العميل هيشوف <b>«سيتم التواصل معك بشأن مصاريف الشحن»</b>، والطلب هيتسجل من غير
            رسوم توصيل.
          </p>
        )}
      </div>
    </Panel>
  )
}

export default function DeliverySection() {
  const zonesQuery = useAdminDeliveryZones()
  const zones = useMemo(() => zonesQuery.data ?? [], [zonesQuery.data])
  const [editingId, setEditingId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)

  const editing = zones.find((zone) => zone.id === editingId) ?? null
  const nextSort = zones.reduce((max, zone) => Math.max(max, zone.sort), 0) + 10
  const hasRest = zones.some(isRestZone)

  // The zones in the order the checkout bills them: the first one that names a
  // governorate wins. The rest zone is last because it owns the leftovers.
  const ordered = useMemo(
    () => [...zones].sort((a, b) => Number(isRestZone(a)) - Number(isRestZone(b)) || a.sort - b.sort),
    [zones],
  )

  const unpriced = zones.filter((zone) => zone.active && zone.base_fee_piasters === null)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">التوصيل</h1>
          <p className="mt-0.5 text-xs text-coal/50">
            حدّد محافظات بسعر، وسيب الباقي للمنطقة الأخيرة.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <GhostButton onClick={() => void zonesQuery.refetch()}>تحديث</GhostButton>
          <GhostButton
            tone="primary"
            onClick={() => {
              setCreating(true)
              setEditingId(null)
            }}
          >
            منطقة جديدة
          </GhostButton>
        </div>
      </div>

      {zonesQuery.isError && (
        <Note tone="error">
          {catalogError(zonesQuery.error)} — ده بيحصل كمان لو migration 0013 لسه متطبقة.
        </Note>
      )}

      {!hasRest && !zonesQuery.isPending && (
        <Note tone="warn">
          مفيش منطقة لباقي المحافظات. أي محافظة مش في القائمة هيتحسب لها التوصيل «بالتواصل».
        </Note>
      )}

      {unpriced.length > 0 && (
        <Note tone="info">
          {unpriced.map((zone) => zone.name_ar).join('، ')} لسه من غير سعر — العميل هيتواصل معه
          بخصوص مصاريف الشحن.
        </Note>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start">
        <div className="border border-sand bg-white">
          {zonesQuery.isPending ? (
            <p className="p-6 text-center text-xs text-coal/50">بنحمّل المناطق…</p>
          ) : zones.length === 0 ? (
            <div className="p-4">
              <SectionEmpty>مفيش مناطق لسه. ابدأ بمنطقة جديدة وحدّد سعرها.</SectionEmpty>
            </div>
          ) : (
            <ul className="divide-y divide-sand">
              {ordered.map((zone, index) => {
                const active = zone.id === editingId
                const rest = isRestZone(zone)
                return (
                  <li key={zone.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(zone.id)
                        setCreating(false)
                      }}
                      className={`w-full px-4 py-3 text-start transition-colors ${
                        active ? 'bg-bone' : 'hover:bg-bone/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-semibold">
                          {index + 1}. {zone.name_ar}
                        </span>
                        <span className="flex shrink-0 items-center gap-1.5">
                          {rest && (
                            <span className="border border-coal/20 px-1.5 py-0.5 text-[9px] font-semibold text-coal/60">
                              الباقي
                            </span>
                          )}
                          {!zone.active && (
                            <span className="border border-coal/20 px-1.5 py-0.5 text-[9px] font-semibold text-coal/45">
                              موقوفة
                            </span>
                          )}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-coal/55">
                        {rest
                          ? 'كل محافظة مش موجودة فوق'
                          : zone.governorates.length > 0
                            ? zone.governorates.join('، ')
                            : 'مفيش محافظات'}
                      </p>
                      <p
                        className={`mt-1.5 text-[11px] ${
                          zone.base_fee_piasters === null ? 'text-amber-700' : 'font-semibold'
                        }`}
                      >
                        {zone.base_fee_piasters === null
                          ? 'سيتم التواصل معك بشأن مصاريف الشحن'
                          : money(zone.base_fee_piasters)}
                      </p>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <div className="space-y-4">
          {(editing || creating) && (
            <Modal
              title={editing ? `تعديل: ${editing.name_ar}` : 'منطقة جديدة'}
              onClose={() => {
                setEditingId(null)
                setCreating(false)
              }}
            >
              <ZoneForm
                key={editing?.id ?? 'new'}
                zone={editing}
                zones={zones}
                nextSort={nextSort}
                onDone={() => {
                  setEditingId(null)
                  setCreating(false)
                }}
              />
            </Modal>
          )}

          {!editing && !creating && (
            <div className="border border-dashed border-sand p-8 text-center text-xs leading-6 text-coal/40">
              اختار منطقة من القائمة تعدّلها، أو ابدأ واحدة جديدة.
            </div>
          )}

          <QuotePreview zones={zones} />
        </div>
      </div>
    </div>
  )
}
