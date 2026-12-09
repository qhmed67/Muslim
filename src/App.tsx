import { BrowserRouter, Routes, Route, useLocation } from 'react-router'
import { lazy, Suspense, useEffect } from 'react'
import type { ReactNode } from 'react'
import { WhatsAppButton } from './components/WhatsAppButton'
import { EditorialHeader } from './components/editorial/EditorialHeader'
import { EditorialFooter } from './components/editorial/EditorialFooter'
import { BasketProvider } from './features/basket/BasketProvider'
import BasketPage from './features/basket/BasketPage'
import { useColors } from './features/catalog/colorsApi'
import CatalogPage from './features/catalog/CatalogPage'
import ProductPage from './features/catalog/ProductPage'
import HomePage from './features/home/HomePage'
import OffersPage from './features/offers/OffersPage'
import OfferDetailPage from './features/offers/OfferDetailPage'
import AccountPage from './features/account/AccountPage'
import { AboutPage, ContactPage, PortfolioPage, PrivacyPage } from './features/pages/ContentPages'
import { useAuthCallback } from './features/checkout/customerAuth'

const CheckoutPage = lazy(() => import('./features/checkout/CheckoutPage'))
const AdminPage = lazy(() => import('./features/admin/AdminPage'))

function SeoHead() {
  const { pathname } = useLocation()
  useEffect(() => {
    const titles: Record<string, string> = {
      '/': 'MUSLIM | Premium Hoodies',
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
    document.title = titles[pathname] ?? 'MUSLIM | Premium Hoodies'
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
        </Layout>
      </BasketProvider>
    </BrowserRouter>
  )
}
