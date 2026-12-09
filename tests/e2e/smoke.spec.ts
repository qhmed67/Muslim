import { test, expect } from '@playwright/test'
import { stubSupabaseCatalog } from './supabase-fixtures'

const PALETTE = [
  ['off-white', 'black', 'olive'],
  ['off-white', 'rust', 'olive'],
  ['off-white', 'rust', 'black'],
]

const ARRIVALS = ['sand', 'rust', 'black'].map((color, index) => ({
  slug: `hoodie-${color}`,
  name_ar: ['Cream Fleece Hoodie', 'Burgundy Fleece Hoodie', 'Charcoal Fleece Hoodie'][index],
  description_ar: null,
  material: 'هودي',
  retail_price_piasters: 65000 + index * 1500,
  colors: PALETTE[index],
  sizes: ['S', 'M', 'L', 'XL'],
  sort: index,
  category: { slug: 'hoodies', name_ar: 'هوديز' },
  product_variants: [{ size: 'M', color: 'black', stock: 5 }],
}))

async function stubArrivals(page: import('@playwright/test').Page) {
  // The catalog also asks for live offers; answer here so the page never waits on the
  // network during a test.
  await page.route('**/rest/v1/product_offers**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
  )
  await page.route('**/rest/v1/products**', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(ARRIVALS),
  }))
}

test('MUSLIM home renders the campaign and responsive navigation', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Modest Comfort for Everyday Life.')
  await expect(page.getByRole('banner').getByRole('link', { name: 'MUSLIM — الرئيسية' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Shop Clothing' })).toHaveAttribute('href', '/catalog')
  await expect(page.getByRole('heading', { name: 'Shop New Arrivals' })).toBeVisible()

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
  await page.screenshot({ path: `tests/e2e/smoke-home-${test.info().project.name}.png`, fullPage: true })
})

test('hero copy sits in the left image whitespace on desktop and tablet', async ({ page }) => {
  for (const width of [1280, 900]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    const content = await page.locator('.muslim-hero-content').boundingBox()
    const heading = await page.getByRole('heading', { level: 1 }).boundingBox()
    expect(content).not.toBeNull()
    expect(heading).not.toBeNull()
    expect(content!.x).toBeLessThan(width * 0.25)
    expect(heading!.x).toBeCloseTo(content!.x, 0)
    expect(content!.x + content!.width).toBeLessThan(width * 0.55)
    // The photo is the hero's backdrop, not a strip above the copy.
    expect(content!.y).toBeLessThan(900 * 0.5)
  }
})

test('hero wash fades from the left on wide screens and from the bottom on phones', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  const photo = await page.locator('.muslim-hero-picture img').boundingBox()
  expect(photo!.width).toBeCloseTo(1440, 0)
  // Wide screens fade the photo behind the copy, from the left.
  const wideWash = await page.locator('.muslim-hero-wash').evaluate((el) => ({
    backgroundImage: getComputedStyle(el).backgroundImage,
    width: el.getBoundingClientRect().width,
  }))
  expect(wideWash.backgroundImage).toContain('linear-gradient(90deg')
  expect(wideWash.width).toBeCloseTo(photo!.width, 0)

  await page.setViewportSize({ width: 390, height: 844 })
  await page.reload()
  const wash = await page.locator('.muslim-hero-wash').evaluate((el) => {
    const rect = el.getBoundingClientRect()
    const picture = el.parentElement!.getBoundingClientRect()
    return {
      backgroundImage: getComputedStyle(el).backgroundImage,
      anchoredToBottom: Math.abs(rect.bottom - picture.bottom) < 2,
      insidePhoto: rect.top >= picture.top - 1,
      coversBottomQuarter: rect.height > picture.height * 0.4,
    }
  })
  // "to top" is the upward direction: opaque cream at the photo's bottom edge.
  expect(wash.backgroundImage).toContain('linear-gradient(to top')
  expect(wash.anchoredToBottom).toBe(true)
  expect(wash.insidePhoto).toBe(true)
  expect(wash.coversBottomQuarter).toBe(true)
})

test('the home header leaves no seam where the hero begins', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.mouse.wheel(0, 320)
  await page.waitForTimeout(400)
  const header = await page.locator('.muslim-header').evaluate((el) => ({
    boxShadow: getComputedStyle(el).boxShadow,
    borderBottomWidth: getComputedStyle(el).borderBottomWidth,
  }))
  expect(header.boxShadow).toBe('none')
  expect(parseFloat(header.borderBottomWidth)).toBe(0)
  const lockup = await page.locator('.muslim-brand-lockup').boundingBox()
  expect(lockup!.height).toBeLessThanOrEqual(40)
})

