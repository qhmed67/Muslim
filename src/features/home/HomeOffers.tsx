import { ArrowUpLeft } from 'lucide-react'
import { Link } from 'react-router'
import { OfferGrid } from '../offers/OfferCards'
import { useLiveOffers } from '../offers/liveOffers'

export function HomeOffers() {
  const offers = useLiveOffers()
  if (offers.length === 0) return null

  return (
    <section className="muslim-arrivals-section" aria-labelledby="offers-title">
      <div className="muslim-section-heading">
        <h2 id="offers-title" className="muslim-arrivals-title">العروض</h2>
        <Link to="/offers" className="muslim-view-all">
          <span dir="ltr">View all</span>
          <ArrowUpLeft aria-hidden="true" />
        </Link>
      </div>
      <OfferGrid offers={offers.slice(0, 3)} />
    </section>
  )
}
