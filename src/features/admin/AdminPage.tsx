import { useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { BrandLogo, BrandMark } from '../../components/BrandLogo'
import { hasBackend, supabase } from '../../lib/supabase'
import { adminEmailFor } from './api'
import CategoriesSection from './CategoriesSection'
import DeliverySection from './DeliverySection'
import OffersSection from './OffersSection'
import OrdersSection from './OrdersSection'
import ProductsSection from './ProductsSection'

type AdminSession = { userId: string; email: string; name: string }

/**
 * The dashboard shell: login + admin gate, the header, and navigation between the
 * three sections. Orders keeps its own query and markup (OrdersSection); the
 * catalog sections live in their own files.
 */

const SECTIONS = [
  { id: 'orders', label: 'الطلبات', path: '/admin/orders' },
  { id: 'categories', label: 'الفئات', path: '/admin/categories' },
  { id: 'products', label: 'المنتجات', path: '/admin/products' },
  { id: 'offers', label: 'العروض', path: '/admin/offers' },
  { id: 'delivery', label: 'التوصيل', path: '/admin/delivery' },
] as const

type SectionId = (typeof SECTIONS)[number]['id']

const SECTION_IDS = SECTIONS.map((section) => section.id) as SectionId[]

function pathFor(section: SectionId): string {
  return SECTIONS.find((item) => item.id === section)?.path ?? '/admin/orders'
}

/** /admin and /admin/orders both mean the orders section (the original deep link). */
function sectionFromPath(pathname: string): SectionId {
  const segment = pathname.split('/').filter(Boolean)[1]
  return SECTION_IDS.includes(segment as SectionId) ? (segment as SectionId) : 'orders'
}

function mapAuthError(message: string): string {
  const value = message.toLowerCase()
  if (value.includes('invalid login')) return 'اسم المستخدم أو كلمة المرور غلط.'
  if (value.includes('email not confirmed')) return 'الحساب مش مفعّل. فعّله من لوحة Supabase.'
  if (value.includes('too many')) return 'محاولات كثيرة. استنى شوية وجرّب تاني.'
  return 'تعذّر تسجيل الدخول. جرّب تاني.'
}

function LoginScreen({
  error,
  onLogin,
}: {
  error: string | null
  onLogin: (username: string, password: string) => Promise<void>
}) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!username.trim() || !password) return
    setBusy(true)
    try {
      await onLogin(username, password)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-screen place-items-center bg-bone px-4 py-12 text-coal">
      <form
        onSubmit={submit}
        className="w-full max-w-sm border border-sand bg-white p-6 shadow-[0_1px_0_rgba(13,13,11,0.04)] sm:p-8"
      >
        <div className="mb-8 flex items-center justify-center">
          <BrandLogo />
        </div>

        <h1 className="text-center text-lg font-bold">لوحة الإدارة</h1>
        <p className="mt-1 text-center text-xs text-coal/55">ادخل ببريدك الإداري وكلمة المرور</p>

        <div className="mt-7 space-y-4">
          <div>
            <label htmlFor="admin-username" className="mb-1.5 block text-xs font-semibold">
              البريد الإلكتروني أو اسم المستخدم
            </label>
            <input
              id="admin-username"
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              dir="ltr"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              className="h-12 w-full rounded-none border border-sand bg-bone/40 px-3 text-sm outline-none transition-colors focus:border-coal"
              placeholder="you@example.com"
            />
          </div>

          <div>
            <label htmlFor="admin-password" className="mb-1.5 block text-xs font-semibold">
              كلمة المرور
            </label>
            <input
              id="admin-password"
              name="password"
              type="password"
              autoComplete="current-password"
              dir="ltr"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="h-12 w-full rounded-none border border-sand bg-bone/40 px-3 text-sm outline-none transition-colors focus:border-coal"
            />
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="mt-4 border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
          >
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={busy || !username.trim() || !password}
          className="mt-6 h-12 w-full bg-coal text-xs font-semibold uppercase tracking-[0.14em] text-bone transition-colors hover:bg-black disabled:opacity-40"
        >
          {busy ? 'بندخل…' : 'دخول'}
        </button>

        <p className="mt-5 text-center text-[10px] leading-5 text-coal/45">
          مفيش تسجيل جديد. الدخول للحسابات المضافة من Supabase فقط.
        </p>
        <a
          href="/"
          className="mt-4 block text-center text-[11px] font-medium text-clay underline-offset-4 hover:underline"
        >
          رجوع للمتجر
        </a>
      </form>
    </div>
  )
}

