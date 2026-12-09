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
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white">
            <svg viewBox="0 0 48 48" aria-hidden className="h-4 w-4">
              <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
              <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
              <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
              <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
            </svg>
          </span>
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
