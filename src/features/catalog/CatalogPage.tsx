import { useMemo, useState } from 'react'
import { copy } from '../../lib/copy'
import { ProductCard } from '../../components/ProductCard'
import { useCategories, useProducts } from './api'
import { colorLabel } from './colors'
import { useColors } from './colorsApi'

function FilterButton({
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
      onClick={onClick}
      aria-pressed={active}
      className={`editorial-underline min-h-9 whitespace-nowrap pb-1 text-xs font-semibold uppercase tracking-[0.14em] transition-colors ${
        active ? 'text-coal' : 'text-coal/45 hover:text-coal'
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
  const [colorQuery, setColorQuery] = useState('')

  const colorOptions = useMemo(() => {
    const used = new Set(products.flatMap((p) => p.colors))
    return allColors.filter((entry) => used.has(entry.key))
  }, [products, allColors])

  const visibleColors = useMemo(() => {
    const query = colorQuery.trim()
    if (!query) return colorOptions
    return colorOptions.filter((entry) => entry.label.includes(query) || entry.key.includes(query.toLowerCase()))
  }, [colorOptions, colorQuery])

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
        <div className="mx-auto max-w-[1400px] px-4 py-12 sm:px-6 lg:py-16">
          <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-kraft-700">
            MUSLIM · HOODIE EDITION
          </p>
          <h1 className="mt-4 max-w-[18ch] text-[clamp(2.4rem,6vw,4.5rem)] font-bold leading-[1.02] tracking-[-0.03em]">
            اختار الهودي المناسب.
          </h1>
          <p className="mt-5 max-w-[52ch] text-sm leading-8 text-coal/60">
            اختار الهودي، المقاس واللون المناسبين ليك.
          </p>
        </div>
      </section>

      {/* Sticks directly under the 68px site header. It used to stick at 104px, which
          left it floating over the product photos while they scrolled beneath it. */}
      <div className="sticky top-[68px] z-20 border-b border-sand bg-bone/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1400px] flex-col gap-3 px-4 py-3 sm:px-6 sm:py-4 lg:flex-row lg:items-center lg:gap-8">
          <div
            className="-mx-4 flex gap-x-6 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0"
            role="group"
            aria-label="التصنيف"
          >
            <FilterButton active={category === 'all'} onClick={() => setCategory('all')}>
              الكل
            </FilterButton>
            {categories.map((c) => (
              <FilterButton
                key={c.slug}
                active={category === c.slug}
                onClick={() => setCategory(c.slug)}
              >
                {c.name}
              </FilterButton>
            ))}
          </div>

          <div
            className="-mx-4 flex items-center gap-2.5 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 lg:ms-auto"
            role="group"
            aria-label="اللون"
          >
            <button
              onClick={() => setColor('all')}
              aria-label="كل الألوان"
              aria-pressed={color === 'all'}
              className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border text-[11px] leading-none ${
                color === 'all' ? 'border-coal text-coal' : 'border-coal/25 text-coal/40'
              }`}
            >
              ×
            </button>
            {visibleColors.map((entry) => (
              <button
                key={entry.key}
                onClick={() => setColor(color === entry.key ? 'all' : entry.key)}
                aria-label={entry.label}
                title={entry.label}
                aria-pressed={color === entry.key}
                style={{ backgroundColor: entry.hex }}
                className={`h-8 w-8 shrink-0 rounded-full ring-offset-2 ring-offset-bone transition-shadow ${
                  color === entry.key ? 'ring-1 ring-coal' : 'ring-1 ring-black/10'
                }`}
              />
            ))}
            {/* Only owners with many colours will ever see this; with six swatches it is
                noise on a phone. */}
            {colorOptions.length > 8 && (
              <input
                type="search"
                value={colorQuery}
                onChange={(event) => setColorQuery(event.target.value)}
                placeholder="دوّر على لون"
                aria-label="دوّر على لون"
                className="h-9 w-32 shrink-0 border border-sand bg-white px-2 text-xs"
              />
            )}
            {color !== 'all' && (
              <span className="shrink-0 text-[11px] text-coal/60">{colorLabel(color)}</span>
            )}
          </div>
        </div>
      </div>

      <section className="mx-auto max-w-[1400px] px-4 py-10 sm:px-6 lg:py-14">
        <p className="mb-6 text-[11px] uppercase tracking-[0.18em] text-coal/40">
          {filtered.length} منتج
        </p>

        {isPending && (
          <ul className="grid grid-cols-2 gap-4 lg:grid-cols-4 lg:gap-6" aria-busy="true">
            {[0, 1, 2, 3].map((i) => (
              <li key={i}>
                <div className="aspect-[4/5] animate-pulse bg-[#EFEAE1]" />
                <div className="mt-3 h-4 w-2/3 animate-pulse bg-[#EFEAE1]" />
                <div className="mt-2 h-3 w-1/3 animate-pulse bg-[#EFEAE1]" />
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
          <ul className="grid grid-cols-2 gap-4 lg:grid-cols-4 lg:gap-6">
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
