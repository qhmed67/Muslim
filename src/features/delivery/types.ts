/**
 * Delivery pricing, shared by the storefront and the admin dashboard.
 *
 * The database is the source of truth (`public.quote_delivery`), but the customer has
 * to see the number *before* an order exists, so the same rules are mirrored here in
 * one pure function. Both sides read the same zone rows, so a mismatch is a bug, not a
 * policy difference. Anything unpriced stays `configured: false` and the UI says so
 * instead of charging a made-up zero.
 */

export type DeliveryZone = {
  id: string
  name_ar: string
  governorates: string[]
  /** null = the admin has not priced this zone yet. */
  base_fee_piasters: number | null
  included_grams: number
  extra_per_kg_piasters: number
  free_over_piasters: number | null
  is_fallback: boolean
  active: boolean
  sort: number
}

export type DeliveryQuote = {
  /** False when no active zone covers the governorate, or that zone has no price. */
  configured: boolean
  feePiasters: number
  /** The zone that matched, when one did. */
  zoneId: string | null
  zoneName: string | null
  weightGrams: number
  /** Every started kg above the included weight. */
  billableKg: number
  baseFeePiasters: number
  extraPiasters: number
  freeApplied: boolean
  /** True when a line had no weight, so the surcharge could not be trusted. */
  weightIncomplete: boolean
}

const EMPTY_QUOTE: Omit<DeliveryQuote, 'weightGrams' | 'weightIncomplete'> = {
  configured: false,
  feePiasters: 0,
  zoneId: null,
  zoneName: null,
  billableKg: 0,
  baseFeePiasters: 0,
  extraPiasters: 0,
  freeApplied: false,
}

/** The zone that owns a governorate: an explicit match wins, otherwise the fallback. */
export function zoneFor(governorate: string, zones: DeliveryZone[]): DeliveryZone | null {
  const active = zones.filter((zone) => zone.active)
  const named = active
    .filter((zone) => !zone.is_fallback && zone.governorates.includes(governorate))
    .sort((a, b) => a.sort - b.sort || a.name_ar.localeCompare(b.name_ar, 'ar'))
  if (named.length > 0) return named[0]
  return active.find((zone) => zone.is_fallback) ?? null
}

/**
 * Mirrors `public.quote_delivery`. Keep the two in step: the checkout preview and the
 * order the server writes must agree to the piaster.
 */
export function quoteDelivery(
  governorate: string,
  zones: DeliveryZone[],
  options: { weightGrams?: number | null; weightIncomplete?: boolean; subtotalPiasters?: number } = {},
): DeliveryQuote {
  const weightGrams = Math.max(Math.round(options.weightGrams ?? 0), 0)
  const weightIncomplete = Boolean(options.weightIncomplete)
  const subtotal = Math.max(Math.round(options.subtotalPiasters ?? 0), 0)
  const zone = governorate ? zoneFor(governorate, zones) : null

  if (!zone || zone.base_fee_piasters === null) {
    return {
      ...EMPTY_QUOTE,
      zoneId: zone?.id ?? null,
      zoneName: zone?.name_ar ?? null,
      weightGrams,
      weightIncomplete,
    }
  }

  if (zone.free_over_piasters !== null && subtotal >= zone.free_over_piasters) {
    return {
      configured: true,
      feePiasters: 0,
      zoneId: zone.id,
      zoneName: zone.name_ar,
      weightGrams,
      billableKg: 0,
      baseFeePiasters: zone.base_fee_piasters,
      extraPiasters: 0,
      freeApplied: true,
      weightIncomplete,
    }
  }

  const billableKg = Math.ceil(Math.max(weightGrams - zone.included_grams, 0) / 1000)
  const extraPiasters = billableKg * zone.extra_per_kg_piasters

  return {
    configured: true,
    feePiasters: zone.base_fee_piasters + extraPiasters,
    zoneId: zone.id,
    zoneName: zone.name_ar,
    weightGrams,
    billableKg,
    baseFeePiasters: zone.base_fee_piasters,
    extraPiasters,
    freeApplied: false,
    weightIncomplete,
  }
}

/** Total shipping weight for a basket, plus whether any line was missing a weight. */
export function basketWeight(
  items: { qty: number; weightGrams?: number | null }[],
): { weightGrams: number; weightIncomplete: boolean } {
  let weightGrams = 0
  let weightIncomplete = false
  for (const item of items) {
    if (typeof item.weightGrams !== 'number' || item.weightGrams <= 0) {
      weightIncomplete = true
      continue
    }
    weightGrams += item.weightGrams * item.qty
  }
  return { weightGrams, weightIncomplete }
}

/** "٣ كجم" style label for a gram count, Western digits per DESIGN.md §3. */
export function formatWeight(grams: number): string {
  if (grams <= 0) return '—'
  if (grams < 1000) return `${grams} جرام`
  const kg = grams / 1000
  return `${Number.isInteger(kg) ? kg : kg.toFixed(2)} كجم`
}
