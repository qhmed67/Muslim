import { useEffect, useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { Money } from '../../components/Money'
import { HoodieGlyph } from '../../components/productImages'
import { productImageAlt, productImageFor } from '../../components/productMedia'
import { useBasket } from '../basket/context'
import { useProduct } from './api'
import { colorHex, colorLabel } from './colors'

export default function ProductPage() {
  const { slug } = useParams()
  const [searchParams] = useSearchParams()
  const requestedColor = searchParams.get('color')
  const { data: product, isPending, isError, refetch } = useProduct(slug ?? '')
  const { add } = useBasket()
  const [size, setSize] = useState('')
  const [color, setColor] = useState(requestedColor ?? '')
  const [added, setAdded] = useState(false)
  const [qty, setQty] = useState(1)
  const resetKey = `${slug ?? ''}|${requestedColor ?? ''}`
  const [lastKey, setLastKey] = useState(resetKey)
  if (resetKey !== lastKey) {
    setLastKey(resetKey)
    setSize('')
    setColor(requestedColor ?? '')
    setQty(1)
    setAdded(false)
  }

  useEffect(() => {
    if (!added) return
    const id = window.setTimeout(() => setAdded(false), 2500)
    return () => window.clearTimeout(id)
  }, [added])

  const selectedColor = useMemo(() => {
    if (!product) return ''
    return product.colors.includes(color) ? color : (product.colors[0] ?? '')
  }, [product, color])
  // Uploaded product photo wins over the lookbook glyph; a dead URL falls back
  // to the glyph via onError (keyed on the src so a re-upload retries).
  const photo = useMemo(
    () => (product ? productImageFor(product, selectedColor) : null),
    [product, selectedColor],
  )
  const [brokenPhoto, setBrokenPhoto] = useState<string | null>(null)
  const variant = product?.variants.find(
    (entry) => entry.size === size && entry.color === selectedColor,
  )
  const maximum = Math.min(10, variant?.stock ?? 0)

  if (isPending)
    return (
      <div
        className="mx-auto max-w-6xl animate-pulse px-5 py-20"
        aria-busy="true"
      >
        ...
      </div>
    )
  if (isError)
    return (
      <div className="mx-auto max-w-6xl px-5 py-20">
        <p>حصلت مشكلة في تحميل المنتج.</p>
        <button onClick={() => void refetch()}>جرّب تاني</button>
      </div>
    )
  if (!product)
    return (
      <div className="mx-auto max-w-6xl px-5 py-20">
        <p>المنتج غير موجود.</p>
        <Link to="/catalog">العودة للمتجر</Link>
      </div>
    )

  return (
    <div className="bg-bone text-coal">
      <div className="mx-auto max-w-[1400px] px-4 pt-6 sm:px-6">
        <Link to="/catalog" className="text-xs underline underline-offset-4">
          العودة للمتجر
        </Link>
      </div>
      <div className="mx-auto grid max-w-[1400px] gap-8 px-4 py-8 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:py-12">
        <div className="flex aspect-[4/5] items-center justify-center overflow-hidden bg-[#E6DCCB]">
          {photo && brokenPhoto !== photo ? (
            <img
              src={photo}
              alt={productImageAlt(product)}
              onError={() => setBrokenPhoto(photo)}
              className="h-full w-full object-contain"
              loading="eager"
              decoding="async"
            />
          ) : (
            <HoodieGlyph color={selectedColor} className="h-[70%] w-auto" />
          )}
        </div>
        <div className="max-w-[560px]">
          <p className="text-xs text-kraft-700">MUSLIM · HOODIE</p>
          <h1 className="mt-3 text-4xl font-semibold">{product.name}</h1>
          <p className="mt-4 text-sm leading-7 text-coal/70">
            {product.description ?? 'اختار المقاس واللون المناسبين.'}
          </p>
          <p className="mt-6 border-t border-sand pt-5 text-2xl font-semibold">
            <Money piasters={product.pricePiasters} />
          </p>
          {product.weightGrams ? (
            <p className="mt-2 text-sm text-coal/60">الوزن: {product.weightGrams} جرام</p>
          ) : null}
          <div className="mt-7">
            <p className="text-sm font-semibold">المقاس</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {product.sizes.map((value) => {
                const stock =
                  product.variants.find(
                    (entry) =>
                      entry.size === value && entry.color === selectedColor,
                  )?.stock ?? 0
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => {
                      setSize(value)
                      setQty(1)
                    }}
                    disabled={stock <= 0}
                    aria-pressed={size === value}
                    className={`min-h-11 min-w-12 border px-3 text-sm disabled:cursor-not-allowed disabled:opacity-40 ${size === value ? 'border-coal bg-coal text-bone' : 'border-sand'}`}
                  >
                    {value}
                    {stock <= 0 && (
                      <span className="ms-1 text-[10px]">نفد</span>
                    )}
                  </button>
                )
              })}
            </div>
          </div>
          <div className="mt-6">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold">اللون</p>
              <p className="text-xs text-coal/60">
                {colorLabel(selectedColor)}
              </p>
            </div>
            <div className="mt-3 flex flex-wrap gap-3">
              {product.colors.map((value) => {
                const stock = size
                  ? (product.variants.find(
                      (entry) => entry.size === size && entry.color === value,
                    )?.stock ?? 0)
                  : product.variants
                      .filter((entry) => entry.color === value)
                      .reduce((sum, entry) => sum + entry.stock, 0)
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => {
                      setColor(value)
                      setQty(1)
                    }}
                    disabled={stock <= 0}
                    aria-label={colorLabel(value)}
                    aria-pressed={selectedColor === value}
                    className={`grid h-10 w-10 place-items-center rounded-full ring-offset-2 ring-offset-bone disabled:opacity-40 ${selectedColor === value ? 'ring-2 ring-coal' : 'ring-1 ring-black/20'}`}
                    style={{ backgroundColor: colorHex(value) }}
                  />
                )
              })}
            </div>
          </div>
          {size && maximum === 0 && (
            <p className="mt-5 text-xs text-clay">نفد هذا الاختيار</p>
          )}
          {size && maximum > 0 && (
            <div className="mt-6 flex items-center gap-3">
              <label htmlFor="qty" className="text-sm font-semibold">
                الكمية
              </label>
              <button
                type="button"
                aria-label="تقليل الكمية"
                onClick={() => setQty(Math.max(1, qty - 1))}
                className="h-11 w-11 border border-sand"
              >
                −
              </button>
              <input
                id="qty"
                type="number"
                min={1}
                max={maximum}
                value={qty}
                onChange={(event) =>
                  setQty(
                    Math.min(maximum, Math.max(1, Number(event.target.value))),
                  )
                }
                className="h-11 w-20 border border-sand bg-transparent text-center font-mono"
                dir="ltr"
              />
              <button
                type="button"
                aria-label="زيادة الكمية"
                onClick={() => setQty(Math.min(maximum, qty + 1))}
                className="h-11 w-11 border border-sand"
              >
                +
              </button>
            </div>
          )}
          <button
            type="button"
            disabled={!variant || maximum === 0}
            onClick={() => {
              add({
                slug: product.slug,
                name: product.name,
                size,
                color: selectedColor,
                stock: variant?.stock ?? 0,
                pricePiasters: product.pricePiasters,
                weightGrams: product.weightGrams,
                qty,
              })
              setAdded(true)
            }}
            className={`muslim-add-basket mt-7 min-h-12 w-full bg-coal px-5 text-sm font-semibold text-bone disabled:cursor-not-allowed disabled:opacity-40 ${added ? 'is-added text-white' : ''}`}
          >
            <span key={added ? 'added' : 'idle'} className="muslim-add-basket__label">
              {maximum === 0 && size
                ? 'نفد هذا الاختيار'
                : added
                  ? 'تمت الإضافة ✓'
                  : 'أضف إلى السلة'}
            </span>
          </button>
          <div
            role="status"
            aria-live="polite"
            className="mt-3 min-h-6 text-sm"
          >
            {added && (
              <span className="muslim-add-status">
                تمت الإضافة للسلة ·{' '}
                <Link to="/basket" className="underline">
                  عرض السلة
                </Link>
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
