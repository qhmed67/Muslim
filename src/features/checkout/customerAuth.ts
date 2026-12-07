import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { hasBackend, supabase } from '../../lib/supabase'

/** Supabase OAuth provider name for Google. */
const GOOGLE_PROVIDER = 'google'

/**
 * The brand's own admin account also lives in Supabase auth, so it must never
 * satisfy the customer gate: ordering as an admin would attach staff identity to
 * a real order.
 */
const ADMIN_EMAIL = (import.meta.env.VITE_ADMIN_EMAIL as string | undefined) ?? 'admin@admin.muslim.app'

export function isAdminEmail(email: string | null): boolean {
  return Boolean(email) && email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()
}

export type CustomerSession = {
  userId: string
  email: string | null
  /** Name Google returned, if the account granted the profile scope. */
  fullName: string | null
  avatarUrl: string | null
}

function toSession(user: { id: string; email?: string | null; user_metadata?: Record<string, unknown> }): CustomerSession {
  const meta = user.user_metadata ?? {}
  const name = typeof meta.full_name === 'string' ? meta.full_name : typeof meta.name === 'string' ? meta.name : null
  const avatar = typeof meta.avatar_url === 'string' ? meta.avatar_url : null
  return { userId: user.id, email: user.email ?? null, fullName: name, avatarUrl: avatar }
}

/**
 * Where Google sends the customer back to.
 *
 * Supabase echoes `redirect_to` verbatim, so `window.location.href` used to
 * return the customer to whatever host they started on — including the
 * long-lived per-branch `muslim-*-…vercel.app` preview domain — and any query
 * string that was on the page. The OAuth round-trip always lands on the
 * canonical site's checkout instead, which is where the basket lives.
 */
/**
 * The store the customer is actually shopping in.
 *
 * `window.location.origin` is not good enough as a fallback: Vercel gives this
 * project a per-branch preview domain, and that domain can sit behind Vercel
 * Authentication, so signing in there lands the customer on a login wall.
 * Local development keeps its own origin; every deployed build returns to the
 * canonical store.
 */
const CANONICAL_STORE_URL = 'https://muslim-store.vercel.app'

function checkoutReturnUrl(): string {
  const configured = (import.meta.env.VITE_PUBLIC_SITE_URL as string | undefined)?.trim()
  const origin = window.location.origin
  const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
  const base = configured || (isLocal ? origin : CANONICAL_STORE_URL)
  return `${base.replace(/\/$/, '')}/checkout`
}

/**
 * Signs the customer in with Google through Supabase OAuth. The browser is
 * redirected to Google and back to `redirectTo`, so this never resolves on the
 * happy path — the session is picked up by `useCustomerSession` afterwards.
 */
export async function signInWithGoogle(): Promise<{ error: string | null }> {
  if (!hasBackend()) return { error: 'الدفع مش متاح حاليًا. جرّب بعد شوية.' }
  const { error } = await supabase.auth.signInWithOAuth({
    provider: GOOGLE_PROVIDER,
    options: { redirectTo: checkoutReturnUrl() },
  })
  return { error: error ? error.message : null }
}

export async function signOutCustomer(): Promise<void> {
  await supabase?.auth.signOut()
}

/**
 * Finishes a Google sign-in and puts the customer back on the checkout.
 *
 * The OAuth callback lands on whatever `redirect_to` Supabase honoured, and
 * that is not always `/checkout`: an unlisted redirect falls back to the
 * project's Site URL, and a dropped query string can leave the customer on the
 * home page. Only the checkout used to read the returning session, so every
 * other landing page left the code in the URL and the customer signed out.
 * Mounting this at the app root makes the exchange happen wherever we land.
 */
export function useAuthCallback() {
  const navigate = useNavigate()

  useEffect(() => {
    if (!hasBackend()) return
    const params = new URLSearchParams(window.location.search)
    const code = params.get('code')
    // A failed sign-in also has to be cleaned up, otherwise the error stays in
    // the address bar and fires again on every reload.
    const failed = params.has('error') || params.has('error_description')
    if (!code && !failed) return

    void (async () => {
      if (code) {
        const { data } = await supabase.auth.getSession()
        if (!data.session) await supabase.auth.exchangeCodeForSession(code).catch(() => null)
      }
      // The basket lives on the checkout, so that is where the customer belongs
      // once the handshake is done — wherever Google happened to drop them off.
      window.history.replaceState({}, '', '/checkout')
      navigate('/checkout', { replace: true })
    })()
  }, [navigate])
}

/**
 * Current signed-in customer, or null. Subscribes to Supabase auth changes so
 * the checkout unlocks the moment Google redirects back.
 */
export function useCustomerSession() {
  const [session, setSession] = useState<CustomerSession | null>(null)
  const [ready, setReady] = useState(!hasBackend())

  const accept = (session: { user: { id: string; email?: string | null; user_metadata?: Record<string, unknown> } } | null) =>
    session && !isAdminEmail(session.user.email ?? null) ? toSession(session.user) : null

  useEffect(() => {
    if (!hasBackend()) return
    let active = true
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return
        setSession(accept(data.session))
        setReady(true)
      })
      .catch(() => { if (active) setReady(true) })
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(accept(next))
      setReady(true)
    })
    return () => {
      active = false
      data.subscription.unsubscribe()
    }
  }, [])

  return { session, ready, configured: Boolean(supabase) }
}
