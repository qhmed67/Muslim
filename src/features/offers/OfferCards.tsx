import { Link } from 'react-router'
import { Money } from '../../components/Money'
import { formatMoney } from '../../lib/money'
import type { LiveOffer } from './liveOffers'

/**
 * Offer cards shared by the home strip and /offers. A bundle stacks its member
 * photos into one card, like a few cards held together; the regular price is
 * scribbled out by hand, then the offer price.
 */

const offerDate = (value: string): string =>
  new Intl.DateTimeFormat('ar-EG', {
    dateStyle: 'medium',
    calendar: 'gregory',
    numberingSystem: 'latn',
  }).format(new Date(value))

/** Hand-drawn strike over the old price. */
export function ScribbledPrice({ piasters }: { piasters: number }) {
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

function PhotoGrid({ images, alt }: { images: string[]; alt: string }) {
  const shown = images.slice(0, 4)
  if (shown.length === 0) {
    return <div className="grid h-full w-full place-items-center text-[10px] text-coal/30">MUSLIM</div>
  }

  return (
    <div className="grid h-full w-full auto-rows-fr grid-cols-2 gap-1 p-1">
      {shown.map((src, index) => (
        <img
          key={`${src}-${index}`}
          src={src}
          alt={index === 0 ? alt : ''}
          loading="lazy"
          decoding="async"
          className={`h-full w-full bg-white object-contain ${
            shown.length === 1 ? 'col-span-2 row-span-2' : ''
          } ${shown.length === 3 && index === 0 ? 'col-span-2' : ''}`}
        />
      ))}
    </div>
  )
}

export function OfferGrid({ offers }: { offers: LiveOffer[] }) {
  return (
    <ul className="muslim-home-grid">
      {offers.map((offer) => (
        <li key={offer.id} className="group muslim-home-card">
          <Link to={offer.href} className="muslim-home-card-link">
            <div className="muslim-home-card-media">
              <PhotoGrid images={offer.images} alt={offer.title} />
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
                <p className="mt-1 text-[10px] text-coal/45">لحد {offerDate(offer.endsAt)}</p>
              )}
            </div>
          </Link>
        </li>
      ))}
    </ul>
  )
}
