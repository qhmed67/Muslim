import { Link, useParams } from 'react-router'
import { Money } from '../../components/Money'
import { PhotoGallery } from '../../components/PhotoGallery'
import { useBundles } from './bundles'
import { ScribbledPrice } from './OfferCards'
import { productPhotos } from './liveOffers'

/** One multi-product offer: every member photo in one gallery, then the pieces. */
export default function OfferDetailPage() {
  const { id } = useParams()
  const bundles = useBundles()
  const bundle = bundles.data?.find((item) => item.id === id)

  if (bundles.isPending) {
    return <div className="mx-auto max-w-[1200px] px-4 py-20 text-sm text-coal/50">بيحمّل…</div>
  }
  if (!bundle) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 py-20">
        <p>العرض مش موجود أو انتهى.</p>
        <Link to="/offers" className="mt-4 inline-block text-sm underline">كل العروض</Link>
      </div>
    )
  }

  const images = bundle.products.flatMap((product) =>
    productPhotos(product.images, product.slug, product.colors ?? []),
  )
  const regular = bundle.products.reduce(
    (sum, product) => sum + (product.retail_price_piasters ?? 0),
    0,
  )

  return (
    <div className="bg-bone text-coal">
      <div className="mx-auto max-w-[1400px] px-4 pt-6 sm:px-6">
        <Link to="/offers" className="text-xs underline underline-offset-4">كل العروض</Link>
      </div>
      <div className="mx-auto grid max-w-[1400px] gap-8 px-4 py-8 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:py-12">
        <PhotoGallery images={images} alt={bundle.title_ar || 'عرض'} />
        <div className="max-w-[560px]">
          <p className="text-xs text-kraft-700">MUSLIM · عرض</p>
          <h1 className="mt-3 text-4xl font-semibold">{bundle.title_ar || 'عرض'}</h1>
          <div className="mt-6 flex flex-wrap items-baseline gap-x-3 gap-y-1 border-t border-sand pt-5">
            <p className="text-2xl font-semibold"><Money piasters={bundle.price_piasters} /></p>
            {regular > bundle.price_piasters && (
              <p className="text-sm"><ScribbledPrice piasters={regular} /></p>
            )}
          </div>
          {bundle.ends_at && (
            <p className="mt-3 text-sm text-coal/60">
              العرض لحد {new Intl.DateTimeFormat('ar-EG', { dateStyle: 'medium', numberingSystem: 'latn' }).format(new Date(bundle.ends_at))}
            </p>
          )}

          <h2 className="mt-8 text-sm font-semibold">القطع في العرض</h2>
          <ul className="mt-3 divide-y divide-sand border border-sand bg-white">
            {bundle.products.map((product) => (
              <li key={product.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                <Link to={`/product/${product.slug}`} className="min-w-0 flex-1 truncate underline-offset-4 hover:underline">
                  {product.name_ar}
                </Link>
                {product.retail_price_piasters !== null && (
                  <span className="shrink-0 text-coal/60"><Money piasters={product.retail_price_piasters} /></span>
                )}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs leading-6 text-coal/55">
            الطقم ده بيتحسب بسعر واحد لما القطع كلها تكون في السلة. اختار المقاس واللون من صفحة كل قطعة.
          </p>
        </div>
      </div>
    </div>
  )
}