test('header keeps the logo left, the links centred and the actions right', async ({ page }) => {
  for (const width of [1440, 1024]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    const logo = await page.locator('.muslim-brand-link').boundingBox()
    const nav = await page.locator('.muslim-nav').boundingBox()
    const actions = await page.locator('.muslim-header-actions').boundingBox()
    expect(logo!.x + logo!.width).toBeLessThan(width * 0.25)
    expect(nav!.x + nav!.width / 2).toBeCloseTo(width / 2, -1)
    // The actions sit at the inline end. Assert the cluster's right edge, not its
    // left: the account button made it three icons wide, so the left edge alone no
    // longer proves alignment.
    expect(actions!.x + actions!.width).toBeGreaterThan(width * 0.95)
    expect(logo!.y + logo!.height / 2).toBeCloseTo(actions!.y + actions!.height / 2, 0)
  }
})

test('mobile hero keeps the photo free of copy and the CTA full width', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await stubArrivals(page)
  await page.goto('/')
  const photo = await page.locator('.muslim-hero-picture').boundingBox()
  const heading = await page.getByRole('heading', { level: 1 }).boundingBox()
  const cta = await page.getByRole('link', { name: 'Shop Clothing' }).boundingBox()
  expect(photo).not.toBeNull()
  expect(heading).not.toBeNull()
  expect(cta).not.toBeNull()
  expect(photo!.width).toBeCloseTo(390, 0)
  expect(photo!.height).toBeCloseTo(390 * 3 / 4, 0)
  // Headline starts below the photo: nothing is laid over the image.
  expect(heading!.y).toBeGreaterThanOrEqual(photo!.y + photo!.height)
  expect(cta!.width).toBeGreaterThan(390 * 0.85)
})

test('brand logo shares the header row at every breakpoint', async ({ page }) => {
  for (const width of [1280, 900, 390]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    const logo = await page.locator('.muslim-brand-lockup').boundingBox()
    const actions = await page.locator('.muslim-header-actions').boundingBox()
    expect(logo).not.toBeNull()
    expect(actions).not.toBeNull()
    expect(logo!.x).toBeLessThan(width * 0.25)
    expect(logo!.y + logo!.height / 2).toBeCloseTo(actions!.y + actions!.height / 2, 0)

    if (width > 1023) {
      const navigation = await page.locator('.muslim-nav').boundingBox()
      expect(navigation).not.toBeNull()
      expect(logo!.y + logo!.height / 2).toBeCloseTo(navigation!.y + navigation!.height / 2, 0)
    }
  }
})

test('home new arrivals show the hanger photos', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await stubArrivals(page)
  await page.goto('/')
  const photos = page.locator('.muslim-home-grid .muslim-home-card-media img')
  await expect(photos).toHaveCount(3)
  // The card stacks the hanger shot above the name and price, as in the mockup.
  for (const card of await page.locator('.muslim-home-card').all()) {
    const media = await card.locator('.muslim-home-card-media').boundingBox()
    const name = await card.locator('h3').boundingBox()
    expect(name!.y).toBeGreaterThanOrEqual(media!.y + media!.height)
  }
  for (const photo of await photos.all()) {
    await expect(photo).toHaveAttribute('src', /^\/products\/hoodie-/)
    await expect(photo).toBeVisible()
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