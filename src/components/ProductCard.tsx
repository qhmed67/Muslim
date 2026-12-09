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
 * The photo and the title link to the product; the round + adds the first
 * available variant without leaving the grid.
 */
export function ProductCard({ product, title, href, eager }: ProductCardProps) {
  const target = href ?? `/product/${product.slug}`
  const color = product.colors[0] ?? 'black'
  const photo = productImageFor(product, color)
  const soldOut =
    product.variants.length === 0 || product.variants.every((variant) => variant.status === 'out')
  const quickVariant = product.variants.find((variant) => variant.status !== 'out')
  const { add } = useBasket()

  function quickAdd() {
    if (!quickVariant) return
    add({
      slug: product.slug,
      name: product.name,
      size: quickVariant.size,
      color: quickVariant.color,
      stock: quickVariant.stock,
      pricePiasters: product.pricePiasters,
      weightGrams: product.weightGrams,
      qty: 1,
    })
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
        ) : (
          <button
            type="button"
            onClick={quickAdd}
            className="muslim-card-add"
            aria-label={`أضف ${product.name} للسلة`}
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
            {product.colors.length > 0 ? ` — ${colorLabel(color)}` : ''}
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
          {product.colors.map((entry) => (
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
