import { test, expect } from '@playwright/test'
import { stubSupabaseCatalog } from './supabase-fixtures'

test('MUSLIM home renders the campaign and responsive navigation', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Modest Comfort')
  await expect(page.getByRole('banner').getByRole('link', { name: 'MUSLIM — الرئيسية' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Shop Hoodies' })).toHaveAttribute('href', '/catalog')

  const menu = page.getByRole('button', { name: 'فتح القائمة' })
  if (await menu.isVisible()) {
    await menu.click()
    await expect(page.getByRole('navigation', { name: 'التنقل للأجهزة الصغيرة' })).toBeVisible()
    await page.getByRole('link', { name: 'تسوّق', exact: true }).last().click()
    await expect(page).toHaveURL('/catalog')
  } else {
    await expect(page.getByRole('navigation', { name: 'التنقل الرئيسي' })).toBeVisible()
  }

  await page.goto('/')
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }))
  expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport)
  await page.screenshot({ path: 'tests/e2e/smoke-home.png', fullPage: true })
})

test('catalog, product, basket and checkout have no horizontal overflow', async ({ page }) => {
  await stubSupabaseCatalog(page)
  await page.addInitScript(() => localStorage.setItem('muslim:basket:v2', JSON.stringify([{
    slug: 'everyday-hoodie', name: 'The Everyday Hoodie', color: 'sand', size: 'M',
    stock: 10, qty: 1, pricePiasters: 65000,
  }])))

  for (const path of ['/catalog', '/product/everyday-hoodie', '/basket', '/checkout']) {
    await page.goto(path)
    await expect(page.locator('main')).toBeVisible()
    const dimensions = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      document: document.documentElement.scrollWidth,
      body: document.body.scrollWidth,
    }))
    expect(dimensions.document, `${path} document overflow`).toBeLessThanOrEqual(dimensions.viewport)
    expect(dimensions.body, `${path} body overflow`).toBeLessThanOrEqual(dimensions.viewport)
  }
})
