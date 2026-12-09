import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { Money } from '../../components/Money'
import { PhotoGallery } from '../../components/PhotoGallery'
import { useBasket } from '../basket/context'
import { colorHex, colorLabel } from '../catalog/colors'
import { useBundles, type BundleProduct } from './bundles'
import { ScribbledPrice } from './OfferCards'
import { productPhotos } from './liveOffers'

type Selection = { size: string; color: string }

function variantStatus(variant: { stock: number; stock_status?: string | null }): string {
  if (variant.stock_status === 'available' || variant.stock_status === 'limited' || variant.stock_status === 'out') {
    return variant.stock_status
  }
  if (variant.stock <= 0) return 'out'
  return variant.stock <= 3 ? 'limited' : 'available'
}

function firstColor(product: BundleProduct): string {
  return (
    product.colors.find((color) =>
      product.variants.some((variant) => variant.color === color && variantStatus(variant) !== 'out'),
    ) ??
    product.colors[0] ??
    product.variants[0]?.color ??
    ''
  )
}

/** One multi-product offer: every member photo in one gallery, then the pieces. */
export default function OfferDetailPage() {
  const { id } = useParams()
  const bundles = useBundles()
  const { add } = useBasket()
  const [selections, setSelections] = useState<Record<string, Selection>>({})
  const [added, setAdded] = useState(false)
  const bundle = bundles.data?.find((item) => item.id === id)

  if (bundles.isPending) {
    return <div className="mx-auto max-w-[1200px] px-4 py-20 text-sm text-coal/50">بيحمّل…</div>
  }
  if (!bundle) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 py-20">
        <p>العرض مش موجود أو انتهى.</p>
        <Link to="/offers" className="mt-4 inline-block text-sm underline">كل العروض</Link>
      </div>
    )
  }

  const images = bundle.products.flatMap((product) =>
    productPhotos(product.images, product.slug, product.colors ?? []),
  )
  const regular = bundle.products.reduce(
    (sum, product) => sum + (product.retail_price_piasters ?? 0),
    0,
  )

  const selectionOf = (product: BundleProduct): Selection =>
    selections[product.id] ?? { size: '', color: firstColor(product) }

  const sizesOf = (product: BundleProduct): string[] =>
    product.sizes.length > 0
      ? product.sizes
      : [...new Set(product.variants.map((variant) => variant.size))]

  const variantOf = (product: BundleProduct, size: string, color: string) =>
    product.variants.find((variant) => variant.size === size && variant.color === color)

  const ready = bundle.products.every((product) => selectionOf(product).size !== '')

  function choose(product: BundleProduct, patch: Partial<Selection>) {
    setAdded(false)
    setSelections((current) => ({ ...current, [product.id]: { ...selectionOf(product), ...patch } }))
  }

  function addBundle() {
    if (!ready) return
    for (const product of bundle!.products) {
      const selection = selectionOf(product)
      const variant =
        variantOf(product, selection.size, selection.color) ??
        product.variants.find((entry) => entry.size === selection.size && variantStatus(entry) !== 'out')
      add({
        slug: product.slug,
        name: product.name_ar,
        size: selection.size,
        color: variant?.color ?? selection.color,
        stock: variant?.stock ?? 0,
        pricePiasters: product.retail_price_piasters ?? 0,
        weightGrams: product.weight_grams ?? undefined,
        qty: 1,
      })
    }
    setAdded(true)
  }

  return (
    <div className="bg-bone text-coal">
      <div className="mx-auto max-w-[1400px] px-4 pt-6 sm:px-6">
        <Link to="/offers" className="text-xs underline underline-offset-4">كل العروض</Link>
      </div>
      <div className="mx-auto grid max-w-[1400px] gap-8 px-4 py-8 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:py-12">
        <PhotoGallery images={images} alt={bundle.title_ar || 'عرض'} />
        <div className="max-w-[560px]">
          <p className="text-xs text-kraft-700">MUSLIM · عرض</p>
          <h1 className="mt-3 text-4xl font-semibold">{bundle.title_ar || 'عرض'}</h1>
          <div className="mt-6 flex flex-wrap items-baseline gap-x-3 gap-y-1 border-t border-sand pt-5">
            <p className="text-2xl font-semibold"><Money piasters={bundle.price_piasters} /></p>
            {regular > bundle.price_piasters && (
              <p className="text-sm"><ScribbledPrice piasters={regular} /></p>
            )}
          </div>
          {bundle.ends_at && (
            <p className="mt-3 text-sm text-coal/60">
              العرض لحد {new Intl.DateTimeFormat('ar-EG', { dateStyle: 'medium', numberingSystem: 'latn' }).format(new Date(bundle.ends_at))}
            </p>
          )}

          <h2 className="mt-8 text-sm font-semibold">القطع في العرض</h2>
          <ul className="mt-3 divide-y divide-sand border border-sand bg-white">
            {bundle.products.map((product) => {
              const selection = selectionOf(product)
              return (
                <li key={product.id} className="p-3 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <Link to={`/product/${product.slug}`} className="min-w-0 flex-1 truncate underline-offset-4 hover:underline">
                      {product.name_ar}
                    </Link>
                    {product.retail_price_piasters !== null && (
                      <span className="shrink-0 text-coal/60"><Money piasters={product.retail_price_piasters} /></span>
                    )}
                  </div>

                  {product.colors.length > 1 && (
                    <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label={`لون ${product.name_ar}`}>
                      {product.colors.map((color) => (
                        <button
                          key={color}
                          type="button"
                          onClick={() => choose(product, { color })}
                          aria-label={colorLabel(color)}
                          aria-pressed={selection.color === color}
                          title={colorLabel(color)}
                          className={`grid h-8 w-8 place-items-center rounded-full ring-offset-2 ring-offset-white ${
                            selection.color === color ? 'ring-2 ring-coal' : 'ring-1 ring-black/15'
                          }`}
                          style={{ backgroundColor: colorHex(color) }}
                        />
                      ))}
                    </div>
                  )}

                  <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label={`مقاس ${product.name_ar}`}>
                    {sizesOf(product).map((size) => {
                      const variant = variantOf(product, size, selection.color)
                      const soldOut = !variant || variantStatus(variant) === 'out'
                      return (
                        <button
                          key={size}
                          type="button"
                          disabled={soldOut}
                          aria-pressed={selection.size === size}
                          onClick={() => choose(product, { size })}
                          className={`min-h-9 min-w-10 border px-2 text-xs disabled:cursor-not-allowed disabled:opacity-35 ${
                            selection.size === size ? 'border-coal bg-coal text-bone' : 'border-sand'
                          }`}
                        >
                          {size}
                        </button>
                      )
                    })}
                  </div>
                </li>
              )
            })}
          </ul>

          <button
            type="button"
            onClick={addBundle}
            disabled={!ready}
            className="muslim-add-basket mt-4 min-h-12 w-full bg-coal px-5 text-sm font-semibold text-bone disabled:cursor-not-allowed disabled:opacity-40"
          >
            {added ? 'تمت إضافة الطقم ✓' : 'أضف الطقم إلى السلة'}
          </button>
          {!ready && (
            <p className="mt-2 text-xs text-coal/50">اختار مقاس كل قطعة الأول.</p>
          )}
          {added && (
            <p role="status" className="mt-2 text-sm">
              اتضافت كل القطع للسلة.{' '}
              <Link to="/basket" className="underline">عرض السلة</Link>
            </p>
          )}
          <p className="mt-3 text-xs leading-6 text-coal/55">
            الطقم بيتحسب بسعر واحد لما القطع كلها تكون في السلة. تقدر تعدّل المقاس أو اللون من صفحة كل قطعة.
          </p>
        </div>
      </div>
    </div>
  )
}
