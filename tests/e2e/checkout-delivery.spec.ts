import { test, expect, type Page } from '@playwright/test'
import { signInAsCustomer } from './session'

/**
 * The delivery price the customer sees at checkout.
 *
 * The zone rows come from `delivery_zones` (stubbed here); the arithmetic is the real
 * `quoteDelivery` mirror of `public.quote_delivery`. The point of these tests is that
 * the number on the review step is the zone's price for that governorate at that
 * weight, and that an unpriced zone says so instead of showing a confident zero.
 *
 * Checkout is gated on a Google sign-in, so every case here starts signed in.
 */

const BASKET = [
  {
    slug: 'everyday-hoodie',
    name: 'The Everyday Hoodie',
    color: 'sand',
    size: 'M',
    stock: 10,
    qty: 2,
    pricePiasters: 65000,
    weightGrams: 800,
  },
]

const CAIRO_ZONE = {
  id: 'zone-cairo',
  name_ar: 'القاهرة الكبرى',
  governorates: ['القاهرة', 'الجيزة', 'القليوبية'],
  base_fee_piasters: 4000,
  included_grams: 1000,
  extra_per_kg_piasters: 1000,
  free_over_piasters: null,
  is_fallback: false,
  active: true,
  sort: 10,
}

const FALLBACK_ZONE = {
  id: 'zone-rest',
  name_ar: 'باقي المحافظات',
  governorates: [],
  base_fee_piasters: 20000,
  included_grams: 1000,
  extra_per_kg_piasters: 0,
  free_over_piasters: null,
  is_fallback: true,
  active: true,
  sort: 999,
}

async function stubZones(page: Page, zones: unknown[]) {
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname === '/rest/v1/delivery_zones') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(zones) })
      return
    }
    if (url.pathname === '/rest/v1/app_config' || url.pathname === '/rest/v1/categories' || url.pathname === '/rest/v1/products') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
      return
    }
    await route.continue()
  })
}

async function openCheckout(page: Page, zones: unknown[]) {
  await page.addInitScript((basket) => localStorage.setItem('muslim:basket:v2', JSON.stringify(basket)), BASKET)
  await stubZones(page, zones)
  await signInAsCustomer(page)
  await page.goto('/checkout')
}

async function reachReview(page: Page, governorate = 'القاهرة') {
  await page.getByRole('button', { name: 'التالي' }).click()
  await page.getByLabel('الاسم بالكامل').fill('أحمد')
  await page.getByLabel('رقم الموبايل').fill('01001234567')
  await page.getByLabel('المحافظة').selectOption(governorate)
  await page.getByLabel('المدينة أو المنطقة').fill('مدينة نصر')
  await page.getByLabel('اسم الشارع').fill('شارع 45')
  await page.getByLabel('رقم المبنى والشقة').fill('مبنى 5، شقة 2')
  await page.getByRole('button', { name: 'التالي' }).click()
}

test('the review step prices delivery from the zone, including the weight surcharge', async ({ page }) => {
  await openCheckout(page, [CAIRO_ZONE, FALLBACK_ZONE])
  await reachReview(page)

  // 2 x 800 g = 1.6 kg. 1 kg is included, so 1 started kg is billed: 40 + 10 = 50 EGP.
  await expect(page.getByText(/القاهرة الكبرى/)).toBeVisible()
  await expect(page.getByText(/1\.60 كجم/)).toBeVisible()
  await expect(page.getByText('50 ج.م').first()).toBeVisible()
  // 1300 products + 50 delivery.
  await expect(page.getByText('1350 ج.م').first()).toBeVisible()
})

test('a governorate with no zone and no fallback says the fee will be confirmed', async ({ page }) => {
  await openCheckout(page, [CAIRO_ZONE])
  await reachReview(page, 'مطروح')

  await expect(page.getByText('سيتم التواصل معك بشأن مصاريف الشحن')).toBeVisible()
  // The total must not quietly include a delivery fee it could not price.
  await expect(page.getByText('1300 ج.م').first()).toBeVisible()
})

test('the fallback zone prices a governorate no named zone covers', async ({ page }) => {
  await openCheckout(page, [CAIRO_ZONE, FALLBACK_ZONE])
  await reachReview(page, 'مطروح')

  await expect(page.getByText(/باقي المحافظات/)).toBeVisible()
  await expect(page.getByText('200 ج.م').first()).toBeVisible()
})

test('a zone priced at zero shows a free delivery, not a missing one', async ({ page }) => {
  await openCheckout(page, [{ ...CAIRO_ZONE, base_fee_piasters: 0, extra_per_kg_piasters: 0 }])
  await reachReview(page)

  await expect(page.getByText('0 ج.م').first()).toBeVisible()
  await expect(page.getByText('يتأكد بالتواصل معك')).toHaveCount(0)
})
