import { useEffect, useState } from 'react'
import { remainingUntil, type Remaining } from '../lib/timeLeft'

/**
 * Re-renders once a second while `endsAt` is in the future.
 *
 * The interval is cleared on unmount and is not started at all once the moment has
 * passed, so a page full of cards cannot leave timers ticking behind it.
 */
export function useCountdown(endsAt: string | null | undefined): Remaining | null {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!endsAt) return
    if (new Date(endsAt).getTime() <= Date.now()) return
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [endsAt])

  return remainingUntil(endsAt, now)
}
