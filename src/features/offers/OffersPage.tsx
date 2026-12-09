import { OfferGrid } from './OfferCards'
import { useLiveOffers } from './liveOffers'

/** Every live offer: product deals and multi-product bundles. */
export default function OffersPage() {
  const offers = useLiveOffers()

  return (
    <section className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6 lg:py-16">
      <header className="mb-8 border-b border-sand pb-6">
        <p className="text-xs text-kraft-700">MUSLIM</p>
        <h1 className="mt-3 text-3xl font-semibold">العروض</h1>
        <p className="mt-2 text-sm text-coal/60">
          عروض على منتجات، وأطقم كاملة بسعر واحد.
        </p>
      </header>
      {offers.length > 0 ? (
        <OfferGrid offers={offers} />
      ) : (
        <p className="text-sm text-coal/50">مفيش عروض شغالة دلوقتي. تابعنا قريب.</p>
      )}
    </section>
  )
}
