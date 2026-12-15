import { ArrowUpLeft } from 'lucide-react'
import { Link } from 'react-router'
import { useProducts } from '../catalog/api'
import { ProductCard } from '../../components/ProductCard'
import { expandProductColors } from '../../components/productCards'
import { HomeOffers } from './HomeOffers'

const SKELETONS = [0, 1, 2]

export default function HomePage() {
  const { data: products = [], isPending } = useProducts()

  return (
    <div className="bg-bone text-coal">
      <section className="muslim-hero" aria-labelledby="home-title">
        <picture className="muslim-hero-picture">
          <source
            type="image/webp"
            media="(min-width: 1024px)"
            srcSet="/products/hero-clothing-wide-2984.webp 2984w, /products/hero-clothing-wide-1920.webp 1920w"
            sizes="100vw"
          />
          <source
            type="image/webp"
            media="(max-width: 1023px)"
            srcSet="/products/hero-clothing-768.webp 768w"
            sizes="100vw"
          />
          <img
            src="/products/hero-clothing-hi.jpg"
            srcSet="/products/hero-clothing-hi.jpg 1920w"
            sizes="100vw"
            alt="تشكيلة ملابس معلقة على شماعات خشبية على سلك كروم، وقطع مطوية وبنطلونات على قواعد ترافرتين، بإضاءة استوديو دافئة وظل نبات على حائط فاتح"
            width="1920"
            height="1080"
            fetchPriority="high"
          />
          <span className="muslim-hero-wash" aria-hidden="true" />
        </picture>
        <div className="muslim-hero-content" dir="ltr">
          <p className="muslim-hero-eyebrow">WEAR YOUR FAITH WITH PRIDE</p>
          <h1 id="home-title">Modest Comfort for Everyday Life.</h1>
          <p className="muslim-hero-copy">
            Premium cotton clothing crafted for quiet luxury and everyday warmth.
          </p>
          <Link to="/catalog" className="muslim-button muslim-hero-cta">
            <span>Shop Clothing</span>
            <ArrowUpLeft aria-hidden="true" />
          </Link>
        </div>
      </section>

      <section className="muslim-arrivals-section" aria-labelledby="arrivals-title">
        <div className="muslim-section-heading">
          <h2 id="arrivals-title" className="muslim-arrivals-title">Shop New Arrivals</h2>
          <Link to="/catalog" className="muslim-view-all">
            <span dir="ltr">View all</span>
            <ArrowUpLeft aria-hidden="true" />
          </Link>
        </div>
        {isPending ? (
          <ul className="muslim-home-grid" aria-busy="true">
            {SKELETONS.map((item) => (
              <li key={item} className="muslim-home-card">
                <div className="muslim-home-card-media animate-pulse bg-sand/40" />
                <div className="muslim-home-card-body">
                  <div className="h-3.5 w-2/3 animate-pulse rounded bg-sand/50" />
                  <div className="mt-2 h-3 w-1/3 animate-pulse rounded bg-sand/50" />
                </div>
              </li>
            ))}
          </ul>
        ) : products.length > 0 ? (
          <ul className="muslim-home-grid">
            {expandProductColors(products.slice(0, 3)).slice(0, 6).map(({ product, color }, index) => (
              <ProductCard
                key={`${product.slug}-${color ?? 'default'}`}
                product={product}
                fixedColor={color}
                eager={index < 3}
              />
            ))}
          </ul>
        ) : (
          <p className="muslim-arrivals-empty">لا توجد منتجات متاحة حاليًا.</p>
        )}
      </section>

      <HomeOffers />
    </div>
  )
}

