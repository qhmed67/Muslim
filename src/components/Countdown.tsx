import { formatRemaining } from '../lib/timeLeft'
import { useCountdown } from './useCountdown'

/** A live countdown to an offer's end. Renders nothing when there is no end time. */
export function Countdown({ endsAt, className }: { endsAt?: string | null; className?: string }) {
  const remaining = useCountdown(endsAt)
  if (!remaining) return null
  return (
    <span className={className} role="timer">
      {formatRemaining(remaining)}
    </span>
  )
}
