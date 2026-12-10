import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import Rope from './Rope'
import Leaderboard from './Leaderboard'
import { VerdictBanner, VerdictInfo } from './Verdict'
import { useAuth } from './lib/auth'
import { useLive, usePresence } from './lib/live'
import { DEFAULT_WARS } from './lib/wars'

const URL = 'https://holy-wars.vercel.app/'

export default function Screen() {
  const [idx, setIdx] = useState(0)
  const [qr, setQr] = useState('')
  const warId = DEFAULT_WARS[idx].id
  useAuth()
  const live = useLive(warId, null)
  const online = usePresence(null, null)

  useEffect(() => {
    const t = window.setInterval(() => setIdx((i) => (i + 1) % DEFAULT_WARS.length), 20000)
    return () => window.clearInterval(t)
  }, [])

  useEffect(() => {
    QRCode.toDataURL(URL, { margin: 1, width: 480, color: { dark: '#0b0b14', light: '#ffffff' } })
      .then(setQr)
      .catch(() => {})
  }, [])

  return (
    <div className="screen">
      <header>
        <h1>Holy Wars</h1>
        <div className="online"><i /> {online} online</div>
      </header>
      {live.toast && <div className="toast huge">{live.toast}</div>}
      {live.banner && <div className="freeze-banner huge">{live.banner.text}</div>}
      <VerdictBanner text={live.verdict} big />
      <div className="screen-main">
        <div style={{ flex: 1 }}>
          <Rope war={live.war} left={live.left} right={live.right} pulse={live.pulse} big frozen={live.frozenSide} />
          <VerdictInfo war={live.war} tally={live.tally} big />
        </div>
        <Leaderboard board={live.board} title="Hall of Fame" />
      </div>
      <footer>
        <div className="dots">
          {DEFAULT_WARS.map((w, i) => <span key={w.id} className={i === idx ? 'dot on' : 'dot'} />)}
        </div>
        <div className="qr">
          <div className="qr-text">Scan. Pick a side. Mash.</div>
          {qr && <img src={qr} alt="QR code to holy-wars.vercel.app" />}
        </div>
      </footer>
    </div>
  )
}
