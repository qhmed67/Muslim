import { useState } from 'react'
import { Link } from 'react-router'
import { Money } from './Money'
import { HoodieGlyph } from './productImages'
import { productImageAlt, productImageFor } from './productMedia'
import { colorHex, colorLabel } from '../features/catalog/colors'
import { useBasket } from '../features/basket/context'
import type { Product } from '../features/catalog/types'

type ProductCardProps = { product: Product; title?: string; href?: string; eager?: boolean }

/**
 * One product tile, shared by the shop, the home arrivals and the offers.
 * The photo and the title link to the product; the round + asks for a size
 * first, then adds that variant without leaving the grid.
 */
export function ProductCard({ product, title, href, eager }: ProductCardProps) {
  const target = href ?? `/product/${product.slug}`
  const color = product.colors[0] ?? 'black'
  // A deleted palette colour leaves its raw key on the product. Never print
  // that code on the card: no suffix, no swatch.
  const colorName = colorLabel(color)
  const knownColors = product.colors.filter((entry) => colorLabel(entry) !== entry)
  const photo = productImageFor(product, color)
  const soldOut =
    product.variants.length === 0 || product.variants.every((variant) => variant.status === 'out')
  const availableSizes = [
    ...new Set(product.variants.filter((variant) => variant.status !== 'out').map((variant) => variant.size)),
  ]
  const { add } = useBasket()
  const [pickingSize, setPickingSize] = useState(false)

  function addSize(size: string) {
    const variant = product.variants.find((entry) => entry.size === size && entry.status !== 'out')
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
            {colorName !== color ? ` — ${colorName}` : ''}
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
          {knownColors.map((entry) => (
            <span
              key={entry}
              title={colorLabel(entry)}
              style={{ backgroundColor: colorHex(entry) }}
            />
          ))}
        </div>
      </div>
    </li>
  )
}
