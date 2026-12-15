import { Link } from 'react-router'
import { ProductCard } from '../../components/ProductCard'
import { expandProductColors } from '../../components/productCards'
import { useProducts } from '../catalog/api'
import { usePublicConfig, whatsappLink } from '../config/api'

function PageIntro({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string
  title: string
  children?: React.ReactNode
}) {
  return (
    <section className="border-b border-sand">
      <div className="mx-auto max-w-[1400px] px-4 py-14 sm:px-6 lg:py-20">
        <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-kraft-700">
          {eyebrow}
        </p>
        <h1 className="mt-4 max-w-[22ch] text-[clamp(2.4rem,6vw,4.5rem)] font-bold leading-[1.02] tracking-[-0.03em]">
          {title}
        </h1>
        {children && (
          <div className="mt-6 max-w-[56ch] text-sm leading-8 text-coal/60">
            {children}
          </div>
        )}
      </div>
    </section>
  )
}

export function PortfolioPage() {
  const { data: products = [], isPending } = useProducts()
  return (
    <div className="bg-bone text-coal">
      <PageIntro eyebrow="MUSLIM · CLOTHING" title="اختار القطعة المناسبة.">
        تصفح تشكيلة الملابس المتاحة واختر المقاس واللون.
      </PageIntro>
      <section className="mx-auto max-w-[1400px] px-4 py-12 sm:px-6 lg:py-16">
        {isPending ? (
          <p aria-busy="true">بنحمّل المنتجات…</p>
        ) : (
          <ul className="grid grid-cols-2 gap-4 lg:grid-cols-3 lg:gap-6">
            {expandProductColors(products).map(({ product, color }) => (
              <ProductCard key={`${product.slug}-${color ?? 'default'}`} product={product} fixedColor={color} />
            ))}
          </ul>
        )}
        <div className="mt-14 flex flex-wrap items-center justify-between gap-6 border-t border-sand pt-10">
          <p className="max-w-[34ch] text-xl font-bold leading-snug">
            اكتشف تشكيلة MUSLIM.
          </p>
          <Link
            to="/catalog"
            className="inline-flex min-h-12 items-center border border-coal/25 px-7 text-sm"
          >
            تسوّق الآن
          </Link>
        </div>
      </section>
    </div>
  )
}

const VALUES = [
  { title: 'هوية هادئة', body: 'MUSLIM بهوية بصرية بسيطة ودافئة.' },
  { title: 'اختيارات واضحة', body: 'اختر الموديل واللون والمقاس قبل الطلب.' },
  {
    title: 'دفع عند الاستلام',
    body: 'يتم التواصل هاتفياً لتأكيد الطلب والتوصيل.',
  },
]

