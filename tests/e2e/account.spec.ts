import { test, expect, type Page } from '@playwright/test'
import { AVATAR, CUSTOMER, signInAsCustomer } from './session'

/**
 * The account surfaces, with a stubbed Supabase session.
 *
 * `signInAsCustomer` handles the cookie-based session; everything downstream —
 * `useCustomerSession`, the header menu, the account page, the order query — runs for
 * real against stubbed REST responses.
 */

const ORDER = {
  id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
  code: 'MS-K3F9QA',
  status: 'in_production',
  customer_name: CUSTOMER.fullName,
  phone: '01001234567',
  governorate: 'القاهرة',
  city_area: 'مدينة نصر',
  address: 'شارع 45',
  building_apartment: 'مبنى 5، شقة 2',
  landmark: null,
  notes: null,
  subtotal_piasters: 130000,
  deposit_piasters: 0,
  delivery_fee_piasters: 5000,
  delivery_fee_configured: true,
  delivery_weight_grams: 1600,
  delivery_weight_incomplete: false,
  total_piasters: 135000,
  payment_mode: 'cod',
  expires_at: null,
  created_at: '2026-12-05T09:30:00Z',
  updated_at: '2026-12-06T11:00:00Z',
  order_items: [
    {
      id: 'item-1',
      product_name: 'The Everyday Hoodie',
      variant: { size: 'M', color: 'sand', weight_grams: '800' },
      qty: 2,
      unit_price_piasters: 65000,
      line_total_piasters: 130000,
    },
  ],
}

async function stubOrders(page: Page, orders: unknown[]) {
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname === '/rest/v1/orders') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(orders) })
      return
    }
    if (
      url.pathname === '/rest/v1/app_config' ||
      url.pathname === '/rest/v1/categories' ||
      url.pathname === '/rest/v1/products'
    ) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
      return
    }
    await route.continue()
  })
}

async function signIn(page: Page, orders: unknown[] = [ORDER], avatar?: string | null) {
  await stubOrders(page, orders)
  await signInAsCustomer(page, avatar === undefined ? {} : { avatar })
}

test('the header shows the signed-in account with the Google photo', async ({ page }) => {
  await signIn(page)
  await page.goto('/')
  await expect(page.getByRole('button', { name: /حسابي/ })).toBeVisible()
  // The avatar is the Google photo, so the initials fallback must not be showing.
  await expect(page.locator('.muslim-account-avatar img')).toHaveAttribute('src', AVATAR)
  await expect(page.locator('.muslim-account-initials')).toHaveCount(0)
})

test('an account without a photo falls back to initials', async ({ page }) => {
  await signIn(page, [ORDER], null)
  await page.goto('/')
  await expect(page.locator('.muslim-account-avatar img')).toHaveCount(0)
  await expect(page.locator('.muslim-account-initials')).toHaveText('أا')
})

test('the account menu opens with the name, the orders link and sign out', async ({ page }) => {
  await signIn(page)
  await page.goto('/')
  await page.getByRole('button', { name: /حسابي/ }).click()
  const menu = page.getByRole('menu')
  await expect(menu).toBeVisible()
  await expect(menu.getByText(CUSTOMER.fullName)).toBeVisible()
  await expect(menu.getByText(CUSTOMER.email)).toBeVisible()
  await expect(menu.getByRole('menuitem', { name: 'طلباتي' })).toBeVisible()
  await expect(menu.getByRole('menuitem', { name: 'بياناتي' })).toBeVisible()
  await expect(menu.getByRole('menuitem', { name: 'تسجيل الخروج' })).toBeVisible()
})

test('the account page lists the order with its status, fee and weight', async ({ page }) => {
  await signIn(page)
  await page.goto('/account')
  await expect(page.getByText('MS-K3F9QA')).toBeVisible()
  await expect(page.getByText('The Everyday Hoodie').first()).toBeVisible()
  await expect(page.getByText('جاري التجهيز').first()).toBeVisible()
  // 1300 + 50 = 1350 EGP. `formatMoney` writes Western digits with no thousands
  // separator, so the assertion matches that exactly rather than a grouped number.
  await expect(page.getByText('1350 ج.م').first()).toBeVisible()
  await expect(page.getByText('50 ج.م').first()).toBeVisible()
  await expect(page.getByText(/1\.60 كجم/).first()).toBeVisible()
})

test('the order timeline marks the current step and leaves later steps undone', async ({ page }) => {
  await signIn(page)
  await page.goto('/account')
  const timeline = page.getByRole('list', { name: 'مراحل الطلب' })
  await expect(timeline).toBeVisible()
  // in_production is the third of five steps: two behind it, one current, two ahead.
  // `aria-current` sits on the step's numbered marker, so the label is read from the
  // list item that holds it.
  const current = timeline.locator('li').filter({ has: page.locator('[aria-current="step"]') })
  await expect(current).toHaveCount(1)
  await expect(current).toContainText('جاري التجهيز')
  await expect(timeline.getByText('✓')).toHaveCount(2)
})

test('a cancelled order shows the terminal note instead of a timeline', async ({ page }) => {
  await signIn(page, [{ ...ORDER, status: 'cancelled' }])
  await page.goto('/account')
  await expect(page.getByText('MS-K3F9QA')).toBeVisible()
  await expect(page.getByRole('list', { name: 'مراحل الطلب' })).toHaveCount(0)
  await expect(page.getByText('ملغي').first()).toBeVisible()
})

test('an unpriced delivery says it will be confirmed, not zero', async ({ page }) => {
  await signIn(page, [
    { ...ORDER, delivery_fee_configured: false, delivery_fee_piasters: 0, total_piasters: 130000 },
  ])
  await page.goto('/account')
  await expect(page.getByText('يتأكد بالتواصل')).toBeVisible()
})

test('an account with no orders says so instead of showing an empty list', async ({ page }) => {
  await signIn(page, [])
  await page.goto('/account')
  await expect(page.getByText('لسه مفيش طلبات على الحساب ده.')).toBeVisible()
})

test('the profile tab shows the signed-in identity', async ({ page }) => {
  await signIn(page)
  await page.goto('/account/profile')
  await expect(page.getByRole('heading', { name: 'بياناتي', level: 1 })).toBeVisible()
  await expect(page.getByText(CUSTOMER.fullName).first()).toBeVisible()
  await expect(page.getByText(CUSTOMER.email).first()).toBeVisible()
})

test('signing out returns the header to the sign-in state', async ({ page }) => {
  await signIn(page)
  await page.goto('/')
  await page.getByRole('button', { name: /حسابي/ }).click()
  await page.route('**/auth/v1/logout*', (route) => route.fulfill({ status: 204, body: '' }))
  await page.getByRole('menuitem', { name: 'تسجيل الخروج' }).click()
  await expect(page.getByRole('link', { name: 'حسابي' })).toBeVisible()
})
