import { test, expect } from '@playwright/test'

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
