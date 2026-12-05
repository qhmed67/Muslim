import { ArrowUpLeft, Check, CircleDot, PackageCheck, ShoppingBag } from 'lucide-react'
import { Link } from 'react-router'
import { useProducts } from '../catalog/api'
import { ProductCard } from '../../components/ProductCard'

const COLOR_STRIP = [
  { key: 'natural', tone: '#D8C9B0' },
  { key: 'olive', tone: '#5B6341' },
  { key: 'black', tone: '#1A1A1A' },
  { key: 'rust', tone: '#A0522D' },
  { key: 'orange', tone: '#FB5B03' },
]

function ProductLoading() {
  return (
    <ul className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4 lg:gap-6" aria-busy="true">
      {[0, 1, 2, 3].map((item) => (
        <li key={item}>
          <div className="aspect-[4/5] animate-pulse rounded-2xl bg-sand/60" />
          <div className="mt-3 h-4 w-2/3 animate-pulse rounded bg-sand/60" />
          <div className="mt-2 h-3 w-1/3 animate-pulse rounded bg-sand/60" />
        </li>
      ))}
    </ul>
  )
}

export default function HomePage() {
  const { data: products = [], isPending } = useProducts()

  return (
    <div className="bg-bone text-coal">
      <section className="muslim-hero" aria-labelledby="home-title">
        <picture className="muslim-hero-picture">
          <source
            type="image/webp"
            media="(min-width: 1000px)"
            srcSet="/brand/hero-1400.webp 1400w"
            sizes="100vw"
          />
          <source type="image/webp" srcSet="/brand/hero-900.webp 900w" sizes="100vw" />
          <img
            src="/brand/hero.jpg"
            alt="هوديز بألوان ترابية معلقة على حامل في استوديو دافئ"
            width="1632"
            height="912"
            fetchPriority="high"
          />
        </picture>
        <div className="muslim-hero-wash" aria-hidden="true" />
        <div className="muslim-hero-content" dir="ltr">
          <p className="muslim-hero-eyebrow">WEAR YOUR FAITH WITH PRIDE</p>
          <h1 id="home-title">Modest Comfort<br />for Everyday<br />Life.</h1>
          <p className="muslim-hero-copy">
            A new chapter in modest everyday wear.
          </p>
          <Link to="/catalog" className="muslim-button muslim-hero-cta">
            Shop Hoodies <ArrowUpLeft aria-hidden="true" />
          </Link>
          <p className="muslim-script-note">Peace, Comfort, Style</p>
        </div>
        <div className="muslim-hero-caption" dir="ltr">
          MUSLIM <span aria-hidden="true">·</span> HOODIE EDITION
        </div>
      </section>

      <section className="muslim-discovery-section" aria-label="ألوان الهوية">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-5 px-4 sm:px-6">
          <div>
            <p className="muslim-kicker">A considered palette</p>
            <h2 className="muslim-section-title">The MUSLIM palette</h2>
          </div>
          <div className="muslim-color-options" aria-hidden="true">
            {COLOR_STRIP.map(({ key, tone }) => (
              <span key={key} className="muslim-color-option" title={key}>
                <span style={{ backgroundColor: tone }} />
              </span>
            ))}
          </div>
          <Link to="/catalog" className="muslim-text-link">
            تصفّح الكتالوج <ArrowUpLeft aria-hidden="true" />
          </Link>
        </div>
      </section>

      <section className="muslim-trust-strip" aria-label="معلومات الطلب">
        <div><PackageCheck aria-hidden="true" /><span>ألوان متعددة حسب المنتج</span></div>
        <div><CircleDot aria-hidden="true" /><span>تسعير واضح حسب الكمية</span></div>
        <div><ShoppingBag aria-hidden="true" /><span>طلب سهل وواضح</span></div>
        <div><Check aria-hidden="true" /><span>التأكيد بعد مراجعة الطلب</span></div>
      </section>

      <section className="muslim-arrivals-section">
        <div className="muslim-section-heading">
          <div>
            <p className="muslim-kicker">كتالوج المتجر الحالي</p>
            <h2 className="muslim-section-title">Available Products</h2>
          </div>
          <Link to="/catalog" className="muslim-text-link">
            كل المنتجات <ArrowUpLeft aria-hidden="true" />
          </Link>
        </div>
        <p className="muslim-catalog-note">
          كتالوج المنتجات لم يُحدّث بعد ليتضمن منتجات MUSLIM؛ التفاصيل والأسعار المعروضة هي بيانات المنتجات الحالية.
        </p>
        {isPending ? (
          <ProductLoading />
        ) : products.length > 0 ? (
          <ul className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4 lg:gap-6">
            {products.slice(0, 4).map((product) => <ProductCard key={product.slug} product={product} />)}
          </ul>
        ) : (
          <p className="mt-8 rounded-2xl bg-white/60 p-6 text-sm text-coal/60">
            لا توجد منتجات متاحة حاليًا.
          </p>
        )}
      </section>
    </div>
  )
}
