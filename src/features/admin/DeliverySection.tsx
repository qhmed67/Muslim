import { useMemo, useState } from 'react'
import { catalogError } from './catalogApi'
import { GOVERNORATES } from '../checkout/governorates'
import { formatWeight, quoteDelivery, type DeliveryZone } from '../delivery/types'
import { useAdminDeliveryZones, useZoneMutations, type ZoneInput } from '../delivery/api'
import { money } from './format'
import {
  ADMIN_INPUT_CLASS,
  FieldShell,
  GhostButton,
  Note,
  NumberField,
  Panel,
  SectionEmpty,
  SwitchField,
  TextField,
} from './catalogUi'

/**
 * Delivery pricing, entirely in the owner's hands.
 *
 * A zone is a name, a group of governorates, and a price. The owner decides how many
 * zones exist and which governorates sit in each one — the starting set is only
 * geography, every fee starts empty. Weight is optional: a base fee covers
 * `included_grams`, and every started kilogram above that adds `extra_per_kg`.
 *
 * The preview at the bottom runs the same `quoteDelivery` the checkout runs, so what
 * the owner sees here is what the customer will be charged.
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
  allowEmpty = true,
}: {
  label: string
  value: number | null
  onChange: (value: number | null) => void
  hint?: string
  allowEmpty?: boolean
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
          placeholder={allowEmpty ? '—' : '0'}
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
}: {
  selected: string[]
  onChange: (next: string[]) => void
  /** Governorate → name of the *other* zone that already holds it. */
  claimedBy: Map<string, string>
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
        <p className="text-[11px] font-semibold">المحافظات في المنطقة دي</p>
        <p className="text-[10px] text-coal/45">{selected.length} محافظة</p>
      </div>
      <div className="grid max-h-64 grid-cols-2 gap-1 overflow-y-auto border border-sand bg-white p-2 sm:grid-cols-3">
        {GOVERNORATES.map((governorate) => {
          const checked = selected.includes(governorate)
          const owner = claimedBy.get(governorate)
          return (
            <label
              key={governorate}
              className={`flex cursor-pointer items-center gap-2 px-1.5 py-1.5 text-[11px] transition-colors ${
                checked ? 'bg-coal/5 font-semibold' : 'hover:bg-bone'
              }`}
              title={owner ? `موجودة كمان في: ${owner}` : undefined}
            >
              <input
                type="checkbox"
                checked={checked}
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
        المحافظة اللي في أكتر من منطقة بتتحسب بالمنطقة الأعلى ترتيبًا. النقطة الصفراء معناها إن
        المحافظة موجودة في منطقة تانية كمان.
      </p>
    </div>
  )
}

type Draft = {
  name_ar: string
  governorates: string[]
  base_fee_piasters: number | null
  included_grams: number
  extra_per_kg_piasters: number
  free_over_piasters: number | null
  is_fallback: boolean
  active: boolean
  sort: number
}

function draftFrom(zone: DeliveryZone | null, nextSort: number): Draft {
  if (!zone) {
    return {
      name_ar: '',
      governorates: [],
      base_fee_piasters: null,
      included_grams: 1000,
      extra_per_kg_piasters: 0,
      free_over_piasters: null,
      is_fallback: false,
      active: true,
      sort: nextSort,
    }
  }
  return {
    name_ar: zone.name_ar,
    governorates: [...zone.governorates],
    base_fee_piasters: zone.base_fee_piasters,
    included_grams: zone.included_grams,
    extra_per_kg_piasters: zone.extra_per_kg_piasters,
    free_over_piasters: zone.free_over_piasters,
    is_fallback: zone.is_fallback,
    active: zone.active,
    sort: zone.sort,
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
  const [draft, setDraft] = useState<Draft>(() => draftFrom(zone, nextSort))
  const [error, setError] = useState<string | null>(null)
  const { create, update, remove } = useZoneMutations()
  const busy = create.isPending || update.isPending || remove.isPending

  const claimedBy = useMemo(() => {
    const map = new Map<string, string>()
    for (const other of zones) {
      if (other.id === zone?.id || other.is_fallback) continue
      for (const governorate of other.governorates) map.set(governorate, other.name_ar)
    }
    return map
  }, [zones, zone?.id])

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }))

  async function save() {
    setError(null)
    if (!draft.name_ar.trim()) {
      setError('اكتب اسم المنطقة.')
      return
    }
    if (!draft.is_fallback && draft.governorates.length === 0) {
      setError('اختار محافظة واحدة على الأقل، أو خلّيها منطقة احتياطية.')
      return
    }

    const input: ZoneInput = {
      name_ar: draft.name_ar.trim(),
      governorates: draft.is_fallback ? [] : draft.governorates,
      base_fee_piasters: draft.base_fee_piasters,
      included_grams: Math.max(0, Math.round(draft.included_grams)),
      extra_per_kg_piasters: Math.max(0, Math.round(draft.extra_per_kg_piasters)),
      free_over_piasters: draft.free_over_piasters,
      is_fallback: draft.is_fallback,
      active: draft.active,
      sort: Math.round(draft.sort),
    }

    try {
      if (zone) await update.mutateAsync({ id: zone.id, input })
      else await create.mutateAsync(input)
      onDone(true)
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : ''
      setError(
        message.includes('delivery_zones_single_fallback')
          ? 'فيه منطقة احتياطية واحدة بس. شيل العلامة من التانية الأول.'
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
        <h2 className="text-sm font-bold">{zone ? `تعديل: ${zone.name_ar}` : 'منطقة جديدة'}</h2>
        <button
          type="button"
          onClick={() => onDone(false)}
          className="text-[11px] text-coal/50 underline underline-offset-4 hover:text-coal"
        >
          إغلاق
        </button>
      </div>

      <TextField
        label="اسم المنطقة"
        value={draft.name_ar}
        onChange={(value) => set('name_ar', value)}
        placeholder="مثال: القاهرة الكبرى"
      />

      <SwitchField
        label="منطقة احتياطية"
        hint="بتاخد كل محافظة مش موجودة في منطقة تانية. واحدة بس."
        checked={draft.is_fallback}
        onChange={(checked) => set('is_fallback', checked)}
      />

      {!draft.is_fallback && (
        <GovernoratePicker
          selected={draft.governorates}
          onChange={(next) => set('governorates', next)}
          claimedBy={claimedBy}
        />
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <MoneyField
          label="سعر التوصيل الأساسي"
          value={draft.base_fee_piasters}
          onChange={(value) => set('base_fee_piasters', value)}
          hint="سيبه فاضي لو لسه مش محدّد — العميل هيشوف «يتأكد بالتواصل»."
        />
        <MoneyField
          label="توصيل مجاني فوق"
          value={draft.free_over_piasters}
          onChange={(value) => set('free_over_piasters', value)}
          hint="اختياري: لو إجمالي المنتجات وصل للمبلغ ده، التوصيل مجاني."
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <NumberField
          label="الوزن المشمول (جرام)"
          value={draft.included_grams}
          onChange={(value) => set('included_grams', value)}
          min={0}
          step={100}
          hint="الوزن اللي السعر الأساسي بيغطيه."
        />
        <MoneyField
          label="زيادة لكل كيلو"
          value={draft.extra_per_kg_piasters}
          onChange={(value) => set('extra_per_kg_piasters', value ?? 0)}
          allowEmpty={false}
          hint="لكل كيلو زيادة (أو جزء منه)."
        />
        <NumberField
          label="الترتيب"
          value={draft.sort}
          onChange={(value) => set('sort', value)}
          min={0}
          step={10}
          hint="الأقل بياخد الأولوية."
        />
      </div>

      <SwitchField
        label="مفعّلة"
        hint="لو وقفتها، المحافظات بترجع للمنطقة الاحتياطية."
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
  const [weightKg, setWeightKg] = useState(1.5)
  const [subtotalEgp, setSubtotalEgp] = useState(1200)

  const quote = quoteDelivery(governorate, zones, {
    weightGrams: Math.round(weightKg * 1000),
    subtotalPiasters: Math.round(subtotalEgp * 100),
  })

  return (
    <Panel title="تجربة السعر">
      <div className="grid gap-3 sm:grid-cols-3">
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
        <NumberField
          label="الوزن (كجم)"
          value={weightKg}
          onChange={setWeightKg}
          min={0}
          step={0.5}
        />
        <NumberField
          label="إجمالي المنتجات (ج.م)"
          value={subtotalEgp}
          onChange={setSubtotalEgp}
          min={0}
          step={50}
        />
      </div>

      <div className="mt-4 border border-sand bg-bone/50 p-4">
        {!quote.configured ? (
          <p className="text-xs leading-6 text-coal/70">
            مفيش سعر متظبط للمحافظة دي. العميل هيشوف <b>«رسوم التوصيل تتأكد بالتواصل معك»</b>،
            والطلب هيتسجل من غير رسوم توصيل.
          </p>
        ) : (
          <dl className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <dt className="text-coal/55">المنطقة</dt>
              <dd className="font-semibold">{quote.zoneName}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-coal/55">الوزن</dt>
              <dd className="font-semibold">{formatWeight(quote.weightGrams)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-coal/55">السعر الأساسي</dt>
              <dd className="font-mono">{money(quote.baseFeePiasters)}</dd>
            </div>
            {quote.billableKg > 0 && (
              <div className="flex justify-between">
                <dt className="text-coal/55">زيادة الوزن ({quote.billableKg} كجم)</dt>
                <dd className="font-mono">{money(quote.extraPiasters)}</dd>
              </div>
            )}
            {quote.freeApplied && (
              <div className="flex justify-between text-green-800">
                <dt>توصيل مجاني</dt>
                <dd>فوق حد المجاني</dd>
              </div>
            )}
            <div className="flex justify-between border-t border-sand pt-2 text-sm">
              <dt className="font-semibold">التوصيل</dt>
              <dd className="font-semibold">{money(quote.feePiasters)}</dd>
            </div>
          </dl>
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

  // Which governorates no active zone claims, and whether a fallback covers them.
  const uncovered = useMemo(() => {
    const fallback = zones.find((zone) => zone.active && zone.is_fallback)
    if (fallback) return []
    const claimed = new Set(zones.filter((zone) => zone.active).flatMap((zone) => zone.governorates))
    return GOVERNORATES.filter((governorate) => !claimed.has(governorate))
  }, [zones])

  const unpriced = zones.filter((zone) => zone.active && zone.base_fee_piasters === null)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">التوصيل</h1>
          <p className="mt-0.5 text-xs text-coal/50">
            {zones.length} منطقة · بتتحكم في السعر اللي العميل بيشوفه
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

      {uncovered.length > 0 && (
        <Note tone="warn">
          {uncovered.length} محافظة مش في أي منطقة ومفيش منطقة احتياطية:{' '}
          {uncovered.slice(0, 6).join('، ')}
          {uncovered.length > 6 ? '…' : ''} — دول هيتحسبوا «يتأكد بالتواصل».
        </Note>
      )}

      {unpriced.length > 0 && (
        <Note tone="info">
          {unpriced.length} منطقة مفعّلة لسه من غير سعر ({unpriced.map((zone) => zone.name_ar).join('، ')}).
          لحد ما تحدّد السعر، العميل بيشوف «يتأكد بالتواصل».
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
              {zones.map((zone) => {
                const active = zone.id === editingId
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
                        <span className="truncate text-sm font-semibold">{zone.name_ar}</span>
                        <span className="flex shrink-0 items-center gap-1.5">
                          {zone.is_fallback && (
                            <span className="border border-coal/20 px-1.5 py-0.5 text-[9px] font-semibold text-coal/60">
                              احتياطية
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
                        {zone.is_fallback
                          ? 'باقي المحافظات'
                          : zone.governorates.length > 0
                            ? zone.governorates.slice(0, 4).join('، ') +
                              (zone.governorates.length > 4 ? ` +${zone.governorates.length - 4}` : '')
                            : 'مفيش محافظات'}
                      </p>
                      <div className="mt-1.5 flex items-center justify-between text-[11px]">
                        <span className={zone.base_fee_piasters === null ? 'text-amber-700' : 'font-semibold'}>
                          {zone.base_fee_piasters === null ? 'من غير سعر' : money(zone.base_fee_piasters)}
                          {zone.extra_per_kg_piasters > 0 && (
                            <span className="text-coal/45"> · +{money(zone.extra_per_kg_piasters)}/كجم</span>
                          )}
                        </span>
                        <span className="text-coal/40">ترتيب {zone.sort}</span>
                      </div>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <div className="space-y-4">
          {(editing || creating) && (
            <div className="border border-sand bg-white p-4">
              <ZoneForm
                key={editing?.id ?? 'new'}
                zone={editing}
                zones={zones}
                nextSort={nextSort}
                onDone={(saved) => {
                  if (saved) {
                    setEditingId(null)
                    setCreating(false)
                  } else {
                    setEditingId(null)
                    setCreating(false)
                  }
                }}
              />
            </div>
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
