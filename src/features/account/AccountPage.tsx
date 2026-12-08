import { Link, useLocation } from 'react-router'
import { Money } from '../../components/Money'
import { GoogleSignIn } from '../checkout/GoogleSignIn'
import { useCustomerSession } from '../checkout/customerAuth'
import { formatWeight } from '../delivery/types'
import { colorLabel } from '../catalog/colors'
import {
  CUSTOMER_STATUS_LABEL,
  CUSTOMER_STATUS_NOTE,
  failedByPolicy,
  isTerminal,
  timelineFor,
  useMyOrders,
  type CustomerOrder,
} from './api'

/**
 * The customer's own page: who he is signed in as, and what happened to his orders.
 *
 * The status line is the point of the screen. The database has ten statuses, but a
 * customer only wants to know where his hoodie is — so each order renders as a
 * five-step line (received → confirmed → preparing → with the courier → delivered),
 * with cancelled and expired shown as a terminal note instead of a position on it.
 */

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat('ar-EG', {
    dateStyle: 'medium',
    timeStyle: 'short',
    calendar: 'gregory',
    numberingSystem: 'latn',
    timeZone: 'Africa/Cairo',
  }).format(new Date(iso))
}

/**
 * Two state colours only: red for an order that ended badly, green for one that
 * arrived. Everything still in flight stays neutral — it is neither yet, and painting
 * it a third colour would weaken what red and green mean.
 */
function StatusPill({ status }: { status: CustomerOrder['status'] }) {
  const tone = isTerminal(status)
    ? 'border-red-600/40 bg-red-600/10 text-red-800'
    : status === 'delivered'
      ? 'border-green-600/40 bg-green-600/10 text-green-800'
      : 'border-coal/20 bg-coal/5 text-coal'
  return (
    <span className={`inline-flex shrink-0 items-center border px-2.5 py-1 text-[10px] font-semibold leading-none ${tone}`}>
      {CUSTOMER_STATUS_LABEL[status]}
    </span>
  )
}

