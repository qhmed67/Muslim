import { test, expect } from '@playwright/test'
import { stubSupabaseCatalog } from './supabase-fixtures'

test('customer selects size and color, adds quantity one, basket persists and caps at stock', async ({ page }) => {
  await stubSupabaseCatalog(page)
  await page.goto('/product/everyday-hoodie')
  await expect(page.getByRole('heading', { name: 'The Everyday Hoodie' })).toBeVisible()
  await page.getByRole('button', { name: 'M', exact: true }).click()
  await page.getByRole('button', { name: 'أسود' }).click()
  const qty = page.locator('#qty')
  await expect(qty).toHaveValue('1')
  await page.getByRole('button', { name: 'أضف إلى السلة' }).click()
  await page.goto('/basket')
  await expect(page.getByText('مقاس: M · اللون: أسود')).toBeVisible()
  const basketQty = page.getByLabel('كمية The Everyday Hoodie M')
  await expect(basketQty).toHaveValue('1')
  await basketQty.fill('12')
  await expect(basketQty).toHaveValue('10')
  await page.reload()
  await expect(basketQty).toHaveValue('10')
})

test('out of stock size is disabled with sold-out label', async ({ page }) => {
  await stubSupabaseCatalog(page, {
    slug: 'everyday-hoodie', name_ar: 'The Everyday Hoodie', description_ar: null,
    material: null, retail_price_piasters: 65000, colors: ['sand'], sizes: ['S', 'M'], sort: 1,
    category: { slug: 'hoodies', name_ar: 'هوديز' },
    product_variants: [{ size: 'S', color: 'sand', stock: 0 }, { size: 'M', color: 'sand', stock: 2 }],
  })
  await page.goto('/product/everyday-hoodie')
  const small = page.getByRole('button', { name: /S/ }).filter({ hasText: 'نفد' })
  await expect(small).toBeDisabled()
})
