import { useState } from 'react'
import { productImage, productImageFor } from '../../components/productMedia'
import { toDriveImageUrl } from '../../lib/driveUrl'
import { useProducts } from '../catalog/api'
import { useBundles } from './bundles'

/** One card's worth of offer data, from a product deal or a bundle. */
export type LiveOffer = {
  id: string
  title: string
  href: string
  images: string[]
  originalPiasters: number
  pricePiasters: number
  endsAt?: string | null
}

/** Photos for a product row: uploaded first, else the launch lookbook. */
function productPhotos(images: Array<{ url?: string }>, slug: string, colors: string[]): string[] {
  const uploaded = images
    .map((image) => toDriveImageUrl(image.url))
    .filter((url): url is string => Boolean(url))
  if (uploaded.length > 0) return uploaded
  const lookbook = productImage(slug, colors[0] ?? null)
  return lookbook ? [lookbook] : []
}

/** Every live offer: product deals and multi-product bundles. */
export function useLiveOffers(): LiveOffer[] {
  const products = useProducts()
  const bundles = useBundles()
  const [now] = useState(() => Date.now())
  const offers: LiveOffer[] = []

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

  for (const bundle of bundles.data ?? []) {
    if (!bundle.active || bundle.products.length === 0) continue
    if (bundle.ends_at && new Date(bundle.ends_at).getTime() <= now) continue
    const original = bundle.products.reduce(
      (sum, product) => sum + (product.retail_price_piasters ?? 0),
      0,
    )
    if (original <= bundle.price_piasters) continue
    const first = bundle.products[0]
    offers.push({
      id: `b-${bundle.id}`,
      title: bundle.title_ar || bundle.products.map((product) => product.name_ar).join(' + '),
      href: `/product/${first.slug}`,
      images: bundle.products.flatMap((product) =>
        productPhotos(product.images, product.slug, product.colors ?? []),
      ),
      originalPiasters: original,
      pricePiasters: bundle.price_piasters,
      endsAt: bundle.ends_at,
    })
  }

  return offers
}
