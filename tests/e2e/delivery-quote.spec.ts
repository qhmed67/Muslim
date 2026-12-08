import { test, expect } from '@playwright/test'
import { quoteDelivery, zoneFor, basketWeight, formatWeight, type DeliveryZone } from '../../src/features/delivery/types'

/**
 * The delivery quote is the one piece of arithmetic the customer is charged on, so it
 * gets tested directly rather than only through a rendered page. These cases mirror
 * `public.quote_delivery` in migration 0013.
 */

function zone(overrides: Partial<DeliveryZone> = {}): DeliveryZone {
  return {
    id: 'z1',
    name_ar: 'القاهرة الكبرى',
    governorates: ['القاهرة', 'الجيزة'],
    base_fee_piasters: 4000,
    included_grams: 1000,
    extra_per_kg_piasters: 1000,
    free_over_piasters: null,
    is_fallback: false,
    active: true,
    sort: 10,
    ...overrides,
  }
}

test('a governorate in a zone gets that zone base fee', () => {
  const quote = quoteDelivery('القاهرة', [zone()], { weightGrams: 800 })
  expect(quote.configured).toBe(true)
  expect(quote.feePiasters).toBe(4000)
  expect(quote.billableKg).toBe(0)
  expect(quote.zoneName).toBe('القاهرة الكبرى')
})

test('weight above the included grams is billed per started kilogram', () => {
  // 1 kg included, 2.4 kg shipped -> 2 started kg over -> 2 x 1000 on top of 4000.
  const quote = quoteDelivery('القاهرة', [zone()], { weightGrams: 2400 })
  expect(quote.billableKg).toBe(2)
  expect(quote.extraPiasters).toBe(2000)
  expect(quote.feePiasters).toBe(6000)
})

test('a single gram over the limit still bills a whole kilogram', () => {
  const quote = quoteDelivery('القاهرة', [zone()], { weightGrams: 1001 })
  expect(quote.billableKg).toBe(1)
  expect(quote.feePiasters).toBe(5000)
})

test('the fallback zone catches a governorate no other zone lists', () => {
  const fallback = zone({
    id: 'z9',
    name_ar: 'باقي المحافظات',
    governorates: [],
    is_fallback: true,
    base_fee_piasters: 20000,
    sort: 999,
  })
  const quote = quoteDelivery('أسوان', [zone(), fallback], { weightGrams: 500 })
  expect(quote.zoneName).toBe('باقي المحافظات')
  expect(quote.feePiasters).toBe(20000)
})

test('an explicit zone beats the fallback even when the fallback sorts first', () => {
  const fallback = zone({ id: 'z9', name_ar: 'باقي', governorates: [], is_fallback: true, sort: 0 })
  const quote = quoteDelivery('الجيزة', [fallback, zone()], { weightGrams: 500 })
  expect(quote.zoneName).toBe('القاهرة الكبرى')
})

test('an unpriced zone reports unconfigured rather than charging zero', () => {
  const quote = quoteDelivery('القاهرة', [zone({ base_fee_piasters: null })], { weightGrams: 500 })
  expect(quote.configured).toBe(false)
  expect(quote.feePiasters).toBe(0)
})

test('a governorate no zone covers is unconfigured', () => {
  const quote = quoteDelivery('مطروح', [zone()], { weightGrams: 500 })
  expect(quote.configured).toBe(false)
  expect(quote.zoneId).toBeNull()
})

test('an inactive zone is ignored', () => {
  const quote = quoteDelivery('القاهرة', [zone({ active: false })], { weightGrams: 500 })
  expect(quote.configured).toBe(false)
})

test('free delivery applies above the threshold', () => {
  const quote = quoteDelivery('القاهرة', [zone({ free_over_piasters: 100000 })], {
    weightGrams: 500,
    subtotalPiasters: 120000,
  })
  expect(quote.configured).toBe(true)
  expect(quote.freeApplied).toBe(true)
  expect(quote.feePiasters).toBe(0)
})

test('free delivery does not apply below the threshold', () => {
  const quote = quoteDelivery('القاهرة', [zone({ free_over_piasters: 100000 })], {
    weightGrams: 500,
    subtotalPiasters: 90000,
  })
  expect(quote.freeApplied).toBe(false)
  expect(quote.feePiasters).toBe(4000)
})

test('a zero base fee is a real price, not a missing one', () => {
  const quote = quoteDelivery('القاهرة', [zone({ base_fee_piasters: 0 })], { weightGrams: 500 })
  expect(quote.configured).toBe(true)
  expect(quote.feePiasters).toBe(0)
})

test('zoneFor returns null for an empty governorate', () => {
  expect(zoneFor('', [zone()])).toBeNull()
})

test('basketWeight sums lines and flags a missing weight', () => {
  expect(basketWeight([{ qty: 2, weightGrams: 400 }, { qty: 1, weightGrams: 300 }])).toEqual({
    weightGrams: 1100,
    weightIncomplete: false,
  })
  expect(basketWeight([{ qty: 1, weightGrams: 400 }, { qty: 1 }])).toEqual({
    weightGrams: 400,
    weightIncomplete: true,
  })
})

test('formatWeight reads naturally in grams and kilograms', () => {
  expect(formatWeight(0)).toBe('—')
  expect(formatWeight(750)).toBe('750 جرام')
  expect(formatWeight(2000)).toBe('2 كجم')
  expect(formatWeight(2400)).toBe('2.40 كجم')
})
