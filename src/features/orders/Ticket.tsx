import { useState } from 'react'
import { BrandMark } from '../../components/BrandLogo'
import { Money } from '../../components/Money'
import { copyText } from '../../lib/clipboard'
import { formatMoney } from '../../lib/money'
import { colorLabel } from '../catalog/colors'
import type { PaymentMethod } from '../config/api'
import type { OrderStatus, TicketItem } from './types'

type TicketProps = {
  code: string | null
  items: TicketItem[]
  subtotalPiasters: number
  /** The customer's shipping price; null means it is confirmed by phone. */
  deliveryFeePiasters: number | null
  deliveryConfigured: boolean
  paymentMethods: PaymentMethod[]
  status?: OrderStatus
  expiresAt?: string | null
  businessHours?: string | null
  trackingUrl?: string | null
  helpUrl?: string | null
  preview?: boolean
}

/**
 * Where to send the money. Always open, and above the buttons: the customer comes to
 * this card to copy an account, so making them tap an arrow first was backwards.
 */
function TransferAccounts({ methods }: { methods: PaymentMethod[] }) {
  if (methods.length === 0) return null
  return (
    <div className="mt-3 border border-dashed border-kraft-400 px-3 py-2">
      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-kraft-700">حوّل على</p>
      <ul className="mt-2 space-y-3">
        {methods.map((method) => {
          const link = method.note && /^https?:\/\//.test(method.note) ? method.note : null
          return (
            <li key={method.label + method.number} className="text-xs">
              <p className="font-semibold">{method.label}</p>
              <div className="mt-1 flex items-center justify-between gap-2">
                <span className="min-w-0 truncate font-mono text-sm font-bold [unicode-bidi:isolate]" dir="ltr">
                  {method.number}
                </span>
                <CopyButton value={method.number} label={method.label} />
              </div>
              {method.holder && <p className="mt-1 text-kraft-700">{method.holder}</p>}
              {link ? (
                <a
                  href={link}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 flex min-h-10 items-center justify-center gap-2 rounded-md border border-kraft-400 text-xs font-semibold"
                >
                  افتح {method.label} ↗
                </a>
              ) : (
                method.note && <p className="mt-1 text-kraft-700">{method.note}</p>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      onClick={async () => {
        const ok = await copyText(value)
        if (!ok) return
        setCopied(true)
        window.setTimeout(() => setCopied(false), 1600)
      }}
      className="min-h-9 rounded-md border border-kraft-200 px-2 py-1 text-xs text-ink-900"
      aria-label={`نسخ ${label}`}
    >
      {copied ? 'تم النسخ' : 'نسخ'}
    </button>
  )
}

function formatExpiry(value: string | null | undefined): string | null {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  // Arabic month + Latin digits reads correctly in an RTL line; forcing dir="ltr"
  // scrambles the AM/PM marker and the date separators.
  return new Intl.DateTimeFormat('ar-EG', {
    dateStyle: 'medium',
    timeStyle: 'short',
    calendar: 'gregory',
    numberingSystem: 'latn',
    timeZone: 'Africa/Cairo',
  }).format(date)
}

export function Ticket({
  code,
  items,
  subtotalPiasters,
  deliveryFeePiasters,
  deliveryConfigured,
  paymentMethods,
  status = 'awaiting_payment',
  expiresAt,
  businessHours,
  trackingUrl,
  helpUrl,
  preview = false,
}: TicketProps) {
  const expiry = formatExpiry(expiresAt)
  const totalPiasters = subtotalPiasters + (deliveryConfigured && deliveryFeePiasters ? deliveryFeePiasters : 0)
  // The whole amount is due on delivery, so the figure to pay is the total, not a
  // deposit. With no shipping price there is no total yet — say so plainly.
  const dueNow = deliveryConfigured ? formatMoney(totalPiasters) : null

  return (
    // Full width on a phone, a receipt-width card above it. No fixed 360px box: that
    // pushed the tape past the screen edge on small phones.
    // The teeth are a CSS mask, so anything behind the paper shows through them. The
    // watch wrapper gives the ticket its own bone backing instead of the page text.
    <div className="mx-auto w-full max-w-[360px] bg-bone px-1 py-2 print:bg-transparent print:p-0">
    <div className="ticket-shadow" data-print="ticket">
      <article className="ticket-paper px-4 py-6 text-ink-900 sm:px-5">
        <header className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
          <div className="flex items-center gap-2">
            <BrandMark size={30} />
            <div>
              <p className="text-sm font-bold leading-tight">MUSLIM</p>
              <p className="text-[11px] leading-tight text-kraft-700">تذكرة طلب</p>
            </div>
          </div>
          <div className="text-end">
            <p className="text-[11px] text-kraft-700">{preview ? 'معاينة' : 'رقم الطلب'}</p>
            {/* The code is Latin+digits only: isolate it so the dash and letters never
                reorder against the Arabic label beside it. */}
            <p className="font-mono text-sm font-bold [unicode-bidi:isolate]" dir="ltr">
              {code ?? '—'}
            </p>
          </div>
        </header>

        <div className="my-4 border-t border-dashed border-kraft-400" />

        <ul className="space-y-2 text-sm">
          {items.map((item, index) => (
            <li key={`${item.name}-${item.color ?? ''}-${index}`} className="min-w-0">
              <div className="flex items-start justify-between gap-2">
                <span className="min-w-0 leading-snug">{item.name}</span>
                <span className="shrink-0 font-mono [unicode-bidi:isolate]" dir="ltr">
                  ×{item.qty}
                </span>
              </div>
              <div className="mt-0.5 flex items-baseline justify-between gap-2 text-xs text-kraft-700">
                <span className="min-w-0">
                  {item.color ? colorLabel(item.color) : ''}
                  {item.weightGrams ? ' · ' + item.weightGrams * item.qty + ' جرام' : ''}
                </span>
                <Money piasters={item.unitPricePiasters} />
              </div>
            </li>
          ))}
        </ul>

        <div className="my-4 border-t border-dashed border-kraft-400" />

        {/* السعر + قيمة الشحن = الإجمالي — read top to bottom in that order. */}
        <dl className="space-y-1.5 text-sm">
          <div className="flex items-baseline justify-between gap-2">
            <dt className="text-kraft-700">السعر</dt>
            <dd><Money piasters={subtotalPiasters} /></dd>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <dt className="text-kraft-700">قيمة الشحن</dt>
            <dd className="text-end">
              {deliveryConfigured ? (
                <Money piasters={deliveryFeePiasters ?? 0} />
              ) : (
                <span className="text-xs leading-5">سيتم التواصل معك بشأن مصاريف الشحن</span>
              )}
            </dd>
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2 border-t border-dashed border-kraft-400 pt-2 text-base font-bold">
            <dt>الإجمالي</dt>
            <dd>
              {deliveryConfigured ? (
                <Money piasters={totalPiasters} />
              ) : (
                <span className="text-sm">السعر فقط لحد ما نحدد الشحن</span>
              )}
            </dd>
          </div>
        </dl>

        <div className="my-4 border-t border-dashed border-kraft-400" />

        <section aria-labelledby="ticket-payment">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="ticket-payment" className="text-sm font-bold">
              الدفع
            </h2>
            <span className="rounded-full border border-dashed border-kraft-400 px-2 py-0.5 text-[10px] text-kraft-700">
              عند الاستلام
            </span>
          </div>

          <p className="mt-2 text-xs leading-6 text-kraft-700">
            {dueNow ? (
              <>
                قيمة الدفع <b className="font-mono [unicode-bidi:isolate]" dir="ltr">{dueNow}</b> — ابعتها لنا على
                واتساب، وتقدر كمان تحتفظ بصورة للتذكرة. هنراجع ونأكد عليك في أقرب وقت، سواء
                بعتت أو مبعتناش، عشان نأكد معاك.
              </>
            ) : (
              <>
                ابعتها لنا على واتساب، أو احتفظ بصورة للتذكرة. هنراجع ونأكد عليك في أقرب وقت، سواء
                بعتت أو مبعتناش، عشان نأكد معاك.
              </>
            )}
          </p>

          <TransferAccounts methods={paymentMethods} />

          <div className="mt-3 grid gap-2" data-print-hide>
            {helpUrl && (
              <a
                href={helpUrl}
                target="_blank"
                rel="noreferrer"
                className="flex min-h-11 items-center justify-center gap-2 rounded-md bg-secondary px-3 text-xs font-semibold text-secondary-foreground"
              >
                ابعت على واتساب ↗
              </a>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="flex min-h-11 items-center justify-center gap-2 rounded-md border border-kraft-400 px-3 text-xs font-semibold text-ink-900"
            >
              احفظ التذكرة صورة/PDF
            </button>
          </div>

        </section>

        <div className="my-4 border-t border-dashed border-kraft-400" />

        <div
          aria-hidden="true"
          className="mb-3 h-8 w-full text-ink-900 opacity-70"
          style={{
            backgroundImage:
              'repeating-linear-gradient(90deg, currentColor 0 2px, transparent 2px 4px, currentColor 4px 5px, transparent 5px 9px, currentColor 9px 12px, transparent 12px 14px)',
          }}
        />

        <div className="flex flex-wrap items-end justify-between gap-3 text-xs text-kraft-700">
          <div className="min-w-0">
            {expiry && (
              <p className="break-words">
                محجوز حتى: <span className="font-mono">{expiry}</span>
              </p>
            )}
            {businessHours && <p>{businessHours}</p>}
            <p className="mt-1">الأسعار تقديرية حتى تأكيد الطلب.</p>
          </div>
          {trackingUrl && !preview && (
            <div
              className="flex h-16 w-16 shrink-0 items-center justify-center border border-kraft-400 text-[10px] text-kraft-700"
              aria-label="رمز QR للطلب"
            >
              QR
            </div>
          )}
        </div>

        {status === 'paid' && (
          <p className="mt-4 -rotate-6 border-2 border-green-600 px-3 py-1 text-center text-lg font-bold text-green-600">
            تم الدفع
          </p>
        )}
      </article>
    </div>
    </div>
  )
}
