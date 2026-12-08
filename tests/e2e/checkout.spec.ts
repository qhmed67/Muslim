import { test, expect } from '@playwright/test'
import { signInAsCustomer } from './session'

const BASKET = [{ slug: 'everyday-hoodie', name: 'The Everyday Hoodie', color: 'sand', size: 'M', stock: 10, qty: 1, pricePiasters: 65000 }]

/**
 * Checkout is gated on a Google sign-in, so these start from a stubbed session and
 * then walk the address form to the review step.
 */
async function reachReview(page: import('@playwright/test').Page) {
  await signInAsCustomer(page)
  await page.goto('/checkout')
  await page.getByRole('button', { name: 'التالي' }).click()
  await page.getByLabel('الاسم بالكامل').fill('أحمد')
  await page.getByLabel('رقم الموبايل').fill('+20 100 123 4567')
  await page.getByLabel('المحافظة').selectOption('القاهرة')
  await page.getByLabel('المدينة أو المنطقة').fill('مدينة نصر')
  await page.getByLabel('اسم الشارع').fill('شارع 45')
  await page.getByLabel('رقم المبنى والشقة').fill('مبنى 5، شقة 2')
  await page.getByRole('button', { name: 'التالي' }).click()
}

test('checkout success reports the order, the address and the amount due', async ({ page }) => {
  await page.addInitScript((basket) => localStorage.setItem('muslim:basket:v2', JSON.stringify(basket)), BASKET)
  await page.route('**/*', async (route) => {
    if (!new URL(route.request().url()).pathname.endsWith('/functions/v1/create-order')) {
      await route.continue()
      return
    }
    const body = route.request().postDataJSON() as {
      customer: { phone: string }
      items: { slug: string; size: string; color: string; qty: number; pricePiasters?: number }[]
    }
    expect(body.customer.phone).toBe('01001234567')
    expect(body.items[0]).toEqual({ slug: 'everyday-hoodie', size: 'M', color: 'sand', qty: 1 })
    expect(body.items[0].pricePiasters).toBeUndefined()
    await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({
      ok: true, created: true, code: 'MS-ABC234', token: 'private-token', status: 'submitted',
      subtotalPiasters: 65000, deliveryFeePiasters: 0, deliveryFeeConfigured: false, totalPiasters: 65000,
      items: [{ name: 'The Everyday Hoodie', size: 'M', color: 'sand', qty: 1, unitPricePiasters: 65000, lineTotalPiasters: 65000 }],
    }) })
  })
  await reachReview(page)
  await expect(page.getByText('سيتم التواصل معك بشأن مصاريف الشحن')).toBeVisible()
  // The shop is in `deposit` mode (src/features/checkout/payment.ts), so the submit
  // button reads "أكد الطلب"; the COD wording only appears when the mode is `cod`.
  await page.getByRole('button', { name: 'أكد الطلب' }).click()
  await expect(page.getByRole('heading', { name: 'تم استلام طلبك' })).toBeVisible()
  await expect(page.getByText('MS-ABC234').first()).toBeVisible()
  // The ticket totals the price plus shipping, and the item line is the ticket's own
  // compact form, not the cart's wording.
  await expect(page.getByText('السعر', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('قيمة الشحن').first()).toBeVisible()
  await expect(page.getByText('الإجمالي', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('The Everyday Hoodie').first()).toBeVisible()
  await expect(page.getByText(/القاهرة، مدينة نصر، شارع 45/)).toBeVisible()
  await expect(page.getByText('650 ج.م').first()).toBeVisible()
})

test('stock rejection tells customer current availability without discarding basket', async ({ page }) => {
  await page.addInitScript((basket) => localStorage.setItem('muslim:basket:v2', JSON.stringify(basket)), BASKET)
  await page.route('**/*', async (route) => {
    if (!new URL(route.request().url()).pathname.endsWith('/functions/v1/create-order')) {
      await route.continue()
      return
    }
    await route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: 'insufficient_stock', message: 'المتاح من The Everyday Hoodie مقاس M لون sand: 0' }) })
  })
  await reachReview(page)
  await page.getByRole('button', { name: 'أكد الطلب' }).click()
  await expect(page.getByRole('alert')).toContainText('المتاح من The Everyday Hoodie مقاس M لون sand: 0')
  await expect(page.getByText('The Everyday Hoodie').first()).toBeVisible()
})
