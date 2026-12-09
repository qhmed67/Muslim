import { useEffect, useState } from 'react'

/**
 * Live time left on an offer or bundle. Ticks once a minute; the server already
 * refuses expired rows, this is only what the owner sees.
 */
export function Countdown({ endsAt }: { endsAt: string | null }) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!endsAt) return
    const timer = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [endsAt])

  if (!endsAt) return <span className="text-coal/45">بدون تاريخ</span>
  const left = new Date(endsAt).getTime() - now
  if (Number.isNaN(left)) return null
  if (left <= 0) return <span className="font-semibold text-red-700">انتهى</span>

  const days = Math.floor(left / 86_400_000)
  const hours = Math.floor((left % 86_400_000) / 3_600_000)
  const minutes = Math.floor((left % 3_600_000) / 60_000)
  const parts = [
    days > 0 ? `${days} يوم` : '',
    hours > 0 ? `${hours} ساعة` : '',
    days === 0 ? `${minutes} دقيقة` : '',
  ].filter(Boolean)

  return <span className="font-mono text-[10px] text-coal/60">باقي {parts.join(' و ')}</span>
}