function StatusTimeline({ order }: { order: CustomerOrder }) {
  const steps = timelineFor(order.status)

  if (!steps) {
    return (
      <p className="mt-3 border-s-2 border-rose-300 bg-rose-50/60 px-3 py-2 text-xs leading-6 text-rose-900">
        {CUSTOMER_STATUS_NOTE[order.status]}
      </p>
    )
  }

  return (
    <ol className="mt-4 flex items-start gap-1" aria-label="مراحل الطلب">
      {steps.map((step, index) => (
        <li key={step.key} className="flex flex-1 flex-col items-center gap-1.5 text-center">
          <div className="flex w-full items-center">
            <span className={`h-px flex-1 ${index === 0 ? 'bg-transparent' : step.done || step.current ? 'bg-coal' : 'bg-sand'}`} />
            <span
              aria-current={step.current ? 'step' : undefined}
              className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border text-[9px] font-bold ${
                step.done
                  ? 'border-coal bg-coal text-bone'
                  : step.current
                    ? 'border-coal bg-bone text-coal ring-2 ring-coal/15'
                    : 'border-sand bg-bone text-coal/30'
              }`}
            >
              {step.done ? '✓' : index + 1}
            </span>
            <span className={`h-px flex-1 ${index === steps.length - 1 ? 'bg-transparent' : step.done ? 'bg-coal' : 'bg-sand'}`} />
          </div>
          <span className={`text-[9px] leading-4 ${step.current ? 'font-semibold text-coal' : 'text-coal/50'}`}>
            {step.label}
          </span>
        </li>
      ))}
    </ol>
  )
}

function OrderCard({ order }: { order: CustomerOrder }) {
  const items = order.order_items ?? []
  const weight = order.delivery_weight_grams

  return (
    <article className="border border-sand bg-white">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-sand px-4 py-3">
        <div className="min-w-0">
          <p className="font-mono text-sm font-bold" dir="ltr">
            {order.code}
          </p>
          <p className="mt-0.5 text-[11px] text-coal/50">{formatDate(order.created_at)}</p>
        </div>
        <StatusPill status={order.status} />
      </header>

      <div className="px-4 py-3">
        <p className="text-xs leading-6 text-coal/70">{CUSTOMER_STATUS_NOTE[order.status]}</p>
        <StatusTimeline order={order} />

        <ul className="mt-4 space-y-2 border-t border-sand pt-3">
          {items.map((item) => {
            const variant = [item.variant?.size, item.variant?.color ? colorLabel(item.variant.color) : null]
              .filter(Boolean)
              .join(' · ')
            return (
              <li key={item.id} className="flex items-start justify-between gap-3 text-xs">
                <span className="min-w-0">
                  <span className="font-semibold">{item.qty}×</span> {item.product_name}
                  {variant && <span className="text-coal/50"> — {variant}</span>}
                </span>
                <span className="shrink-0 font-mono text-[11px]">
                  <Money piasters={item.line_total_piasters ?? item.unit_price_piasters * item.qty} />
                </span>
              </li>
            )
          })}
        </ul>

        <dl className="mt-3 space-y-1 border-t border-sand pt-3 text-xs">
          <div className="flex justify-between">
            <dt className="text-coal/55">المنتجات</dt>
            <dd className="font-semibold">
              <Money piasters={order.subtotal_piasters} />
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-coal/55">
              التوصيل
              {order.delivery_fee_configured && weight ? (
                <span className="text-coal/40"> · {formatWeight(weight)}</span>
              ) : null}
            </dt>
            <dd className="font-semibold">
              {order.delivery_fee_configured ? (
                <Money piasters={order.delivery_fee_piasters} />
              ) : (
                <span className="font-normal text-coal/50">يتأكد بالتواصل</span>
              )}
            </dd>
          </div>
          <div className="flex justify-between border-t border-sand pt-2 text-sm">
            <dt className="font-semibold">
              {order.payment_mode === 'cod' ? 'المبلغ عند الاستلام' : 'إجمالي الطلب'}
            </dt>
            <dd className="font-semibold">
              <Money piasters={order.total_piasters} />
            </dd>
          </div>
        </dl>

        <p className="mt-3 text-[11px] leading-5 text-coal/50">
          {order.governorate}
          {order.city_area ? `، ${order.city_area}` : ''}
          {order.address ? `، ${order.address}` : ''}
        </p>
      </div>
    </article>
  )
}

function ProfileCard() {
  const { session } = useCustomerSession()
  if (!session) return null

  const name = session.fullName?.trim() || session.email?.split('@')[0] || 'عميل MUSLIM'

  return (
    <section className="border border-sand bg-white p-5">
      <h2 className="text-[10px] font-semibold uppercase tracking-[0.18em] text-coal/45">بياناتي</h2>
      <p className="mt-3 text-lg font-semibold">{name}</p>
      {session.email && (
        <p className="mt-1 font-mono text-xs text-coal/60" dir="ltr">
          {session.email}
        </p>
      )}
      <p className="mt-4 border-s-2 border-clay/60 bg-bone/60 px-3 py-2 text-[11px] leading-6 text-coal/60">
        بنستخدم حساب جوجل بتاعك للدخول. مفيش كلمة سر عندنا، ومش بنطلب منك حاجة تانية.
      </p>
      <Link to="/catalog" className="mt-4 inline-flex min-h-11 items-center bg-coal px-5 text-xs font-semibold text-bone">
        كمّل تسوّق
      </Link>
    </section>
  )
}

export default function AccountPage() {
  const { pathname } = useLocation()
  const { session, ready } = useCustomerSession()
  const orders = useMyOrders(Boolean(session))
  const showProfile = pathname.endsWith('/profile')
  // A refused read is either "the schema is behind" or "the connection dropped".
  // Blaming the account for the first one is noise, so say which it was.
  const ordersPermissionRefused = failedByPolicy(orders.error)

  if (!ready) {
    return (
      <section className="mx-auto max-w-[900px] px-4 py-16">
        <p className="text-sm text-coal/50">لحظة…</p>
      </section>
    )
  }

  if (!session) {
    return (
      <section className="mx-auto max-w-[620px] px-4 py-12 sm:px-6 lg:py-16">
        <header className="mb-6">
          <p className="text-xs text-kraft-700">MUSLIM · حسابي</p>
          <h1 className="mt-2 text-3xl font-semibold">سجّل دخولك</h1>
          <p className="mt-2 text-sm leading-7 text-coal/60">
            بحساب جوجل تقدر تتابع طلباتك وتعرف وصلت فين، من غير ما تدوّر على رقم الطلب.
          </p>
        </header>
        <GoogleSignIn reason="وهتلاقي كل طلباتك وحالتها هنا." />
      </section>
    )
  }

  const list = orders.data ?? []

  return (
    <section className="mx-auto max-w-[1000px] px-4 py-10 sm:px-6 lg:py-14">
      <header className="mb-7 border-b border-sand pb-5">
        <p className="text-xs text-kraft-700">MUSLIM · حسابي</p>
        <h1 className="mt-2 text-3xl font-semibold">{showProfile ? 'بياناتي' : 'طلباتي'}</h1>
        <nav className="mt-4 flex gap-4 text-sm" aria-label="أقسام الحساب">
          <Link
            to="/account"
            aria-current={!showProfile ? 'page' : undefined}
            className={!showProfile ? 'border-b-2 border-coal pb-1 font-semibold' : 'pb-1 text-coal/55 hover:text-coal'}
          >
            الطلبات
          </Link>
          <Link
            to="/account/profile"
            aria-current={showProfile ? 'page' : undefined}
            className={showProfile ? 'border-b-2 border-coal pb-1 font-semibold' : 'pb-1 text-coal/55 hover:text-coal'}
          >
            البيانات
          </Link>
        </nav>
      </header>

      {showProfile ? (
        <div className="max-w-[520px]">
          <ProfileCard />
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px] lg:items-start">
          <div className="space-y-4">
            {orders.isPending && <p className="text-sm text-coal/50">بنجيب طلباتك…</p>}

            {orders.isError && (
              <p role="alert" className="border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                {ordersPermissionRefused
                  ? 'مش قادرين نجيب طلباتك دلوقتي. جرّب تحديث الصفحة. لو الموضوع متكرر، المشكلة في إعدادات الموقع مش في حسابك.'
                  : 'مش قادرين نجيب طلباتك دلوقتي. جرّب تحديث الصفحة. اتأكد إن الإنترنت شغال.'}
              </p>
            )}

            {!orders.isPending && !orders.isError && list.length === 0 && (
              <div className="border border-dashed border-sand p-10 text-center">
                <p className="text-sm text-coal/60">لسه مفيش طلبات على الحساب ده.</p>
                <Link
                  to="/catalog"
                  className="mt-4 inline-flex min-h-11 items-center bg-coal px-6 text-xs font-semibold text-bone"
                >
                  اختار هودي
                </Link>
              </div>
            )}

            {list.map((order) => (
              <OrderCard key={order.id} order={order} />
            ))}
          </div>

          <aside className="lg:sticky lg:top-24">
            <ProfileCard />
          </aside>
        </div>
      )}
    </section>
  )
}
