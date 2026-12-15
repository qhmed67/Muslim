import { useState } from 'react'
import { Link } from 'react-router'
import { Money } from './Money'
import { HoodieGlyph } from './productImages'
import { productImageAlt, productImageFor } from './productMedia'
import { colorHex, colorLabel } from '../features/catalog/colors'
import { useBasket } from '../features/basket/context'
import type { Product } from '../features/catalog/types'

type ProductCardProps = {
  product: Product
  title?: string
  href?: string
  eager?: boolean
  /** Pin this card to one colour: its photo, title suffix, stock and link. */
  fixedColor?: string
}

/**
 * One product tile, shared by the shop, the home arrivals and the offers.
 * The photo and the title link to the product; the round + asks for a size
 * first, then adds that variant without leaving the grid.
 */
export function ProductCard({ product, title, href, eager, fixedColor }: ProductCardProps) {
  const target =
    href ??
    (fixedColor
      ? `/product/${product.slug}?color=${encodeURIComponent(fixedColor)}`
      : `/product/${product.slug}`)
  const knownColors = product.colors.filter((entry) => colorLabel(entry) !== entry)
  const color = fixedColor ?? knownColors[0] ?? product.colors[0] ?? 'black'
  // A deleted palette colour leaves its raw key on the product. Never print
  // that code on the card: no suffix, no swatch.
  const colorName = colorLabel(color)
  // Split cards name their colour. A single (unsplit) card names it only
  // when the product has exactly one known colour — with several colours
  // in one card, no colour is named outside the dots.
  const showColorName = colorName !== color && (Boolean(fixedColor) || knownColors.length === 1)
  const photo = productImageFor(product, color)
  const colorVariants = fixedColor
    ? product.variants.filter((variant) => variant.color === fixedColor)
    : product.variants
  const soldOut = colorVariants.length === 0 || colorVariants.every((variant) => variant.status === 'out')
  const availableSizes = [
    ...new Set(
      colorVariants.filter((variant) => variant.status !== 'out').map((variant) => variant.size),
    ),
  ]
  const { add } = useBasket()
  const [pickingSize, setPickingSize] = useState(false)

  function addSize(size: string) {
    const variant = colorVariants.find((entry) => entry.size === size && entry.status !== 'out')
    if (!variant) return
    add({
      slug: product.slug,
      name: product.name,
      size: variant.size,
      color: variant.color,
      stock: variant.stock,
      pricePiasters: product.pricePiasters,
      weightGrams: product.weightGrams,
      qty: 1,
    })
    setPickingSize(false)
  }

  return (
    <li className="muslim-home-card">
      <div className="muslim-home-card-media">
        <Link to={target} className="muslim-home-card-photo" aria-label={title ?? product.name}>
          {photo ? (
            <img
              src={photo}
              alt={title ?? productImageAlt(product)}
              width="928"
              height="1152"
              loading={eager ? 'eager' : 'lazy'}
              decoding="async"
            />
          ) : (
            <HoodieGlyph color={color} />
          )}
        </Link>
        {soldOut ? (
          <span className="muslim-sold-out">نفد المخزون</span>
        ) : pickingSize ? (
          <div className="muslim-card-sizes" role="group" aria-label={`اختار مقاس ${product.name}`}>
            {availableSizes.map((size) => (
              <button key={size} type="button" onClick={() => addSize(size)}>
                {size}
              </button>
            ))}
            <button type="button" onClick={() => setPickingSize(false)} aria-label="إغلاق">
              ×
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setPickingSize(true)}
            className="muslim-card-add"
            aria-label={`اختار مقاس ${product.name} وأضفه للسلة`}
            title="أضف للسلة"
          >
            +
          </button>
        )}
      </div>

      <div className="muslim-home-card-body">
        <h3>
          <Link to={target}>
            {title ?? product.name}
            {showColorName ? ` — ${colorName}` : ''}
          </Link>
        </h3>
        <p className="muslim-home-card-price">
          <Money piasters={product.salePricePiasters ?? product.pricePiasters} />
          {product.salePricePiasters != null && (
            <s className="text-xs font-normal text-coal/40">
              <Money piasters={product.pricePiasters} />
            </s>
          )}
        </p>
        {product.offer && (
          <p className="text-[11px] font-semibold text-olive">
            {product.offer.qty > 1 ? `اشتري ${product.offer.qty} بـ` : 'عرض خاص:'}{' '}
            <Money piasters={product.offer.pricePiasters} />
          </p>
        )}
        <div className="muslim-home-card-colors">
          {knownColors.map((entry) =>
            fixedColor ? (
              <Link
                key={entry}
                to={`/product/${product.slug}?color=${encodeURIComponent(entry)}`}
                title={colorLabel(entry)}
                aria-label={colorLabel(entry)}
                className={entry === fixedColor ? 'ring-1 ring-coal ring-offset-1 ring-offset-white rounded-full' : ''}
              >
                <span style={{ backgroundColor: colorHex(entry) }} />
              </Link>
            ) : (
              <span
                key={entry}
                title={colorLabel(entry)}
                style={{ backgroundColor: colorHex(entry) }}
              />
            ),
          )}
        </div>
      </div>
    </li>
  )
}
