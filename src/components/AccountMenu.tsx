import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { LogOut, Package, User } from 'lucide-react'
import { signOutCustomer, useCustomerSession } from '../features/checkout/customerAuth'

/**
 * The header's account control.
 *
 * Signed out it is a plain "sign in" affordance; signed in it is the customer's own
 * face — the Google avatar when the account granted one, otherwise initials — with a
 * menu holding his orders, his profile and sign out. The point is that a returning
 * customer can see at a glance that he is already in, without hunting for it.
 */

function initialsOf(name: string | null, email: string | null): string {
  const source = (name ?? email ?? '').trim()
  if (!source) return '؟'
  const words = source.split(/[\s@._-]+/).filter(Boolean)
  if (words.length === 0) return '؟'
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return (words[0][0] + words[1][0]).toUpperCase()
}

function Avatar({ url, initials, size = 32 }: { url: string | null; initials: string; size?: number }) {
  const [broken, setBroken] = useState(false)
  const showImage = url && !broken

  return (
    <span
      className="muslim-account-avatar"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {showImage ? (
        <img
          src={url}
          alt=""
          width={size}
          height={size}
          referrerPolicy="no-referrer"
          loading="lazy"
          decoding="async"
          onError={() => setBroken(true)}
        />
      ) : (
        <span className="muslim-account-initials">{initials}</span>
      )}
    </span>
  )
}

export function AccountMenu() {
  const { session, ready } = useCustomerSession()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const wrapper = useRef<HTMLDivElement | null>(null)
  const navigate = useNavigate()

  // Close on outside click and on Escape: a header menu that traps the page is worse
  // than no menu at all.
  useEffect(() => {
    if (!open) return
    const onPointer = (event: MouseEvent) => {
      if (wrapper.current && !wrapper.current.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  // Close the menu whenever the route changes underneath it. Every item in the menu
  // closes it on click, so this only covers a navigation from elsewhere (a link in
  // the page, the back button). Keying the wrapper on the pathname remounts it, which
  // resets `open` without an effect or a ref written during render.
  const { pathname } = useLocation()

  if (!ready) {
    return <span className="muslim-account-placeholder" aria-hidden="true" />
  }

  if (!session) {
    return (
      <Link to="/account" className="muslim-icon-button muslim-account-signin" aria-label="حسابي">
        <User aria-hidden="true" />
      </Link>
    )
  }

  const initials = initialsOf(session.fullName, session.email)
  const displayName = session.fullName?.trim() || session.email?.split('@')[0] || 'حسابي'

  async function signOut() {
    setBusy(true)
    try {
      await signOutCustomer()
      setOpen(false)
      navigate('/')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="muslim-account" ref={wrapper} key={pathname}>
      <button
        type="button"
        className="muslim-account-trigger"
        aria-label={`حسابي، ${displayName}`}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((value) => !value)}
      >
        <Avatar url={session.avatarUrl} initials={initials} />
      </button>

      {open && (
        <div className="muslim-account-menu" role="menu">
          <div className="muslim-account-head">
            <Avatar url={session.avatarUrl} initials={initials} size={40} />
            <div className="min-w-0">
              <p className="muslim-account-name">{displayName}</p>
              {session.email && (
                <p className="muslim-account-email" dir="ltr">
                  {session.email}
                </p>
              )}
            </div>
          </div>

          <Link to="/account" role="menuitem" className="muslim-account-item" onClick={() => setOpen(false)}>
            <Package aria-hidden="true" />
            طلباتي
          </Link>
          <Link
            to="/account/profile"
            role="menuitem"
            className="muslim-account-item"
            onClick={() => setOpen(false)}
          >
            <User aria-hidden="true" />
            بياناتي
          </Link>

          <button
            type="button"
            role="menuitem"
            className="muslim-account-item muslim-account-signout"
            onClick={() => void signOut()}
            disabled={busy}
          >
            <LogOut aria-hidden="true" />
            {busy ? 'بنخرج…' : 'تسجيل الخروج'}
          </button>
        </div>
      )}
    </div>
  )
}