export function AboutPage() {
  return (
    <div className="bg-bone text-coal">
      <PageIntro eyebrow="About MUSLIM" title="ملابس للحياة اليومية.">
        MUSLIM متجر ملابس يقدم تشكيلة متنوعة باختيارات متعددة. تفاصيل الخامات
        والمقاسات ستُحدّث عند اعتماد بيانات المنتجات.
      </PageIntro>
      <section className="mx-auto max-w-[1400px] px-4 py-14 sm:px-6 lg:py-20">
        <h2 className="text-3xl font-bold">Peace, Comfort, Style.</h2>
        <p className="mt-5 max-w-[48ch] text-sm leading-8 text-coal/60">
          اكتشف الموديلات المتاحة واختر المقاس واللون المناسبين. الدفع نقداً عند
          الاستلام.
        </p>
      </section>
      <section className="bg-coal text-bone">
        <div className="mx-auto max-w-[1400px] px-4 py-14 sm:px-6 lg:py-20">
          <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-bone/40">
            Our direction
          </p>
          <ul className="mt-8 grid gap-8 sm:grid-cols-3">
            {VALUES.map((value, i) => (
              <li key={value.title} className="border-t border-white/15 pt-5">
                <span className="font-mono text-[11px] text-bone/40">
                  0{i + 1}
                </span>
                <h3 className="mt-3 text-lg font-bold">{value.title}</h3>
                <p className="mt-2 text-sm leading-7 text-bone/55">
                  {value.body}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <section className="mx-auto max-w-[1400px] px-4 py-14 sm:px-6 lg:py-20">
        <div className="flex flex-wrap items-center justify-between gap-6">
          <h2 className="text-3xl font-bold">اكتشف تشكيلة MUSLIM.</h2>
          <Link
            to="/catalog"
            className="inline-flex min-h-12 items-center bg-coal px-7 text-sm text-bone"
          >
            شوف المنتجات
          </Link>
        </div>
      </section>
    </div>
  )
}

export function ContactPage() {
  const { data } = usePublicConfig()
  const link = whatsappLink(
    data?.whatsappNumber ?? null,
    'عايز أستفسر عن منتجات MUSLIM',
  )
  return (
    <div className="bg-bone text-coal">
      <PageIntro eyebrow="Get in touch" title="تواصل مع MUSLIM.">
        للاستفسار عن المنتجات أو رسوم التوصيل، تواصل معنا عبر واتساب.
      </PageIntro>
      <section className="mx-auto grid max-w-[1400px] gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[1.2fr_0.8fr] lg:gap-16 lg:py-20">
        <div>
          <h2 className="text-2xl font-bold">تواصل معنا</h2>
          {link ? (
            <a
              href={link}
              target="_blank"
              rel="noreferrer"
              className="mt-5 inline-flex min-h-13 items-center gap-3 bg-[#25D366] px-7 text-sm font-semibold text-[#052e16]"
            >
              افتح محادثة واتساب
            </a>
          ) : (
            <p className="mt-3 text-sm text-coal/50">
              قناة واتساب غير متاحة حاليًا.
            </p>
          )}
          <div className="mt-10 border-t border-sand pt-6">
            <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-kraft-700">
              قبل الطلب
            </p>
            <p className="mt-4 text-sm leading-7 text-coal/60">
              رسوم التوصيل تتأكد هاتفياً عند تأكيد الطلب.
            </p>
          </div>
        </div>
        <div className="border border-sand p-6">
          <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-kraft-700">
            معلومات المتجر
          </p>
          <dl className="mt-4 space-y-4 text-sm">
            <div>
              <dt className="text-xs text-coal/40">المنتجات</dt>
              <dd className="mt-1">تشكيلة MUSLIM</dd>
            </div>
            <div>
              <dt className="text-xs text-coal/40">قناة التواصل</dt>
              <dd className="mt-1">واتساب المتجر حسب الإعدادات</dd>
            </div>
            <div>
              <dt className="text-xs text-coal/40">الدفع</dt>
              <dd className="mt-1">نقداً عند الاستلام</dd>
            </div>
            <div>
              <dt className="text-xs text-coal/40">فيسبوك</dt>
              <dd className="mt-1 text-coal/50">
                لم يُضف رابط اجتماعي معتمد بعد.
              </dd>
            </div>
          </dl>
        </div>
      </section>
    </div>
  )
}

export function PrivacyPage() {
  return (
    <div className="bg-bone text-coal">
      <PageIntro eyebrow="Privacy" title="سياسة الخصوصية">
        بنستخدم بيانات الطلب (الاسم، الرقم، العنوان) لتنفيذ الطلب والتواصل معاك.
      </PageIntro>
      <section className="mx-auto max-w-[1400px] px-4 py-12 sm:px-6 lg:py-16">
        <div className="grid gap-8 lg:grid-cols-[0.45fr_1fr] lg:gap-16">
          <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-kraft-700">
            MUSLIM — Privacy
          </p>
          <div className="max-w-[68ch] space-y-8 text-sm leading-8 text-coal/60">
            <div>
              <h2 className="text-lg font-bold text-coal">
                البيانات اللي بنحفظها
              </h2>
              <p className="mt-2">
                اسمك، رقم الموبايل، المحافظة والعنوان، وتفاصيل الطلب. نستخدمها
                لمتابعة الطلب والتوصيل.
              </p>
            </div>
            <div>
              <h2 className="text-lg font-bold text-coal">مدة الاحتفاظ</h2>
              <p className="mt-2">
                بنحتفظ ببيانات الطلب للمراجعة والمتابعة. لو عايز نحذف بياناتك،
                كلمنا على واتساب وهنراجع الطلب.
              </p>
            </div>
            <div>
              <h2 className="text-lg font-bold text-coal">
                ملفات تعريف الارتباط
              </h2>
              <p className="mt-2">
                الموقع بيحفظ سلة التسوق على جهازك عشان تفضل موجودة لو رجعت تاني.
              </p>
            </div>
            <div>
              <h2 className="text-lg font-bold text-coal">تواصل</h2>
              <p className="mt-2">
                لاستفسارات الخصوصية، استخدم صفحة{' '}
                <Link
                  to="/contact"
                  className="text-coal underline underline-offset-4"
                >
                  اتصل بنا
                </Link>
                .
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
