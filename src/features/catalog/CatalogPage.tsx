import { useMemo, useState } from 'react'
import { copy } from '../../lib/copy'
import { ProductCard } from '../../components/ProductCard'
import { useCategories, useProducts } from './api'
import { useColors } from './colorsApi'

function Pill({
  active,
  children,
  onClick,
}: {
  active: boolean
  children: React.ReactNode
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`min-h-10 shrink-0 rounded-full border px-5 text-xs font-semibold transition-[color,background-color,border-color,transform] duration-150 active:scale-[0.98] ${
        active
          ? 'border-coal bg-coal text-bone'
          : 'border-coal/15 bg-white text-coal/70 hover:border-coal/40'
      }`}
    >
      {children}
    </button>
  )
}

export default function CatalogPage() {
  const [category, setCategory] = useState('all')
  const [color, setColor] = useState('all')
  const { data: products = [], isPending, isError, refetch } = useProducts()
  const { data: categories = [] } = useCategories()
  // The colour list is data now, so a colour added in the admin shows up here without a
  // deploy. Only colours some product actually uses are worth a filter.
  const { data: allColors = [] } = useColors()

  const colorOptions = useMemo(() => {
    const used = new Set(products.flatMap((p) => p.colors))
    return allColors.filter((entry) => used.has(entry.key))
  }, [products, allColors])

  const filtered = useMemo(
    () =>
      products.filter((p) => {
        if (category !== 'all' && p.category !== category) return false
        if (color !== 'all' && !p.colors.includes(color)) return false
        return true
      }),
    [products, category, color],
  )

  return (
    <div className="bg-bone text-coal">
      <section className="border-b border-sand">
        <div className="mx-auto max-w-[1400px] px-4 pb-8 pt-10 sm:px-6 lg:pb-10 lg:pt-14">
          <p className="flex items-center justify-end gap-2 text-[11px] tracking-[0.18em] text-kraft-700">
            MUSLIM تشكيلة
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-clay" />
          </p>
          <h1 className="mt-3 text-[clamp(2rem,6vw,3.8rem)] font-bold leading-[1.05] tracking-[-0.02em]">
            اختار قطعتك المناسبة.
          </h1>
          <p className="mt-4 max-w-[52ch] text-sm leading-8 text-coal/60">
            خامات قطنية فاخرة، مقاسات مريحة للاستخدام اليومي.
          </p>
        </div>
      </section>

      {/* Sticks directly under the 68px site header. */}
      <div className="sticky top-[68px] z-20 border-b border-sand bg-bone/95 backdrop-blur">
        <div className="mx-auto max-w-[1400px] px-4 py-3 sm:px-6">
          <div
            className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]"
            role="group"
            aria-label="التصنيف"
          >
            <Pill active={category === 'all'} onClick={() => setCategory('all')}>
              الكل
            </Pill>
            {categories.map((c) => (
              <Pill
                key={c.slug}
                active={category === c.slug}
                onClick={() => setCategory(c.slug)}
              >
                {c.name}
              </Pill>
            ))}
          </div>
        </div>
      </div>

      <section className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6 lg:py-12">
        <div className="mb-5 flex items-center justify-between gap-3">
          <p className="text-[11px] text-coal/45">{filtered.length} قطعة</p>
          <label className="inline-flex items-center gap-2 rounded-full border border-coal/15 bg-white px-3 py-1.5 text-[11px]">
            <span aria-hidden="true">🎨</span>
            <span className="sr-only">اللون</span>
            <select
              value={color}
              onChange={(event) => setColor(event.target.value)}
              className="bg-transparent pe-1 text-[11px] outline-none"
            >
              <option value="all">اللون</option>
              {colorOptions.map((entry) => (
                <option key={entry.key} value={entry.key}>
                  {entry.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {isPending && (
          <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 lg:gap-6" aria-busy="true">
            {[0, 1, 2, 3].map((i) => (
              <li key={i} className="rounded-2xl border border-coal/5 bg-white p-2">
                <div className="aspect-square animate-pulse rounded-xl bg-[#EFEAE1]" />
                <div className="mx-1.5 mt-3 h-4 w-2/3 animate-pulse bg-[#EFEAE1]" />
                <div className="mx-1.5 mt-2 h-3 w-1/3 animate-pulse bg-[#EFEAE1]" />
              </li>
            ))}
          </ul>
        )}

        {isError && (
          <div className="border border-sand bg-white/40 p-6">
            <p className="text-sm">{copy.error}</p>
            <button
              onClick={() => void refetch()}
              className="mt-4 min-h-11 border border-coal/25 px-5 text-xs font-semibold uppercase tracking-[0.14em] text-coal"
            >
              جرّب تاني
            </button>
          </div>
        )}

        {!isPending && !isError && filtered.length > 0 && (
          <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 lg:gap-6">
            {filtered.map((p) => (
              <ProductCard key={p.slug} product={p} />
            ))}
          </ul>
        )}

        {!isPending && !isError && filtered.length === 0 && (
          <div className="border border-sand p-10 text-center">
            <p className="text-sm text-coal/60">لا توجد نتائج بالفلتر ده.</p>
            <button
              onClick={() => {
                setCategory('all')
                setColor('all')
              }}
              className="mt-4 text-xs font-semibold uppercase tracking-[0.14em] text-coal underline underline-offset-4"
            >
              مسح الفلاتر
            </button>
          </div>
        )}
      </section>
    </div>
  )
}
