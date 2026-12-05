import { Link } from 'react-router'
import { usePublicConfig, whatsappLink } from '../../features/config/api'

const CURRENT_YEAR = new Date().getFullYear()

export function EditorialFooter() {
  const { data } = usePublicConfig()
  const link = whatsappLink(data?.whatsappNumber ?? null, 'عايز أستفسر عن المنتجات من MUSLIM')

  return (
    <footer className="muslim-footer">
      <div className="muslim-footer-main">
        <div>
          <Link to="/" aria-label="MUSLIM — الرئيسية" className="muslim-footer-brand">
            <img src="/brand/muslim-lockup.png" alt="MUSLIM" width="619" height="586" />
          </Link>
          <p className="muslim-footer-note">Peace, Comfort, Style</p>
          <p className="muslim-footer-disclaimer">بيانات الكتالوج الحالية كما هي لحين تحديث المنتجات.</p>
        </div>

        <div>
          <p className="muslim-footer-label">تصفّح</p>
          <ul className="muslim-footer-links">
            <li><Link to="/catalog">تسوّق</Link></li>
            <li><Link to="/portfolio">المجموعات</Link></li>
            <li><Link to="/about">عنّا</Link></li>
            <li><Link to="/contact">تواصل معنا</Link></li>
          </ul>
        </div>

        <div>
          <p className="muslim-footer-label">مساعدة</p>
          <ul className="muslim-footer-links">
            <li>
              {link ? (
                <a href={link} target="_blank" rel="noreferrer">واتساب ↗</a>
              ) : (
                <Link to="/contact">اتصل بنا</Link>
              )}
            </li>
            <li><Link to="/basket">سلة التسوق</Link></li>
            <li><Link to="/privacy">سياسة الخصوصية</Link></li>
          </ul>
        </div>
      </div>

      <div className="muslim-footer-bottom">
        <span>© {CURRENT_YEAR} MUSLIM</span>
        <span>Peace, Comfort, Style</span>
      </div>
    </footer>
  )
}
