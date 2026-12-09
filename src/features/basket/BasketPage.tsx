import { Link } from 'react-router'
import { Money } from '../../components/Money'
import { colorLabel } from '../catalog/colors'
import { useBasketPhotos } from '../../components/useBasketPhotos'
import { useBasket } from './context'
import { basketKey, itemSubtotal } from './types'
import { bundleSavings, savingsTotal, useBundles } from '../offers/bundles'
import { applySingleOffers, useSingleOffers } from '../offers/singleOffers'

export default function BasketPage() {
  const { items, subtotalPiasters, setQty, remove } = useBasket()
  const basketPhoto = useBasketPhotos()
  const bundles = useBundles()
  const singleOffers = useSingleOffers()
  const appliedSingle = applySingleOffers(items, singleOffers.data ?? [])
  const singleSavingsPiasters = appliedSingle.savings
  const savingsPiasters = savingsTotal(bundleSavings(appliedSingle.items, bundles.data ?? []))
  if (items.length === 0)
    return (
      <section className="mx-auto max-w-[1200px] px-4 py-16">
        <h1 className="text-3xl font-semibold">السلة</h1>
        <p className="mt-5 text-sm text-coal/60">
          السلة فاضية. اختار قطعة وابدأ طلبك.
        </p>
        <Link
          to="/catalog"
          className="mt-6 inline-flex min-h-12 items-center bg-coal px-7 text-sm text-bone"
        >
          تسوّق الملابس
        </Link>
      </section>
    )

  return (
    <section className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6 lg:py-14">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-sand pb-6">
        <div>
          <p className="text-xs text-kraft-700">MUSLIM</p>
          <h1 className="mt-3 text-3xl font-semibold">سلة التسوق</h1>
          <p className="mt-2 text-xs text-coal/50">{items.length} اختيارات</p>
        </div>
        <Link to="/catalog" className="text-sm underline">
          أضف منتجات
        </Link>
      </header>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(280px,360px)]">
        <ul className="space-y-3">
          {items.map((item) => {
            const key = basketKey(item)
            const photo = basketPhoto(item.slug, item.color)
            return (
              <li key={key} className="border border-sand bg-white p-5 sm:p-6">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-4">
                    {photo && (
                      <img
                        src={photo.src}
                        alt={photo.alt}
                        width={80}
                        height={96}
                        loading="lazy"
                        decoding="async"
                        className="h-24 w-20 shrink-0 border border-sand bg-bone object-contain"
                      />
                    )}
                    <div>
                      <h2 className="font-semibold">{item.name}</h2>
                      <p className="mt-1 text-xs text-coal/60">
                        المقاس: {item.size} · اللون: {colorLabel(item.color)}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => remove(key)}
                    className="text-xs text-clay underline"
                    aria-label={`حذف ${item.name} مقاس ${item.size} ${colorLabel(item.color)}`}
                  >
                    حذف
                  </button>
                </div>
                <div className="mt-5 flex flex-wrap items-end justify-between gap-4 border-t border-sand/70 pt-4">
                  <div>
                    <p className="mb-2 text-xs text-coal/50">
                      الكمية (المتاح {item.stock})
                    </p>
                    <div className="flex items-center">
                      <button
                        onClick={() => setQty(key, item.qty - 1)}
                        aria-label="تقليل الكمية"
                        className="h-11 w-11 border border-sand"
                      >
                        −
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={Math.min(10, item.stock)}
                        value={item.qty}
                        onChange={(event) =>
                          setQty(key, Number(event.target.value))
                        }
                        aria-label={`كمية ${item.name} ${item.size}`}
                        className="h-11 w-20 border-y border-sand text-center font-mono"
                        dir="ltr"
                      />
                      <button
                        onClick={() => setQty(key, item.qty + 1)}
                        aria-label="زيادة الكمية"
                        className="h-11 w-11 border border-sand"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <div className="text-end text-sm">
                    <p className="text-coal/50">
                      <Money piasters={item.pricePiasters} /> للقطعة
                    </p>
                    <p className="mt-1 text-lg font-semibold">
                      <Money piasters={itemSubtotal(item)} />
                    </p>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
        <aside className="border border-sand bg-white p-5 lg:sticky lg:top-36 sm:p-6">
          <p className="text-xs text-kraft-700">ملخص الطلب</p>
          <p className="mt-4 flex items-end justify-between gap-3 border-b border-sand pb-4">
            <span className="text-sm text-coal/55">إجمالي المنتجات</span>
            <span className="text-2xl font-bold">
              <Money piasters={subtotalPiasters} />
            </span>
          </p>
          {savingsPiasters > 0 && (
            <p className="mt-2 flex items-center justify-between gap-3 text-sm text-clay">
              <span>خصم عرض الطقم</span>
              <span>−<Money piasters={savingsPiasters} /></span>
            </p>
          )}
          {singleSavingsPiasters > 0 && (
            <p className="mt-2 flex items-center justify-between gap-3 text-sm text-clay">
              <span>خصم عرض المنتج</span>
              <span>−<Money piasters={singleSavingsPiasters} /></span>
            </p>
          )}
          <p className="mt-4 text-xs leading-6 text-coal/60">
            الدفع نقداً عند الاستلام. رسوم التوصيل تتأكد بالتواصل معك.
          </p>
          <Link
            to="/checkout"
            className="muslim-checkout-cta mt-5 flex min-h-12 w-full items-center justify-center bg-coal px-4 text-sm font-semibold text-bone"
          >
            كمّل الطلب
          </Link>
        </aside>
      </div>
    </section>
  )
}
