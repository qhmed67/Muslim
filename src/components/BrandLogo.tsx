import { Link } from 'react-router'

export function BrandMark({ size = 40, tone: _tone = 'ink' }: { size?: number; tone?: 'ink' | 'paper' }) {
  return (
    <img
      src="/brand/muslim-mark.png"
      alt=""
      width={Math.round(size * 619 / 465)}
      height={size}
      decoding="async"
      className="muslim-brand-mark object-contain"
      style={{ width: Math.round(size * 619 / 465), height: size }}
    />
  )
}

export function BrandLogo() {
  return (
    <Link to="/" aria-label="MUSLIM — الرئيسية" className="muslim-brand-link">
      <img
        src="/brand/muslim-lockup.png"
        alt="MUSLIM"
        width="619"
        height="586"
        fetchPriority="high"
        decoding="async"
        className="muslim-brand-lockup"
      />
    </Link>
  )
}
