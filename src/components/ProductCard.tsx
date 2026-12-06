import { Link } from 'react-router'
import { Money } from './Money'
import { HoodieGlyph } from './productImages'
import { productImage } from './productMedia'
import { colorHex, colorLabel } from '../features/catalog/colors'
import type { Product } from '../features/catalog/types'

type ProductCardProps = { product: Product; title?: string; href?: string; eager?: boolean }

export function ProductCard({ product, title, href, eager }: ProductCardProps) {
  const target = href ?? `/product/${product.slug}`
  const color = product.colors[0] ?? 'black'
  const photo = productImage(product.slug, color)
  return (
    <li className="group">
      <Link to={target} className="block">
        <div className="relative flex aspect-[4/5] items-center justify-center overflow-hidden bg-[#E6DCCB]">
          {photo ? (
            <img
              src={photo}
              alt={title ?? product.name}
              width="928"
              height="1152"
              loading={eager ? 'eager' : 'lazy'}
              decoding="async"
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            />
          ) : (
            <HoodieGlyph color={color} className="h-[72%] w-auto transition-transform duration-300 group-hover:scale-[1.03]" />
          )}
          <span className="absolute start-3 top-3 bg-coal px-2 py-1 text-[10px] font-semibold text-bone">MUSLIM</span>
        </div>
        <div className="mt-3">
          <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-coal">{title ?? product.name}</h3>
          <div className="mt-1.5 flex items-baseline justify-between gap-3">
            <p className="text-[11px] text-kraft-700">هودي</p>
            <p className="shrink-0 text-xs text-coal"><Money piasters={product.pricePiasters} /></p>
          </div>
        </div>
        <div className="mt-2 flex items-center gap-1.5">
          {product.colors.map((c) => <span key={c} title={colorLabel(c)} className="h-3 w-3 rounded-full ring-1 ring-black/10" style={{ backgroundColor: colorHex(c) }} />)}
        </div>
      </Link>
    </li>
  )
}
