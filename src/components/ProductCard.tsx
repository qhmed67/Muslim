import { Link } from 'react-router'
import { Money } from './Money'
import { HoodieGlyph } from './productImages'
import { productImageAlt, productImageFor } from './productMedia'
import { colorHex, colorLabel } from '../features/catalog/colors'
import type { Product } from '../features/catalog/types'

type ProductCardProps = { product: Product; title?: string; href?: string; eager?: boolean }

export function ProductCard({ product, title, href, eager }: ProductCardProps) {
  const target = href ?? `/product/${product.slug}`
  const color = product.colors[0] ?? 'black'
  const photo = productImageFor(product, color)
  const soldOut =
    product.variants.length === 0 || product.variants.every((variant) => variant.status === 'out')
  return (
    <li className="group muslim-home-card">
      <Link to={target} className="muslim-home-card-link">
        <div className="muslim-home-card-media relative">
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
          {soldOut && (
            <span className="absolute inset-x-0 bottom-0 bg-coal/80 py-1 text-center text-[10px] font-semibold text-bone">
              نفد المخزون
            </span>
          )}
        </div>
        <div className="muslim-home-card-body">
          <h3>{title ?? product.name}</h3>
          {/* A sale replaces the list price and shows what it was, struck through. */}
          <p className="muslim-home-card-price">
            <Money piasters={product.salePricePiasters ?? product.pricePiasters} />
            {product.salePricePiasters != null && (
              <s className="ms-2 text-xs text-coal/40">
                <Money piasters={product.pricePiasters} />
              </s>
            )}
          </p>
          {product.offer && (
            <p className="mt-1 text-[11px] font-semibold text-olive">
              {product.offer.qty > 1 ? `اشتري ${product.offer.qty} بـ` : 'عرض خاص:'}{' '}
              <Money piasters={product.offer.pricePiasters} />
            </p>
          )}
          <div className="muslim-home-card-colors">
            {product.colors.map((c) => (
              <span
                key={c}
                title={colorLabel(c)}
                style={{ backgroundColor: colorHex(c) }}
              />
            ))}
          </div>
        </div>
      </Link>
    </li>
  )
}
