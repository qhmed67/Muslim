/**
 * How long is left until an offer ends.
 *
 * Root deals end at a real instant, so the display has to tick: a stored string would
 * read "باقي 3 أيام" forever. This is the plain arithmetic; the ticking lives in the
 * `useCountdown` hook so the same numbers drive the admin list and the storefront.
 */
export type Remaining = { days: number; hours: number; minutes: number; seconds: number; expired: boolean }

export function remainingUntil(endsAt: string | null | undefined, now = Date.now()): Remaining | null {
  if (!endsAt) return null
  const ms = new Date(endsAt).getTime() - now
  if (!Number.isFinite(ms)) return null
  const total = Math.max(0, ms)
  return {
    days: Math.floor(total / 86_400_000),
    hours: Math.floor((total % 86_400_000) / 3_600_000),
    minutes: Math.floor((total % 3_600_000) / 60_000),
    seconds: Math.floor((total % 60_000) / 1000),
    expired: ms <= 0,
  }
}

/** Arabic phrase: "باقي 2 يوم و3 ساعات", or "باقي 14:03" in the last hour. */
export function formatRemaining(r: Remaining): string {
  if (r.expired) return 'انتهى العرض'
  if (r.days > 0) {
    const hours = r.hours > 0 ? ` و${r.hours} ساعة` : ''
    return `باقي ${r.days} يوم${hours}`
  }
  if (r.hours > 0) {
    const mins = r.minutes > 0 ? ` و${r.minutes} دقيقة` : ''
    return `باقي ${r.hours} ساعة${mins}`
  }
  return `باقي ${r.minutes}:${String(r.seconds).padStart(2, '0')}`
}
