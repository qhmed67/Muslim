import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { Menu, Search, ShoppingBag, X } from 'lucide-react'
import { BrandLogo } from '../BrandLogo'
import { useBasket } from '../../features/basket/context'

// Order matches the mockup: the bar reads logo, then primary links away from it,
// then search and bag at the inline end.
const NAV = [
  { to: '/', label: 'الرئيسية' },
  { to: '/catalog', label: 'تسوّق' },
  { to: '/portfolio', label: 'المجموعات' },
  { to: '/about', label: 'عنّا' },
]

export function EditorialHeader() {
  const { pathname } = useLocation()
  const { count } = useBasket()
  const [scrolled, setScrolled] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 24)
    update()
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [])

  return (
    <header className={`muslim-header ${scrolled ? 'is-scrolled' : ''}`}>
      {pathname === '/' && (
        <a href="#main-content" className="muslim-skip-link">تجاوز إلى المحتوى الرئيسي</a>
      )}
      <div className="muslim-header-inner">
        <BrandLogo />

        <nav aria-label="التنقل الرئيسي" className="muslim-nav">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) => `muslim-nav-link${isActive ? ' is-active' : ''}`}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="muslim-header-actions">
          <Link to="/catalog" className="muslim-icon-button" aria-label="تصفح المنتجات">
            <Search aria-hidden="true" />
          </Link>
          <Link
            to="/basket"
            aria-label={count > 0 ? `السلة، ${count} منتجات` : 'السلة'}
            className="muslim-icon-button muslim-cart-button"
          >
            <ShoppingBag aria-hidden="true" />
            {count > 0 && <span className="muslim-cart-count">{count}</span>}
          </Link>
          <button
            type="button"
            className="muslim-icon-button muslim-menu-toggle"
            aria-label={menuOpen ? 'إغلاق القائمة' : 'فتح القائمة'}
            aria-expanded={menuOpen}
            aria-controls="muslim-mobile-menu"
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          </button>
        </div>
      </div>

      <nav
        id="muslim-mobile-menu"
        aria-label="التنقل للأجهزة الصغيرة"
        className={`muslim-mobile-menu${menuOpen ? ' is-open' : ''}`}
        hidden={!menuOpen}
      >
        {NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) => `muslim-mobile-link${isActive ? ' is-active' : ''}`}
            onClick={() => setMenuOpen(false)}
          >
            {item.label}
          </NavLink>
        ))}
        <Link to="/contact" className="muslim-mobile-link" onClick={() => setMenuOpen(false)}>تواصل معنا</Link>
      </nav>
    </header>
  )
}
