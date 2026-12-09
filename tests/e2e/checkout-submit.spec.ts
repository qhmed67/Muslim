import { test, expect } from '@playwright/test'
import { signInAsCustomer } from './session'

const BASKET = [
  {
    slug: 'everyday-hoodie',
    name: 'The Everyday Hoodie',
    color: 'sand',
    size: 'M',
    stock: 10,
    qty: 1,
    pricePiasters: 65000,
  },
]

const ORDER = {
  ok: true,
  created: true,
  code: 'MS-ABC234',
  token: 'test-token',
  status: 'submitted',
  subtotalPiasters: 65000,
  deliveryFeePiasters: 0,
  deliveryFeeConfigured: false,
  totalPiasters: 65000,
  items: [
    {
      name: 'The Everyday Hoodie',
      size: 'M',
      color: 'sand',
      qty: 1,
      unitPricePiasters: 65000,
      lineTotalPiasters: 65000,
    },
  ],
}

async function reachReview(page: import('@playwright/test').Page) {
  await signInAsCustomer(page)
  await page.goto('/checkout')
  await page.getByRole('button', { name: 'التالي' }).click()
  await page.getByLabel('الاسم بالكامل').fill('أحمد')
  await page.getByLabel('رقم الموبايل').fill('01001234567')
  await page.getByLabel('المحافظة').selectOption('القاهرة')
  await page.getByLabel('المدينة أو المنطقة').fill('مدينة نصر')
  await page.getByLabel('اسم الشارع').fill('شارع 45')
  await page.getByLabel('رقم المبنى والشقة').fill('مبنى 5، شقة 2')
  await page.getByRole('button', { name: 'التالي' }).click()
}

test('checkout retry preserves idempotency key after a server error', async ({ page }) => {
  await page.addInitScript((basket) => {
    localStorage.setItem('muslim:basket:v2', JSON.stringify(basket))
  }, BASKET)

  const keys: string[] = []
  let calls = 0
  await page.route('**/*', async (route) => {
    if (!new URL(route.request().url()).pathname.endsWith('/functions/v1/create-order')) {
      await route.continue()
      return
    }
    keys.push((route.request().postDataJSON() as { idempotency_key: string }).idempotency_key)
    calls += 1
    if (calls === 1) {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'server_error' }),
      })
      return
    }
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify(ORDER),
    })
  })

  await reachReview(page)
  await page.getByRole('button', { name: 'أكد الطلب' }).click()
  await expect(page.getByRole('alert')).toContainText('حصلت مشكلة')

  await page.getByRole('button', { name: 'أكد الطلب' }).click()
  await expect(page.getByRole('heading', { name: 'تم استلام طلبك' })).toBeVisible()
  await expect(page.getByText('MS-ABC234').first()).toBeVisible()

  expect(calls).toBe(2)
  expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/)
  expect(keys[1]).toBe(keys[0])
})

test('checkout explains a dropped connection and keeps the idempotency key', async ({ page }) => {
  await page.addInitScript((basket) => {
    localStorage.setItem('muslim:basket:v2', JSON.stringify(basket))
  }, BASKET)

  const keys: string[] = []
  let calls = 0
  await page.route('**/*', async (route) => {
    if (!new URL(route.request().url()).pathname.endsWith('/functions/v1/create-order')) {
      await route.continue()
      return
    }
    keys.push((route.request().postDataJSON() as { idempotency_key: string }).idempotency_key)
    calls += 1
    if (calls === 1) {
      // The request may have reached the function; the response never arrived.
      await route.abort('failed')
      return
    }
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify(ORDER),
    })
  })

  await reachReview(page)
  await page.getByRole('button', { name: 'أكد الطلب' }).click()
  await expect(page.getByRole('alert')).toContainText('الاتصال اتقطع')

  await page.getByRole('button', { name: 'أكد الطلب' }).click()
  await expect(page.getByRole('heading', { name: 'تم استلام طلبك' })).toBeVisible()

  expect(calls).toBe(2)
  expect(keys[1]).toBe(keys[0])
})
