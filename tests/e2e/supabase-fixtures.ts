import type { Page } from '@playwright/test'

const hoodie = {
  id: '11111111-1111-1111-1111-111111111111',
  slug: 'everyday-hoodie',
  name_ar: 'The Everyday Hoodie',
  description_ar: null,
  material: null,
  retail_price_piasters: 65000,
  colors: ['sand', 'black'],
  sizes: ['S', 'M', 'L', 'XL'],
  sort: 10,
  category: { slug: 'hoodies', name_ar: 'هوديز' },
  product_variants: ['sand', 'black'].flatMap((color) =>
    ['S', 'M', 'L', 'XL'].map((size) => ({ size, color, stock: 10, stock_status: 'available' })),
  ),
}

export async function stubSupabaseCatalog(
  page: Page,
  product = hoodie,
): Promise<void> {
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname === '/rest/v1/app_config') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
      return
    }
    if (url.pathname === '/rest/v1/categories') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{ slug: 'hoodies', name_ar: 'هوديز', sort: 1 }]),
      })
      return
    }
    // Offres and the colour list are read by the catalog too; keep the stub hermetic so a
    // test never depends on what the live project happens to hold today.
    if (url.pathname === '/rest/v1/product_offers') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
      return
    }
    if (url.pathname === '/rest/v1/product_colors') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { key: 'sand', name_ar: 'رملي', hex: '#D8C9B0', sort: 1 },
          { key: 'black', name_ar: 'أسود', hex: '#1A1A1A', sort: 2 },
        ]),
      })
      return
    }
    if (url.pathname === '/rest/v1/products') {
      const slug = url.searchParams.get('slug')?.replace(/^eq\./, '')
      const products = slug && slug !== product.slug ? [] : [product]
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(products) })
      return
    }
    await route.continue()
  })
}
