import { BrowserRouter, Routes, Route, useLocation } from 'react-router'
import { lazy, Suspense, useEffect } from 'react'
import type { ReactNode } from 'react'
import { WhatsAppButton } from './components/WhatsAppButton'
import { EditorialHeader } from './components/editorial/EditorialHeader'
import { EditorialFooter } from './components/editorial/EditorialFooter'
import { BasketProvider } from './features/basket/BasketProvider'
import { useColors } from './features/catalog/colorsApi'
import HomePage from './features/home/HomePage'
import { useAuthCallback } from './features/checkout/customerAuth'

// Only the home page ships in the first bundle; every other route is fetched
// on navigation. That is the difference between a fast LCP and carrying the
// whole shop (and admin) before the hero can paint.
const BasketPage = lazy(() => import('./features/basket/BasketPage'))
const CatalogPage = lazy(() => import('./features/catalog/CatalogPage'))
const ProductPage = lazy(() => import('./features/catalog/ProductPage'))
const OffersPage = lazy(() => import('./features/offers/OffersPage'))
const OfferDetailPage = lazy(() => import('./features/offers/OfferDetailPage'))
const AccountPage = lazy(() => import('./features/account/AccountPage'))
const AboutPage = lazy(() => import('./features/pages/ContentPages').then((m) => ({ default: m.AboutPage })))
const ContactPage = lazy(() => import('./features/pages/ContentPages').then((m) => ({ default: m.ContactPage })))
const PortfolioPage = lazy(() => import('./features/pages/ContentPages').then((m) => ({ default: m.PortfolioPage })))
const PrivacyPage = lazy(() => import('./features/pages/ContentPages').then((m) => ({ default: m.PrivacyPage })))
const CheckoutPage = lazy(() => import('./features/checkout/CheckoutPage'))
const AdminPage = lazy(() => import('./features/admin/AdminPage'))

function SeoHead() {
  const { pathname } = useLocation()
  useEffect(() => {
    const titles: Record<string, string> = {
      '/': 'MUSLIM | Premium Clothing',
      '/catalog': 'تسوّق — MUSLIM',
      '/portfolio': 'المجموعات — MUSLIM',
      '/about': 'عنّا — MUSLIM',
      '/contact': 'تواصل معنا — MUSLIM',
      '/privacy': 'سياسة الخصوصية — MUSLIM',
      '/basket': 'سلة التسوق — MUSLIM',
      '/checkout': 'إتمام الطلب — MUSLIM',
      '/account': 'طلباتي — MUSLIM',
      '/account/profile': 'بياناتي — MUSLIM',
      '/admin': 'الإدارة — MUSLIM',
    }
    document.title = titles[pathname] ?? 'MUSLIM | Premium Clothing'
  }, [pathname])
  return null
}

function EditorialLayout({ children }: { children: ReactNode }) {
  const isHome = useLocation().pathname === '/'
  return (
    <div className={`min-h-screen bg-bone text-coal${isHome ? ' muslim-home-layout' : ''}`}>
      <EditorialHeader />
      <main id="main-content" className="pb-16">{children}</main>
      <EditorialFooter />
      <WhatsAppButton variant="editorial" />
    </div>
  )
}

function Layout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()

  // The admin has its own chrome; it never renders the storefront header/footer.
  if (pathname.startsWith('/admin')) {
    return (
      <>
        <SeoHead />
        {children}
      </>
    )
  }

  return (
    <>
      <SeoHead />
      <EditorialLayout>{children}</EditorialLayout>
    </>
  )
}

/**
 * Runs the Google return handshake on every route. It has to sit inside the
 * router but outside the routes: the OAuth callback can land on any page, and
 * only registering it here means the customer is never stuck signed out.
 */
function AuthCallback() {
  useAuthCallback()
  return null
}

export default function App() {
  // Warm the colour registry once: every swatch (home, catalog, product, basket)
  // then resolves an admin-created colour instead of the grey fallback.
  useColors()
  return (
    <BrowserRouter>
      <BasketProvider>
        <AuthCallback />
        <Layout>
          <Suspense fallback={<p className="px-4 py-20 text-center text-sm text-coal/50">بنحمّل…</p>}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/catalog" element={<CatalogPage />} />
            <Route path="/offers" element={<OffersPage />} />
            <Route path="/offer/:id" element={<OfferDetailPage />} />
            <Route path="/product/:slug" element={<ProductPage />} />
            <Route path="/portfolio" element={<PortfolioPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="/basket" element={<BasketPage />} />
            <Route path="/account" element={<AccountPage />} />
            <Route path="/account/profile" element={<AccountPage />} />
            <Route
              path="/checkout"
              element={
                <Suspense fallback={<p className="text-muted-foreground">بنحمّل…</p>}>
                  <CheckoutPage />
                </Suspense>
              }
            />
            <Route
              path="/admin/*"
              element={
                <Suspense fallback={<p className="p-8 text-muted-foreground">بنحمّل…</p>}>
                  <AdminPage />
                </Suspense>
              }
            />
          </Routes>
          </Suspense>
        </Layout>
      </BasketProvider>
    </BrowserRouter>
  )
}
