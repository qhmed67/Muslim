import { useState } from 'react'
import { ArrowUpLeft } from 'lucide-react'
import { Link } from 'react-router'
import { Money } from '../../components/Money'
import { productImageFor } from '../../components/productMedia'
import { toDriveImageUrl } from '../../lib/driveUrl'
import { formatMoney } from '../../lib/money'
import { useProducts } from '../catalog/api'
import { useBundles } from '../offers/bundles'

/**
 * Offers on the home page. A single-product offer shows one photo; a bundle
 * ("suit = hoodie + pants") stacks its member photos into one card, like a few
 * cards held together. The old price is scribbled out by hand, then the offer.
 */

type HomeOffer = {
  id: string
  title: string
  href: string
  images: string[]
  originalPiasters: number
  pricePiasters: number
  endsAt?: string | null
}

/** Hand-drawn strike over the old price. */
function ScribbledPrice({ piasters }: { piasters: number }) {
  return (
    <span className="relative inline-block text-coal/40">
      {formatMoney(piasters)}
      <svg
        viewBox="0 0 100 12"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-[-4%] top-1/2 h-2 w-[108%] -translate-y-1/2 text-clay"
      >
        <path
          d="M2 8C16 3 28 10 44 6S74 2 98 8"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    </span>
  )
}

function PhotoStack({ images, alt }: { images: string[]; alt: string }) {
  const shown = images.slice(0, 3)
  const middle = (shown.length - 1) / 2

  if (shown.length === 0) {
    return <div className="grid h-full w-full place-items-center text-[10px] text-coal/30">MUSLIM</div>
  }

  return (
    <div className="relative flex h-full w-full items-center justify-center">
      {shown.map((src, index) => {
        const offset = (index - middle) * 22
        const rotate = (index - middle) * 7
        return (
          <img
            key={`${src}-${index}`}
            src={src}
            alt={index === 0 ? alt : ''}
            loading="lazy"
            decoding="async"
            className="absolute h-[76%] w-[58%] border border-white bg-white object-contain shadow-[0_8px_18px_rgba(16,27,51,0.18)]"
            style={{ transform: `translateX(${offset}px) rotate(${rotate}deg)`, zIndex: index }}
          />
        )
      })}
    </div>
  )
}

export function HomeOffers() {
  const products = useProducts()
  const bundles = useBundles()
  const offers: HomeOffer[] = []

  for (const product of products.data ?? []) {
    if (!product.offer) continue
    const photo = productImageFor(product, product.colors[0] ?? 'black')
    offers.push({
      id: `p-${product.slug}`,
      title: product.offer.qty > 1 ? `${product.name} · ${product.offer.qty} قطع` : product.name,
      href: `/product/${product.slug}`,
      images: photo ? [photo] : [],
      originalPiasters: product.pricePiasters * product.offer.qty,
      pricePiasters: product.offer.pricePiasters,
      endsAt: product.offer.endsAt,
    })
  }

  const [now] = useState(() => Date.now())
  for (const bundle of bundles.data ?? []) {
    if (!bundle.active || bundle.products.length === 0) continue
    if (bundle.ends_at && new Date(bundle.ends_at).getTime() <= now) continue
    const original = bundle.products.reduce(
      (sum, product) => sum + (product.retail_price_piasters ?? 0),
      0,
    )
    if (original <= bundle.price_piasters) continue
    offers.push({
      id: `b-${bundle.id}`,
      title: bundle.title_ar || bundle.products.map((product) => product.name_ar).join(' + '),
      href: '/catalog',
      images: bundle.products
        .flatMap((product) => product.images.map((image) => toDriveImageUrl(image.url)))
        .filter((url): url is string => Boolean(url)),
      originalPiasters: original,
      pricePiasters: bundle.price_piasters,
      endsAt: bundle.ends_at,
    })
  }

  if (offers.length === 0) return null

  return (
    <section className="muslim-arrivals-section" aria-labelledby="offers-title">
      <div className="muslim-section-heading">
        <h2 id="offers-title" className="muslim-arrivals-title">العروض</h2>
        <Link to="/catalog" className="muslim-view-all">
          <span dir="ltr">View all</span>
          <ArrowUpLeft aria-hidden="true" />
        </Link>
      </div>
      <ul className="muslim-home-grid">
        {offers.slice(0, 3).map((offer) => (
          <li key={offer.id} className="group muslim-home-card">
            <Link to={offer.href} className="muslim-home-card-link">
              <div className="muslim-home-card-media">
                <PhotoStack images={offer.images} alt={offer.title} />
              </div>
              <div className="muslim-home-card-body">
                <h3>{offer.title}</h3>
                <p className="muslim-home-card-price flex flex-wrap items-baseline gap-x-2">
                  <ScribbledPrice piasters={offer.originalPiasters} />
                  <span className="font-bold text-olive">
                    <Money piasters={offer.pricePiasters} />
                  </span>
                </p>
                {offer.endsAt && (
                  <p className="mt-1 text-[10px] text-coal/45">
                    لحد {new Date(offer.endsAt).toLocaleDateString('ar-EG')}
                  </p>
                )}
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
