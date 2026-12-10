import { useEffect, useState } from 'react'
import type { War } from './lib/wars'
import type { Tally } from './lib/live'

const ROUND_MS = 3 * 60 * 1000

function useCountdown(): string {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 500)
    return () => window.clearInterval(t)
  }, [])
  const left = Math.ceil((ROUND_MS - (now % ROUND_MS)) / 1000)
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
}

export function VerdictInfo({ war, tally, big }: { war: War; tally: Tally | null; big?: boolean }) {
  const cd = useCountdown()
  return (
    <div className={`verdict-info${big ? ' huge' : ''}`}>
      {tally && (
        <div>
          {tally.left + tally.right === 0
            ? 'No verdict yet'
            : `Seoul has decided: ${war.right_label} ${tally.right} – ${war.left_label} ${tally.left}`}
        </div>
      )}
      <div className="countdown">Next verdict in {cd}</div>
    </div>
  )
}

export function VerdictBanner({ text, big }: { text: string | null; big?: boolean }) {
  return text ? <div className={`verdict-banner${big ? ' huge' : ''}`}>{text}</div> : null
}