export default function AdminPage() {
  // The URL owns the active section, so the back button and a pasted link work.
  const location = useLocation()
  const navigate = useNavigate()
  const section = sectionFromPath(location.pathname)
  const queryClient = useQueryClient()
  const [session, setSession] = useState<AdminSession | null>(null)
  const [checking, setChecking] = useState(supabase !== null)
  const [authError, setAuthError] = useState<string | null>(
    supabase ? null : 'الموقع مش متظبط على قاعدة البيانات.',
  )

  const resolveAdmin = useCallback(async (userId: string, email: string) => {
    if (!hasBackend()) throw new Error('no-backend')
    const { data, error } = await supabase
      .from('admins')
      .select('name')
      .eq('user_id', userId)
      .maybeSingle()

    if (error) throw error
    if (!data) throw new Error('not-admin')

    const name =
      typeof (data as { name?: unknown }).name === 'string' && (data as { name: string }).name
        ? (data as { name: string }).name
        : email
    setSession({ userId, email, name })
  }, [])

  useEffect(() => {
    if (!hasBackend()) return

    let alive = true
    void supabase.auth.getSession().then(async ({ data }) => {
      const user = data.session?.user
      if (user) {
        try {
          await resolveAdmin(user.id, user.email ?? '')
        } catch {
          if (alive) setAuthError('الحساب ده مش أدمن. كلّم صاحب الموقع.')
        }
      }
      if (alive) setChecking(false)
    })

    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => {
      if (!next?.user) setSession(null)
    })

    return () => {
      alive = false
      listener.subscription.unsubscribe()
    }
  }, [resolveAdmin])

  function go(next: SectionId) {
    if (next === section) return
    navigate(pathFor(next))
  }

  const login = useCallback(
    async (username: string, password: string) => {
      if (!hasBackend()) return
      setAuthError(null)
      const { data, error } = await supabase.auth.signInWithPassword({
        email: adminEmailFor(username),
        password,
      })

      if (error) {
        setAuthError(mapAuthError(error.message))
        return
      }

      try {
        await resolveAdmin(data.user.id, data.user.email ?? adminEmailFor(username))
      } catch (error) {
        await supabase.auth.signOut()
        setAuthError(
          error instanceof Error && error.message === 'not-admin'
            ? 'الحساب ده مش مضاف كأدمن. ضيفه من لوحة Supabase.'
            : 'تعذّر التحقق من صلاحيات الحساب.',
        )
      }
    },
    [resolveAdmin],
  )

  async function logout() {
    if (!hasBackend()) return
    await supabase.auth.signOut()
    setSession(null)
    queryClient.clear()
  }

  if (checking) {
    return (
      <div className="grid min-h-screen place-items-center bg-bone text-sm text-coal/50">بنحمّل…</div>
    )
  }

  if (!session) return <LoginScreen error={authError} onLogin={login} />

  return (
    <div className="min-h-screen bg-bone pb-16 text-coal">
      <header className="sticky top-0 z-30 border-b border-coal/10 bg-coal text-bone">
        <div className="mx-auto flex h-16 max-w-[1500px] items-center gap-3 px-4">
          <BrandMark size={28} tone="paper" />
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-sm font-semibold">MUSLIM</p>
            <p className="text-[10px] uppercase tracking-[0.2em] text-bone/50">الإدارة</p>
          </div>
          <span className="ms-auto hidden text-xs text-bone/60 sm:inline">{session.name}</span>
          <a
            href="/"
            className="hidden border border-bone/25 px-3 py-2 text-[11px] font-semibold transition-colors hover:border-bone sm:inline-block"
          >
            المتجر
          </a>
          <button
            type="button"
            onClick={() => void logout()}
            className="shrink-0 border border-bone/25 px-3 py-2 text-[11px] font-semibold transition-colors hover:border-bone"
          >
            خروج
          </button>
        </div>

        <nav aria-label="أقسام لوحة الإدارة" className="border-t border-bone/10">
          <div className="mx-auto flex max-w-[1500px] gap-1 overflow-x-auto px-4">
            {SECTIONS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => go(item.id)}
                aria-current={section === item.id ? 'page' : undefined}
                className={`relative shrink-0 px-3 py-2.5 text-xs font-semibold transition-colors ${
                  section === item.id ? 'text-bone' : 'text-bone/55 hover:text-bone/80'
                }`}
              >
                {item.label}
                {section === item.id && <span className="absolute inset-x-2 bottom-0 h-0.5 bg-bone" />}
              </button>
            ))}
          </div>
        </nav>
      </header>

      <main className="mx-auto max-w-[1500px] px-4 py-6">
        {section === 'orders' && <OrdersSection />}
        {section === 'categories' && <CategoriesSection />}
        {section === 'products' && <ProductsSection />}
        {section === 'offers' && <OffersSection />}
        {section === 'delivery' && <DeliverySection />}
      </main>
    </div>
  )
}
