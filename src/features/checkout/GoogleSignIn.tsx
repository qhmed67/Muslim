import { useState } from 'react'
import { signInWithGoogle } from './customerAuth'

type GoogleSignInProps = {
  /** Explains what the sign-in unlocks, e.g. بطاقة الطلب. */
  reason: string
}

/**
 * Google-only checkpoint shown before an order can be placed. The brand has no
 * password accounts for customers, so Google is the single identity provider.
 */
export function GoogleSignIn({ reason }: GoogleSignInProps) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onClick() {
    setBusy(true)
    setError(null)
    const result = await signInWithGoogle()
    if (result.error) {
      setError('الدخول بجوجل مش اتوفق. جرّب تاني.')
      setBusy(false)
    }
    // On success the browser navigates to Google, so `busy` stays true.
  }

  return (
    <div className="border border-sand bg-white p-1">
      <div className="border border-dashed border-coal/20 px-5 py-6">
        <h2 className="text-lg font-semibold">سجّل دخول بجوجل الأول</h2>
        <p className="mt-2 text-sm leading-7 text-coal/60">
          عشان نكمّل طلبك، سجّل دخول بحساب جوجل. {reason}
        </p>
        <button
          type="button"
          onClick={onClick}
          disabled={busy}
          className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 bg-coal px-6 text-sm text-bone disabled:opacity-60 sm:w-auto"
        >
          <svg viewBox="0 0 48 48" aria-hidden className="h-5 w-5 shrink-0">
            <path fill="#fff" d="M24 4a20 20 0 1 0 13.6 34.6l-4.7-3.5A14 14 0 0 1 24 10c3.3 0 6.3 1.1 8.7 3l4-4A20 20 0 0 0 24 4Z" opacity=".9" />
            <circle cx="24" cy="24" r="6" fill="#fff" opacity=".9" />
          </svg>
          {busy ? 'جاري التحويل لجوجل…' : 'كمّل بجوجل'}
        </button>
        {error && <p role="alert" className="mt-3 text-xs text-clay">{error}</p>}
        <p className="mt-4 text-[11px] leading-6 text-coal/45">
          بنستخدم اسمك وإيميلك لإرسال تأكيد الطلب فقط. مش بنحفظ أي كلمة سر.
        </p>
      </div>
    </div>
  )
}
