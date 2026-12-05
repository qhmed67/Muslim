import { test, expect } from '@playwright/test'
import { stubSupabaseCatalog } from './supabase-fixtures'

test('MUSLIM home renders the campaign and responsive navigation', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Modest Comfort')
  await expect(page.locator('.muslim-hero-caption')).toHaveText('MUSLIM · REFINED WARDROBE')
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

test('hero content aligns in the left image whitespace on desktop and tablet', async ({ page }) => {
  for (const width of [1280, 900]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    const content = await page.locator('.muslim-hero-content').boundingBox()
    const heading = await page.getByRole('heading', { name: /Modest Comfort/ }).boundingBox()
    expect(content).not.toBeNull()
    expect(heading).not.toBeNull()
    expect(content!.x).toBeLessThan(width * 0.25)
    expect(heading!.x).toBeCloseTo(content!.x, 0)
  }
})

test('brand logo stays left and shares the header row across breakpoints', async ({ page }) => {
  for (const width of [1280, 900, 390]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    const logo = await page.locator('.muslim-brand-lockup').boundingBox()
    const actions = await page.locator('.muslim-header-actions').boundingBox()
    expect(logo).not.toBeNull()
    expect(actions).not.toBeNull()
    expect(logo!.x + logo!.width).toBeLessThan(width / 2)
    expect(logo!.y + logo!.height / 2).toBeCloseTo(actions!.y + actions!.height / 2, 0)

    if (width > 1023) {
      const navigation = await page.locator('.muslim-nav').boundingBox()
      expect(navigation).not.toBeNull()
      expect(logo!.y + logo!.height / 2).toBeCloseTo(navigation!.y + navigation!.height / 2, 0)
    }
  }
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
