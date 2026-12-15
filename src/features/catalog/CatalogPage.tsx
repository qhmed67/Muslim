import { useEffect, useMemo, useRef, useState } from 'react'
import { copy } from '../../lib/copy'
import { ProductCard } from '../../components/ProductCard'
import { expandProductColors } from '../../components/productCards'
import { useCategories, useProducts } from './api'
import { useColors } from './colorsApi'
import type { ColorChoice } from './colors'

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

/** Colour filter with a swatch beside every name; a native select cannot show one. */
function ColorFilter({
  options,
  value,
  onChange,
}: {
  options: ColorChoice[]
  value: string
  onChange: (next: string) => void
}) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const current = options.find((option) => option.key === value)

  useEffect(() => {
    if (!open) return
    const onPointer = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const choose = (next: string) => {
    onChange(next)
    setOpen(false)
  }

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        onClick={() => setOpen((open) => !open)}
        aria-expanded={open}
        aria-haspopup="listbox"
        className="inline-flex min-h-9 items-center gap-2 rounded-full border border-coal/15 bg-white px-3 text-[11px]"
      >
        <span
          aria-hidden="true"
          className="h-3 w-3 rounded-full ring-1 ring-black/10"
          style={{ backgroundColor: current?.hex ?? 'transparent' }}
        />
        {current?.label ?? 'اللون'}
        <span aria-hidden="true">▾</span>
      </button>

      {open && (
        <ul
          role="listbox"
          aria-label="اللون"
          className="absolute end-0 z-30 mt-2 max-h-72 w-52 overflow-y-auto rounded-xl border border-sand bg-white p-1 shadow-lg"
        >
          {[{ key: 'all', label: 'كل الألوان', hex: 'transparent' }, ...options].map((option) => (
            <li key={option.key}>
              <button
                type="button"
                role="option"
                aria-selected={value === option.key}
                onClick={() => choose(option.key)}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-start text-[11px] hover:bg-bone"
              >
                <span
                  aria-hidden="true"
                  className={`h-4 w-4 shrink-0 rounded-full ring-1 ring-black/10 ${
                    option.key === 'all' ? 'border border-dashed border-coal/40' : ''
                  }`}
                  style={{ backgroundColor: option.hex }}
                />
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
                {value === option.key && <span aria-hidden="true">✓</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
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
          <ColorFilter options={colorOptions} value={color} onChange={setColor} />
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
            {expandProductColors(filtered).map(({ product: p, color }) => (
              <ProductCard key={`${p.slug}-${color ?? 'default'}`} product={p} fixedColor={color} />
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
